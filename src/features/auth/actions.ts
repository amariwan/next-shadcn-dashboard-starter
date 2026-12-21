'use server';

import { hash } from 'bcryptjs';
import { randomBytes } from 'crypto';
import { getPrisma } from '@/lib/prisma';
import { getAppUrl } from '@/lib/app-url';

export async function signUp(email: string, password: string, name: string) {
  const prisma = getPrisma();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { error: 'Email already in use' };
  }

  const hashed = await hash(password, 12);
  const user = await prisma.user.create({
    data: { email, password: hashed, name }
  });

  // Every account starts inside a personal workspace (optional Orgs feature).
  // Failures here must not break sign-up — the workspaces page offers creation.
  try {
    const guard = await import('@/lib/auth/guard');
    if (typeof guard.createPersonalOrganization === 'function') {
      await guard.createPersonalOrganization(user.id, name);
    }
  } catch {
    // ignore — user can create a workspace later
  }

  // Send email verification (dev: logs link to console).
  try {
    await requestEmailVerification({ userId: user.id, email: user.email });
  } catch {
    // ignore — user can verify later
  }

  return { success: true, userId: user.id };
}

export async function requestEmailVerification({ email }: { userId: string; email: string }) {
  const prisma = getPrisma();
  // Delete any existing verification tokens for this email
  await prisma.verificationToken.deleteMany({
    where: { identifier: `verify-${email}`, token: { contains: 'verify-' } }
  });

  const token = `verify-${randomBytes(32).toString('hex')}`;
  await prisma.verificationToken.create({
    data: {
      identifier: `verify-${email}`,
      token,
      expires: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
    }
  });

  const verifyUrl = `${getAppUrl()}/auth/verify-email/${token}`;
  console.warn(`[Email Verification] ${email}: ${verifyUrl}`);

  return { success: true, verifyUrl };
}
