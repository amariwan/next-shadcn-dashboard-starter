import type { PrismaClient } from '@prisma/client';

declare global {
  // Reused across HMR reloads in development; see src/lib/prisma.ts.
  var prismaGlobal: PrismaClient | undefined;
}
