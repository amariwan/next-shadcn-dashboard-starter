import { hash } from 'bcryptjs';
import { getPrisma } from '../src/lib/prisma';

async function main() {
  const prisma = getPrisma();
  const password = 'admin123';
  const hashedPassword = await hash(password, 12);

  const admin =
    (await prisma.orm.User.where({ email: 'admin@example.com' }).first()) ??
    (await prisma.orm.User.create({
      email: 'admin@example.com',
      name: 'Admin User',
      password: hashedPassword,
      role: 'admin'
    }));

  const user =
    (await prisma.orm.User.where({ email: 'user@example.com' }).first()) ??
    (await prisma.orm.User.create({
      email: 'user@example.com',
      name: 'Regular User',
      password: hashedPassword,
      role: 'user'
    }));

  console.warn('Seed complete!');
  console.warn(`Admin: ${admin.email} / ${password}`);
  console.warn(`User: ${user.email} / ${password}`);

  await prisma.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
