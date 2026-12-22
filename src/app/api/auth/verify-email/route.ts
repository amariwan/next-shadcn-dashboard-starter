import { NextRequest, NextResponse } from 'next/server';
import { getOrgPrisma } from '@/lib/auth/organization';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const token = searchParams.get('token');

  if (!token) {
    return NextResponse.json({ error: 'Missing token' }, { status: 400 });
  }

  const prisma = getOrgPrisma();
  const verificationToken = await prisma.orm.VerificationToken.where({ token }).first();

  if (
    !verificationToken ||
    !verificationToken.identifier.startsWith('verify-') ||
    verificationToken.expires.getTime() < Date.now()
  ) {
    return NextResponse.json({ error: 'Verification link is invalid or expired' }, { status: 404 });
  }

  const email = verificationToken.identifier.replace('verify-', '');
  const user = await prisma.orm.User.where({ email }).first();
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  if (user.emailVerified) {
    return NextResponse.json({ success: true, alreadyVerified: true });
  }

  await prisma.transaction(async (tx) => {
    await tx.orm.User.where({ id: user.id }).updateFirst({ emailVerified: new Date() });
    await tx.orm.VerificationToken.where({ token }).deleteFirst();
  });

  return NextResponse.json({ success: true });
}
