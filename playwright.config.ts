import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
// 127.0.0.1 (not localhost): WebKit resolves localhost to ::1 while `next start`
// listens on IPv4. AUTH_URL/NEXTAUTH_URL are pinned to the same origin, so
// Auth.js cookie hosts always match the browser origin.
const baseURL = `http://127.0.0.1:${PORT}`;

// Browser tests mutate data (sessions, organizations), so they always run
// against a disposable copy of the seeded SQLite database - never the
// developer's database. scripts/prepare-e2e-db.mjs creates the copy and
// e2e/global-teardown.ts removes it.
// A per-run database file keeps concurrent Playwright invocations from
// corrupting or mutating each other's SQLite copy.
const E2E_DATABASE_FILE = process.env.E2E_DATABASE_FILE ?? `prisma/e2e-${process.pid}.db`;
process.env.E2E_DB_PATH = E2E_DATABASE_FILE;
const DATABASE_URL = `file:${path.resolve(E2E_DATABASE_FILE)}`;

export default defineConfig({
  testDir: './e2e',
  snapshotPathTemplate: process.env.VISUAL_UPDATE
    ? 'visual-candidates/{projectName}/{arg}{ext}'
    : 'e2e/__screenshots__/{projectName}/{arg}{ext}',
  fullyParallel: true,
  globalTeardown: './e2e/global-teardown.ts',
  // Visual tests only run when explicitly requested: baselines require
  // maintainer approval, so they must never block the default gate.
  ...(process.env.VISUAL ? {} : { testIgnore: /visual\.spec\.ts/ }),
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  // SQLite is single-writer and the suites share one isolated database file,
  // so parallel browsers cause lock contention and flaky auth sessions.
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } }
  ],
  webServer: {
    // Visual baselines and lab metrics are captured against the production
    // build; only interactive development uses `next dev`.
    // Explicit env prefix: .env pins AUTH_URL/NEXTAUTH_URL to a developer port,
    // which breaks the CSRF cookie on the test origin. The DB override keeps
    // authenticated tests off the developer database.
    // Default to the production build: deterministic, identical to what ships,
    // and the only mode where the full authenticated suite is reliable.
    // E2E_DEV=1 is the fast opt-in for smoke tests during development.
    command: `E2E_DATABASE_FILE='${E2E_DATABASE_FILE}' bun scripts/prepare-e2e-db.mjs && DATABASE_URL='${DATABASE_URL}' AUTH_URL='${baseURL}' NEXTAUTH_URL='${baseURL}' AUTH_TRUST_HOST=true ${
      process.env.E2E_DEV ? `bun run dev -- --port ${PORT}` : `bun run start -- --port ${PORT}`
    }`,
    env: { DATABASE_URL, NEXT_PUBLIC_SENTRY_DISABLED: 'true' },
    url: baseURL,
    // Never reuse a server: a foreign app on the same port would silently be
    // screenshotted or measured instead of this one.
    reuseExistingServer: false,
    timeout: 180_000
  }
});
