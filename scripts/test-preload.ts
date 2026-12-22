import { initializeDatabase } from './init-db.mjs';

// Unit and integration tests create and delete rows. Run them against a
// disposable database built from migrations + seed so a bug in a test can never
// mutate the developer database and no runtime database is committed.
const TEST_DATABASE = 'prisma/test.db';
initializeDatabase(TEST_DATABASE);
process.env.DATABASE_URL = `file:./${TEST_DATABASE}`;
