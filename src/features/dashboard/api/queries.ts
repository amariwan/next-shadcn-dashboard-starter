import { queryOptions } from '@tanstack/react-query';
import type { DashboardLayoutData, WidgetLayoutItem } from '../widgets/types';
import {
  dashboardMetricsResponseSchema,
  errorEnvelopeSchema,
  getLayoutResponseSchema,
  layoutEnvelopeSchema,
  type DashboardMetrics,
  type GetLayoutResponse
} from './types';

async function readJson(response: Response): Promise<unknown> {
  const body: unknown = await response.json();
  return body;
}

async function readJsonOrEmpty(response: Response): Promise<unknown> {
  try {
    return await readJson(response);
  } catch {
    return {};
  }
}

export const dashboardLayoutKeys = {
  all: ['dashboard-layout'] as const,
  layout: (orgId?: string | null, dashboardId = 'overview') =>
    [...dashboardLayoutKeys.all, orgId ?? 'personal', dashboardId] as const
};

export const dashboardMetricsKeys = {
  all: ['dashboard-metrics'] as const,
  metrics: (orgId?: string | null) => [...dashboardMetricsKeys.all, orgId ?? 'personal'] as const
};

export async function fetchDashboardMetrics(
  organizationId?: string | null
): Promise<DashboardMetrics> {
  const params = new URLSearchParams();
  if (organizationId) params.set('organizationId', organizationId);

  const res = await fetch(`/api/dashboard/metrics?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Failed to load dashboard metrics');
  }
  const data = dashboardMetricsResponseSchema.parse(await readJson(res));
  return data.metrics;
}

export const dashboardMetricsQueryOptions = (organizationId?: string | null) =>
  queryOptions({
    queryKey: dashboardMetricsKeys.metrics(organizationId),
    queryFn: () => fetchDashboardMetrics(organizationId),
    staleTime: 1000 * 30 // 30 seconds cache
  });

export async function fetchDashboardLayout(
  organizationId?: string | null,
  dashboardId = 'overview'
): Promise<GetLayoutResponse> {
  const params = new URLSearchParams();
  if (organizationId) params.set('organizationId', organizationId);
  if (dashboardId) params.set('dashboardId', dashboardId);

  const res = await fetch(`/api/dashboard/layout?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Failed to load dashboard layout');
  }
  return getLayoutResponseSchema.parse(await readJson(res));
}

export async function saveDashboardLayoutApi({
  items,
  organizationId,
  dashboardId = 'overview'
}: {
  items: WidgetLayoutItem[];
  organizationId?: string | null | undefined;
  dashboardId?: string;
}): Promise<DashboardLayoutData> {
  const res = await fetch('/api/dashboard/layout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, organizationId, dashboardId })
  });
  if (!res.ok) {
    const data = errorEnvelopeSchema.safeParse(await readJsonOrEmpty(res));
    throw new Error(
      (data.success ? data.data.error : undefined) || 'Failed to save dashboard layout'
    );
  }
  return layoutEnvelopeSchema.parse(await readJson(res)).layout;
}

export async function resetDashboardLayoutApi({
  organizationId,
  dashboardId = 'overview'
}: {
  organizationId?: string | null | undefined;
  dashboardId?: string;
}): Promise<DashboardLayoutData> {
  const params = new URLSearchParams();
  if (organizationId) params.set('organizationId', organizationId);
  if (dashboardId) params.set('dashboardId', dashboardId);

  const res = await fetch(`/api/dashboard/layout?${params.toString()}`, {
    method: 'DELETE'
  });
  if (!res.ok) {
    throw new Error('Failed to reset dashboard layout');
  }
  return layoutEnvelopeSchema.parse(await readJson(res)).layout;
}

export const dashboardLayoutQueryOptions = (
  organizationId?: string | null,
  dashboardId = 'overview'
) =>
  queryOptions({
    queryKey: dashboardLayoutKeys.layout(organizationId, dashboardId),
    queryFn: () => fetchDashboardLayout(organizationId, dashboardId),
    staleTime: 1000 * 60 * 5 // 5 minutes cache
  });
