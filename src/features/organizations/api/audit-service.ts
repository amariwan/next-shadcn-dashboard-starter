// ============================================================
// Audit Log Service — Data Access Layer (Server only)
// ============================================================
import { getOrgPrisma } from '@/lib/auth/organization';
import { or } from '@prisma/orm-sqlite/orm-client';
import type { SqliteTransactionContext } from '@prisma/orm-sqlite/runtime';
import type { Contract } from '../../../../prisma/contract';

export interface AuditLogWithRelations {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  userId: string;
  organizationId: string | null;
  metadata: string | null;
  createdAt: Date;
  user?: { id: string; name: string | null; email: string } | null;
  organization?: { id: string; name: string; slug: string } | null;
}

const SENSITIVE_KEY_PATTERN =
  /password|token|secret|auth|key|credential|cookie|hash|bearer|authorization/i;

const MAX_STRING_LENGTH = 1000;
const MAX_ARRAY_ITEMS = 50;
const MAX_OBJECT_KEYS = 50;
const MAX_SERIALIZED_BYTES = 16 * 1024; // 16 KB

/**
 * Sanitizes metadata for audit logging:
 * - Redacts sensitive keys (passwords, tokens, secrets, cookies, etc.)
 * - Recursively processes nested objects AND arrays
 * - Truncates excessively long strings
 * - Limits nesting depth and total serialized size to prevent DoS
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeAuditMetadata(
  data?: Record<string, unknown> | null,
  depth = 0
): Record<string, unknown> | null {
  if (!data || typeof data !== 'object') return null;
  if (depth > 6) return { depthLimit: '[MAX_DEPTH_REACHED]' };

  const sanitizeValue = (val: unknown, currentDepth: number): unknown => {
    if (val === null || val === undefined) return val;
    if (typeof val === 'string') {
      if (val.length > MAX_STRING_LENGTH) {
        return `${val.slice(0, MAX_STRING_LENGTH)}...[TRUNCATED]`;
      }
      return val;
    }
    if (typeof val === 'number' || typeof val === 'boolean') {
      return val;
    }
    if (Array.isArray(val)) {
      if (currentDepth > 6) return ['[MAX_DEPTH_REACHED]'];
      const sliced = val.slice(0, MAX_ARRAY_ITEMS);
      const sanitizedArray = sliced.map((item) => {
        if (isPlainObject(item)) {
          return sanitizeAuditMetadata(item, currentDepth + 1);
        }
        return sanitizeValue(item, currentDepth + 1);
      });
      if (val.length > MAX_ARRAY_ITEMS) {
        sanitizedArray.push(`...[${val.length - MAX_ARRAY_ITEMS} items truncated]`);
      }
      return sanitizedArray;
    }
    if (isPlainObject(val)) {
      return sanitizeAuditMetadata(val, currentDepth + 1);
    }
    if (
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'boolean' ||
      typeof val === 'bigint'
    ) {
      return String(val);
    }
    return JSON.stringify(val);
  };

  const sanitized: Record<string, unknown> = {};
  let keyCount = 0;

  for (const [key, val] of Object.entries(data)) {
    if (keyCount++ >= MAX_OBJECT_KEYS) {
      sanitized.keysTruncated = true;
      break;
    }

    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = sanitizeValue(val, depth);
    }
  }

  // Size limit check on top level
  if (depth === 0) {
    try {
      const serialized = JSON.stringify(sanitized);
      if (serialized.length > MAX_SERIALIZED_BYTES) {
        return {
          warning: 'Metadata exceeded 16KB size limit and was truncated',
          summary: Object.keys(sanitized).slice(0, 10)
        };
      }
    } catch {
      return { error: 'Unserializable metadata' };
    }
  }

  return sanitized;
}

/**
 * Log an audit action atomically.
 * Supports passing a Prisma TransactionClient (`tx`) to guarantee
 * transactional consistency between mutations and their audit trail.
 */
