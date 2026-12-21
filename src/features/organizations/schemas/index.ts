import { ORG_ROLES, type OrgRole } from '@/lib/auth/rbac';
import { z } from 'zod';

export const createOrganizationSchema = z.object({
  name: z.string().min(2, 'Name at least 2 characters').max(60)
});

export const renameOrganizationSchema = z.object({
  name: z.string().min(2, 'Name at least 2 characters').max(60)
});

export const updateMemberRoleSchema = z.object({
  userId: z.string().uuid().or(z.string().cuid()),
  role: z.enum(ORG_ROLES)
});

export const inviteMemberSchema = z.object({
  email: z.string().email('A valid email is required'),
  role: z.enum(ORG_ROLES).default('member')
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type RenameOrganizationInput = z.infer<typeof renameOrganizationSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;

export const orgRoleSchema = z.enum(ORG_ROLES);
export type OrgRoleInput = z.infer<typeof orgRoleSchema>;
export type { OrgRole };
