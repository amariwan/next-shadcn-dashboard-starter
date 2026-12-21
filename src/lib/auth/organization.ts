import { cookies } from 'next/headers';
import type { PrismaClient } from '@prisma/client';
import { getPrisma } from '@/lib/prisma';
import { isOrgRole, roleAtLeast, type OrgRole } from './rbac';

export type { OrgRole } from './rbac';

export const ACTIVE_ORG_COOKIE = 'active-org-id';

export interface SessionOrganization {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  role: OrgRole;
}

export function getOrgPrisma(): PrismaClient {
  return getPrisma();
}

async function readActiveOrgCookie(): Promise<string | null> {
  try {
    const store = await cookies();
    return store.get(ACTIVE_ORG_COOKIE)?.value ?? null;
  } catch {
    // Not in a request scope where cookies() is available.
    // Callers fall back to the first membership.
    return null;
  }
}

/**
 * Load all organizations the user belongs to, plus resolve the active one.
 * The active org is sticky via the `active-org-id` cookie and always
 * validated against current memberships.
 */
export async function getSessionOrganizations(userId: string): Promise<{
  organizations: SessionOrganization[];
  activeOrgId: string | null;
  activeOrgRole: OrgRole | null;
}> {
  const prisma = getOrgPrisma();
  const memberships = await prisma.organizationMembership.findMany({
    where: { userId },
    include: { organization: true },
    orderBy: { createdAt: 'asc' }
  });

  const organizations: SessionOrganization[] = memberships.map((m) => ({
    id: m.organization.id,
    name: m.organization.name,
    slug: m.organization.slug,
    image: m.organization.image,
    role: isOrgRole(m.role) ? m.role : 'member'
  }));

  if (organizations.length === 0) {
    return { organizations, activeOrgId: null, activeOrgRole: null };
  }

  const cookieOrgId = await readActiveOrgCookie();
  const [firstOrg] = organizations;
  if (!firstOrg) {
    return { organizations, activeOrgId: null, activeOrgRole: null };
  }
  const active = organizations.find((o) => o.id === cookieOrgId) ?? firstOrg;
  if (!active) {
    return { organizations, activeOrgId: null, activeOrgRole: null };
  }

  return {
    organizations,
    activeOrgId: active.id,
    activeOrgRole: active.role
  };
}

export function slugify(name: string): string {
  const base =
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'workspace';
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base}-${suffix}`;
}

export function canManageMembers(role: OrgRole | null | undefined): boolean {
  return roleAtLeast(role, 'admin');
}

export function isOwner(role: OrgRole | null | undefined): boolean {
  return roleAtLeast(role, 'owner');
}
