import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { AxvoraState, FoundationLock, InstalledModuleRecord } from './types';

const installedModuleSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1),
  source: z.enum(['local', 'registry']),
  installedAt: z.string().min(1),
  manifestPath: z.string().optional(),
  checksum: z.string().optional(),
  ownedFiles: z.array(z.string()).optional(),
  customizedFiles: z.array(z.string()).optional(),
  files: z.array(z.object({ path: z.string().min(1), hash: z.string().min(1) })).optional()
});

const stateSchema = z.object({
  schemaVersion: z.literal(1),
  foundation: z.object({
    name: z.string().min(1),
    version: z.string().min(1),
    installedAt: z.string().min(1),
    cliVersion: z.string().optional()
  }),
  modules: z.array(installedModuleSchema).default([]),
  presets: z.array(z.string()).optional(),
  migrations: z
    .array(
      z.object({
        id: z.string().min(1),
        moduleId: z.string().min(1),
        version: z.string().min(1),
        appliedAt: z.string().min(1)
      })
    )
    .default([]),
  history: z
    .array(
      z.object({
        id: z.string().min(1),
        at: z.string().min(1),
        action: z.enum(['install', 'remove', 'upgrade', 'migrate', 'create', 'preset']),
        moduleId: z.string().optional(),
        fromVersion: z.string().optional(),
        toVersion: z.string().optional(),
        status: z.enum(['applied', 'failed', 'dry-run']),
        details: z.string().optional()
      })
    )
    .default([])
});

export const DEFAULT_STATE_PATH = '.axvora/state.json';

export function getStatePath(root = process.cwd()): string {
  return path.join(root, DEFAULT_STATE_PATH);
}

export function readFoundationLock(root = process.cwd()): FoundationLock {
  const pkgPath = path.join(root, 'package.json');
  const parsed: unknown = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const pkg = typeof parsed === 'object' && parsed !== null ? parsed : {};
  const name = 'name' in pkg && typeof pkg.name === 'string' ? pkg.name : 'unknown-foundation';
  const version = 'version' in pkg && typeof pkg.version === 'string' ? pkg.version : '0.0.0';
  return {
    name,
    version,
    installedAt: new Date(0).toISOString()
  };
}

export function createDefaultState(root = process.cwd()): AxvoraState {
  const foundation = readFoundationLock(root);
  foundation.installedAt = new Date().toISOString();
  return {
    schemaVersion: 1,
    foundation,
    modules: [],
    presets: [],
    migrations: [],
    history: []
  };
}

export function readState(root = process.cwd()): AxvoraState {
  const file = getStatePath(root);
  if (!existsSync(file)) return createDefaultState(root);
  const raw = JSON.parse(readFileSync(file, 'utf8')) as unknown;
  const parsed = stateSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Invalid AXVORA state at ${file}: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`
    );
  }
  return parsed.data;
}

export function writeState(root = process.cwd(), state: AxvoraState): void {
  const file = getStatePath(root);
  mkdirSync(path.dirname(file), { recursive: true });
  const parsed = stateSchema.parse(state);
  writeFileSync(file, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
}

export function upsertInstalledModule(
  state: AxvoraState,
  record: InstalledModuleRecord
): AxvoraState {
  const modules = state.modules.filter((m) => m.id !== record.id);
  modules.push(record);
  modules.sort((a, b) => a.id.localeCompare(b.id));
  return { ...state, modules };
}

export function removeInstalledModule(state: AxvoraState, moduleId: string): AxvoraState {
  return { ...state, modules: state.modules.filter((m) => m.id !== moduleId) };
}

export function recordHistory(
  state: AxvoraState,
  entry: AxvoraState['history'][number]
): AxvoraState {
  return { ...state, history: [...state.history, entry] };
}
