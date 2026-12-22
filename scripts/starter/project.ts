import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hashContent, hashFile } from '../../src/lib/modules/checksum';
import { appConfigSchema } from '../../src/lib/modules/schema';
import {
  generateComposition,
  generateRouteFiles,
  type ProviderBinding
} from '../../src/lib/modules/generate';
import { applyTransaction, type PlannedOperation, type TransactionResult } from '../../src/lib/modules/files';
import {
  planMigrations,
  runMigrations,
  toAppliedMigration,
  type MigrationCandidate,
  type MigrationRunResult
} from '../../src/lib/modules/migration';
import { parseManifest, resolveModules } from '../../src/lib/modules/resolve';
import {
  recordHistory,
  readState,
  removeInstalledModule,
  upsertInstalledModule,
  writeState
} from '../../src/lib/modules/state';
import type {
  StarterAppConfig,
  StarterState,
  InstalledModuleRecord,
  ModuleManifest
} from '../../src/lib/modules/types';
import {
  findItem,
  loadModuleManifest,
  loadPreset,
  loadRegistry,
  registryModules,
  resolveRegistryItem,
  type RegistryItem,
  type RegistryLoad
} from './registry';

export const FOUNDATION_NAME = 'next-shadcn-dashboard-starter';
export const CLI_VERSION = '1.0.0';
export const PROJECT_CONFIG_FILE = 'starter.config.json';
export const GENERATED_INDEX = '.starter/generated.json';
export const MODULE_SNAPSHOT_DIR = '.starter/modules';

export const FOUNDATION_ROOT = path.resolve(import.meta.dir, '../..');

export const PROVIDER_CATALOG: Record<string, ProviderBinding> = {
  session: { importPath: '@/providers/session-provider', exportName: 'default' },
  query: { importPath: '@/providers/query-provider', exportName: 'default' },
  org: { importPath: '@/providers/org-provider', exportName: 'default' },
  payments: { importPath: '@/providers/payments-provider', exportName: 'default' }
};

export interface ProjectContext {
  root: string;
  registry: RegistryLoad;
  state: StarterState;
  config: StarterAppConfig;
}

export interface ProjectOptions {
  dryRun?: boolean;
  force?: boolean;
}

export interface ChangeRecord {
  moduleId: string;
  action: 'install' | 'remove' | 'upgrade' | 'migrate' | 'generate';
  files: string[];
  skipped?: string[];
}

export interface OperationReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  changes: ChangeRecord[];
  migrations?: MigrationRunResult;
  transaction?: TransactionResult;
}

export function foundationVersion(): string {
  const pkg: unknown = JSON.parse(readFileSync(path.join(FOUNDATION_ROOT, 'package.json'), 'utf8'));
  if (typeof pkg === 'object' && pkg !== null && 'version' in pkg) {
    const version = (pkg as { version?: unknown }).version;
    if (typeof version === 'string') return version;
  }
  return '0.0.0';
}

export function findRegistryRoot(start: string, explicit?: string): string {
  if (explicit) return path.resolve(explicit);
  if (process.env.Starter_REGISTRY) return path.resolve(process.env.Starter_REGISTRY);
  let current = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(current, 'registry', 'registry.json'))) {
      return path.join(current, 'registry');
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error('Could not find registry/registry.json; pass --registry <path>');
}

export function readAppConfig(root: string): StarterAppConfig {
  const file = path.join(root, PROJECT_CONFIG_FILE);
  if (!existsSync(file)) return appConfigSchema.parse({});
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  return appConfigSchema.parse(parsed);
}

export function writeAppConfig(root: string, config: StarterAppConfig): void {
  const file = path.join(root, PROJECT_CONFIG_FILE);
  writeFileSync(file, `${JSON.stringify(appConfigSchema.parse(config), null, 2)}\n`, 'utf8');
}

export function loadProject(root: string, registryRoot?: string): ProjectContext {
  if (!existsSync(path.join(root, 'package.json'))) {
    throw new Error(`Not an Starter project (missing package.json): ${root}`);
  }
  return {
    root,
    registry: loadRegistry(findRegistryRoot(root, registryRoot)),
    state: readState(root),
    config: readAppConfig(root)
  };
}

export function installedManifests(project: ProjectContext): ModuleManifest[] {
  const manifests: ModuleManifest[] = [];
  for (const record of project.state.modules) {
    const relative = record.manifestPath ?? `${MODULE_SNAPSHOT_DIR}/${record.id}/module.json`;
    const file = path.join(project.root, relative);
    if (!existsSync(file)) {
      throw new Error(`Missing manifest snapshot for installed module "${record.id}": ${relative}`);
    }
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const result = parseManifest(parsed);
    if (!result.ok) {
      throw new Error(
        `Invalid manifest snapshot for "${record.id}": ${result.errors.map((error) => error.message).join('; ')}`
      );
    }
    manifests.push(result.manifest);
  }
  return manifests;
}

export function manifestsForSelection(
  registry: RegistryLoad,
  selectedIds: string[]
): { manifests: ModuleManifest[]; items: RegistryItem[]; order: string[] } {
  const byId = new Map<string, ModuleManifest>();
  const items: RegistryItem[] = [];
  const order: string[] = [];
  for (const id of selectedIds) {
    const resolved = resolveRegistryItem(registry, id);
    for (const item of resolved.items) {
      if (byId.has(item.name)) continue;
      const manifest = loadModuleManifest(registry, item);
      if (item.version && item.version !== manifest.version) {
        throw new Error(
          `Registry version ${item.version} for "${item.name}" does not match manifest ${manifest.version}`
        );
      }
      byId.set(item.name, manifest);
      items.push(item);
      order.push(item.name);
    }
  }
  return { manifests: [...byId.values()], items, order };
}

