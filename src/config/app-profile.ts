/**
 * Application profiles let one foundation serve different product domains
 * without forking the core. A profile is a named selection of feature modules;
 * everything else (auth, routing, design system, data layer) stays shared.
 */
import { APP_PROFILES, type AppProfile } from '@/types/app';

export interface AppProfileDefinition {
  id: AppProfile;
  title: string;
  description: string;
  home: string;
}

export const APP_PROFILE_DEFINITIONS: Record<AppProfile, AppProfileDefinition> = {
  crm: {
    id: 'crm',
    title: 'CRM',
    description: 'Customer, product and conversation workflows.',
    home: '/dashboard/overview'
  },
  erp: {
    id: 'erp',
    title: 'ERP',
    description: 'Operations, inventory, audit and workspace administration.',
    home: '/dashboard/overview'
  },
  saas: {
    id: 'saas',
    title: 'SaaS',
    description: 'Multi-tenant product workspace with billing-ready modules.',
    home: '/dashboard/overview'
  },
  analytics: {
    id: 'analytics',
    title: 'Analytics',
    description: 'Read-heavy metrics, reports and product exploration.',
    home: '/dashboard/overview'
  },
  internal: {
    id: 'internal',
    title: 'Internal tools',
    description: 'Team operations, boards, chat and notifications.',
    home: '/dashboard/overview'
  },
  admin: {
    id: 'admin',
    title: 'Administration',
    description: 'User, tenant, audit and configuration management.',
    home: '/dashboard/overview'
  }
};

export const DEFAULT_APP_PROFILE: AppProfile = 'saas';

export function isAppProfile(value: unknown): value is AppProfile {
  return typeof value === 'string' && (APP_PROFILES as readonly string[]).includes(value);
}

/** Reads NEXT_PUBLIC_APP_PROFILE once; invalid values fall back to the default. */
export function activeAppProfile(
  value: string | undefined = process.env.NEXT_PUBLIC_APP_PROFILE
): AppProfile {
  return isAppProfile(value) ? value : DEFAULT_APP_PROFILE;
}

export function appProfileDefinition(
  profile: AppProfile = activeAppProfile()
): AppProfileDefinition {
  return APP_PROFILE_DEFINITIONS[profile];
}
