import { moduleManifestSchema } from './schema';
import { satisfiesRange } from './semver';
import type { ModuleManifest, ModuleResolutionError, ModuleResolutionResult } from './types';

interface ResolveOptions {
  foundationVersion?: string;
  foundationName?: string;
  availableProviders?: string[];
  selectedIds?: string[];
}

function err(
  code: ModuleResolutionError['code'],
  message: string,
  moduleId?: string,
  details?: Record<string, unknown>
): ModuleResolutionError {
  const error: ModuleResolutionError = { code, message };
  if (moduleId !== undefined) error.moduleId = moduleId;
  if (details !== undefined) error.details = details;
  return error;
}

function normalize(manifest: ModuleManifest): ModuleManifest {
  return {
    ...manifest,
    requires: [...new Set(manifest.requires ?? [])].toSorted(),
    optional: [...new Set(manifest.optional ?? [])].toSorted(),
    capabilities: [...new Set(manifest.capabilities ?? [])].toSorted(),
    conflicts: [...new Set(manifest.conflicts ?? [])].toSorted(),
    permissions: [...new Set(manifest.permissions ?? [])].toSorted(),
    providers: [...new Set(manifest.providers ?? [])].toSorted(),
    routes: [...(manifest.routes ?? [])].toSorted((a, b) => a.id.localeCompare(b.id)),
    navigation: [...(manifest.navigation ?? [])].toSorted((a, b) => a.id.localeCompare(b.id)),
    env: [...(manifest.env ?? [])].toSorted((a, b) => a.name.localeCompare(b.name))
  };
}

export function parseManifest(
  input: unknown
): { ok: true; manifest: ModuleManifest } | { ok: false; errors: ModuleResolutionError[] } {
  const parsed = moduleManifestSchema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message
    }));
    const id =
      typeof input === 'object' && input !== null && 'id' in input && typeof input.id === 'string'
        ? input.id
        : undefined;
    return {
      ok: false,
      errors: [
        err(
          'MANIFEST_INVALID',
          `Invalid module manifest: ${issues.map((i) => `${i.path}: ${i.message}`).join('; ')}`,
          id,
          { issues }
        )
      ]
    };
  }
  return { ok: true, manifest: normalize(parsed.data) };
}

