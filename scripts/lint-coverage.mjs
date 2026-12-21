import { execFileSync } from 'node:child_process';

// Each fixture must produce the listed diagnostic. When a rule stops firing
// (e.g. after an Oxlint or tsgolint upgrade) this check fails instead of the
// coverage silently disappearing.
const EXPECTED = [
  { file: 'floating-promise.ts', code: 'typescript(no-floating-promises)' },
  { file: 'misused-promise.ts', code: 'typescript(no-misused-promises)' },
  { file: 'unsafe-assignment.ts', code: 'typescript(no-unsafe-assignment)' },
  { file: 'unsafe-member-access.ts', code: 'typescript(no-unsafe-member-access)' },
  { file: 'unsafe-assertion.ts', code: 'typescript(no-unsafe-type-assertion)' },
  { file: 'non-exhaustive-state.ts', code: 'typescript(switch-exhaustiveness-check)' },
  { file: 'rules-of-hooks.tsx', code: 'react-hooks(rules-of-hooks)' },
  { file: 'exhaustive-deps.tsx', code: 'react-hooks(exhaustive-deps)' }
];

const DENIED = [
  'typescript/no-unsafe-assignment',
  'typescript/no-unsafe-member-access',
  'typescript/no-floating-promises',
  'typescript/no-misused-promises',
  'typescript/no-unsafe-type-assertion',
  'typescript/switch-exhaustiveness-check',
  'react/rules-of-hooks',
  'react/exhaustive-deps'
];

function runOxlint() {
  const args = [
    'oxlint',
    '--type-aware',
    '--tsconfig',
    './tsconfig.json',
    '--format',
    'json',
    '--no-ignore',
    ...DENIED.flatMap((rule) => ['--deny', rule]),
    'scripts/lint-fixtures'
  ];
  try {
    return execFileSync('bunx', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  } catch (error) {
    if (typeof error.stdout === 'string') return error.stdout;
    throw error;
  }
}

const report = JSON.parse(runOxlint());
const diagnostics = report.diagnostics ?? [];
let failures = 0;

for (const { file, code } of EXPECTED) {
  const found = diagnostics.some(
    (diagnostic) => diagnostic.code === code && String(diagnostic.filename).includes(file)
  );
  if (found) {
    console.log(`✔ ${code} fired for ${file}`);
  } else {
    console.error(`x ${code} did NOT fire for ${file}`);
    failures += 1;
  }
}

process.exit(failures > 0 ? 1 : 0);
