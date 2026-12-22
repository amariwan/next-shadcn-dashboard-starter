import { afterEach, describe, expect, it } from 'bun:test';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadRegistry, registryProfiles } from './registry';
import { APP_PROFILES } from '../../src/types/app';

const REPO_ROOT = path.resolve(import.meta.dir, '../..');
const CLI = path.join(REPO_ROOT, 'scripts/starter/cli.ts');
const REGISTRY = path.join(REPO_ROOT, 'registry');

interface CliJson {
  ok: boolean;
  command: string;
  data?: Record<string, unknown>;
  errors: Array<{ code: string; message: string }>;
  warnings: string[];
}

interface CliRun {
  code: number;
  stdout: string;
  stderr: string;
  json: CliJson | null;
}

const roots: string[] = [];

function tempDir(prefix = 'starter-cli-'): string {
  const root = mkdtempSync(path.join(tmpdir(), prefix));
  roots.push(root);
  return root;
}

function runCli(args: string[], cwd = REPO_ROOT): CliRun {
  const result = Bun.spawnSync({
    cmd: ['bun', CLI, ...args],
    cwd,
    stdout: 'pipe',
    stderr: 'pipe'
  });
  const stdout = result.stdout.toString();
  let json: CliJson | null = null;
  try {
    json = JSON.parse(stdout) as CliJson;
  } catch {
    json = null;
  }
  return { code: result.exitCode ?? -1, stdout, stderr: result.stderr.toString(), json };
}

function createApp(
  preset: string,
  options: { modules?: string[]; registry?: string; name?: string } = {}
): { dir: string; result: CliRun } {
  const dir = path.join(tempDir('starter-app-'), options.name ?? 'app');
  const args = ['create', dir, '--preset', preset];
  for (const module of options.modules ?? []) args.push('--module', module);
  if (options.registry) args.push('--registry', options.registry);
  args.push('--json');
  return { dir, result: runCli(args) };
}

function readState(dir: string): {
  modules: Array<{ id: string; version: string }>;
  migrations: Array<{ id: string }>;
} {
  return JSON.parse(readFileSync(path.join(dir, '.starter/state.json'), 'utf8')) as {
    modules: Array<{ id: string; version: string }>;
    migrations: Array<{ id: string }>;
  };
}

function writeState(dir: string, state: unknown): void {
  writeFileSync(path.join(dir, '.starter/state.json'), `${JSON.stringify(state, null, 2)}\n`);
}

function copyRegistry(): string {
  const target = path.join(tempDir('starter-registry-'), 'registry');
  cpSync(REGISTRY, target, { recursive: true });
  return target;
}

