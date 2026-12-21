import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

// Measures the real initial payload per route against the production build so
// perf-budgets.json describes actual browser requests, not a manifest subset.
const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
const BASE = `http://127.0.0.1:${PORT}`;
const ROUTES = ['/', '/about', '/auth/sign-in'];

async function waitForServer(timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(BASE, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Server did not become ready at ${BASE}`);
}

const server = spawn('bun', ['run', 'start', '--', '--port', String(PORT)], {
  stdio: 'ignore',
  env: { ...process.env, NEXT_PUBLIC_SENTRY_DISABLED: 'true' }
});

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  const page = await browser.newPage();
  const results = {};

  for (const route of ROUTES) {
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const resources = await page.evaluate(() =>
      performance.getEntriesByType('resource').map((entry) => ({
        name: entry.name,
        encodedBodySize: entry.encodedBodySize,
        transferSize: entry.transferSize
      }))
    );
    const isScript = (name) => /\.m?js(?:\?|$)/.test(name);
    const isStylesheet = (name) => /\.css(?:\?|$)/.test(name);
    const sum = (predicate) =>
      resources.filter((r) => predicate(r.name)).reduce((t, r) => t + r.encodedBodySize, 0);

    results[route] = {
      jsBytes: sum(isScript),
      cssBytes: sum(isStylesheet),
      transferredBytes: resources.reduce((t, r) => t + r.transferSize, 0),
      jsRequests: resources.filter((r) => isScript(r.name)).length,
      cssRequests: resources.filter((r) => isStylesheet(r.name)).length
    };
  }

  console.log(JSON.stringify({ measuredAt: new Date().toISOString(), routes: results }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
