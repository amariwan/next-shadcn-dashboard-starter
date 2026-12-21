import { z } from 'zod';
import { ORG_PERMISSIONS, ORG_ROLES } from '@/lib/auth/rbac';

const orgRoleSchema = z.enum(ORG_ROLES);
const orgPermissionSchema = z.enum(ORG_PERMISSIONS);

export const organizationSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  image: z.string().nullable(),
  role: orgRoleSchema,
  memberCount: z.number().int().nonnegative(),
  joinedAt: z.string()
});

export type OrganizationSummary = z.infer<typeof organizationSummarySchema>;

export const organizationsResponseSchema = z.object({
  organizations: z.array(organizationSummarySchema)
});

export type OrganizationsResponse = z.infer<typeof organizationsResponseSchema>;

export const organizationDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  image: z.string().nullable(),
  role: orgRoleSchema,
  memberCount: z.number().int().nonnegative()
});

export type OrganizationDetail = z.infer<typeof organizationDetailSchema>;

export const organizationMemberSchema = z.object({
  userId: z.string(),
  name: z.string().nullable(),
  email: z.string(),
  image: z.string().nullable(),
  role: orgRoleSchema,
  joinedAt: z.string()
});

export type OrganizationMember = z.infer<typeof organizationMemberSchema>;

export const organizationInvitationSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: orgRoleSchema,
  expiresAt: z.string(),
  invitedBy: z.object({ name: z.string().nullable(), email: z.string() }),
  createdAt: z.string()
});

export type OrganizationInvitation = z.infer<typeof organizationInvitationSchema>;

export const invitePreviewSchema = z.object({
  invitation: z.object({
    organizationId: z.string(),
    organizationName: z.string(),
    email: z.string(),
    role: orgRoleSchema,
    expiresAt: z.string()
  }),
  emailMatches: z.boolean(),
  alreadyMember: z.boolean()
});

export type InvitePreview = z.infer<typeof invitePreviewSchema>;

export const activeOrgStateSchema = z.object({
  activeOrgId: z.string().nullable(),
  activeOrgRole: orgRoleSchema.nullable(),
  permissions: z.array(orgPermissionSchema).optional(),
  organizations: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      image: z.string().nullable(),
      role: orgRoleSchema
    })
  )
});

export type ActiveOrgState = z.infer<typeof activeOrgStateSchema>;

export const auditLogItemSchema = z.object({
  id: z.string(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  userId: z.string(),
  userName: z.string().nullable(),
  userEmail: z.string().nullable(),
  organizationId: z.string().nullable(),
  organizationName: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.string()
});

export type AuditLogItem = z.infer<typeof auditLogItemSchema>;

export interface AuditLogFilters {
  page?: number;
  limit?: number;
  search?: string;
  action?: string;
  entityType?: string;
  organizationId?: string;
  userId?: string;
  cursor?: string;
}

export const auditLogsResponseSchema = z.object({
  logs: z.array(auditLogItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageCount: z.number().int().nonnegative(),
  hasMore: z.boolean()
});

export type AuditLogsResponse = z.infer<typeof auditLogsResponseSchema>;

export const organizationEnvelopeSchema = z.object({ organization: organizationDetailSchema });
export const membersEnvelopeSchema = z.object({ members: z.array(organizationMemberSchema) });
export const memberEnvelopeSchema = z.object({
  member: z.object({ userId: z.string(), role: z.string() })
});
export const invitationsEnvelopeSchema = z.object({
  invitations: z.array(organizationInvitationSchema)
});
export const invitationEnvelopeSchema = z.object({
  invitation: organizationInvitationSchema,
  inviteUrl: z.string(),
  reused: z.boolean().optional()
});
export const successSchema = z.object({ success: z.boolean() });
export const acceptInvitationSchema = z.object({
  success: z.boolean(),
  organizationId: z.string()
});
export const activeOrgSwitchSchema = z.object({
  success: z.boolean(),
  activeOrgId: z.string()
});
