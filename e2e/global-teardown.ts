import { rmSync } from 'node:fs';

export default function globalTeardown() {
  const target = process.env.E2E_DB_PATH ?? 'prisma/e2e.db';
  for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`${target}${suffix}`, { force: true });
  }
}