export function resolveSelection(
  project: ProjectContext,
  requested: string[]
): { manifests: ModuleManifest[]; order: string[]; items: RegistryItem[] } {
  const installed = installedManifests(project);
  const selection = [...new Set([...project.state.modules.map((m) => m.id), ...requested])];
  const fromRegistry = manifestsForSelection(project.registry, selection);
  const byId = new Map<string, ModuleManifest>();
  for (const manifest of [...installed, ...fromRegistry.manifests]) byId.set(manifest.id, manifest);
  const all = [...byId.values()];
  const result = resolveModules(all, {
    foundationVersion: project.state.foundation.version,
    foundationName: project.state.foundation.name,
    availableProviders: Object.keys(PROVIDER_CATALOG),
    selectedIds: selection
  });
  if (!result.ok) {
    const messages = result.errors.map((error) => `${error.code}: ${error.message}`);
    throw new ResolutionError(messages, result.errors.map((error) => error.code));
  }
  const items = fromRegistry.items.filter((item) => result.order.includes(item.name));
  return { manifests: result.manifests, order: result.order, items };
}

export class ResolutionError extends Error {
  readonly codes: string[];
  constructor(messages: string[], codes: string[]) {
    super(messages.join('\n'));
    this.name = 'ResolutionError';
    this.codes = codes;
  }
}

function readModuleRecord(project: ProjectContext, id: string): InstalledModuleRecord | undefined {
  return project.state.modules.find((module) => module.id === id);
}

function itemFiles(registry: RegistryLoad, item: RegistryItem): Array<{ source: string; target: string }> {
  return item.files.map((file) => ({
    source: path.join(registry.root, file.path),
    target: file.target
  }));
}

function expectedHashFor(record: InstalledModuleRecord | undefined, target: string): string | null {
  if (!record) return null;
  return record.files?.find((file) => file.path === target)?.hash ?? null;
}

function packageJsonOperations(
  root: string,
  items: RegistryItem[]
): PlannedOperation[] {
  const dependencies = new Map<string, string>();
  const devDependencies = new Map<string, string>();
  for (const item of items) {
    for (const dep of item.dependencies) {
      const [name, range] = splitDependency(dep);
      if (name && range) dependencies.set(name, range);
    }
    for (const dep of item.devDependencies) {
      const [name, range] = splitDependency(dep);
      if (name && range) devDependencies.set(name, range);
    }
  }
  if (dependencies.size === 0 && devDependencies.size === 0) return [];
  const file = path.join(root, 'package.json');
  const raw = readFileSync(file, 'utf8');
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('package.json is not an object');
  }
  const pkg = { ...(parsed as Record<string, unknown>) };
  let changed = false;
  for (const [key, additions] of [
    ['dependencies', dependencies],
    ['devDependencies', devDependencies]
  ] as const) {
    const current = pkg[key];
    const existing =
      typeof current === 'object' && current !== null && !Array.isArray(current)
        ? { ...(current as Record<string, string>) }
        : {};
    for (const [name, range] of additions) {
      if (existing[name] !== range) {
        existing[name] = range;
        changed = true;
      }
    }
    pkg[key] = existing;
  }
  if (!changed) return [];
  return [
    {
      kind: 'write',
      path: 'package.json',
      content: `${JSON.stringify(pkg, null, 2)}\n`,
      expectedHash: hashContent(raw)
    }
  ];
}

function splitDependency(spec: string): [string, string | undefined] {
  const index = spec.lastIndexOf('@');
  if (index <= 0) return [spec, undefined];
  return [spec.slice(0, index), spec.slice(index + 1)];
}

export interface InstallResult extends OperationReport {
  installed: string[];
}

export function installModules(
  project: ProjectContext,
  requested: string[],
  options: ProjectOptions = {}
): InstallResult {
  const { root, registry, state, config } = project;
  const disabled = requested.filter((id) => config.disabledModules?.includes(id));
  if (disabled.length > 0) {
    return {
      ok: false,
      errors: [`Modules are disabled by ${PROJECT_CONFIG_FILE}: ${disabled.join(', ')}`],
      warnings: [],
      changes: [],
      installed: []
    };
  }
  let selection;
  try {
    selection = resolveSelection(project, requested);
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : String(error)],
      warnings: [],
      changes: [],
      installed: []
    };
  }

  const operations: PlannedOperation[] = [];
  const changes: ChangeRecord[] = [];
  const nextRecords: InstalledModuleRecord[] = [];
  const itemsById = new Map(selection.items.map((item) => [item.name, item]));
  const explicitlyRequested = new Set(requested);

  for (const manifest of selection.manifests) {
    const record = readModuleRecord(project, manifest.id);
    // `add` must never silently upgrade modules that were not requested.
    if (record && !explicitlyRequested.has(manifest.id)) continue;
    const item = itemsById.get(manifest.id) ?? findItem(registry, manifest.id);
    if (!item) continue;
    const files = itemFiles(registry, item);
    const written: string[] = [];
    const recordFiles: Array<{ path: string; hash: string }> = record?.files ? [...record.files] : [];
    for (const file of files) {
      if (!existsSync(file.source)) {
        return {
          ok: false,
          errors: [`Registry file missing: ${path.relative(registry.root, file.source)}`],
          warnings: [],
          changes,
          installed: []
        };
      }
      const content = readFileSync(file.source, 'utf8');
      operations.push({
        kind: 'write',
        path: file.target,
        content,
        expectedHash: expectedHashFor(record, file.target),
        owner: manifest.id
      });
      written.push(file.target);
      const existing = recordFiles.find((entry) => entry.path === file.target);
      if (existing) existing.hash = hashContent(content);
      else recordFiles.push({ path: file.target, hash: hashContent(content) });
    }
    const manifestPath = `${MODULE_SNAPSHOT_DIR}/${manifest.id}/module.json`;
    const content = `${JSON.stringify(manifest, null, 2)}\n`;
    operations.push({
      kind: 'write',
      path: manifestPath,
      content,
      expectedHash: hashFile(path.join(root, manifestPath)),
      owner: manifest.id
    });
    changes.push({ moduleId: manifest.id, action: 'install', files: [...written, manifestPath] });
    nextRecords.push({
      id: manifest.id,
      version: manifest.version,
      source: 'registry',
      installedAt: new Date().toISOString(),
      manifestPath,
      checksum: hashContent(content),
      ownedFiles: written,
      files: recordFiles
    });
  }

  operations.push(...packageJsonOperations(root, selection.items));

  const transaction = applyTransaction(operations, {
    root,
    dryRun: options.dryRun ?? false,
    force: options.force ?? false
  });
  if (!transaction.ok) {
    return { ok: false, errors: transaction.errors, warnings: [], changes, installed: [], transaction };
  }

  if (!options.dryRun) {
    let nextState = state;
    for (const record of nextRecords) {
      nextState = upsertInstalledModule(nextState, record);
      nextState = recordHistory(nextState, {
        id: `install-${record.id}-${Date.now()}`,
        at: new Date().toISOString(),
        action: 'install',
        moduleId: record.id,
        toVersion: record.version,
        status: 'applied'
      });
    }
    writeState(root, nextState);
    project.state = nextState;
  }

  return {
    ok: true,
    errors: [],
    warnings: [],
    changes,
    installed: nextRecords.map((record) => record.id),
    transaction
  };
}