afterEach(() => {
  while (roots.length > 0) {
    const root = roots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

describe('starter create', () => {
  it('creates a minimal application without auth', () => {
    const { dir, result } = createApp('preset-minimal');
    expect(result.code).toBe(0);
    expect(result.json?.ok).toBe(true);
    expect(existsSync(path.join(dir, 'src/modules/dashboard/routes/overview/page.tsx'))).toBe(true);
    expect(existsSync(path.join(dir, 'src/modules/auth'))).toBe(false);
    const modules = readFileSync(path.join(dir, 'src/generated/modules.ts'), 'utf8');
    expect(modules).toContain('"id": "dashboard"');
    expect(modules).not.toContain('"id": "auth"');
  });

  it('creates a multi-tenant SaaS application', () => {
    const { dir, result } = createApp('preset-saas-multitenant');
    expect(result.code).toBe(0);
    const ids = readState(dir).modules.map((module) => module.id).sort();
    expect(ids).toEqual(['audit-log', 'auth', 'billing', 'dashboard', 'notifications', 'workspaces']);
    expect(existsSync(path.join(dir, 'src/app/[locale]/dashboard/billing/page.tsx'))).toBe(true);
    expect(existsSync(path.join(dir, 'src/modules/kanban'))).toBe(false);
    expect(existsSync(path.join(dir, 'src/modules/ai-chat'))).toBe(false);
    const providers = readFileSync(path.join(dir, 'src/generated/providers.tsx'), 'utf8');
    expect(providers).toContain('@/providers/org-provider');
    expect(providers).toContain('@/providers/payments-provider');
  });

  it('creates an external-backend AI application', () => {
    const { dir, result } = createApp('preset-ai-platform');
    expect(result.code).toBe(0);
    const ids = readState(dir).modules.map((module) => module.id).sort();
    expect(ids).toEqual(['ai-chat', 'auth', 'dashboard', 'notifications']);
    expect(existsSync(path.join(dir, 'src/modules/ai-chat/api/client.ts'))).toBe(true);
    expect(existsSync(path.join(dir, 'src/modules/billing'))).toBe(false);
    const providers = readFileSync(path.join(dir, 'src/generated/providers.tsx'), 'utf8');
    expect(providers).toContain('@/providers/query-provider');
    expect(providers).not.toContain('@/providers/payments-provider');
  });

  it('creates a business app with a newly generated module', () => {
    const registry = copyRegistry();
    const scaffold = runCli(
      [
        'generate',
        'module',
        'inventory',
        '--title',
        'Inventory',
        '--route',
        '/dashboard/inventory',
        '--capability',
        'inventory',
        '--registry',
        registry,
        '--json'
      ],
      tempDir('starter-scaffold-')
    );
    expect(scaffold.code).toBe(0);
    expect(existsSync(path.join(registry, 'modules/inventory/module.json'))).toBe(true);

    const { dir, result } = createApp('preset-business', {
      modules: ['inventory'],
      registry
    });
    expect(result.code).toBe(0);
    const ids = readState(dir).modules.map((module) => module.id);
    expect(ids).toContain('inventory');
    expect(existsSync(path.join(dir, 'src/modules/inventory/routes/inventory/page.tsx'))).toBe(true);
    expect(existsSync(path.join(dir, 'src/app/[locale]/dashboard/inventory/page.tsx'))).toBe(true);
    expect(existsSync(path.join(dir, 'src/modules/ai-chat'))).toBe(false);
  });

  it('rejects a non-empty target without --force', () => {
    const dir = tempDir('starter-nonempty-');
    writeFileSync(path.join(dir, 'keep.txt'), 'x');
    const result = runCli(['create', dir, '--json']);
    expect(result.code).toBe(1);
    expect(result.json?.errors[0]?.message).toContain('not empty');
  });

  it('supports dry runs', () => {
    const dir = path.join(tempDir('starter-dry-'), 'app');
    const result = runCli(['create', dir, '--dry-run', '--json']);
    expect(result.code).toBe(0);
    expect(existsSync(dir)).toBe(false);
  });
});

describe('starter profiles', () => {
  it('maps every application profile to exactly one composition preset', () => {
    const profiles = registryProfiles(loadRegistry(REGISTRY));
    expect(Object.keys(profiles).sort()).toEqual([...APP_PROFILES].sort());
  });

  it('creates an application from an application profile', () => {
    const dir = path.join(tempDir('starter-app-'), 'analytics');
    const result = runCli(['create', dir, '--profile', 'analytics', '--json']);
    expect(result.code).toBe(0);
    const ids = readState(dir).modules.map((module) => module.id).sort();
    expect(ids).toEqual(['auth', 'dashboard', 'notifications']);
  });

  it('rejects an unknown profile with a usage error', () => {
    const dir = path.join(tempDir('starter-app-'), 'unknown');
    const result = runCli(['create', dir, '--profile', 'does-not-exist', '--json']);
    expect(result.code).toBe(2);
    expect(result.json?.errors[0]?.message).toContain('No preset composes');
  });

  it('rejects --profile together with --preset', () => {
    const dir = path.join(tempDir('starter-app-'), 'both');
    const result = runCli([
      'create',
      dir,
      '--profile',
      'saas',
      '--preset',
      'preset-minimal',
      '--json'
    ]);
    expect(result.code).toBe(2);
    expect(result.json?.errors[0]?.message).toContain('either --profile or --preset');
  });
});

describe('starter module lifecycle', () => {
  it('adds and removes a module, updating generated routes', () => {
    const { dir } = createApp('preset-minimal');
    const added = runCli(['add', 'auth', '--registry', REGISTRY, '--json'], dir);
    expect(added.code).toBe(0);
    expect(existsSync(path.join(dir, 'src/app/[locale]/dashboard/profile/page.tsx'))).toBe(true);
    expect(readFileSync(path.join(dir, 'src/generated/providers.tsx'), 'utf8')).toContain('session-provider');

    const removed = runCli(['remove', 'auth', '--registry', REGISTRY, '--json'], dir);
    expect(removed.code).toBe(0);
    expect(existsSync(path.join(dir, 'src/app/[locale]/dashboard/profile/page.tsx'))).toBe(false);
    expect(existsSync(path.join(dir, 'src/modules/auth'))).toBe(false);
    expect(readFileSync(path.join(dir, 'src/generated/providers.tsx'), 'utf8')).not.toContain('session-provider');
  });

  it('refuses to remove a module that others depend on', () => {
    const { dir } = createApp('preset-saas-multitenant');
    const result = runCli(['remove', 'workspaces', '--registry', REGISTRY, '--json'], dir);
    expect(result.code).toBe(6);
    expect(result.json?.errors.some((error) => error.message.includes('depends on it'))).toBe(true);
  });

  it('preserves customized files unless forced, with a backup', () => {
    const { dir } = createApp('preset-minimal');
    runCli(['add', 'auth', '--registry', REGISTRY, '--json'], dir);
    const session = path.join(dir, 'src/modules/auth/lib/session.ts');
    writeFileSync(session, `${readFileSync(session, 'utf8')}\n// local customization\n`);

    const blocked = runCli(['remove', 'auth', '--registry', REGISTRY, '--json'], dir);
    expect(blocked.code).toBe(6);
    expect(blocked.json?.errors[0]?.message).toContain('customized files');
    expect(existsSync(session)).toBe(true);

    const forced = runCli(['remove', 'auth', '--force', '--registry', REGISTRY, '--json'], dir);
    expect(forced.code).toBe(0);
    expect(existsSync(session)).toBe(false);
    const backups = existsSync(path.join(dir, '.starter/backups'))
      ? Bun.spawnSync({ cmd: ['find', path.join(dir, '.starter/backups'), '-name', 'session.ts'] }).stdout.toString()
      : '';
    expect(backups).toContain('session.ts');
  });

  it('rejects adding a module with an incompatible foundation range', () => {
    const registry = copyRegistry();
    const manifestPath = path.join(registry, 'modules/kanban/module.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      foundation: { compatibleRange: string };
    };
    manifest.foundation.compatibleRange = '^9.0.0';
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    const { dir } = createApp('preset-minimal', { registry });
    const result = runCli(['add', 'kanban', '--registry', registry, '--json'], dir);
    expect(result.code).toBe(6);
    expect(result.json?.errors.map((error) => error.message).join('\n')).toContain('INCOMPATIBLE_FOUNDATION');
  });

  it('rejects duplicate routes', () => {
    const registry = copyRegistry();
    const manifestPath = path.join(registry, 'modules/kanban/module.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      routes: Array<{ path: string }>;
    };
    const first = manifest.routes[0];
    if (first) first.path = '/dashboard/overview';
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    const { result } = createApp('preset-minimal', { modules: ['kanban'], registry });
    expect(result.code).not.toBe(0);
    expect(result.json?.errors.map((error) => error.message).join('\n')).toContain('DUPLICATE_ROUTE');
  });

  it('reports a missing registry item with an actionable error', () => {
    const { dir } = createApp('preset-minimal');
    const result = runCli(['add', 'does-not-exist', '--registry', REGISTRY, '--json'], dir);
    expect(result.code).toBe(6);
    expect(result.json?.errors[0]?.message).toContain('Registry item not found');
  });
});

describe('starter migrations and upgrades', () => {
  it('applies pending migrations idempotently', () => {
    const { dir } = createApp('preset-ai-platform');
    const state = readState(dir);
    const notifications = state.modules.find((module) => module.id === 'notifications');
    expect(notifications).toBeTruthy();
    if (notifications) notifications.version = '1.0.0';
    writeState(dir, { ...state, migrations: [] });

    const dry = runCli(['migrate', '--dry-run', '--registry', REGISTRY, '--json'], dir);
    expect(dry.code).toBe(0);
    const pending = (dry.json?.data as { pending: Array<{ id: string }> }).pending;
    expect(pending.map((entry) => entry.id)).toContain('notifications-1.1.0-retention');

    const applied = runCli(['migrate', '--registry', REGISTRY, '--json'], dir);
    expect(applied.code).toBe(0);
    const env = readFileSync(path.join(dir, '.env.example'), 'utf8');
    expect(env.match(/NOTIFICATIONS_RETENTION_DAYS=30/g)).toHaveLength(1);
    expect(readState(dir).migrations.map((entry) => entry.id)).toContain(
      'notifications-1.1.0-retention'
    );

    const again = runCli(['migrate', '--registry', REGISTRY, '--json'], dir);
    expect(again.code).toBe(0);
    expect((again.json?.data as { pending: unknown[] }).pending).toHaveLength(0);
    expect(readFileSync(path.join(dir, '.env.example'), 'utf8').match(/NOTIFICATIONS_RETENTION_DAYS=30/g)).toHaveLength(1);
  });

  it('detects conflicts during upgrade and keeps local changes', () => {
    const { dir } = createApp('preset-ai-platform');
    const state = readState(dir);
    const notifications = state.modules.find((module) => module.id === 'notifications');
    if (notifications) notifications.version = '1.0.0';
    writeState(dir, { ...state, migrations: [] });
    const indexFile = path.join(dir, 'src/modules/notifications/index.ts');
    writeFileSync(indexFile, '// customized index\n');
    const result = runCli(['upgrade', 'notifications', '--registry', REGISTRY, '--json'], dir);
    expect(result.code).toBe(4);
    expect(readFileSync(indexFile, 'utf8')).toBe('// customized index\n');
    expect(readState(dir).migrations.map((entry) => entry.id)).toContain('notifications-1.1.0-retention');
  });

  it('moves the foundation lock forward', () => {
    const { dir } = createApp('preset-minimal');
    const raw = JSON.parse(readFileSync(path.join(dir, '.starter/state.json'), 'utf8')) as {
      foundation: { name: string; version: string; installedAt: string };
    };
    raw.foundation.version = '0.9.0';
    writeState(dir, raw);
    const result = runCli(['upgrade', '--foundation', '--registry', REGISTRY, '--json'], dir);
    expect(result.code).toBe(0);
    const state = JSON.parse(readFileSync(path.join(dir, '.starter/state.json'), 'utf8')) as {
      foundation: { version: string };
    };
    expect(state.foundation.version).toBe('1.0.0');
  });

  it('validates a generated project with doctor', () => {    const { dir } = createApp('preset-saas-multitenant');
    const result = runCli(['doctor', '--registry', REGISTRY, '--json'], dir);
    expect(result.code).toBe(0);
    expect(result.json?.ok).toBe(true);
    const data = result.json?.data as { generated: Array<{ status: string }> };
    expect(data.generated.every((entry) => entry.status === 'current')).toBe(true);
  });
});

describe('starter CLI surface', () => {
  it('prints machine-readable JSON and explicit exit codes', () => {
    const unknown = runCli(['not-a-command', '--json']);
    expect(unknown.code).toBe(2);
    expect(unknown.json?.errors[0]?.code).toBe('USAGE');

    const list = runCli(['list', '--registry', REGISTRY, '--json'], REPO_ROOT);
    expect(list.code).toBe(0);
    expect(list.json?.command).toBe('list');
  });

  it('renders the dependency graph as text, mermaid and json', () => {
    const { dir } = createApp('preset-ai-platform');
    const text = runCli(['graph', '--registry', REGISTRY], dir);
    expect(text.code).toBe(0);
    expect(text.stdout).toContain('notifications');
    const mermaid = runCli(['graph', '--format', 'mermaid', '--registry', REGISTRY, '--json'], dir);
    expect((mermaid.json?.data as { graph: string }).graph).toContain('graph TD');
  });

  it('reports benchmark measurements', () => {
    const result = runCli(['bench', '--json']);
    expect(result.code).toBe(0);
    const data = result.json?.data as {
      createMs: number;
      generateMs: number;
      installMs: number;
      generatedSourceBytes: number;
      moduleCount: number;
    };
    expect(data.createMs).toBeGreaterThan(0);
    expect(data.generateMs).toBeGreaterThan(0);
    expect(data.installMs).toBeGreaterThan(0);
    expect(data.generatedSourceBytes).toBeGreaterThan(0);
    expect(data.moduleCount).toBeGreaterThan(5);
  });
});
