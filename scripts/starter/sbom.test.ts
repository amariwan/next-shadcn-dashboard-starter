import { afterEach, describe, expect, it } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildSbom } from './sbom';

const roots: string[] = [];

function fixture(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'starter-sbom-'));
  roots.push(root);
  writeFileSync(
    path.join(root, 'package.json'),
    JSON.stringify(
      {
        name: 'demo-app',
        version: '1.2.3',
        dependencies: { next: '^16.0.0', zod: '^4.0.0' },
        devDependencies: { typescript: '7.1.2' }
      },
      null,
      2
    )
  );
  mkdirSync(path.join(root, '.starter'), { recursive: true });
  writeFileSync(
    path.join(root, '.starter/state.json'),
    JSON.stringify({
      schemaVersion: 1,
      foundation: { name: 'foundation', version: '1.0.0', installedAt: '2026-01-01T00:00:00.000Z' },
      modules: [
        {
          id: 'auth',
          version: '1.0.0',
          source: 'registry',
          installedAt: '2026-01-01T00:00:00.000Z',
          checksum: 'abc123'
        }
      ],
      history: []
    })
  );
  return root;
}

afterEach(() => {
  while (roots.length > 0) {
    const root = roots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

describe('CycloneDX SBOM', () => {
  it('lists npm dependencies and installed modules with integrity hashes', () => {
    const sbom = buildSbom(fixture(), '1.0.0', '2026-01-01T00:00:00.000Z');
    expect(sbom.bomFormat).toBe('CycloneDX');
    expect(sbom.specVersion).toBe('1.5');
    expect(sbom.metadata.component).toEqual({ type: 'application', name: 'demo-app', version: '1.2.3' });
    const names = sbom.components.map((component) => component.name);
    expect(names).toContain('next');
    expect(names).toContain('typescript');
    expect(names).toContain('starter-module-auth');
    const module = sbom.components.find((component) => component.name === 'starter-module-auth');
    expect(module?.purl).toBe('pkg:generic/starter/auth@1.0.0');
    expect(module?.hashes).toEqual([{ alg: 'SHA-256', content: 'abc123' }]);
    const next = sbom.components.find((component) => component.name === 'next');
    expect(next?.purl).toBe('pkg:npm/next@16.0.0');
    expect(next?.scope).toBe('required');
  });

  it('is deterministic for a fixed timestamp', () => {
    const root = fixture();
    const first = buildSbom(root, '1.0.0', '2026-01-01T00:00:00.000Z');
    const second = buildSbom(root, '1.0.0', '2026-01-01T00:00:00.000Z');
    expect(first).toEqual(second);
    expect(first.serialNumber).toMatch(/^urn:uuid:[0-9a-f-]{36}$/);
  });
});