export interface RemoveResult extends OperationReport {
  removed: string[];
  keptCustomized: string[];
}

export function removeModules(
  project: ProjectContext,
  requested: string[],
  options: ProjectOptions = {}
): RemoveResult {
  const { root, state } = project;
  const installed = new Map(state.modules.map((record) => [record.id, record]));
  const errors: string[] = [];
  for (const id of requested) {
    if (!installed.has(id)) errors.push(`Module "${id}" is not installed`);
  }
  const remaining = state.modules.filter((record) => !requested.includes(record.id));
  for (const record of remaining) {
    const manifestPath = path.join(root, record.manifestPath ?? '');
    if (!existsSync(manifestPath)) continue;
    const parsed: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const requires =
      typeof parsed === 'object' && parsed !== null && 'requires' in parsed
        ? (parsed as { requires?: unknown }).requires
        : undefined;
    if (Array.isArray(requires)) {
      for (const dependency of requires) {
        if (typeof dependency === 'string' && requested.includes(dependency)) {
          errors.push(`Cannot remove "${dependency}": installed module "${record.id}" depends on it`);
        }
      }
    }
  }
  if (errors.length > 0) {
    return { ok: false, errors, warnings: [], changes: [], removed: [], keptCustomized: [] };
  }

  const operations: PlannedOperation[] = [];
  const changes: ChangeRecord[] = [];
  const customized: string[] = [];
  for (const id of requested) {
    const record = installed.get(id);
    if (!record) continue;
    for (const file of record.files ?? []) {
      const current = hashFile(path.join(root, file.path));
      if (current !== null && current !== file.hash) customized.push(file.path);
    }
  }
  if (customized.length > 0 && !options.force) {
    return {
      ok: false,
      errors: [
        `Refusing to remove modules with customized files (use --force): ${customized.join(', ')}`
      ],
      warnings: [],
      changes: [],
      removed: [],
      keptCustomized: customized
    };
  }
  for (const id of requested) {
    const record = installed.get(id);
    if (!record) continue;
    const removedFiles: string[] = [];
    for (const file of record.files ?? []) {
      const current = hashFile(path.join(root, file.path));
      if (current === null) continue;
      operations.push({ kind: 'delete', path: file.path, expectedHash: file.hash, owner: id });
      removedFiles.push(file.path);
    }
    if (record.manifestPath) {
      operations.push({
        kind: 'delete',
        path: record.manifestPath,
        expectedHash: hashFile(path.join(root, record.manifestPath)) ?? '',
        owner: id
      });
    }
    changes.push({ moduleId: id, action: 'remove', files: removedFiles });
  }

  const transaction = applyTransaction(operations, {
    root,
    dryRun: options.dryRun ?? false,
    force: options.force ?? false
  });
  if (!transaction.ok) {
    return { ok: false, errors: transaction.errors, warnings: [], changes, removed: [], keptCustomized: customized, transaction };
  }

  if (!options.dryRun) {
    let nextState = state;
    for (const id of requested) {
      nextState = removeInstalledModule(nextState, id);
      nextState = recordHistory(nextState, {
        id: `remove-${id}-${Date.now()}`,
        at: new Date().toISOString(),
        action: 'remove',
        moduleId: id,
        status: 'applied'
      });
    }
    writeState(root, nextState);
    project.state = nextState;
    pruneEmptyParents(
      root,
      requested.flatMap((id) => (installed.get(id)?.files ?? []).map((file) => file.path))
    );
  }

  return {
    ok: true,
    errors: [],
    warnings: [],
    changes,
    removed: requested,
    keptCustomized: customized,
    transaction
  };
}

export interface UpgradeResult extends OperationReport {
  upgraded: Array<{ id: string; from: string; to: string }>;
}

export interface FoundationUpgradeResult {
  ok: boolean;
  from: string;
  to: string;
  changed: boolean;
  errors: string[];
}

/** Moves the foundation lock forward after checking every installed module. */
export function upgradeFoundationVersion(
  project: ProjectContext,
  options: ProjectOptions = {}
): FoundationUpgradeResult {
  const from = project.state.foundation.version;
  const to = foundationVersion();
  if (from === to) return { ok: true, from, to, changed: false, errors: [] };
  const manifests = installedManifests(project);
  const resolution = resolveModules(manifests, {
    foundationVersion: to,
    foundationName: project.state.foundation.name,
    availableProviders: Object.keys(PROVIDER_CATALOG),
    selectedIds: project.state.modules.map((record) => record.id)
  });
  if (!resolution.ok) {
    return {
      ok: false,
      from,
      to,
      changed: false,
      errors: resolution.errors.map((error) => `${error.code}: ${error.message}`)
    };
  }
  if (!options.dryRun) {
    const next: StarterState = {
      ...project.state,
      foundation: { ...project.state.foundation, version: to },
      history: [
        ...project.state.history,
        {
          id: `upgrade-foundation-${Date.now()}`,
          at: new Date().toISOString(),
          action: 'upgrade',
          fromVersion: from,
          toVersion: to,
          status: 'applied'
        }
      ]
    };
    writeState(project.root, next);
    project.state = next;
  }
  return { ok: true, from, to, changed: true, errors: [] };
}

