import 'dotenv/config';
import { defineConfig as ormConfig } from '@prisma/orm-sqlite/config';
import { definePrismaConfig } from 'prisma/config';

/** DATABASE_URL keeps its historical `file:` URL form; Prisma 8 wants a path. */
function sqlitePath(url: string | undefined): string {
  const value = url ?? './prisma/dev.db';
  return value.startsWith('file:') ? value.slice('file:'.length) : value;
}

export default definePrismaConfig({
  orm: ormConfig({
    contract: './prisma/contract.prisma',
    db: { connection: sqlitePath(process.env['DATABASE_URL']) }
  })
});
