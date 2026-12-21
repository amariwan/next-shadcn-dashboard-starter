import { rmSync } from 'node:fs';

export default function globalTeardown() {
  for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`prisma/e2e.db${suffix}`, { force: true });
  }
}
