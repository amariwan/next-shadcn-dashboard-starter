// ============================================================
// Organization Service — Data Access Layer
// ============================================================
// Self-hosted Orgs/Teams backed by Route Handlers + Prisma/SQLite.
// Swap these functions to point at an external backend if needed.
// ============================================================

import { apiClient } from '@/lib/api-client';
import {
  acceptInvitationSchema,
  activeOrgStateSchema,
  activeOrgSwitchSchema,
  auditLogsResponseSchema,
  invitationEnvelopeSchema,
  invitationsEnvelopeSchema,
  invitePreviewSchema,
  memberEnvelopeSchema,
  membersEnvelopeSchema,
  organizationEnvelopeSchema,
  organizationsResponseSchema,
  successSchema,
  type ActiveOrgState,
  type AuditLogFilters,
  type AuditLogsResponse,
  type InvitePreview,
  type OrganizationsResponse
} from './types';

export async function getOrganizations(): Promise<OrganizationsResponse> {
  return apiClient('/organizations', organizationsResponseSchema);
}

export async function createOrganization(name: string) {
  return apiClient('/organizations', organizationEnvelopeSchema, {
    method: 'POST',
    body: JSON.stringify({ name })
  });
}

export async function getOrganization(id: string) {
  return apiClient(`/organizations/${id}`, organizationEnvelopeSchema);
}

export async function renameOrganization(id: string, name: string) {
  return apiClient(`/organizations/${id}`, organizationEnvelopeSchema, {
    method: 'PATCH',
    body: JSON.stringify({ name })
  });
}

export async function deleteOrganization(id: string) {
  return apiClient(`/organizations/${id}`, successSchema, {
    method: 'DELETE'
  });
}

export async function getMembers(id: string) {
  return apiClient(`/organizations/${id}/members`, membersEnvelopeSchema);
}

export async function updateMemberRole(id: string, userId: string, role: string) {
  return apiClient(`/organizations/${id}/members`, memberEnvelopeSchema, {
    method: 'PATCH',
    body: JSON.stringify({ userId, role })
  });
}

export async function removeMember(id: string, userId?: string) {
  const suffix = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  return apiClient(`/organizations/${id}/members${suffix}`, successSchema, {
    method: 'DELETE'
  });
}

export async function getInvitations(id: string) {
  return apiClient(`/organizations/${id}/invitations`, invitationsEnvelopeSchema);
}

export async function inviteMember(id: string, email: string, role: string) {
  return apiClient(`/organizations/${id}/invitations`, invitationEnvelopeSchema, {
    method: 'POST',
    body: JSON.stringify({ email, role })
  });
}

export async function revokeInvitation(id: string, invitationId: string) {
  return apiClient(
    `/organizations/${id}/invitations?invitationId=${encodeURIComponent(invitationId)}`,
    successSchema,
    { method: 'DELETE' }
  );
}

export async function previewInvitation(token: string): Promise<InvitePreview> {
  return apiClient(`/organizations/invitations/${token}`, invitePreviewSchema);
}

export async function acceptInvitation(token: string) {
  return apiClient(`/organizations/invitations/${token}`, acceptInvitationSchema, {
    method: 'POST'
  });
}

export async function getActiveOrg(): Promise<ActiveOrgState> {
  return apiClient('/organizations/active', activeOrgStateSchema);
}

export async function switchActiveOrg(orgId: string) {
  return apiClient('/organizations/active', activeOrgSwitchSchema, {
    method: 'POST',
    body: JSON.stringify({ orgId })
  });
}

export async function getAuditLogs(filters: AuditLogFilters = {}): Promise<AuditLogsResponse> {
  const params = new URLSearchParams();
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));
  if (filters.search) params.set('search', filters.search);
  if (filters.action) params.set('action', filters.action);
  if (filters.entityType) params.set('entityType', filters.entityType);
  if (filters.organizationId) params.set('organizationId', filters.organizationId);
  if (filters.userId) params.set('userId', filters.userId);
  if (filters.cursor) params.set('cursor', filters.cursor);

  const query = params.toString();
  return apiClient(`/audit-logs${query ? `?${query}` : ''}`, auditLogsResponseSchema);
}