export interface MigrateResult {
  ok: boolean;
  dryRun: boolean;
  errors: string[];
  warnings: string[];
  pending: Array<{ moduleId: string; id: string; version: string }>;
  run: MigrationRunResult;
}

/** Applies pending migrations without touching module files or versions. */
export function migrateModules(project: ProjectContext, options: ProjectOptions = {}): MigrateResult {
  const { root, registry, state } = project;
  const candidates: MigrationCandidate[] = [];
  for (const record of state.modules) {
    const item = findItem(registry, record.id);
    const manifest = loadModuleManifest(registry, item);
    candidates.push({
      moduleId: record.id,
      installedVersion: record.version,
      targetVersion: manifest.version,
      migrations: manifest.migrations ?? []
    });
  }
  const plan = planMigrations(candidates, state.migrations ?? []);
  const run = runMigrations(plan, {
    root,
    dryRun: options.dryRun ?? false,
    force: options.force ?? false
  });
  if (run.ok && !options.dryRun) {
    let nextState = state;
    for (const entry of run.applied) {
      nextState = { ...nextState, migrations: [...(nextState.migrations ?? []), toAppliedMigration(entry)] };
      nextState = recordHistory(nextState, {
        id: `migrate-${entry.migration.id}-${Date.now()}`,
        at: new Date().toISOString(),
        action: 'migrate',
        moduleId: entry.moduleId,
        toVersion: entry.migration.version,
        status: 'applied'
      });
    }
    writeState(root, nextState);
    project.state = nextState;
  }
  return {
    ok: run.ok,
    dryRun: run.dryRun,
    errors: run.errors,
    warnings: plan.warnings,
    pending: plan.pending.map((entry) => ({
      moduleId: entry.moduleId,
      id: entry.migration.id,
      version: entry.migration.version
    })),
    run
  };
}

export function upgradeModules(
  project: ProjectContext,
  requested: string[],
  options: ProjectOptions = {}
): UpgradeResult {
  const { root, registry, state } = project;
  const targets = requested.length > 0 ? requested : state.modules.map((record) => record.id);
  const candidates: MigrationCandidate[] = [];
  const targetItems = new Map<string, RegistryItem>();
  for (const id of targets) {
    const record = state.modules.find((entry) => entry.id === id);
    if (!record) {
      return {
        ok: false,
        errors: [`Module "${id}" is not installed`],
        warnings: [],
        changes: [],
        upgraded: []
      };
    }
    const item = findItem(registry, id);
    targetItems.set(id, item);
    const manifest = loadModuleManifest(registry, item);
    candidates.push({
      moduleId: id,
      installedVersion: record.version,
      targetVersion: manifest.version,
      migrations: manifest.migrations ?? []
    });
  }

  const plan = planMigrations(candidates, state.migrations ?? []);
  const migrationRun = runMigrations(plan, {
    root,
    dryRun: options.dryRun ?? false,
    force: options.force ?? false
  });
  if (!migrationRun.ok) {
    return {
      ok: false,
      errors: migrationRun.errors,
      warnings: plan.warnings,
      changes: [],
      upgraded: [],
      migrations: migrationRun
    };
  }

  // Persist applied migrations before touching module files: if the file
  // transaction later conflicts, migrations must not run twice.
  if (!options.dryRun && migrationRun.applied.length > 0) {
    let migrated = project.state;
    for (const entry of migrationRun.applied) {
      migrated = {
        ...migrated,
        migrations: [...(migrated.migrations ?? []), toAppliedMigration(entry)]
      };
      migrated = recordHistory(migrated, {
        id: `migrate-${entry.migration.id}-${Date.now()}`,
        at: new Date().toISOString(),
        action: 'migrate',
        moduleId: entry.moduleId,
        toVersion: entry.migration.version,
        status: 'applied'
      });
    }
    writeState(root, migrated);
    project.state = migrated;
  }

  const operations: PlannedOperation[] = [];
  const upgraded: Array<{ id: string; from: string; to: string }> = [];
  const nextRecords: InstalledModuleRecord[] = [];
  for (const [id, item] of targetItems) {
    const record = state.modules.find((entry) => entry.id === id);
    if (!record) continue;
    const manifest = loadModuleManifest(registry, item);
    if (record.version === manifest.version) continue;
    const recordFiles: Array<{ path: string; hash: string }> = record.files ? [...record.files] : [];
    for (const file of itemFiles(registry, item)) {
      const content = readFileSync(file.source, 'utf8');
      operations.push({
        kind: 'write',
        path: file.target,
        content,
        expectedHash: expectedHashFor(record, file.target),
        owner: id
      });
      const existing = recordFiles.find((entry) => entry.path === file.target);
      if (existing) existing.hash = hashContent(content);
      else recordFiles.push({ path: file.target, hash: hashContent(content) });
    }
    const manifestPath = record.manifestPath ?? `${MODULE_SNAPSHOT_DIR}/${id}/module.json`;
    const content = `${JSON.stringify(manifest, null, 2)}\n`;
    operations.push({
      kind: 'write',
      path: manifestPath,
      content,
      expectedHash: hashFile(path.join(root, manifestPath)),
      owner: id
    });
    nextRecords.push({
      ...record,
      version: manifest.version,
      installedAt: new Date().toISOString(),
      checksum: hashContent(content),
      files: recordFiles
    });
    upgraded.push({ id, from: record.version, to: manifest.version });
  }

  const transaction = applyTransaction(operations, {
    root,
    dryRun: options.dryRun ?? false,
    force: options.force ?? false
  });
  if (!transaction.ok) {
    return {
      ok: false,
      errors: transaction.errors,
      warnings: plan.warnings,
      changes: [],
      upgraded: [],
      migrations: migrationRun,
      transaction
    };
  }

  if (!options.dryRun) {
    let nextState = project.state;
    for (const record of nextRecords) nextState = upsertInstalledModule(nextState, record);
    for (const change of upgraded) {
      nextState = recordHistory(nextState, {
        id: `upgrade-${change.id}-${Date.now()}`,
        at: new Date().toISOString(),
        action: 'upgrade',
        moduleId: change.id,
        fromVersion: change.from,
        toVersion: change.to,
        status: 'applied'
      });
    }
    writeState(root, nextState);
    project.state = nextState;
  }

  return {
    ok: true,
    errors: [],
    warnings: plan.warnings,
    changes: upgraded.map((entry) => ({ moduleId: entry.id, action: 'upgrade', files: [] })),
    upgraded,
    migrations: migrationRun,
    transaction
  };
}

