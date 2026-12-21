import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const MODULES = 'node_modules';

// Permissive + weak-copyleft licenses accepted for unmodified dependencies.
const ALLOWED = new Set([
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
const REVIEWED = new Map([
  ['@img/sharp-libvips-linux-arm64', 'LGPL-3.0-or-later: unmodified prebuilt libvips binary, dynamically linked'],
  ['@img/sharp-libvips-darwin-arm64', 'LGPL-3.0-or-later: unmodified prebuilt libvips binary, dynamically linked'],
  ['@img/sharp-libvips-linuxmusl-arm64', 'LGPL-3.0-or-later: unmodified prebuilt libvips binary, dynamically linked'],
  ['sentry', 'FSL-1.1-Apache-2.0: build-time CLI, not distributed in the app bundle']
]);

const DENIED_PATTERN = /\b(A?GPL|SSPL|BUSL|Commons-Clause)\b/i;

function licenseOf(pkg) {
  const raw = pkg.license ?? pkg.licenses;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.map((entry) => entry.type ?? entry).join(',');
  if (raw && typeof raw === 'object') return raw.type ?? '(none)';
  return '(none)';
}

function* installedPackages() {
  for (const name of readdirSync(MODULES)) {
    if (name.startsWith('.')) continue;
    const dir = path.join(MODULES, name);
    if (!statSync(dir).isDirectory()) continue;
    if (name.startsWith('@')) {
      for (const sub of readdirSync(dir)) yield path.join(dir, sub);
    } else {
      yield dir;
    }
  }
}

const counts = new Map();
const failures = [];
let packages = 0;

for (const dir of installedPackages()) {
  const manifest = path.join(dir, 'package.json');
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(manifest, 'utf8'));
  } catch {
    continue;
  }
  packages += 1;
  const license = licenseOf(pkg);
  counts.set(license, (counts.get(license) ?? 0) + 1);

  if (ALLOWED.has(license)) continue;
  if (REVIEWED.has(pkg.name)) {
    console.log(`reviewed  ${pkg.name}@${pkg.version}: ${REVIEWED.get(pkg.name)}`);
    continue;
  }
  if (DENIED_PATTERN.test(license) || license === '(none)') {
    failures.push(`${pkg.name}@${pkg.version}: ${license}`);
  } else {
    failures.push(`${pkg.name}@${pkg.version}: unreviewed license ${license}`);
  }
}

for (const [license, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`${String(count).padStart(4)}  ${license}`);
}

if (failures.length > 0) {
  console.error(`\nLicense check failed for ${failures.length} package(s):`);
  for (const failure of failures) console.error(`x ${failure}`);
  process.exit(1);
}

console.log(`\nLicense check OK (${packages} packages).`);
