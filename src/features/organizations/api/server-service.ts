// ============================================================
// Organization Server Service — Data Access Layer (Server only)
// ============================================================
// Used by Route Handlers. This is the ONLY place Prisma is called
// directly for organizations. Swap this file to connect to an
// external backend if needed.
// ============================================================

import { randomBytes } from 'crypto';
import { getOrgPrisma, type OrgRole } from '@/lib/auth/organization';
import { transaction } from '@/lib/prisma';
import {
  hasOrgPermission,
  canAssignRole,
  canRemoveMember,
  canInviteRole,
  isOrgRole
} from '@/lib/auth/rbac';
import { logAuditAction, logSecurityEvent } from './audit-service';

/** List all organizations a user belongs to. */
export async function listOrganizations(userId: string) {
  const prisma = getOrgPrisma();
  const memberships = await prisma.orm.OrganizationMembership.where({ userId })
    .include('organization', (organization) =>
      organization.include('memberships', (memberships) => memberships.count())
    )
    .orderBy((membership) => membership.createdAt.asc())
    .all();

  return memberships.flatMap((m) => {
    const organization = m.organization;
    if (!organization) return [];
    return [
      {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        image: organization.image,
        role: isOrgRole(m.role) ? m.role : 'member',
        memberCount: organization.memberships,
        joinedAt: m.createdAt.toISOString()
      }
    ];
  });
}

/** Create an organization and make the user owner (atomic with audit log). */
export async function createOrganization({ userId, name }: { userId: string; name: string }) {
  return transaction(async (tx) => {
    const org = await tx.orm.Organization.create({
      name,
      slug: slugify(name),
      createdById: userId
    });

    await tx.orm.OrganizationMembership.create({
      userId,
      organizationId: org.id,
      role: 'owner'
    });

    await logAuditAction(
      {
        userId,
        action: 'org:create',
        entityType: 'organization',
        entityId: org.id,
        organizationId: org.id,
        metadata: { name: org.name, slug: org.slug }
      },
      tx
    );

    return org;
  });
}

/** Get a single organization with membership count. */
export async function getOrganizationById(id: string) {
  const prisma = getOrgPrisma();
  return prisma.orm.Organization.where({ id })
    .include('memberships', (memberships) => memberships.count())
    .first();
}

/** Rename an organization (atomic with audit log). */
export async function renameOrganizationById({
  id,
  name,
  actorId
}: {
  id: string;
  name: string;
  actorId: string;
}) {
  const prisma = getOrgPrisma();

  // Authorize before entering transaction to avoid SQLite lock contention
  const membership = await prisma.orm.OrganizationMembership.where({
    userId: actorId,
    organizationId: id
  })
    .include('organization')
    .first();

  if (!membership || !hasOrgPermission(membership.role, 'organization.update')) {
    await logSecurityEvent({
      userId: actorId,
      action: 'security:unauthorized_attempt',
      entityId: id,
      organizationId: id,
      reason: 'Attempted to rename organization without organization.update permission'
    }).catch(() => null);
    throw new Error('Forbidden');
  }

  return transaction(async (tx) => {
    const previousName = membership.organization.name;
    const updated = await tx.orm.Organization.where({ id }).updateFirst({ name });
    if (!updated) throw new Error('Organization not found');

    await logAuditAction(
      {
        userId: actorId,
        action: 'org:rename',
        entityType: 'organization',
        entityId: id,
        organizationId: id,
        metadata: { previousName, newName: name }
      },
      tx
    );

    return updated;
  });
}

/** Delete an organization (owner only, atomic with audit log). */
export async function deleteOrganizationById({ id, actorId }: { id: string; actorId: string }) {
  const prisma = getOrgPrisma();

  const membership = await prisma.orm.OrganizationMembership.where({
    userId: actorId,
    organizationId: id
  })
    .include('organization')
    .first();

  if (!membership || !hasOrgPermission(membership.role, 'organization.delete')) {
    await logSecurityEvent({
      userId: actorId,
      action: 'security:unauthorized_attempt',
      entityId: id,
      organizationId: id,
      reason: 'Attempted to delete organization without organization.delete permission'
    }).catch(() => null);
    throw new Error('Forbidden');
  }

  return transaction(async (tx) => {
    await logAuditAction(
      {
        userId: actorId,
        action: 'org:delete',
        entityType: 'organization',
        entityId: id,
        organizationId: id,
        metadata: { name: membership.organization.name }
      },
      tx
    );

    const deleted = await tx.orm.Organization.where({ id }).deleteFirst();
    if (!deleted) throw new Error('Organization not found');
    return deleted;
  });
}

/** List members of an organization. */
export async function listMembers(organizationId: string) {
  const prisma = getOrgPrisma();
  return prisma.orm.OrganizationMembership.where({ organizationId })
    .include('user', (user) => user.select('id', 'name', 'email', 'image'))
    .orderBy((membership) => membership.createdAt.asc())
    .all();
}

export type MembershipWithUser = Awaited<ReturnType<typeof listMembers>>[number];

