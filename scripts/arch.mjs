import { readdirSync } from 'node:fs';
import path from 'node:path';
import { cruise, format } from 'dependency-cruiser';
import extractDepcruiseConfig from 'dependency-cruiser/config-utl/extract-depcruise-config';

const CONFIG = path.resolve('.dependency-cruiser.cjs');

// Degradation guard: if a dependency upgrade or config change makes
// dependency-cruiser silently skip TypeScript modules, the violation count
// would stay at zero while nothing is actually checked. These floors must only
// ever be raised.
const MIN_MODULES = 300;
const MIN_DEPENDENCIES = 900;

async function runCruise(targets) {
  const config = await extractDepcruiseConfig(CONFIG);
  const { forbidden, allowed, required, options = {} } = config;
  const result = await cruise(
    targets,
    // `validate` is false by default in the programmatic API: without it the
    // rules are loaded but never applied, so every boundary would pass.
    { ...options, validate: true, ruleSet: { forbidden, allowed, required } },
    options.resolve ?? {}
  );
  return result.output;
}

function getEnvironmentFailures(output) {
  return (output.summary.environment.issues ?? [])
    .filter((issue) => issue.name.includes('transpiler'))
    .map((issue) => `${issue.name}: ${issue.description.split('\n')[0]}`);
}

function reportEnvironmentFailures(output) {
  const failures = getEnvironmentFailures(output);
  for (const failure of failures) console.error(`x ${failure}`);
  return failures.length;
}


function printViolations(output) {
  const violations = output.summary.violations ?? [];
  for (const violation of violations) {
    const from = violation.from;
    const to = violation.to;
    console.error(
      `  ${violation.rule.severity} ${violation.rule.name}: ${from} -> ${to ?? '(no target)'}`
    );
  }
}

async function checkMainArchitecture() {
  const output = await runCruise(['src']);
  printViolations(output);

  const errors = output.summary.error ?? 0;
  const modules = output.summary.totalCruised ?? 0;
  const dependencies = output.summary.totalDependenciesCruised ?? 0;

  console.log(
    `${errors === 0 ? '✔' : 'x'} ${errors} architecture errors (${modules} modules, ${dependencies} dependencies cruised)`
  );

  if (errors > 0) return 1;
  if (reportEnvironmentFailures(output) > 0) return 1;
  if (modules < MIN_MODULES || dependencies < MIN_DEPENDENCIES) {
    console.error(
      `x architecture check degraded: expected >= ${MIN_MODULES} modules and >= ${MIN_DEPENDENCIES} dependencies, got ${modules} and ${dependencies}.`
    );
    return 1;
  }
  return 0;
}

/**
 * Negative tests: each fixture deliberately violates one boundary. The real
 * rule set must report it from that exact fixture, otherwise a boundary has
 * silently stopped working (e.g. type-only imports no longer being extracted).
 */
