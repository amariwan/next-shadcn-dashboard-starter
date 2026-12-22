import { describe, expect, it } from 'bun:test';
import { generateComposition, generateRouteFiles, effectiveRoutes } from './generate';
import { appConfigSchema } from './schema';
import { parseManifest } from './resolve';
import type { ModuleManifest } from './types';

function manifest(input: Record<string, unknown>): ModuleManifest {
  const result = parseManifest({
    version: '1.0.0',
    kind: 'feature',
    name: 'Module',
    description: 'A module',
    foundation: {
      name: 'next-shadcn-dashboard-starter',
      compatibleRange: '^1.0.0',
      framework: 'next',
      router: 'app-router'
    },
    ...input
  });
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('; '));
  return result.manifest;
}

const dashboard = manifest({
  id: 'dashboard',
  capabilities: ['dashboard'],
  routes: [{ id: 'overview', path: '/dashboard/overview', kind: 'page' }],
  navigation: [
    { id: 'overview', group: 'Overview', title: 'Dashboard', url: '/dashboard/overview', order: 10 }
  ],
  extensionPoints: [{ id: 'dashboard.widgets' }, { id: 'dashboard.routes' }]
});

const auth = manifest({
  id: 'auth',
  requires: ['dashboard'],
  capabilities: ['auth'],
  providers: ['session'],
  permissions: ['profile.read'],
  env: [{ name: 'AUTH_SECRET', required: true, scope: 'server' }],
  routes: [{ id: 'profile', path: '/dashboard/profile', kind: 'page' }],
  navigation: [
    { id: 'profile', group: 'Account', title: 'Profile', url: '/dashboard/profile', order: 20 }
  ]
});

const options = {
  foundation: { name: 'next-shadcn-dashboard-starter', version: '1.0.0' },
  providerCatalog: {
    session: { importPath: '@/providers/session-provider', exportName: 'default' }
  }
};

describe('composition generation', () => {
  it('generates the full set of composition files', () => {
    const result = generateComposition({ ...options, modules: [dashboard, auth] });
    expect(result.ok).toBe(true);
    expect(result.files.map((file) => file.path)).toEqual([
      'src/generated/modules.ts',
      'src/generated/navigation.ts',
      'src/generated/extensions.ts',
      'src/generated/providers.tsx',
      'src/generated/env.ts',
      'src/generated/routes.ts',
      'src/generated/manifest.json'
    ]);
    const modules = file(result, 'src/generated/modules.ts');
    expect(modules).toContain('"id": "auth"');
    expect(modules).toContain('"id": "dashboard"');
    expect(file(result, 'src/generated/providers.tsx')).toContain(
      "import Provider0 from '@/providers/session-provider';"
    );
    expect(file(result, 'src/generated/env.ts')).toContain('"AUTH_SECRET": z.string().min(1)');
  });

  it('applies app navigation overrides deterministically', () => {
    const result = generateComposition({
      ...options,
      modules: [dashboard, auth],
      appConfig: appConfigSchema.parse({
        extensions: { navigation: [{ id: 'profile', value: { title: 'Account' } }] }
      })
    });
    expect(result.ok).toBe(true);
    const navigation = file(result, 'src/generated/navigation.ts');
    expect(navigation).toContain('"title": "Account"');
    expect(navigation).not.toContain('"title": "Profile"');
  });

  it('rejects duplicate navigation ids across modules', () => {
    const other = manifest({
      id: 'other',
      navigation: [{ id: 'overview', group: 'Other', title: 'Other', url: '/other' }]
    });
    const result = generateComposition({ ...options, modules: [dashboard, other] });
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain('Navigation id "overview"');
  });

  it('rejects providers without a binding', () => {
    const result = generateComposition({ ...options, modules: [auth], providerCatalog: {} });
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain('No provider binding for "session"');
  });

  it('merges duplicate env requirements, keeping required', () => {
    const optional = manifest({
      id: 'optional-auth',
      env: [{ name: 'AUTH_SECRET', required: false }]
    });
    const result = generateComposition({ ...options, modules: [auth, optional] });
    const env = file(result, 'src/generated/env.ts');
    expect(env.match(/"AUTH_SECRET"/g)).toHaveLength(1);
    expect(env).toContain('"AUTH_SECRET": z.string().min(1)');
  });

  it('is deterministic', () => {
    const first = generateComposition({ ...options, modules: [auth, dashboard] });
    const second = generateComposition({ ...options, modules: [dashboard, auth] });
    expect(first.files).toEqual(second.files);
  });

  it('applies route overrides to composition and route files', () => {
    const appConfig = appConfigSchema.parse({
      extensions: { 'dashboard.routes': [{ id: 'overview', value: { path: '/dashboard/home' } }] }
    });
    const result = generateComposition({ ...options, modules: [dashboard], appConfig });
    expect(result.ok).toBe(true);
    expect(file(result, 'src/generated/routes.ts')).toContain('/dashboard/home');
    const routes = generateRouteFiles([dashboard], appConfig);
    expect(routes.map((entry) => entry.path)).toEqual(['src/app/[locale]/dashboard/home/page.tsx']);
  });

  it('rejects route overrides that collide with another module', () => {
    const appConfig = appConfigSchema.parse({
      extensions: {
        'dashboard.routes': [{ id: 'overview', value: { path: '/dashboard/profile' } }]
      }
    });
    const result = generateComposition({ ...options, modules: [dashboard, auth], appConfig });
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.includes('Route conflict after overrides'))).toBe(
      true
    );
  });

  it('rejects extension overrides for undeclared points', () => {
    const appConfig = appConfigSchema.parse({
      extensions: { settings: [{ id: 'custom', value: { panel: true } }] }
    });
    const result = generateComposition({ ...options, modules: [dashboard], appConfig });
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain('Extension point "settings"');
  });

  it('emits declared extension overrides', () => {
    const appConfig = appConfigSchema.parse({
      extensions: { 'dashboard.widgets': [{ id: 'kpi', value: { span: 2 } }] }
    });
    const result = generateComposition({ ...options, modules: [dashboard], appConfig });
    expect(result.ok).toBe(true);
    const extensions = file(result, 'src/generated/extensions.ts');
    expect(extensions).toContain('"id": "kpi"');
    expect(extensions).toContain('"dashboard.widgets"');
  });
});

