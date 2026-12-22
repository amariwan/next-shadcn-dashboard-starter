import { NextResponse } from 'next/server';
import type { Session } from 'next-auth';
import { auth } from '@/lib/auth';
import { getOrgPrisma, type OrgRole } from '@/lib/auth/organization';
import { hasOrgPermission, roleAtLeast, type OrgPermission } from '@/lib/auth/rbac';

export function err(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function loadMembership(userId: string, organizationId: string) {
  return getOrgPrisma()
    .orm.OrganizationMembership.where({ userId, organizationId })
    .include('organization')
    .first();
}

export type MembershipWithOrg = NonNullable<Awaited<ReturnType<typeof loadMembership>>>;

/** Returns the session, or an error Response to return directly. */
export async function getSessionOr401(): Promise<Session | NextResponse> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return err('Unauthorized', 401);
    }
    return session;
  } catch {
    return err('Unauthorized', 401);
  }
}

/**
 * Load membership + organization, enforcing a minimum role.
 * Returns the membership, or an error Response to return directly.
 */
export async function getMembershipOr403(
  organizationId: string,
  userId: string,
  minimumRole: OrgRole = 'member'
): Promise<MembershipWithOrg | NextResponse> {
  const membership = await loadMembership(userId, organizationId);

  if (!membership) {
    return err('Organization not found', 404);
  }
  if (!roleAtLeast(membership.role, minimumRole)) {
    return err('Forbidden', 403);
  }
  return membership;
}

/**
 * Load membership + organization, enforcing a granular OrgPermission.
 * Returns the membership, or an error Response (404/403) to return directly.
 */
export async function getMembershipWithPermissionOr403(
  organizationId: string,
  userId: string,
  permission: OrgPermission
): Promise<MembershipWithOrg | NextResponse> {
  const membership = await loadMembership(userId, organizationId);

  if (!membership) {
    return err('Organization not found', 404);
  }
  if (!hasOrgPermission(membership.role, permission)) {
    return err('Forbidden', 403);
  }
  return membership;
}

export async function countOwners(organizationId: string): Promise<number> {
  const prisma = getOrgPrisma();
  const { count } = await prisma.orm.OrganizationMembership.where({
    organizationId,
    role: 'owner'
  }).aggregate((aggregate) => ({ count: aggregate.count() }));
  return count;
}

/** Convert a service-layer Error into a NextResponse (403/404/400). */
export function toServiceErrorResponse(error: unknown): NextResponse {
  if (error instanceof Error) {
    const msg = error.message;
    if (msg === 'Forbidden' || msg.startsWith('Forbidden') || msg.includes('Only owners')) {
      return err(msg, 403);
    }
    if (msg.includes('not found')) return err(msg, 404);
    if (msg.includes('must keep at least one owner')) return err(msg, 400);
    return err(msg, 400);
  }
  return err('Internal error', 500);
}