async function checkArchitectureRulesFire() {
  const fixtureRoot = path.resolve('scripts/arch-fixtures');
  const previousCwd = process.cwd();
  const maxDurationMs = 60_000;
  const expected = [
    { rule: 'features-no-cross-feature-imports', from: 'src/features/alpha/static-import.ts', why: 'static import across features' },
    { rule: 'features-no-cross-feature-imports', from: 'src/features/alpha/type-import.ts', why: 'type-only import across features' },
    { rule: 'features-no-cross-feature-imports', from: 'src/features/alpha/dynamic-import.ts', why: 'dynamic import across features' },
    { rule: 'features-no-cross-feature-imports', from: 'src/features/alpha/reexport-consumer.ts', why: 're-export chain consumed across features' },
    { rule: 'features-no-cross-feature-imports', from: 'src/features/beta/reexport.ts', why: 're-export chain leaving a feature' },
    { rule: 'features-no-app-imports', from: 'src/features/alpha/to-app.ts', why: 'feature importing the app router' },
    { rule: 'shared-ui-no-feature-imports', from: 'src/components/ui/widget.ts', why: 'shared UI importing a feature' },
    { rule: 'lib-no-feature-imports', from: 'src/lib/utility.ts', why: 'lib importing a feature through a path alias' },
    { rule: 'no-client-imports-server-only', from: 'src/components/layout/nav.client.ts', why: 'client module importing server-only code' },
    { rule: 'no-client-reachable-server-only', why: 'client module reaching server-only code transitively' },
    { rule: 'no-circular', why: 'circular dependency' },
    { rule: 'no-unresolved-imports', from: 'src/unresolved.ts', why: 'unresolved import' }
  ];
  const allowed = [
    { from: 'src/features/alpha/allowed-import.ts', why: 'cross-feature import through the public index' },
    { from: 'src/features/alpha/type-allowed.ts', why: 'type-only import through the public index' }
  ];

  try {
    process.chdir(fixtureRoot);
    const startedAt = Date.now();
    const output = await runCruise(['src']);
    const durationMs = Date.now() - startedAt;
    const secondOutput = await runCruise(['src']);
    const violations = output.summary.violations ?? [];
    let failures = reportEnvironmentFailures(output);

    if (durationMs > maxDurationMs) {
      console.error(`x fixture cruise took ${durationMs} ms (limit ${maxDurationMs} ms)`);
      failures += 1;
    }

    const signature = (cruiseOutput) =>
      (cruiseOutput.summary.violations ?? [])
        .map((violation) => `${violation.rule.name}:${violation.from}->${violation.to ?? ''}`)
        .sort()
        .join('\n');
    if (signature(output) !== signature(secondOutput)) {
      console.error('x fixture cruise is not deterministic: two runs produced different violations');
      failures += 1;
    } else {
      console.log('✔ deterministic violations across two runs');
    }

    const fixtureFiles = readdirSync('src', { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => path.join(entry.parentPath, entry.name).split(path.sep).join('/'))
      .sort();
    const cruisedFiles = new Set(output.modules.map((module) => module.source));
    const missed = fixtureFiles.filter((file) => !cruisedFiles.has(file));
    if (missed.length > 0) {
      console.error(`x graph is incomplete; not cruised: ${missed.join(', ')}`);
      failures += 1;
    } else {
      console.log(`✔ complete graph (${fixtureFiles.length} fixture modules)`);
    }

    for (const { rule, from, why } of expected) {
      if (violations.some((violation) => violation.rule.name === rule && (!from || violation.from === from))) {
        console.log(`✔ ${rule} fired${from ? ` for ${from}` : ''} (${why})`);
      } else {
        console.error(`x ${rule} did NOT fire${from ? ` for ${from}` : ''} (${why})`);
        failures += 1;
      }
    }
    for (const { from, why } of allowed) {
      const reported = violations.filter((violation) => violation.from === from);
      if (reported.length === 0) {
        console.log(`✔ no violation (${why})`);
      } else {
        console.error(`x unexpected violation for ${from}: ${reported.map((v) => v.rule.name).join(', ')} (${why})`);
        failures += 1;
      }
    }

    const typeOnlyEdge = output.modules
      .find((module) => module.source === 'src/features/alpha/type-import.ts')
      ?.dependencies.find((dependency) => dependency.resolved === 'src/features/beta/b.ts');
    if (typeOnlyEdge?.dependencyTypes.includes('type-only')) {
      console.log('✔ type-only dependency is present in the graph');
    } else {
      console.error('x type-only dependency was not extracted from the graph');
      failures += 1;
    }

    return failures > 0 ? 1 : 0;
  } finally {
    process.chdir(previousCwd);
  }
}

const mainStatus = await checkMainArchitecture();
const rulesStatus = mainStatus === 0 ? await checkArchitectureRulesFire() : 1;

process.exit(mainStatus !== 0 || rulesStatus !== 0 ? 1 : 0);
