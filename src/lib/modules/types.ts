import type { z } from 'zod';
import type {
  appConfigSchema,
  envVarRequirementSchema,
  extensionPointSchema,
  installRequirementSchema,
  migrationSchema,
  moduleManifestSchema,
  navContributionSchema,
  routeContributionSchema,
  migrationOperationSchema
} from './schema';

export type ModuleKind = 'foundation' | 'feature' | 'integration' | 'preset-resource';

export type ExtensionPointId =
  | 'navigation'
  | 'dashboard.widgets'
  | 'dashboard.routes'
  | 'settings'
  | 'theme'
  | 'command'
  | 'layout'
  | 'provider';

export type RouteContribution = z.infer<typeof routeContributionSchema>;
export type NavContribution = z.infer<typeof navContributionSchema>;
export type EnvVarRequirement = z.infer<typeof envVarRequirementSchema>;
export type ModuleMigration = z.infer<typeof migrationSchema>;
export type InstallRequirement = z.infer<typeof installRequirementSchema>;
export type ModuleExtensionPoint = z.infer<typeof extensionPointSchema>;
export type ModuleManifest = z.infer<typeof moduleManifestSchema>;

export type MigrationOperation = z.infer<typeof migrationOperationSchema>;

export interface AppliedMigration {
  id: string;
  moduleId: string;
  version: string;
  appliedAt: string;
}

export interface ModuleResolution {
  ok: true;
  order: string[];
  manifests: ModuleManifest[];
  warnings: string[];
}

export interface ModuleResolutionError {
  code:
    | 'MANIFEST_INVALID'
    | 'MODULE_NOT_FOUND'
    | 'DUPLICATE_MODULE'
    | 'INCOMPATIBLE_FOUNDATION'
    | 'MISSING_DEPENDENCY'
    | 'MISSING_PROVIDER'
    | 'CIRCULAR_DEPENDENCY'
    | 'DUPLICATE_ROUTE'
    | 'CAPABILITY_CONFLICT'
    | 'INVALID_EXTENSION';
  message: string;
  moduleId?: string | undefined;
  details?: Record<string, unknown> | undefined;
}

export interface ModuleResolutionFailure {
  ok: false;
  errors: ModuleResolutionError[];
  warnings: string[];
}

export type ModuleResolutionResult = ModuleResolution | ModuleResolutionFailure;

export interface InstalledModuleRecord {
  id: string;
  version: string;
  source: 'local' | 'registry';
  installedAt: string;
  manifestPath?: string | undefined;
  checksum?: string | undefined;
  ownedFiles?: string[] | undefined;
  customizedFiles?: string[] | undefined;
  files?: Array<{ path: string; hash: string }> | undefined;
}

export interface FoundationLock {
  name: string;
  version: string;
  installedAt: string;
  cliVersion?: string | undefined;
}

export interface StarterState {
  schemaVersion: 1;
  foundation: FoundationLock;
  modules: InstalledModuleRecord[];
  presets?: string[] | undefined;
  migrations?: AppliedMigration[] | undefined;
  history: Array<{
    id: string;
    at: string;
    action: 'install' | 'remove' | 'upgrade' | 'migrate' | 'create' | 'preset';
    moduleId?: string | undefined;
    fromVersion?: string | undefined;
    toVersion?: string | undefined;
    status: 'applied' | 'failed' | 'dry-run';
    details?: string | undefined;
  }>;
}

export interface ModuleDefinition<TConfig = unknown> {
  manifest: ModuleManifest;
  configSchema?: z.ZodType<TConfig>;
  defaultConfig?: TConfig;
  register?: () => void;
}

export interface AppExtensionOverride {
  id: string;
  value: unknown;
  order?: number | undefined;
}

/** Application-owned configuration; never overwritten by upgrades. */
export type StarterAppConfig = z.infer<typeof appConfigSchema>;
