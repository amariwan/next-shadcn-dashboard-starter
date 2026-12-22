import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { parseManifest } from '../../src/lib/modules/resolve';
import type { ModuleManifest } from '../../src/lib/modules/types';

export const registryFileSchema = z.object({
  path: z.string().min(1),
  target: z.string().min(1),
  type: z.string().optional()
});

export const registryItemSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  version: z.string().optional(),
  dependencies: z.array(z.string()).default([]),
  devDependencies: z.array(z.string()).default([]),
  registryDependencies: z.array(z.string()).default([]),
  files: z.array(registryFileSchema).default([]),
  meta: z
    .object({
      starter: z
        .object({
          kind: z.enum(['module', 'preset', 'theme', 'config']).optional(),
          manifest: z.string().optional(),
          preset: z.string().optional()
        })
        .optional()
    })
    .optional()
});

export const registryIndexSchema = z.object({
  $schema: z.string().optional(),
  name: z.string().min(1),
  homepage: z.string().optional(),
  version: z.string().optional(),
  items: z.array(registryItemSchema)
});

export type RegistryFile = z.infer<typeof registryFileSchema>;
export type RegistryItem = z.infer<typeof registryItemSchema>;
export type RegistryIndex = z.infer<typeof registryIndexSchema>;

export interface RegistryLoad {
  root: string;
  index: RegistryIndex;
}

export function loadRegistry(root: string): RegistryLoad {
  const file = path.join(root, 'registry.json');
  if (!existsSync(file)) throw new Error(`Registry index not found: ${file}`);
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const index = registryIndexSchema.parse(parsed);
  return { root, index };
}

export function findItem(registry: RegistryLoad, name: string): RegistryItem {
  const clean = stripNamespace(name);
  const item = registry.index.items.find((entry) => entry.name === clean);
  if (!item) throw new Error(`Registry item not found: ${name}`);
  return item;
}

export function stripNamespace(spec: string): string {
  const withoutRegistry = spec.startsWith('@') ? spec.slice(spec.indexOf('/') + 1) : spec;
  return withoutRegistry.split('@')[0] ?? withoutRegistry;
}

export interface ParsedDependency {
  registry: string;
  name: string;
  version: string | null;
}

export function parseDependency(spec: string): ParsedDependency {
  const match = /^@([a-z0-9-]+)\/([a-z0-9._-]+)(?:@(.+))?$/.exec(spec);
  if (!match) {
    return { registry: 'starter', name: spec, version: null };
  }
  const [, registry = 'starter', name = spec, version] = match;
  return { registry, name, version: version ?? null };
}

export interface ResolvedItem {
  order: string[];
  items: RegistryItem[];
}

/**
 * Resolves an item plus its registryDependencies depth-first with cycle and
 * missing-item detection. Versions are pinned when the dependency declares one.
 */
export function resolveRegistryItem(
  registry: RegistryLoad,
  name: string,
  pinned: Record<string, string> = {}
): ResolvedItem {
  const order: string[] = [];
  const items: RegistryItem[] = [];
  const visiting = new Set<string>();
  const done = new Set<string>();

  function visit(spec: string, stack: string[]): void {
    const { name: itemName, version } = parseDependency(spec);
    if (visiting.has(itemName)) {
      throw new Error(`Circular registry dependency: ${[...stack, itemName].join(' -> ')}`);
    }
    if (done.has(itemName)) return;
    const item = findItem(registry, itemName);
    const expected = version ?? pinned[itemName];
    if (expected && item.version && expected !== item.version) {
      throw new Error(
        `Version mismatch for ${itemName}: requested ${expected}, registry provides ${item.version}`
      );
    }
    visiting.add(itemName);
    for (const dependency of item.registryDependencies) {
      visit(dependency, [...stack, itemName]);
    }
    visiting.delete(itemName);
    done.add(itemName);
    order.push(itemName);
    items.push(item);
  }

  visit(name, []);
  return { order, items };
}

export function loadModuleManifest(
  registry: RegistryLoad,
  item: RegistryItem
): ModuleManifest {
  const manifestPath = item.meta?.starter?.manifest;
  if (!manifestPath) throw new Error(`Registry item "${item.name}" has no Starter manifest`);
  const file = path.join(registry.root, manifestPath);
  if (!existsSync(file)) throw new Error(`Module manifest not found: ${file}`);
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const result = parseManifest(parsed);
  if (!result.ok) {
    throw new Error(
      `Invalid manifest for "${item.name}": ${result.errors.map((error) => error.message).join('; ')}`
    );
  }
  return result.manifest;
}

export interface PresetDefinition {
  name: string;
  title: string;
  description: string;
  modules: string[];
  appConfig?: Record<string, unknown> | undefined;
  /** Application profiles this preset composes, if any. */
  profiles?: string[] | undefined;
}

export function loadPreset(registry: RegistryLoad, name: string): PresetDefinition {
  const item = findItem(registry, name);
  const presetPath = item.meta?.starter?.preset;
  if (!presetPath) throw new Error(`Registry item "${name}" is not a preset`);
  const file = path.join(registry.root, presetPath);
  if (!existsSync(file)) throw new Error(`Preset file not found: ${file}`);
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const schema = z.object({
    name: z.string().min(1),
    title: z.string().min(1),
    description: z.string().min(1),
    modules: z.array(z.string().min(1)),
    appConfig: z.record(z.string(), z.unknown()).optional(),
    profiles: z.array(z.string().min(1)).optional()
  });
  return schema.parse(parsed);
}

/**
 * Resolve an application profile to the preset that composes it. Presets
 * declare their profiles, so the registry stays the single source of truth and
 * a profile can never silently mean "navigation filter only".
 */
export function presetForProfile(registry: RegistryLoad, profile: string): string {
  const matches = registryPresets(registry).flatMap((item) => {
    const preset = loadPreset(registry, item.name);
    return preset.profiles?.includes(profile) ? [item.name] : [];
  });
  if (matches.length === 0) throw new Error(`No preset composes application profile "${profile}"`);
  if (matches.length > 1) {
    throw new Error(`Profile "${profile}" is claimed by multiple presets: ${matches.join(', ')}`);
  }
  return matches[0] as string;
}

/** Map every declared profile to its preset for `starter list`. */
export function registryProfiles(registry: RegistryLoad): Record<string, string> {
  const profiles: Record<string, string> = {};
  for (const item of registryPresets(registry)) {
    const preset = loadPreset(registry, item.name);
    for (const profile of preset.profiles ?? []) {
      profiles[profile] = item.name;
    }
  }
  return profiles;
}

export function registryModules(registry: RegistryLoad): RegistryItem[] {
  return registry.index.items.filter((item) => item.meta?.starter?.kind === 'module');
}

export function registryPresets(registry: RegistryLoad): RegistryItem[] {
  return registry.index.items.filter((item) => item.meta?.starter?.kind === 'preset');
}

export function registryThemes(registry: RegistryLoad): RegistryItem[] {
  return registry.index.items.filter((item) => item.meta?.starter?.kind === 'theme');
}
