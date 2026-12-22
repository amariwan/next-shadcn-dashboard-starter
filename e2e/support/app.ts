export const ROUTES = {
  home: '/',
  about: '/about',
  signIn: '/auth/sign-in',
  signUp: '/auth/sign-up',
  dashboardPrefix: '/dashboard/',
  dashboardOverview: '/dashboard/overview',
  dashboardAuditLog: '/dashboard/audit-log',
  dashboardUsers: '/dashboard/users'
} as const;

export const API = {
  organizations: '/api/organizations',
  auditLogs: '/api/audit-logs',
  dashboardMetrics: '/api/dashboard/metrics',
  users: '/api/users',
  products: '/api/products'
} as const;

export const USERS_SEARCH_PLACEHOLDER = 'Search users...';
export const NO_MATCHING_USER = 'zzzz-no-such-user';
export const SECOND_TENANT_NAME = 'Second Tenant';

export function uniqueOrgName(prefix: string): string {
  return `${prefix}-${Date.now()}`;
}

export function organizationApi(id: string): string {
  return `${API.organizations}/${id}`;
}
