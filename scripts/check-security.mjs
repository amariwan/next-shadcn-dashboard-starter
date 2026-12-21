import { execFileSync } from 'node:child_process';

// Packages whose install scripts are intentionally not trusted. Bun blocks
// them by default; adding one here requires a security review recorded in
// docs/ENGINEERING.md.
const ALLOWED_LIFECYCLE_SCRIPTS = {
  '@parcel/watcher': 'install',
  '@swc/core': 'postinstall'
};

const failures = [];
const output = execFileSync('bun', ['pm', 'untrusted'], { encoding: 'utf8' });
const blocked = new Set();

for (const line of output.split('\n')) {
  const match = /^\.\/node_modules\/(\S+) @\S+$/.exec(line.trim());
  if (match) blocked.add(match[1]);
}

for (const name of blocked) {
  if (!(name in ALLOWED_LIFECYCLE_SCRIPTS)) {
    failures.push(`${name}: unreviewed dependency lifecycle script. Review it, then allowlist it in docs/ENGINEERING.md or remove the package.`);
  }
}
for (const name of Object.keys(ALLOWED_LIFECYCLE_SCRIPTS)) {
  if (!blocked.has(name)) {
    failures.push(`${name}: stale allowlist entry; the package no longer has a blocked script.`);
  }
}

console.log(`Blocked dependency lifecycle scripts: ${[...blocked].join(', ') || 'none'}`);
if (failures.length > 0) {
  console.error(`Lifecycle-script check failed (${failures.length}):`);
  for (const failure of failures) console.error(`x ${failure}`);
  process.exit(1);
}
console.log('Lifecycle-script allowlist is current.');