export function resolveModules(
  inputs: unknown[],
  options: ResolveOptions = {}
): ModuleResolutionResult {
  const errors: ModuleResolutionError[] = [];
  const warnings: string[] = [];
  const manifests: ModuleManifest[] = [];
  const seen = new Set<string>();

  for (const input of inputs) {
    const parsed = parseManifest(input);
    if (!parsed.ok) {
      errors.push(...parsed.errors);
      continue;
    }
    const m = parsed.manifest;
    if (seen.has(m.id)) {
      errors.push(err('DUPLICATE_MODULE', `Duplicate module id "${m.id}"`, m.id));
      continue;
    }
    seen.add(m.id);
    manifests.push(m);
  }

  const byId = new Map(manifests.map((m) => [m.id, m]));
  const foundationName = options.foundationName ?? 'next-shadcn-dashboard-starter';
  const foundationVersion = options.foundationVersion ?? '0.0.0';

  // selection: if selectedIds provided, include them + transitive required deps
  let selected = new Set<string>(
    options.selectedIds && options.selectedIds.length > 0
      ? options.selectedIds
      : manifests.map((m) => m.id)
  );
  // validate selected exist
  for (const id of selected) {
    if (!byId.has(id))
      errors.push(err('MODULE_NOT_FOUND', `Selected module "${id}" was not found`, id));
  }
  // include required deps transitively
  const includeQueue = [...selected];
  while (includeQueue.length > 0) {
    const id = includeQueue.pop();
    if (!id) continue;
    const m = byId.get(id);
    if (!m) continue;
    for (const dep of m.requires ?? []) {
      if (!selected.has(dep)) {
        selected.add(dep);
        includeQueue.push(dep);
      }
      if (!byId.has(dep)) {
        errors.push(
          err('MISSING_DEPENDENCY', `Module "${m.id}" requires missing dependency "${dep}"`, m.id, {
            dependency: dep
          })
        );
      }
    }
  }

  const active = manifests.filter((m) => selected.has(m.id));

  // foundation compatibility
  for (const m of active) {
    if (m.foundation.name !== foundationName) {
      errors.push(
        err(
          'INCOMPATIBLE_FOUNDATION',
          `Module "${m.id}" targets foundation "${m.foundation.name}" but current foundation is "${foundationName}"`,
          m.id
        )
      );
    }
    if (!satisfiesRange(foundationVersion, m.foundation.compatibleRange)) {
      errors.push(
        err(
          'INCOMPATIBLE_FOUNDATION',
          `Module "${m.id}" requires foundation ${m.foundation.compatibleRange} but current version is ${foundationVersion}`,
          m.id,
          {
            compatibleRange: m.foundation.compatibleRange,
            foundationVersion
          }
        )
      );
    }
  }

  // providers
  const availableProviders = new Set(options.availableProviders ?? []);
  for (const m of active) {
    for (const p of m.providers ?? []) {
      // provider can be satisfied by a selected module capability or explicit provider name
      const satisfiedByCapability = active.some(
        (other) => (other.capabilities ?? []).includes(p) || other.id === p
      );
      if (!availableProviders.has(p) && !satisfiedByCapability) {
        errors.push(
          err(
            'MISSING_PROVIDER',
            `Module "${m.id}" requires provider "${p}" which is not available`,
            m.id,
            { provider: p }
          )
        );
      }
    }
  }

  // route conflicts
  const routeOwners = new Map<string, string>();
  for (const m of active) {
    for (const route of m.routes ?? []) {
      const key = `${route.kind}:${route.path}`;
      const prev = routeOwners.get(key);
      if (prev) {
        errors.push(
          err(
            'DUPLICATE_ROUTE',
            `Route conflict: "${route.path}" (${route.kind}) is declared by "${prev}" and "${m.id}"`,
            m.id,
            { route: key, other: prev }
          )
        );
      } else {
        routeOwners.set(key, m.id);
      }
    }
  }

  // capability conflicts
  const capOwners = new Map<string, string>();
  for (const m of active) {
    for (const cap of m.capabilities ?? []) {
      const prev = capOwners.get(cap);
      if (prev && prev !== m.id) {
        // duplicate capability is a conflict only when both selected; treat as conflict
        errors.push(
          err(
            'CAPABILITY_CONFLICT',
            `Capability "${cap}" is provided by both "${prev}" and "${m.id}"`,
            m.id,
            { capability: cap, other: prev }
          )
        );
      } else {
        capOwners.set(cap, m.id);
      }
    }
  }
  // explicit conflicts
  for (const m of active) {
    for (const conflict of m.conflicts ?? []) {
      if (selected.has(conflict)) {
        errors.push(
          err(
            'CAPABILITY_CONFLICT',
            `Module "${m.id}" conflicts with selected module/capability "${conflict}"`,
            m.id,
            { conflict }
          )
        );
      }
      // conflict may reference a capability
      const capOwner = capOwners.get(conflict);
      if (capOwner && capOwner !== m.id) {
        errors.push(
          err(
            'CAPABILITY_CONFLICT',
            `Module "${m.id}" conflicts with capability "${conflict}" provided by "${capOwner}"`,
            m.id,
            { conflict, provider: capOwner }
          )
        );
      }
    }
  }

  // dependency graph / cycle detection (topological sort)
  const activeIds = active.map((m) => m.id).toSorted();
  const deps = new Map<string, string[]>();
  for (const m of active) {
    const d = (m.requires ?? []).filter((dep) => selected.has(dep));
    // optional deps that are selected also create ordering edge
    for (const dep of m.optional ?? []) {
      if (selected.has(dep)) d.push(dep);
    }
    deps.set(m.id, [...new Set(d)].toSorted());
  }

  const temp = new Set<string>();
  const perm = new Set<string>();
  const order: string[] = [];
  const cyclePath: string[] = [];

  function visit(id: string, stack: string[]): boolean {
    if (perm.has(id)) return false;
    if (temp.has(id)) {
      const idx = stack.indexOf(id);
      cyclePath.push(...stack.slice(idx), id);
      return true;
    }
    temp.add(id);
    for (const dep of deps.get(id) ?? []) {
      if (visit(dep, [...stack, id])) return true;
    }
    temp.delete(id);
    perm.add(id);
    order.push(id);
    return false;
  }

  for (const id of activeIds) {
    if (visit(id, [])) break;
  }
  if (cyclePath.length > 0) {
    errors.push(
      err(
        'CIRCULAR_DEPENDENCY',
        `Circular dependency detected: ${cyclePath.join(' -> ')}`,
        cyclePath[0],
        { cycle: cyclePath }
      )
    );
  }

  // missing optional warnings
  for (const m of active) {
    for (const dep of m.optional ?? []) {
      if (!byId.has(dep))
        warnings.push(`Module "${m.id}" has optional dependency "${dep}" which is not installed.`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  const ordered = order
    .map((id) => byId.get(id))
    .filter((manifest): manifest is ModuleManifest => manifest !== undefined);
  return { ok: true, order, manifests: ordered, warnings };
}
