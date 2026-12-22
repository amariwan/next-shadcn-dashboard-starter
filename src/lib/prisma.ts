import path from 'node:path';
import sqlite, {
  type SqliteClient,
  type SqliteTransactionContext
} from '@prisma/orm-sqlite/runtime';
import { contractFromJson } from '@prisma/orm-sqlite/static';
import type { Contract } from '../../prisma/contract';
import contractJson from '../../prisma/contract.json';

/**
 * Resolve the SQLite database path. DATABASE_URL keeps its historical
 * `file:./prisma/dev.db` URL form; Prisma 8 wants a plain filesystem path.
 * The bundled default stays statically scoped so Turbopack can trace it.
 */
export function getDbPath(): string {
  const raw = process.env.DATABASE_URL || 'file:./prisma/dev.db';
  const filePath = raw.startsWith('file:') ? raw.slice('file:'.length) : raw;
  if (!filePath || path.isAbsolute(filePath)) return filePath;
  return path.resolve(process.cwd(), filePath);
}

export const contract = contractFromJson<Contract>(contractJson);

/**
 * Process-wide Prisma client. Reusing `globalThis` avoids leaking connections
 * when modules are reloaded during development (HMR).
 */
export function getPrisma(): SqliteClient<Contract> {
  globalThis.prismaGlobal ??= sqlite({ contract, path: getDbPath() });
  return globalThis.prismaGlobal;
}

let transactionQueue: Promise<unknown> = Promise.resolve();

/**
 * Run a transaction, serialized with every other one in this process.
 * SQLite is single-writer and its driver starts transactions with a deferred
 * `BEGIN`, so two concurrent write transactions fail immediately with
 * `database is locked` on lock upgrade instead of waiting. Queueing them is
 * the correct semantics for a single-writer database.
 */
export function transaction<T>(
  fn: (tx: SqliteTransactionContext<Contract>) => Promise<T>
): Promise<T> {
  const run = transactionQueue.then(() => getPrisma().transaction(fn));
  transactionQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}
