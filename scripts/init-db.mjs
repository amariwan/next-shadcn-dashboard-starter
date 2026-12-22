import { rmSync } from 'node:fs';

/**
 * Build a disposable SQLite database from the emitted Prisma 8 contract plus
 * the development seed. Runtime databases are never committed, so tests,
 * browser suites and local development all start from this deterministic
 * fixture.
 */
export function initializeDatabase(target) {
  const normalized = target.replace(/^\.\//, '');
  const url = `file:./${normalized}`;

  for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`${target}${suffix}`, { force: true });
  }

  const env = { ...process.env, DATABASE_URL: url };
  const run = (cmd, label) => {
    const result = Bun.spawnSync({ cmd, env, stdout: 'pipe', stderr: 'pipe' });
    if (result.exitCode !== 0) {
      throw new Error(
        `${label} failed for ${url}:\n${result.stdout.toString()}\n${result.stderr.toString()}`
      );
    }
  };

  run(['bunx', 'prisma', 'db', 'init', '--no-advance-ref'], 'prisma db init');
  run(['bun', 'prisma/seed.ts'], 'prisma seed');
  return url;
}

if (import.meta.main) {
  const target = process.argv[2] ?? 'prisma/dev.db';
  const url = initializeDatabase(target);
  console.log(`Initialized ${url} from the contract and seed`);
}
