import { copyFileSync, rmSync } from 'node:fs';

// Unit and integration tests create and delete rows. Run them against a
// disposable copy so a bug in a test can never mutate the developer database.
const TEST_DATABASE = 'prisma/test.db';
rmSync(TEST_DATABASE, { force: true });
copyFileSync('prisma/dev.db', TEST_DATABASE);
process.env.DATABASE_URL = `file:./${TEST_DATABASE}`;
