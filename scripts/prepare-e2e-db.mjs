import { initializeDatabase } from './init-db.mjs';

// Browser suites must never mutate the developer database. Each server start
// gets a throwaway database built from migrations + seed. The target path is
// passed by playwright.config.ts and is unique per process so concurrent runs
// cannot delete each other's database mid-run.
const target = process.argv[2] ?? 'prisma/e2e.db';

initializeDatabase(target);
console.log(`Prepared isolated browser-test database at ${target}`);
