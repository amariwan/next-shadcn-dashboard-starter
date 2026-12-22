import { z } from 'zod';

const semverLike = z
  .string()
  .min(1)
  .regex(/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][0-9A-Za-z.-]+)?$/, 'Expected semver-like version (x.y.z)');

const idSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9][a-z0-9._-]*$/, 'Use lowercase letters, numbers, dots, dashes, underscores');

export const extensionPointIdSchema = z.enum([
  'navigation',
  'dashboard.widgets',
  'dashboard.routes',
  'settings',
  'theme',
  'command',
  'layout',
  'provider'
]);

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'] as const;

export const routeContributionSchema = z.object({
  id: idSchema,
  path: z.string().min(1).startsWith('/'),
  kind: z.enum(['page', 'layout', 'api', 'parallel']),
  requiresAuth: z.boolean().optional(),
  featureId: idSchema.optional(),
  /** Required for `api` routes: the HTTP methods the module's route exports. */
  methods: z.array(z.enum(HTTP_METHODS)).min(1).optional()
});

export const navContributionSchema = z.object({
  id: idSchema,
  group: z.string().min(1),
  title: z.string().min(1),
  url: z.string().min(1),
  icon: z.string().min(1).optional(),
  order: z.number().int().optional(),
  featureId: idSchema.optional(),
  permission: z.string().min(1).optional(),
  requireOrg: z.boolean().optional()
});

export const envVarRequirementSchema = z.object({
  name: z.string().min(1),
  required: z.boolean(),
  description: z.string().optional(),
  scope: z.enum(['client', 'server', 'shared']).optional()
});

export const migrationOperationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('write-file'),
    path: z.string().min(1),
    content: z.string(),
    expectedHash: z.string().nullable().optional()
  }),
  z.object({ kind: z.literal('delete-file'), path: z.string().min(1), expectedHash: z.string() }),
  z.object({
    kind: z.literal('append-line'),
    path: z.string().min(1),
    line: z.string().min(1),
    once: z.boolean().optional()
  }),
  z.object({ kind: z.literal('rename'), from: z.string().min(1), to: z.string().min(1) }),
  z.object({
    kind: z.literal('package-dependency'),
    name: z.string().min(1),
    range: z.string().min(1),
    dev: z.boolean().optional()
  })
]);

export const migrationSchema = z.object({
  id: idSchema,
  version: semverLike,
  description: z.string().min(1),
  reversible: z.boolean(),
  operations: z.array(migrationOperationSchema).default([])
});

export const installRequirementSchema = z.object({
  kind: z.enum(['file', 'dependency', 'env', 'script']),
  description: z.string().min(1),
  path: z.string().optional(),
  optional: z.boolean().optional()
});

export const extensionPointSchema = z.object({
  id: z.union([extensionPointIdSchema, idSchema]),
  description: z.string().optional(),
  contract: z.string().optional()
});

export const moduleManifestSchema = z.object({
  $schema: z.string().optional(),
  id: idSchema,
  version: semverLike,
  kind: z.enum(['foundation', 'feature', 'integration', 'preset-resource']),
  name: z.string().min(1),
  description: z.string().min(1),
  foundation: z.object({
    name: z.string().min(1),
    compatibleRange: z.string().min(1),
    framework: z.literal('next'),
    router: z.literal('app-router')
  }),
  requires: z.array(idSchema).default([]),
  optional: z.array(idSchema).default([]),
  capabilities: z.array(idSchema).default([]),
  conflicts: z.array(idSchema).default([]),
  exports: z.array(z.string().min(1)).default([]),
  routes: z.array(routeContributionSchema).default([]),
  navigation: z.array(navContributionSchema).default([]),
  env: z.array(envVarRequirementSchema).default([]),
  permissions: z.array(z.string().min(1)).default([]),
  providers: z.array(idSchema).default([]),
  migrations: z.array(migrationSchema).default([]),
  install: z.array(installRequirementSchema).default([]),
  remove: z.array(installRequirementSchema).default([]),
  extensionPoints: z.array(extensionPointSchema).default([]),
  tests: z.array(z.string().min(1)).default([]),
  source: z
    .object({
      type: z.enum(['local', 'registry']),
      registry: z.string().optional(),
      path: z.string().optional()
    })
    .default({ type: 'local' }),
  tags: z.array(z.string().min(1)).default([])
});

export type ModuleManifestInput = z.input<typeof moduleManifestSchema>;
export type ModuleManifestParsed = z.output<typeof moduleManifestSchema>;

export const appExtensionOverrideSchema = z.object({
  id: idSchema,
  value: z.unknown(),
  order: z.number().int().optional()
});

const extensionList = z.array(appExtensionOverrideSchema);

export const appConfigSchema = z.object({
  $schema: z.string().optional(),
  extensions: z
    .object({
      navigation: extensionList.optional(),
      'dashboard.widgets': extensionList.optional(),
      'dashboard.routes': extensionList.optional(),
      settings: extensionList.optional(),
      theme: extensionList.optional(),
      command: extensionList.optional(),
      layout: extensionList.optional(),
      provider: extensionList.optional()
    })
    .default({}),
  providers: z.array(z.string().min(1)).default([]),
  disabledModules: z.array(idSchema).default([])
});
