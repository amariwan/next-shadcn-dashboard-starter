import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

// Permissive + weak-copyleft licenses accepted for unmodified dependencies.
export const ALLOWED = new Set([
  'MIT',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'Unlicense',
  'BlueOak-1.0.0',
  'PSF-2.0',
  'MPL-2.0',
  'EPL-2.0',
  'CC-BY-4.0',
  'MIT AND ISC AND BSD-3-Clause',
  'MIT and ISC',
  'Apache-2.0 AND MIT',
  '(MIT OR CC0-1.0)',
  '(WTFPL OR MIT)'
]);

// Strong copyleft (or non-open-source) is never allowed silently. Each entry
// needs an explicit review note and must be revisited.
//
// The libvips entries are matched by scope prefix, not by exact package name:
// sharp ships one prebuilt binary per platform/architecture, so an exact-name
// list would only cover the machine that happens to run the check and would
// pass on macOS while failing on Linux x64. Every `@img/sharp-libvips-*`
// package carries the same unmodified, dynamically linked libvips binary and
// the same LGPL obligation, so one documented review covers all of them.
export const REVIEWED_PREFIXES = new Map([
  [
    '@img/sharp-libvips-',
    'LGPL-3.0-or-later: unmodified prebuilt libvips binary, dynamically linked'
  ]
]);

export const REVIEWED = new Map([
  ['sentry', 'FSL-1.1-Apache-2.0: build-time CLI, not distributed in the app bundle']
]);

const DENIED_PATTERN = /\b(A?GPL|SSPL|BUSL|Commons-Clause)\b/i;

export function licenseOf(pkg) {
  const raw = pkg.license ?? pkg.licenses;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.map((entry) => entry.type ?? entry).join(',');
  if (raw && typeof raw === 'object') return raw.type ?? '(none)';
  return '(none)';
}

// Returns one of:
//   { status: 'allowed' }
//   { status: 'reviewed', note }
//   { status: 'denied', license }        - strong copyleft or missing license
//   { status: 'unreviewed', license }    - not allowlisted, needs a review entry
export function classify(pkg) {
  const license = licenseOf(pkg);
  if (ALLOWED.has(license)) return { status: 'allowed' };
  for (const [prefix, note] of REVIEWED_PREFIXES) {
    if (pkg.name?.startsWith(prefix)) return { status: 'reviewed', license, note };
  }
  const exact = REVIEWED.get(pkg.name);
  if (exact) return { status: 'reviewed', license, note: exact };
  if (DENIED_PATTERN.test(license) || license === '(none)') {
    return { status: 'denied', license };
  }
  return { status: 'unreviewed', license };
}

// Walks every package root under a node_modules directory, including nested
// node_modules trees, because Bun (like npm) hoists most packages but keeps
// conflicting versions nested. Symlinked or duplicated directories are visited
// once, keyed by their real path.
export function* installedPackages(modulesDir, seen = new Set()) {
  let root;
  try {
    root = realpathSync(modulesDir);
  } catch {
    return;
  }
  if (seen.has(root)) return;
  seen.add(root);

  for (const name of readdirSync(root)) {
    if (name.startsWith('.')) continue;
    const entry = path.join(root, name);
    if (!statSync(entry).isDirectory()) continue;

    if (name.startsWith('@')) {
      for (const sub of readdirSync(entry)) {
        const scoped = path.join(entry, sub);
        if (!statSync(scoped).isDirectory()) continue;
        yield scoped;
        const nested = path.join(scoped, 'node_modules');
        if (existsSync(nested)) yield* installedPackages(nested, seen);
      }
    } else {
      yield entry;
      const nested = path.join(entry, 'node_modules');
      if (existsSync(nested)) yield* installedPackages(nested, seen);
    }
  }
}

export function checkLicenses(modulesDir = 'node_modules', log = console) {
  const counts = new Map();
  const failures = [];
  const seenPackages = new Set();
  let packages = 0;

  for (const dir of installedPackages(modulesDir)) {
    const manifest = path.join(dir, 'package.json');
    let pkg;
    try {
      pkg = JSON.parse(readFileSync(manifest, 'utf8'));
    } catch {
      continue;
    }
    const identity = `${pkg.name}@${pkg.version}`;
    if (seenPackages.has(identity)) continue;
    seenPackages.add(identity);

    packages += 1;
    const license = licenseOf(pkg);
    counts.set(license, (counts.get(license) ?? 0) + 1);

    const result = classify(pkg);
    if (result.status === 'allowed') continue;
    if (result.status === 'reviewed') {
      log.log(`reviewed  ${identity}: ${result.note}`);
      continue;
    }
    if (result.status === 'denied') {
      failures.push(`${identity}: ${license}`);
    } else {
      failures.push(`${identity}: unreviewed license ${license}`);
    }
  }

  for (const [license, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    log.log(`${String(count).padStart(4)}  ${license}`);
  }

  if (failures.length > 0) {
    log.error(`\nLicense check failed for ${failures.length} package(s):`);
    for (const failure of failures) log.error(`x ${failure}`);
  } else {
    log.log(`\nLicense check OK (${packages} packages).`);
  }

  return { packages, failures };
}

if (import.meta.main) {
  const { failures } = checkLicenses();
  if (failures.length > 0) process.exit(1);
}