/** Update a member's role (atomic transaction with privilege escalation & last owner protection). */
export async function updateMemberRoleById({
  organizationId,
  targetUserId,
  role,
  actorId
}: {
  organizationId: string;
  targetUserId: string;
  role: OrgRole;
  actorId: string;
}) {
  const prisma = getOrgPrisma();

  const actor = await prisma.orm.OrganizationMembership.where({
    userId: actorId,
    organizationId
  }).first();

  if (!actor || !hasOrgPermission(actor.role, 'roles.manage')) {
    await logSecurityEvent({
      userId: actorId,
      action: 'security:unauthorized_attempt',
      entityId: targetUserId,
      organizationId,
      reason: 'Attempted to update member role without roles.manage permission'
    }).catch(() => null);
    throw new Error('Forbidden');
  }

  const target = await prisma.orm.OrganizationMembership.where({
    userId: targetUserId,
    organizationId
  }).first();
  if (!target) throw new Error('Member not found');

  // Privilege escalation check
  if (!canAssignRole(actor.role, target.role, role)) {
    await logSecurityEvent({
      userId: actorId,
      action: 'security:privilege_escalation',
      entityId: targetUserId,
      organizationId,
      reason: `Invalid role assignment from ${target.role} to ${role} by ${actor.role}`
    }).catch(() => null);
    throw new Error('Forbidden: Cannot perform this role change');
  }

  return transaction(async (tx) => {
    // Last owner protection re-checked inside transaction
    if (target.role === 'owner' && role !== 'owner') {
      const { count: owners } = await tx.orm.OrganizationMembership.where({
        organizationId,
        role: 'owner'
      }).aggregate((aggregate) => ({ count: aggregate.count() }));
      if (owners <= 1) {
        throw new Error('Organization must keep at least one owner');
      }
    }

    const previousRole = target.role;
    const updated = await tx.orm.OrganizationMembership.where({
      id: target.id
    }).updateFirst({ role });
    if (!updated) throw new Error('Member not found');

    await logAuditAction(
      {
        userId: actorId,
        action: 'member:role_change',
        entityType: 'membership',
        entityId: updated.id,
        organizationId,
        metadata: { targetUserId, previousRole, newRole: role }
      },
      tx
    );

    return updated;
  });
}

/** Remove a member from an organization (atomic transaction with last owner protection). */
export async function removeMemberById({
  organizationId,
  targetUserId,
  actorId
}: {
  organizationId: string;
  targetUserId: string;
  actorId: string;
}) {
  const prisma = getOrgPrisma();
  const isSelf = targetUserId === actorId;

  const actor = await prisma.orm.OrganizationMembership.where({
    userId: actorId,
    organizationId
  }).first();
  if (!actor) {
    throw new Error('Forbidden');
  }

  if (!isSelf && !hasOrgPermission(actor.role, 'members.manage')) {
    await logSecurityEvent({
      userId: actorId,
      action: 'security:unauthorized_attempt',
      entityId: targetUserId,
      organizationId,
      reason: 'Attempted to remove member without members.manage permission'
    }).catch(() => null);
    throw new Error('Forbidden');
  }

  const target = await prisma.orm.OrganizationMembership.where({
    userId: targetUserId,
    organizationId
  }).first();
  if (!target) throw new Error('Member not found');

  if (!canRemoveMember(actor.role, target.role, isSelf)) {
    await logSecurityEvent({
      userId: actorId,
      action: 'security:privilege_escalation',
      entityId: targetUserId,
      organizationId,
      reason: `Actor with role ${actor.role} attempted to remove owner ${targetUserId}`
    }).catch(() => null);
    throw new Error('Forbidden: Cannot remove an owner');
  }

  return transaction(async (tx) => {
    // Last owner protection re-checked inside transaction
    if (target.role === 'owner') {
      const { count: owners } = await tx.orm.OrganizationMembership.where({
        organizationId,
        role: 'owner'
      }).aggregate((aggregate) => ({ count: aggregate.count() }));
      if (owners <= 1) {
        throw new Error('Organization must keep at least one owner');
      }
    }

    await logAuditAction(
      {
        userId: actorId,
        action: 'member:remove',
        entityType: 'membership',
        entityId: target.id,
        organizationId,
        metadata: { targetUserId, role: target.role }
      },
      tx
    );

    await tx.orm.OrganizationMembership.where({ id: target.id }).deleteFirst();
    return target;
  });
}

/** List pending invitations. */
export async function listInvitations(organizationId: string, actorId?: string) {
  const prisma = getOrgPrisma();
  if (actorId) {
    const actor = await prisma.orm.OrganizationMembership.where({
      userId: actorId,
      organizationId
    }).first();
    if (!actor || !hasOrgPermission(actor.role, 'invitations.read')) {
      await logSecurityEvent({
        userId: actorId,
        action: 'security:unauthorized_attempt',
        entityId: organizationId,
        organizationId,
        reason: 'Attempted to list invitations without invitations.read permission'
      }).catch(() => null);
      throw new Error('Forbidden');
    }
  }
  return prisma.orm.OrganizationInvitation.where({ organizationId, acceptedAt: null })
    .include('invitedBy', (invitedBy) => invitedBy.select('id', 'name', 'email'))
    .orderBy((invitation) => invitation.createdAt.desc())
    .all();
}

