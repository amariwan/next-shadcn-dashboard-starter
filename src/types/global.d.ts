import type { SqliteClient } from '@prisma/orm-sqlite/runtime';
import type { Contract } from '../../prisma/contract';

declare global {
  // Reused across HMR reloads in development; see src/lib/prisma.ts.
  var prismaGlobal: SqliteClient<Contract> | undefined;
}