export interface GeneratedIndexFile {
  files: Array<{ path: string; hash: string }>;
}

export function readGeneratedIndex(root: string): GeneratedIndexFile {
  const file = path.join(root, GENERATED_INDEX);
  if (!existsSync(file)) return { files: [] };
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || !('files' in parsed)) return { files: [] };
  const files = (parsed as { files?: unknown }).files;
  if (!Array.isArray(files)) return { files: [] };
  return {
    files: files.filter(
      (entry): entry is { path: string; hash: string } =>
        typeof entry === 'object' &&
        entry !== null &&
        'path' in entry &&
        typeof (entry as { path?: unknown }).path === 'string' &&
        'hash' in entry &&
        typeof (entry as { hash?: unknown }).hash === 'string'
    )
  };
}

export interface GenerateReport extends OperationReport {
  generated: string[];
  stale: string[];
}

export function regenerate(
  project: ProjectContext,
  options: ProjectOptions = {}
): GenerateReport {
  const { root, state, config } = project;
  const manifests = installedManifests(project);
  const composition = generateComposition({
    foundation: { name: state.foundation.name, version: state.foundation.version },
    modules: manifests,
    providerCatalog: PROVIDER_CATALOG,
    appConfig: config
  });
  const files = [...composition.files, ...generateRouteFiles(manifests, config)];
  if (!composition.ok) {
    return {
      ok: false,
      errors: composition.errors,
      warnings: composition.warnings,
      changes: [],
      generated: [],
      stale: []
    };
  }

  const index = readGeneratedIndex(root);
  const expected = new Map(index.files.map((file) => [file.path, file.hash]));
  const next = new Map<string, string>();
  const operations: PlannedOperation[] = [];
  for (const file of files) {
    next.set(file.path, hashContent(file.content));
    operations.push({
      kind: 'write',
      path: file.path,
      content: file.content,
      expectedHash: expected.get(file.path) ?? null,
      owner: 'starter:generated'
    });
  }
  const stale: string[] = [];
  for (const [file] of expected) {
    if (next.has(file)) continue;
    const absolute = path.join(root, file);
    if (!existsSync(absolute)) continue;
    stale.push(file);
    operations.push({
      kind: 'delete',
      path: file,
      expectedHash: expected.get(file) ?? '',
      owner: 'starter:generated'
    });
  }
  operations.push({
    kind: 'write',
    path: GENERATED_INDEX,
    content: `${JSON.stringify({ files: [...next.entries()].map(([file, hash]) => ({ path: file, hash })) }, null, 2)}\n`,
    expectedHash: hashFile(path.join(root, GENERATED_INDEX)),
    owner: 'starter:generated'
  });

  const transaction = applyTransaction(operations, {
    root,
    dryRun: options.dryRun ?? false,
    force: options.force ?? false
  });
  return {
    ok: transaction.ok,
    errors: transaction.errors,
    warnings: composition.warnings,
    changes: [{ moduleId: 'generated', action: 'generate', files: [...next.keys()] }],
    generated: transaction.ok ? [...next.keys()] : [],
    stale,
    transaction
  };
}

export interface DoctorReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  modules: string[];
  generated: { path: string; status: 'current' | 'stale' | 'missing' | 'customized' }[];
  env: { missing: string[] };
  architecture: ArchitectureReport;
}

export interface ArchitectureIssue {
  file: string;
  rule: 'client-server-boundary' | 'module-isolation' | 'package-exports';
  message: string;
  chain?: string[];
}

export interface ArchitectureReport {
  ok: boolean;
  issues: ArchitectureIssue[];
}

interface ImportEdge {
  specifier: string;
  resolved: string | null;
}

function listSourceFiles(root: string, dir = 'src'): string[] {
  const base = path.join(root, dir);
  if (!existsSync(base)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(base)) {
    const absolute = path.join(base, entry);
    const relative = path.relative(root, absolute);
    if (statSync(absolute).isDirectory()) files.push(...listSourceFiles(root, relative));
    else if (/\.(ts|tsx)$/.test(entry)) files.push(relative);
  }
  return files.sort();
}

function declaredModuleExports(root: string): Map<string, Set<string>> {
  const declared = new Map<string, Set<string>>();
  const modulesDir = path.join(root, MODULE_SNAPSHOT_DIR);
  if (!existsSync(modulesDir)) return declared;
  for (const id of readdirSync(modulesDir)) {
    const manifestPath = path.join(modulesDir, id, 'module.json');
    if (!existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { exports?: unknown };
      if (Array.isArray(manifest.exports)) {
        declared.set(
          id,
          new Set(manifest.exports.filter((entry): entry is string => typeof entry === 'string'))
        );
      }
    } catch {
      // A malformed snapshot is reported elsewhere; fall back to index-only.
    }
  }
  return declared;
}

