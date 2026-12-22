/**
 * Feature flag for the optional self-hosted Orgs/Teams feature.
 * Set NEXT_PUBLIC_ORGS_ENABLED=false to hide it, or remove the workspaces
 * module from a generated app with: bun run starter remove workspaces
 */
export const orgsEnabled = process.env.NEXT_PUBLIC_ORGS_ENABLED !== 'false';
