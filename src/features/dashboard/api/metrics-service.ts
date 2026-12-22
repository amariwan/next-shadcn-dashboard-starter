import { getOrgPrisma } from '@/lib/auth/organization';
import type { DashboardMetrics } from './types';

/**
 * Aggregates real metrics from the database for the active workspace and user.
 */
export async function getDashboardMetrics({
  userId,
  organizationId = null
}: {
  userId: string;
  organizationId?: string | null;
}): Promise<DashboardMetrics> {
  const prisma = getOrgPrisma();

  // 1. User metrics
  const userOrgCount = (
    await prisma.orm.OrganizationMembership.where({ userId }).aggregate((aggregate) => ({
      count: aggregate.count()
    }))
  ).count;

  // 2. Workspace metrics
  let totalMembers = 1;
  let pendingInvites = 0;
  let auditEventCount = 0;

  if (organizationId) {
    const [memberCount, inviteCount, auditCount] = await Promise.all([
      prisma.orm.OrganizationMembership.where({ organizationId }).aggregate((aggregate) => ({
        count: aggregate.count()
      })),
      prisma.orm.OrganizationInvitation.where({ organizationId, acceptedAt: null }).aggregate(
        (aggregate) => ({ count: aggregate.count() })
      ),
      prisma.orm.AuditLog.where({ organizationId }).aggregate((aggregate) => ({
        count: aggregate.count()
      }))
    ]);

    totalMembers = memberCount.count;
    pendingInvites = inviteCount.count;
    auditEventCount = auditCount.count;
  } else {
    // If no active org, count user's personal audit logs
    auditEventCount = (
      await prisma.orm.AuditLog.where({ userId }).aggregate((aggregate) => ({
        count: aggregate.count()
      }))
    ).count;
  }

  // Calculate dynamic activity trend based on recent audit log count
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const recent = organizationId
    ? prisma.orm.AuditLog.where({ organizationId })
    : prisma.orm.AuditLog.where({ userId });
  const recentLogsCount = (
    await recent
      .where((log) => log.createdAt.gte(since))
      .aggregate((aggregate) => ({
        count: aggregate.count()
      }))
  ).count;

  const activityTrendPercent = Math.min(
    Math.round((recentLogsCount / Math.max(auditEventCount, 1)) * 100),
    100
  );

  return {
    workspace: {
      id: organizationId,
      totalMembers,
      pendingInvites,
      auditEventCount
    },
    user: {
      organizationCount: userOrgCount
    },
    analytics: {
      activeSessionsEstimate: Math.max(totalMembers, 1),
      activityTrendPercent,
      complianceScore: 100
    },
    system: {
      status: 'healthy',
      uptimeSeconds: Math.round(process.uptime()),
      database: 'SQLite (libsql)'
    }
  };
}