describe('route generation', () => {
  it('emits App Router files only for supplied modules', () => {
    const files = generateRouteFiles([dashboard]);
    expect(files.map((entry) => entry.path)).toEqual([
      'src/app/[locale]/dashboard/overview/page.tsx'
    ]);
    expect(files[0]?.content).toContain(
      "export { default } from '@/modules/dashboard/routes/overview/page';"
    );
  });

  it('maps api, layout and parallel routes', () => {
    const api = manifest({
      id: 'api-module',
      routes: [
        { id: 'notifications-api', path: '/api/notifications', kind: 'api', methods: ['GET'] },
        { id: 'shell', path: '/dashboard', kind: 'layout' },
        { id: 'slot', path: '/dashboard', kind: 'parallel' }
      ]
    });
    const files = generateRouteFiles([api]);
    expect(files.map((entry) => entry.path)).toEqual([
      'src/app/api/notifications/route.ts',
      'src/app/[locale]/dashboard/layout.tsx',
      'src/app/[locale]/dashboard/@slot/page.tsx'
    ]);
    expect(files[0]?.content).toContain(
      "export { GET } from '@/modules/api-module/routes/notifications-api/route';"
    );
  });

  it('guards requiresAuth routes when the auth module is installed', () => {
    const secured = manifest({
      id: 'secured',
      requires: ['auth'],
      routes: [
        {
          id: 'secured-api',
          path: '/api/secured',
          kind: 'api',
          requiresAuth: true,
          methods: ['GET', 'POST']
        },
        { id: 'secured-page', path: '/dashboard/secured', kind: 'page', requiresAuth: true }
      ]
    });
    const files = generateRouteFiles([auth, secured]);
    const api = files.find((entry) => entry.path === 'src/app/api/secured/route.ts');
    expect(api?.content).toContain("from '@/modules/auth/lib/session'");
    expect(api?.content).toContain('status: 401');
    expect(api?.content).toContain('export async function POST');
    const page = files.find(
      (entry) => entry.path === 'src/app/[locale]/dashboard/secured/page.tsx'
    );
    expect(page?.content).toContain('notFound()');
    expect(page?.content).toContain('return Page(...args);');
  });

  it('reports api routes without methods and requiresAuth without auth', () => {
    const broken = manifest({
      id: 'broken',
      routes: [
        { id: 'no-methods', path: '/api/no-methods', kind: 'api' },
        { id: 'no-auth', path: '/dashboard/no-auth', kind: 'page', requiresAuth: true }
      ]
    });
    const { errors } = effectiveRoutes([broken]);
    const joined = errors.join('\n');
    expect(joined).toContain('must declare at least one HTTP method');
    expect(joined).toContain('requires authentication');
  });
});

function file(result: ReturnType<typeof generateComposition>, path: string): string {
  const entry = result.files.find((candidate) => candidate.path === path);
  if (!entry) throw new Error(`Missing generated file ${path}`);
  return entry.content;
}
