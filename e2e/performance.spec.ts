import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

interface PerfSnapshot {
  lcpMs: number;
  cls: number;
  longTasksMs: number[];
}

interface RouteResult {
  jsBodyBytes: number;
  cssBodyBytes: number;
  transferredBytes: number;
  lcpMs: number;
  cls: number;
  tbtMs: number;
  longTaskCount: number;
  maxLongTaskMs: number;
  runtimeErrors: string[];
}

interface Budget {
  jsBytes: number;
  cssBytes: number;
  lcpMs: number;
  cls: number;
  tbtMs: number;
}

declare global {
  interface Window {
    perfSnapshot?: PerfSnapshot;
  }
}

const PUBLIC_ROUTES = ['/', '/about', '/auth/sign-in'] as const;
const AUTHENTICATED_ROUTES = ['/dashboard', '/dashboard/forms', '/dashboard/users'] as const;
const TOGGLE_SHORTCUT = process.platform === 'darwin' ? 'Meta+k' : 'Control+k';

const isScript = (name: string) => /\.m?js(?:\?|$)/.test(name);
const isStylesheet = (name: string) => /\.css(?:\?|$)/.test(name);

const budgets = JSON.parse(readFileSync('perf-budgets.json', 'utf8')) as {
  routes: Record<string, Budget>;
  interactions?: { commandPaletteMs: number };
};
const staticBudget = existsSync('.next/bundle-budget.json')
  ? (JSON.parse(readFileSync('.next/bundle-budget.json', 'utf8')) as {
      routes: Record<string, { jsBytes: number; cssBytes: number }>;
    })
  : { routes: {} };

function tbtOf(longTasksMs: number[]): number {
  return longTasksMs.reduce((total, duration) => total + Math.max(0, duration - 50), 0);
}

async function observe(page: Page) {
  await page.addInitScript(() => {
    window.perfSnapshot = { lcpMs: 0, cls: 0, longTasksMs: [] };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.perfSnapshot!.lcpMs = entry.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!(entry as PerformanceEntry & { hadRecentInput?: boolean }).hadRecentInput) {
          window.perfSnapshot!.cls += (entry as PerformanceEntry & { value?: number }).value ?? 0;
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.perfSnapshot!.longTasksMs.push(entry.duration);
    }).observe({ type: 'longtask', buffered: true });
  });
}

async function measure(page: Page, route: string): Promise<RouteResult> {
  const runtimeErrors: string[] = [];
  const onPageError = (error: Error) => runtimeErrors.push(error.message);
  const onConsole = (message: { type: () => string; text: () => string }) => {
    // Resource load failures (e.g. a rate-limited third-party API) are network
    // noise, not runtime or hydration errors.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      runtimeErrors.push(message.text());
    }
  };
  page.on('pageerror', onPageError);
  page.on('console', onConsole);

  try {
    await page.goto(route, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const snapshot = await page.evaluate(
      () => window.perfSnapshot ?? { lcpMs: 0, cls: 0, longTasksMs: [] }
    );
    const resources = await page.evaluate(() =>
      performance.getEntriesByType('resource').map((entry) => {
        const resource = entry as PerformanceResourceTiming;
        return {
          name: resource.name,
          transferSize: resource.transferSize,
          encodedBodySize: resource.encodedBodySize
        };
      })
    );

    const sum = (
      predicate: (resource: (typeof resources)[number]) => boolean,
      key: 'transferSize' | 'encodedBodySize'
    ) => resources.filter(predicate).reduce((total, resource) => total + resource[key], 0);

    return {
      jsBodyBytes: sum((r) => isScript(r.name), 'encodedBodySize'),
      cssBodyBytes: sum((r) => isStylesheet(r.name), 'encodedBodySize'),
      transferredBytes: resources.reduce((total, resource) => total + resource.transferSize, 0),
      lcpMs: Math.round(snapshot.lcpMs),
      cls: Number(snapshot.cls.toFixed(4)),
      tbtMs: Math.round(tbtOf(snapshot.longTasksMs)),
      longTaskCount: snapshot.longTasksMs.length,
      maxLongTaskMs: Math.round(Math.max(0, ...snapshot.longTasksMs)),
      runtimeErrors
    };
  } finally {
    page.off('pageerror', onPageError);
    page.off('console', onConsole);
  }
}

function assertWithinBudget(route: string, result: RouteResult) {
  const budget = budgets.routes[route];
  if (!budget) throw new Error(`${route} has no entry in perf-budgets.json`);
  expect(result.runtimeErrors, `${route} runtime errors`).toEqual([]);
  expect(result.jsBodyBytes, `${route} JS over budget`).toBeLessThanOrEqual(budget.jsBytes);
  expect(result.cssBodyBytes, `${route} CSS over budget`).toBeLessThanOrEqual(budget.cssBytes);
  expect(result.lcpMs, `${route} LCP over budget`).toBeLessThanOrEqual(budget.lcpMs);
  expect(result.cls, `${route} CLS over budget`).toBeLessThanOrEqual(budget.cls);
  expect(result.tbtMs, `${route} TBT over budget`).toBeLessThanOrEqual(budget.tbtMs);

  const estimate = staticBudget.routes[route];
  if (estimate) {
    // The manifest-based estimate covers page-level client references only:
    // it is a floor for the real request set, never an upper bound. The
    // browser measurement above is authoritative for the budget.
    expect(result.jsBodyBytes, `${route} JS is below the static estimate`).toBeGreaterThanOrEqual(
      estimate.jsBytes * 0.8
    );
  }
}

async function signIn(page: Page) {
  await page.goto('/auth/sign-in');
  await page.getByLabel('Email').fill(process.env.E2E_EMAIL ?? 'admin@example.com');
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD ?? 'admin123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL('**/dashboard/**');
}

test.describe('production performance', () => {
  test.skip(!process.env.PERF, 'Run with "bun run perf" against the production build.');
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Lab metrics are recorded on Chromium only.'
  );
  test.describe.configure({ mode: 'serial' });

  test('records lab metrics and validates bundle budgets against real network requests', async ({
    page
  }) => {
    const routes: Record<string, RouteResult> = {};
    let commandPaletteMs: number | null = null;
    await observe(page);

    for (const route of PUBLIC_ROUTES) {
      routes[route] = await measure(page, route);
      assertWithinBudget(route, routes[route]);
    }

    if (process.env.E2E_AUTH === '1') {
      await signIn(page);
      for (const route of AUTHENTICATED_ROUTES) {
        routes[route] = await measure(page, route);
        assertWithinBudget(route, routes[route]);
      }

      await page.goto('/dashboard/overview', { waitUntil: 'networkidle' });
      const startedAt = Date.now();
      await page.keyboard.press(TOGGLE_SHORTCUT);
      await expect(page.locator('input[placeholder]').first()).toBeVisible();
      commandPaletteMs = Date.now() - startedAt;
      const limit = budgets.interactions?.commandPaletteMs;
      if (limit !== undefined) {
        expect(commandPaletteMs, 'command palette interaction latency').toBeLessThanOrEqual(limit);
      }
    }

    mkdirSync('test-results', { recursive: true });
    writeFileSync(
      'test-results/performance-results.json',
      `${JSON.stringify({ measuredAt: new Date().toISOString(), routes, commandPaletteMs }, null, 2)}\n`
    );
  });
});
