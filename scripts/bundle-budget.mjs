import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { evaluateBudget } from './bundle-budget-lib.mjs';
import { gzipSync } from 'node:zlib';

const CLIENT_MANIFEST_DIR = '.next/server/app';
const BUDGETS = 'perf-budgets.json';
const RESULT = '.next/bundle-budget.json';

// URL -> App Router page key. The page's client-reference manifest lists the
// exact client chunks (JS and CSS) that route loads.
const ROUTES = {
  '/': '/[locale]/page',
  '/about': '/[locale]/about/page',
  '/auth/sign-in': '/[locale]/auth/sign-in/[[...sign-in]]/page',
  '/dashboard': '/[locale]/dashboard/page',
  '/dashboard/forms': '/[locale]/dashboard/forms/page',
  '/dashboard/users': '/[locale]/dashboard/users/page'
};

if (!existsSync(CLIENT_MANIFEST_DIR)) {
  console.error(`Missing ${CLIENT_MANIFEST_DIR}. Run "bun run build" first.`);
  process.exit(1);
}

const budgets = existsSync(BUDGETS) ? JSON.parse(readFileSync(BUDGETS, 'utf8')) : { routes: {} };

/**
 * The manifest is a tiny JS wrapper that aliases
 *   p0 = "/_next/static/chunks/", p2 = "static/chunks/".
 * Both point at .next/static/chunks/<file>.
 * @param {string} route
 * @param {string} pageKey
 */
function assetsFor(route, pageKey) {
  const manifestFile = `${CLIENT_MANIFEST_DIR}/${pageKey.slice(1)}_client-reference-manifest.js`;
  if (!existsSync(manifestFile)) {
    throw new Error(`${route}: missing ${manifestFile}; the build layout changed.`);
  }
  const source = readFileSync(manifestFile, 'utf8');
  const files = new Set();
  for (const match of source.matchAll(/p[02]\+"([^"]+)"/g)) {
    files.add(match[1]);
  }
  return {
    js: [...files].filter((file) => file.endsWith('.js')),
    css: [...files].filter((file) => file.endsWith('.css'))
  };
}

const result = { routes: {} };
let failed = false;

for (const [route, pageKey] of Object.entries(ROUTES)) {
  const assets = assetsFor(route, pageKey);
  const jsBytes = assets.js.reduce((total, file) => total + gzipSync(readFileSync(`.next/static/chunks/${file}`)).length, 0);
  const cssBytes = assets.css.reduce((total, file) => total + gzipSync(readFileSync(`.next/static/chunks/${file}`)).length, 0);
  const budget = budgets.routes?.[route];
  result.routes[route] = { jsBytes, cssBytes, jsChunks: assets.js.length, cssChunks: assets.css.length };

  const evaluation = evaluateBudget({ route, jsBytes, cssBytes, budget });
  if (!evaluation.ok) {
    failed = true;
    for (const failure of evaluation.failures) console.error(`x ${failure}`);
  }
  const status = budget ? (evaluation.ok ? 'ok' : 'FAIL') : 'NO BUDGET';
  console.log(
    `${status.padEnd(9)} ${route.padEnd(20)} JS ${String(jsBytes).padStart(7)} B gzip / ${String(budget?.jsBytes ?? '-').padStart(7)}   CSS ${String(cssBytes).padStart(6)} B gzip / ${String(budget?.cssBytes ?? '-').padStart(6)}`
  );
}

writeFileSync(RESULT, `${JSON.stringify(result, null, 2)}\n`);
console.log(`\nWrote ${RESULT}.`);
process.exit(failed ? 1 : 0);
