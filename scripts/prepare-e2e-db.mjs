import { copyFileSync, existsSync, rmSync } from 'node:fs';

// Browser suites must never mutate the developer database. Each server start
// gets a throwaway copy of the seeded database. The target path is passed by
// playwright.config.ts and is unique per process so concurrent runs cannot
// delete each other's database mid-run.
const source = 'prisma/dev.db';
const target = process.argv[2] ?? 'prisma/e2e.db';

if (!existsSync(source)) {
  throw new Error(`Missing ${source}; run "bun run db:seed" first.`);
}

// Stale WAL/SHM sidecars from a previous run corrupt the copy.
for (const suffix of ['', '-wal', '-shm']) {
  rmSync(`${target}${suffix}`, { force: true });
}
copyFileSync(source, target);
console.log(`Prepared isolated browser-test database at ${target}`);
