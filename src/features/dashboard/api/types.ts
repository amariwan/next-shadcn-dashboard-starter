import { z } from 'zod';
import { dashboardLayoutDataSchema } from '../schemas';
import type { WidgetLayoutItem } from '../widgets/types';

export const dashboardMetricsSchema = z.object({
  workspace: z.object({
    id: z.string().nullable(),
    totalMembers: z.number().int().nonnegative(),
    pendingInvites: z.number().int().nonnegative(),
    auditEventCount: z.number().int().nonnegative()
  }),
  user: z.object({
    organizationCount: z.number().int().nonnegative()
  }),
  analytics: z.object({
    activeSessionsEstimate: z.number().int().nonnegative(),
    activityTrendPercent: z.number().min(0).max(100),
    complianceScore: z.number().min(0).max(100)
  }),
  system: z.object({
    status: z.enum(['healthy', 'degraded', 'offline']),
    uptimeSeconds: z.number().nonnegative(),
    database: z.string()
  })
});

export type DashboardMetrics = z.infer<typeof dashboardMetricsSchema>;

export const dashboardMetricsResponseSchema = z.object({
  success: z.literal(true),
  metrics: dashboardMetricsSchema
});

export const getLayoutResponseSchema = z.object({
  layout: dashboardLayoutDataSchema,
  isDefault: z.boolean()
});

export type GetLayoutResponse = z.infer<typeof getLayoutResponseSchema>;

export const saveLayoutResponseSchema = z.object({
  success: z.boolean(),
  layout: dashboardLayoutDataSchema
});

export type SaveLayoutResponse = z.infer<typeof saveLayoutResponseSchema>;

export const layoutEnvelopeSchema = z.object({
  layout: dashboardLayoutDataSchema
});

export const errorEnvelopeSchema = z.object({
  error: z.string().optional()
});

export interface SaveLayoutInput {
  items: WidgetLayoutItem[];
  dashboardId?: string;
}
