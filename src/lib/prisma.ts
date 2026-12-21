import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';

/**
 * Resolve the database URL. The bundled SQLite path stays statically scoped so
 * Turbopack can trace it at build time.
 */
export function getDbUrl(): string {
  const raw = process.env.DATABASE_URL || 'file:./prisma/dev.db';
  if (raw === 'file:./prisma/dev.db' || raw === 'file:prisma/dev.db') {
    return `file:${path.join(process.cwd(), 'prisma', 'dev.db')}`;
  }
  return raw;
}

/**
 * Process-wide Prisma client. Reusing `globalThis` avoids leaking connections
 * when modules are reloaded during development (HMR).
 */
export function getPrisma(): PrismaClient {
  globalThis.prismaGlobal ??= new PrismaClient({ adapter: new PrismaLibSql({ url: getDbUrl() }) });
  return globalThis.prismaGlobal;
}