export function scanArchitecture(root: string): ArchitectureReport {
  const files = listSourceFiles(root);
  const issues: ArchitectureIssue[] = [];
  const publicExports = declaredModuleExports(root);
  const imports = new Map<string, ImportEdge[]>();
  for (const file of files) {
    const content = readFileSync(path.join(root, file), 'utf8');
    imports.set(file, parseImports(content).map((specifier) => ({ specifier, resolved: resolveImport(root, file, specifier) })));
  }

  for (const [file, edges] of imports) {
    const content = readFileSync(path.join(root, file), 'utf8');
    const isClient = /^\s*['"]use client['"]/m.test(content.split('\n').slice(0, 3).join('\n'));
    for (const edge of edges) {
      // Module isolation: external importers may only use the public
      // entrypoints the module declares (index plus manifest `exports`).
      const moduleMatch = /^@\/modules\/([^/]+)(\/.*)?$/.exec(edge.specifier);
      if (moduleMatch) {
        const moduleId = moduleMatch[1] ?? '';
        const rest = moduleMatch[2];
        const inside = file.startsWith(`src/modules/${moduleId}/`);
        const declared = publicExports.get(moduleId);
        const isPublic =
          !rest ||
          rest === '/index' ||
          rest.startsWith('/index.') ||
          declared?.has(edge.specifier) === true;
        // Generated App Router wrappers are the only sanctioned deep import.
        const isRouteWrapper =
          file.startsWith('src/app/') &&
          /^@\/modules\/[^/]+\/routes\/[^/]+\/(page|route|layout)$/.test(edge.specifier);
        if (!inside && !isPublic && !isRouteWrapper) {
          issues.push({
            file,
            rule: 'package-exports',
            message: `Import "${edge.specifier}" bypasses the public index of module "${moduleId}"`
          });
        }
      }
      if (isClient && edge.resolved) {
        const chain = serverOnlyChain(root, imports, edge.resolved);
        if (chain) {
          issues.push({
            file,
            rule: 'client-server-boundary',
            message: `Client component transitively imports server-only code`,
            chain: [file, ...chain]
          });
        }
      }
    }
  }
  return { ok: issues.length === 0, issues };
}

function usesGeneratedComposition(root: string): boolean {
  return listSourceFiles(root).some((file) =>
    /from\s+['"]@\/generated\//.test(readFileSync(path.join(root, file), 'utf8'))
  );
}

function parseImports(content: string): string[] {
  const specifiers = new Set<string>();
  const regex = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null = regex.exec(content);
  while (match) {
    const specifier = match[1];
    // Ignore import-like text inside string literals (for example, test
    // assertions that compare generated import statements).
    if (
      specifier &&
      !isInsideStringLiteral(content, match.index) &&
      (specifier.startsWith('.') || specifier.startsWith('@/'))
    ) {
      specifiers.add(specifier);
    }
    match = regex.exec(content);
  }
  return [...specifiers];
}

function isInsideStringLiteral(content: string, index: number): boolean {
  const lineStart = content.lastIndexOf('\n', index) + 1;
  const prefix = content.slice(lineStart, index);
  let openQuote: string | null = null;

  for (let i = 0; i < prefix.length; i++) {
    const character = prefix[i];
    if (character === '\\') {
      i++;
      continue;
    }
    if (openQuote) {
      if (character === openQuote) openQuote = null;
    } else if (character === "'" || character === '"' || character === '`') {
      openQuote = character;
    }
  }

  return openQuote !== null;
}

function resolveImport(root: string, fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith('@/')) base = path.join(root, 'src', specifier.slice(2));
  else base = path.resolve(path.dirname(path.join(root, fromFile)), specifier);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx')
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return path.relative(root, candidate);
    }
  }
  return null;
}

function serverOnlyChain(
  root: string,
  imports: Map<string, ImportEdge[]>,
  file: string,
  seen = new Set<string>()
): string[] | null {
  if (seen.has(file)) return null;
  seen.add(file);
  const content = readFileSync(path.join(root, file), 'utf8');
  if (/^\s*\/\/\s*@server-only/m.test(content) || /import\s+['"]server-only['"]/.test(content)) {
    return [file];
  }
  for (const edge of imports.get(file) ?? []) {
    if (!edge.resolved) continue;
    const chain = serverOnlyChain(root, imports, edge.resolved, seen);
    if (chain) return [file, ...chain];
  }
  return null;
}

export function doctor(project: ProjectContext): DoctorReport {
  const { root, state } = project;
  const errors: string[] = [];
  const warnings: string[] = [];
  let manifests: ModuleManifest[] = [];
  try {
    manifests = installedManifests(project);
    const resolution = resolveModules(manifests, {
      foundationVersion: state.foundation.version,
      foundationName: state.foundation.name,
      availableProviders: Object.keys(PROVIDER_CATALOG),
      selectedIds: state.modules.map((record) => record.id)
    });
    if (!resolution.ok) errors.push(...resolution.errors.map((error) => `${error.code}: ${error.message}`));
    warnings.push(...resolution.warnings);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  const generated: DoctorReport['generated'] = [];
  const index = readGeneratedIndex(root);
  const composition = generateComposition({
    foundation: { name: state.foundation.name, version: state.foundation.version },
    modules: manifests,
    providerCatalog: PROVIDER_CATALOG,
    appConfig: project.config
  });
  if (!composition.ok) errors.push(...composition.errors);
  const expected = new Map(
    [...composition.files, ...generateRouteFiles(manifests, project.config)].map((file) => [file.path, hashContent(file.content)])
  );
  const requiresGeneratedComposition = usesGeneratedComposition(root);
  for (const [file, hash] of expected) {
    const absolute = path.join(root, file);
    if (!existsSync(absolute)) {
      if (requiresGeneratedComposition) generated.push({ path: file, status: 'missing' });
      continue;
    }
    if (hashFile(absolute) !== hash) generated.push({ path: file, status: 'stale' });
    else generated.push({ path: file, status: 'current' });
  }
  for (const entry of generated) {
    if (entry.status === 'missing') {
      errors.push(`Generated file missing: ${entry.path} (run starter generate)`);
    }
    if (entry.status === 'stale') {
      warnings.push(`Generated file out of date: ${entry.path} (run starter generate)`);
    }
  }
  for (const file of index.files) {
    if (!expected.has(file.path) && existsSync(path.join(root, file.path))) {
      warnings.push(`Stale generated file: ${file.path} (run starter generate)`);
    }
  }

  const requiredEnv = new Set(manifests.flatMap((manifest) => (manifest.env ?? []).filter((entry) => entry.required).map((entry) => entry.name)));
  const envText = [' .env.example', '.env.local', '.env']
    .map((file) => (existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), 'utf8') : ''))
    .join('\n');
  const missingEnv = [...requiredEnv].filter((name) => !new RegExp(`^${name}=`, 'm').test(envText)).sort();
  if (missingEnv.length > 0) warnings.push(`Missing environment variables: ${missingEnv.join(', ')}`);

  const architecture = scanArchitecture(root);
  if (!architecture.ok) errors.push(...architecture.issues.map((issue) => `${issue.rule}: ${issue.file}: ${issue.message}`));

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    modules: state.modules.map((record) => `${record.id}@${record.version}`),
    generated,
    env: { missing: missingEnv },
    architecture
  };
}