export async function logAuditAction(
  {
    userId,
    action,
    entityType,
    entityId,
    organizationId,
    metadata
  }: {
    userId: string;
    action: string;
    entityType: string;
    entityId: string;
    organizationId?: string | null;
    metadata?: Record<string, unknown>;
  },
  tx?: SqliteTransactionContext<Contract>
) {
  const orm = tx ? tx.orm : getOrgPrisma().orm;
  const sanitized = sanitizeAuditMetadata(metadata);

  return orm.AuditLog.include('user', (user) => user.select('id', 'name', 'email'))
    .include('organization', (organization) => organization.select('id', 'name', 'slug'))
    .create({
      action,
      entityType,
      entityId,
      userId,
      organizationId: organizationId ?? null,
      metadata: sanitized ? JSON.stringify(sanitized) : null
    });
}

/**
 * Log a security event (e.g. unauthorized attempt, privilege escalation, last owner violation).
 * Always executed in its own transaction so that security records persist even if the main action is rejected.
 */
export async function logSecurityEvent({
  userId,
  action,
  entityType = 'security',
  entityId,
  organizationId,
  reason,
  metadata
}: {
  userId: string;
  action: string;
  entityType?: string;
  entityId: string;
  organizationId?: string | null;
  reason: string;
  metadata?: Record<string, unknown>;
}) {
  const prisma = getOrgPrisma();
  const sanitized = sanitizeAuditMetadata({
    reason,
    ...metadata
  });

  return prisma.orm.AuditLog.create({
    action,
    entityType,
    entityId,
    userId,
    organizationId: organizationId ?? null,
    metadata: sanitized ? JSON.stringify(sanitized) : null
  });
}

export interface ListAuditLogsParams {
  organizationId?: string | null | undefined;
  userId?: string | undefined;
  action?: string | undefined;
  entityType?: string | undefined;
  search?: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
}

function withAuditFilters(
  rows: ReturnType<typeof getOrgPrisma>['orm']['AuditLog'],
  filters: ListAuditLogsParams
) {
  const search = filters.search?.trim();

  return rows
    .with(
      (query) =>
        filters.organizationId !== undefined &&
        query.where({ organizationId: filters.organizationId })
    )
    .with((query) => filters.userId !== undefined && query.where({ userId: filters.userId }))
    .with((query) => filters.action !== undefined && query.where({ action: filters.action }))
    .with(
      (query) => filters.entityType !== undefined && query.where({ entityType: filters.entityType })
    )
    .with(
      (query) =>
        search !== undefined &&
        search !== '' &&
        query.where((log) =>
          or(
            log.action.like(`%${search}%`),
            log.entityType.like(`%${search}%`),
            log.entityId.like(`%${search}%`)
          )
        )
    );
}

export async function listAuditLogs(
  filters: ListAuditLogsParams = {}
): Promise<AuditLogWithRelations[]> {
  const prisma = getOrgPrisma();
  const limit = Math.min(Math.max(filters.limit ?? 20, 1), 100);
  const page = Math.max(filters.page ?? 1, 1);
  const cursorRow = filters.cursor ? await prisma.orm.AuditLog.first({ id: filters.cursor }) : null;

  return await withAuditFilters(prisma.orm.AuditLog, filters)
    .include('user', (user) => user.select('id', 'name', 'email'))
    .include('organization', (organization) => organization.select('id', 'name', 'slug'))
    .orderBy([(log) => log.createdAt.desc(), (log) => log.id.desc()])
    .with(
      (query) =>
        cursorRow !== null && query.cursor({ createdAt: cursorRow.createdAt, id: cursorRow.id })
    )
    .with((query) => cursorRow === null && query.offset((page - 1) * limit))
    .limit(limit)
    .all();
}

export async function countAuditLogs(filters: ListAuditLogsParams = {}): Promise<number> {
  const prisma = getOrgPrisma();
  const { count } = await withAuditFilters(prisma.orm.AuditLog, filters).aggregate((aggregate) => ({
    count: aggregate.count()
  }));
  return count;
}
