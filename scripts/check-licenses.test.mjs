import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkLicenses, classify, installedPackages } from './check-licenses.mjs';

function pkg(name, license, version = '1.0.0') {
  return { name, version, license };
}

const quiet = { log() {}, error() {} };

describe('classify', () => {
  test('accepts allowlisted permissive licenses', () => {
    expect(classify(pkg('a', 'MIT')).status).toBe('allowed');
    expect(classify(pkg('b', 'Apache-2.0')).status).toBe('allowed');
  });

  test('reviews every sharp libvips platform binary from one prefix rule', () => {
    // The Linux binaries are not installed on macOS, but the decision must be
    // identical on every architecture.
    for (const name of [
      '@img/sharp-libvips-linux-x64',
      '@img/sharp-libvips-darwin-arm64',
      '@img/sharp-libvips-linuxmusl-arm64'
    ]) {
      expect(classify(pkg(name, 'LGPL-3.0-or-later')).status).toBe('reviewed');
    }
  });

  test('rejects strong copyleft', () => {
    expect(classify(pkg('a', 'GPL-3.0-only')).status).toBe('denied');
    expect(classify(pkg('b', 'AGPL-3.0')).status).toBe('denied');
    expect(classify(pkg('c', 'SSPL-1.0')).status).toBe('denied');
  });

  test('rejects a package with no license', () => {
    expect(classify(pkg('a', undefined)).status).toBe('denied');
  });

  test('flags an unlisted license as unreviewed rather than passing it', () => {
    expect(classify(pkg('a', 'Zlib')).status).toBe('unreviewed');
  });
});

describe('installedPackages', () => {
  test('finds packages nested inside another package node_modules', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'license-fixture-'));
    const write = (dir, manifest) => {
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest));
    };
    write(path.join(root, 'top'), pkg('top', 'MIT'));
    write(path.join(root, 'top/node_modules/nested'), pkg('nested', 'ISC'));
    write(path.join(root, '@scope/child'), pkg('@scope/child', 'MIT'));

    const found = [...installedPackages(root)].map(
      (dir) => JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).name
    );
    expect(found).toContain('top');
    expect(found).toContain('nested');
    expect(found).toContain('@scope/child');
  });
});

describe('checkLicenses', () => {
  test('fails on an unreviewed strong-copyleft dependency', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'license-fixture-'));
    mkdirSync(path.join(root, 'bad'), { recursive: true });
    writeFileSync(
      path.join(root, 'bad/package.json'),
      JSON.stringify(pkg('bad', 'GPL-3.0-or-later'))
    );

    const { failures } = checkLicenses(root, quiet);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('GPL-3.0-or-later');
  });

  test('passes a reviewed libvips binary on any platform', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'license-fixture-'));
    mkdirSync(path.join(root, '@img/sharp-libvips-linux-x64'), { recursive: true });
    writeFileSync(
      path.join(root, '@img/sharp-libvips-linux-x64/package.json'),
      JSON.stringify(pkg('@img/sharp-libvips-linux-x64', 'LGPL-3.0-or-later'))
    );

    const { failures } = checkLicenses(root, quiet);
    expect(failures).toHaveLength(0);
  });
});