export interface GraphEdge {
  from: string;
  to: string;
  kind: 'requires' | 'optional';
}

export function moduleGraph(project: ProjectContext): { nodes: string[]; edges: GraphEdge[] } {
  const manifests = installedManifests(project);
  const installed = new Set(manifests.map((manifest) => manifest.id));
  const nodes = manifests.map((manifest) => manifest.id).sort();
  const edges: GraphEdge[] = [];
  for (const manifest of manifests) {
    for (const dependency of manifest.requires ?? []) {
      if (installed.has(dependency)) edges.push({ from: manifest.id, to: dependency, kind: 'requires' });
    }
    for (const dependency of manifest.optional ?? []) {
      if (installed.has(dependency)) edges.push({ from: manifest.id, to: dependency, kind: 'optional' });
    }
  }
  return { nodes, edges: edges.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)) };
}

export function availableModuleNames(registry: RegistryLoad): string[] {
  return registryModules(registry).map((item) => item.name);
}

export function createProject(
  targetDir: string,
  options: {
    preset: string;
    modules: string[];
    registryRoot?: string;
    dryRun?: boolean;
    force?: boolean;
    install?: boolean;
    projectName?: string;
  }
): { ok: boolean; errors: string[]; warnings: string[]; created: string[]; preset: string; modules: string[] } {
  const root = path.resolve(targetDir);
  const registry = loadRegistry(findRegistryRoot(FOUNDATION_ROOT, options.registryRoot));
  const preset = loadPreset(registry, options.preset);
  const selection = [...new Set([...preset.modules, ...options.modules])];

  // Resolve the complete graph before touching the target directory.
  try {
    const preflight = manifestsForSelection(registry, selection);
    const resolution = resolveModules(preflight.manifests, {
      foundationVersion: foundationVersion(),
      foundationName: FOUNDATION_NAME,
      availableProviders: Object.keys(PROVIDER_CATALOG),
      selectedIds: selection
    });
    if (!resolution.ok) {
      return {
        ok: false,
        errors: resolution.errors.map((error) => `${error.code}: ${error.message}`),
        warnings: resolution.warnings,
        created: [],
        preset: preset.name,
        modules: selection
      };
    }
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : String(error)],
      warnings: [],
      created: [],
      preset: preset.name,
      modules: selection
    };
  }

  if (existsSync(root) && readdirSync(root).length > 0 && !options.force) {
    return {
      ok: false,
      errors: [`Target directory is not empty: ${root} (use --force)`],
      warnings: [],
      created: [],
      preset: preset.name,
      modules: selection
    };
  }

  const templateRoot = path.join(import.meta.dir, 'templates', 'app');
  const files = renderTemplateTree(templateRoot, {
    __PROJECT_NAME__: options.projectName ?? path.basename(root),
    __FOUNDATION_NAME__: FOUNDATION_NAME,
    __FOUNDATION_VERSION__: foundationVersion(),
    __PRESET__: preset.name
  });

  if (options.dryRun) {
    return {
      ok: true,
      errors: [],
      warnings: [],
      created: files.map((file) => file.path),
      preset: preset.name,
      modules: selection
    };
  }

  mkdirSync(root, { recursive: true });
  for (const file of files) {
    const absolute = path.join(root, file.path);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, file.content, 'utf8');
  }
  const initialConfig: StarterAppConfig = appConfigSchema.parse({
    ...preset.appConfig
  });
  writeAppConfig(root, initialConfig);

  const state: StarterState = {
    schemaVersion: 1,
    foundation: {
      name: FOUNDATION_NAME,
      version: foundationVersion(),
      installedAt: new Date().toISOString(),
      cliVersion: CLI_VERSION
    },
    modules: [],
    presets: [preset.name],
    migrations: [],
    history: [
      {
        id: `create-${Date.now()}`,
        at: new Date().toISOString(),
        action: 'create',
        status: 'applied',
        details: `preset=${preset.name}`
      }
    ]
  };
  writeState(root, state);

  const project: ProjectContext = { root, registry, state, config: initialConfig };
  const install = installModules(project, selection, { force: options.force ?? false });
  if (!install.ok) {
    return { ok: false, errors: install.errors, warnings: install.warnings, created: files.map((file) => file.path), preset: preset.name, modules: selection };
  }
  const generate = regenerate(project);
  if (!generate.ok) {
    return { ok: false, errors: generate.errors, warnings: generate.warnings, created: files.map((file) => file.path), preset: preset.name, modules: selection };
  }

  return {
    ok: true,
    errors: [],
    warnings: [...install.warnings, ...generate.warnings],
    created: [...files.map((file) => file.path), ...generate.generated],
    preset: preset.name,
    modules: selection
  };
}