export type InvitationWithInviter = Awaited<ReturnType<typeof listInvitations>>[number];

/** Create an invitation (atomic with audit log and privilege escalation check). */
export async function createInvitation({
  organizationId,
  email,
  role,
  invitedById
}: {
  organizationId: string;
  email: string;
  role: OrgRole;
  invitedById: string;
}) {
  const prisma = getOrgPrisma();

  const actor = await prisma.orm.OrganizationMembership.where({
    userId: invitedById,
    organizationId
  }).first();
  if (!actor || !hasOrgPermission(actor.role, 'invitations.manage')) {
    await logSecurityEvent({
      userId: invitedById,
      action: 'security:unauthorized_attempt',
      entityId: email,
      organizationId,
      reason: 'Attempted to create invitation without invitations.manage permission'
    }).catch(() => null);
    throw new Error('Forbidden');
  }
  if (!canInviteRole(actor.role, role)) {
    await logSecurityEvent({
      userId: invitedById,
      action: 'security:privilege_escalation',
      entityId: email,
      organizationId,
      reason: `Actor with role ${actor.role} attempted to invite with role ${role}`
    }).catch(() => null);
    throw new Error('Forbidden: Only owners can invite another owner');
  }

  return transaction(async (tx) => {
    const token = randomBytes(32).toString('hex');
    const invite = await tx.orm.OrganizationInvitation.create({
      email: email.toLowerCase(),
      role,
      token: token,
      organizationId,
      invitedById,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    });

    await logAuditAction(
      {
        userId: invitedById,
        action: 'invite:create',
        entityType: 'invitation',
        entityId: invite.id,
        organizationId,
        metadata: { email: invite.email, role: invite.role }
      },
      tx
    );

    return invite;
  });
}

/** Revoke an invitation (atomic with audit log). */
export async function revokeInvitationById({
  organizationId,
  invitationId,
  actorId
}: {
  organizationId: string;
  invitationId: string;
  actorId: string;
}) {
  const prisma = getOrgPrisma();

  const actor = await prisma.orm.OrganizationMembership.where({
    userId: actorId,
    organizationId
  }).first();
  if (!actor || !hasOrgPermission(actor.role, 'invitations.manage')) {
    await logSecurityEvent({
      userId: actorId,
      action: 'security:unauthorized_attempt',
      entityId: invitationId,
      organizationId,
      reason: 'Attempted to revoke invitation without invitations.manage permission'
    }).catch(() => null);
    throw new Error('Forbidden');
  }

  const invitation = await prisma.orm.OrganizationInvitation.where({
    id: invitationId,
    organizationId
  }).first();
  if (!invitation) throw new Error('Invitation not found');

  return transaction(async (tx) => {
    await logAuditAction(
      {
        userId: actorId,
        action: 'invite:revoke',
        entityType: 'invitation',
        entityId: invitation.id,
        organizationId,
        metadata: { email: invitation.email, role: invitation.role }
      },
      tx
    );

    return tx.orm.OrganizationInvitation.where({ id: invitation.id }).deleteFirst();
  });
}

/** Accept an invitation (join organization). */
export async function acceptInvitationByToken({
  token,
  userId
}: {
  token: string;
  userId: string;
}) {
  return transaction(async (tx) => {
    const invitation = await tx.orm.OrganizationInvitation.where({ token })
      .include('organization')
      .first();
    if (!invitation || invitation.acceptedAt || invitation.expiresAt.getTime() < Date.now()) {
      throw new Error('Invitation is invalid or expired');
    }

    const user = await tx.orm.User.first({ id: userId });
    if (!user) throw new Error('User not found');

    if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new Error('Invitation was sent to a different email address');
    }

    const existing = await tx.orm.OrganizationMembership.where({
      userId,
      organizationId: invitation.organizationId
    }).first();
    if (existing) {
      await tx.orm.OrganizationInvitation.where({ id: invitation.id }).updateFirst({
        acceptedAt: new Date()
      });
      return invitation.organizationId;
    }

    await tx.orm.OrganizationMembership.create({
      userId,
      organizationId: invitation.organizationId,
      role: invitation.role
    });

    await tx.orm.OrganizationInvitation.where({ id: invitation.id }).updateFirst({
      acceptedAt: new Date()
    });

    await logAuditAction(
      {
        userId,
        action: 'invite:accept',
        entityType: 'invitation',
        entityId: invitation.id,
        organizationId: invitation.organizationId,
        metadata: { role: invitation.role }
      },
      tx
    );

    return invitation.organizationId;
  });
}

function slugify(text: string): string {
  const base =
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'workspace';
  const suffix = randomBytes(4).toString('hex');
  return `${base}-${suffix}`;
}
