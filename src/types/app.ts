/**
 * Application profiles let one foundation serve different product domains
 * without forking the core. A profile is a named selection of feature modules;
 * everything else (auth, routing, design system, data layer) stays shared.
 */
export const APP_PROFILES = ['crm', 'erp', 'saas', 'analytics', 'internal', 'admin'] as const;

export type AppProfile = (typeof APP_PROFILES)[number];