export function renderTemplateTree(
  templateRoot: string,
  tokens: Record<string, string>
): Array<{ path: string; content: string }> {
  const files: Array<{ path: string; content: string }> = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const absolute = path.join(dir, entry);
      if (statSync(absolute).isDirectory()) {
        walk(absolute);
        continue;
      }
      const relative = path.relative(templateRoot, absolute);
      const target = relative.endsWith('.tpl') ? relative.slice(0, -4) : relative;
      let content = readFileSync(absolute, 'utf8');
      for (const [token, value] of Object.entries(tokens)) {
        content = content.split(token).join(value);
      }
      files.push({ path: target, content });
    }
  };
  walk(templateRoot);
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export function scaffoldModule(
  registryRoot: string,
  input: {
    id: string;
    title: string;
    route?: string;
    capability?: string;
    requires?: string[];
  }
): { ok: boolean; errors: string[]; files: string[] } {
  const registry = loadRegistry(registryRoot);
  if (registry.index.items.some((item) => item.name === input.id)) {
    return { ok: false, errors: [`Registry already has an item named "${input.id}"`], files: [] };
  }
  const moduleDir = path.join(registry.root, 'modules', input.id);
  const filesDir = path.join(moduleDir, 'files');
  const routeId = input.id;
  const routePath = input.route ?? `/dashboard/${input.id}`;
  const capability = input.capability ?? input.id;
  const manifest = {
    id: input.id,
    version: '1.0.0',
    kind: 'feature',
    name: input.title,
    description: `${input.title} module generated by Starter.`,
    foundation: {
      name: FOUNDATION_NAME,
      compatibleRange: '^1.0.0',
      framework: 'next',
      router: 'app-router'
    },
    requires: input.requires && input.requires.length > 0 ? input.requires : ['dashboard'],
    optional: [],
    capabilities: [capability],
    conflicts: [],
    exports: [`@/modules/${input.id}`],
    routes: [{ id: routeId, path: routePath, kind: 'page', requiresAuth: true }],
    navigation: [
      {
        id: `${input.id}.main`,
        group: 'Workspace',
        title: input.title,
        url: routePath,
        order: 45
      }
    ],
    env: [],
    permissions: [],
    providers: [],
    migrations: [],
    install: [{ kind: 'file', description: `Install ${input.title}`, path: `src/modules/${input.id}` }],
    remove: [{ kind: 'file', description: `Remove ${input.title}`, path: `src/modules/${input.id}` }],
    extensionPoints: [],
    tests: [`${input.title} page renders`],
    tags: ['generated'],
    source: { type: 'registry', registry: 'starter' }
  };
  const index = registry.index;
  const item = {
    name: input.id,
    type: 'registry:block',
    title: input.title,
    description: `${input.title} module generated by Starter.`,
    version: '1.0.0',
    registryDependencies: ['@starter/dashboard@1.0.0'],
    files: [
      { path: `modules/${input.id}/files/index.ts`, target: `src/modules/${input.id}/index.ts`, type: 'registry:file' },
      {
        path: `modules/${input.id}/files/routes/${routeId}/page.tsx`,
        target: `src/modules/${input.id}/routes/${routeId}/page.tsx`,
        type: 'registry:file'
      }
    ],
    meta: { starter: { kind: 'module', manifest: `modules/${input.id}/module.json` } }
  };
  const created: string[] = [];
  mkdirSync(path.join(filesDir, 'routes', routeId), { recursive: true });
  writeFileSync(path.join(moduleDir, 'module.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  created.push(path.relative(registry.root, path.join(moduleDir, 'module.json')));
  writeFileSync(
    path.join(filesDir, 'index.ts'),
    `export const ${camel(input.id)}Module = { id: '${input.id}', version: '1.0.0', capabilities: ['${capability}'] as const };\n`,
    'utf8'
  );
  created.push(path.relative(registry.root, path.join(filesDir, 'index.ts')));
  writeFileSync(
    path.join(filesDir, 'routes', routeId, 'page.tsx'),
    `export default function ${pascal(input.id)}Page() {\n  return (\n    <div className='flex flex-col gap-2'>\n      <h1 className='text-2xl font-semibold'>${input.title}</h1>\n      <p className='text-muted-foreground'>Generated by the module system.</p>\n    </div>\n  );\n}\n`,
    'utf8'
  );
  created.push(path.relative(registry.root, path.join(filesDir, 'routes', routeId, 'page.tsx')));
  const nextIndex = { ...index, items: [...index.items, item] };
  writeFileSync(path.join(registry.root, 'registry.json'), `${JSON.stringify(nextIndex, null, 2)}\n`, 'utf8');
  created.push('registry.json');
  return { ok: true, errors: [], files: created };
}

function camel(input: string): string {
  return input.replace(/[-.]+(.)?/g, (_, chr: string | undefined) => (chr ? chr.toUpperCase() : ''));
}

function pascal(input: string): string {
  const value = camel(input);
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export interface BenchmarkResult {
  createMs: number;
  generateMs: number;
  installMs: number;
  generatedSourceBytes: number;
  installedModuleSourceBytes: number;
  moduleCount: number;
  routeFileCount: number;
}

function pruneEmptyParents(root: string, files: string[]): void {
  const rootResolved = path.resolve(root);
  const dirs = new Set(files.map((file) => path.dirname(path.join(rootResolved, file))));
  for (const start of dirs) {
    let current = start;
    while (
      current.startsWith(rootResolved + path.sep) &&
      existsSync(current) &&
      readdirSync(current).length === 0
    ) {
      rmSync(current, { recursive: true });
      current = path.dirname(current);
    }
  }
}

/** Measures the hot paths on a disposable project; never touches the caller's tree. */
export function benchmark(registryRoot?: string): BenchmarkResult {
  const temp = mkdtempSync(path.join(tmpdir(), 'starter-bench-'));
  const effectiveRegistry = registryRoot ?? findRegistryRoot(FOUNDATION_ROOT);
  try {
    const target = path.join(temp, 'app');
    const createStart = performance.now();
    const created = createProject(target, {
      preset: 'preset-saas-multitenant',
      modules: [],
      registryRoot: effectiveRegistry
    });
    const createMs = performance.now() - createStart;
    if (!created.ok) throw new Error(created.errors.join('; '));
    const project = loadProject(target, effectiveRegistry);
    const generateStart = performance.now();
    const generated = regenerate(project, { dryRun: true });
    const generateMs = performance.now() - generateStart;
    if (!generated.ok) throw new Error(generated.errors.join('; '));
    const installStart = performance.now();
    const installed = installModules(project, ['kanban'], {});
    const installMs = performance.now() - installStart;
    if (!installed.ok) throw new Error(installed.errors.join('; '));
    return {
      createMs,
      generateMs,
      installMs,
      generatedSourceBytes: directoryBytes(path.join(target, 'src/generated')),
      installedModuleSourceBytes: directoryBytes(path.join(target, 'src/modules')),
      moduleCount: project.state.modules.length,
      routeFileCount: listSourceFiles(target, 'src/app').length
    };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function directoryBytes(dir: string): number {  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const entry of readdirSync(dir)) {
    const absolute = path.join(dir, entry);
    total += statSync(absolute).isDirectory() ? directoryBytes(absolute) : statSync(absolute).size;
  }
  return total;
}
