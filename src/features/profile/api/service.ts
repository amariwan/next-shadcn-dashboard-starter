// ============================================================
// Profile Service — Data Access Layer
// ============================================================
import { getOrgPrisma } from '@/lib/auth/organization';

export async function updateUser({
  userId,
  name,
  email,
  locale
}: {
  userId: string;
  name: string;
  email: string;
  locale?: string;
}) {
  const prisma = getOrgPrisma();
  return prisma.orm.User.where({ id: userId })
    .select('id', 'name', 'email', 'role', 'image', 'locale')
    .updateFirst({
      name,
      email,
      ...(locale !== undefined && { locale })
    });
}
