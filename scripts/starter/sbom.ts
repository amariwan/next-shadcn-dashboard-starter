import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface SbomHash {
  alg: 'SHA-256';
  content: string;
}

export interface SbomComponent {
  type: 'library';
  name: string;
  version: string;
  purl: string;
  scope: 'required' | 'optional';
  hashes?: SbomHash[];
}

export interface Sbom {
  bomFormat: 'CycloneDX';
  specVersion: '1.5';
  serialNumber: string;
  version: 1;
  metadata: {
    timestamp: string;
    tools: Array<{ vendor: string; name: string; version: string }>;
    component: { type: 'application'; name: string; version: string };
  };
  components: SbomComponent[];
}

interface PackageJson {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

interface StateFile {
  modules?: Array<{ id: string; version: string; checksum?: string }>;
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function buildSbom(root: string, cliVersion = '1.0.0', timestamp = new Date().toISOString()): Sbom {
  const pkgRaw = readJson(path.join(root, 'package.json'));
  const pkg: PackageJson = isRecord(pkgRaw)
    ? {
        ...(typeof pkgRaw.name === 'string' ? { name: pkgRaw.name } : {}),
        ...(typeof pkgRaw.version === 'string' ? { version: pkgRaw.version } : {}),
        ...(isRecord(pkgRaw.dependencies) ? { dependencies: stringRecord(pkgRaw.dependencies) } : {}),
        ...(isRecord(pkgRaw.devDependencies) ? { devDependencies: stringRecord(pkgRaw.devDependencies) } : {})
      }
    : {};

  const components: SbomComponent[] = [];
  for (const [name, range] of Object.entries(pkg.dependencies ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    components.push({
      type: 'library',
      name,
      version: cleanRange(range),
      purl: `pkg:npm/${encodeURIComponent(name)}@${cleanRange(range)}`,
      scope: 'required'
    });
  }
  for (const [name, range] of Object.entries(pkg.devDependencies ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    components.push({
      type: 'library',
      name,
      version: cleanRange(range),
      purl: `pkg:npm/${encodeURIComponent(name)}@${cleanRange(range)}`,
      scope: 'optional'
    });
  }

  const stateFile = path.join(root, '.starter', 'state.json');
  if (existsSync(stateFile)) {
    const stateRaw = readJson(stateFile);
    const state: StateFile = isRecord(stateRaw)
      ? {
          ...(Array.isArray(stateRaw.modules)
            ? {
                modules: stateRaw.modules.filter(isRecord).flatMap((entry) => {
                  if (typeof entry.id !== 'string' || typeof entry.version !== 'string') return [];
                  return [
                    {
                      id: entry.id,
                      version: entry.version,
                      ...(typeof entry.checksum === 'string' ? { checksum: entry.checksum } : {})
                    }
                  ];
                })
              }
            : {})
        }
      : {};
    for (const module of state.modules ?? []) {
      components.push({
        type: 'library',
        name: `starter-module-${module.id}`,
        version: module.version,
        purl: `pkg:generic/starter/${module.id}@${module.version}`,
        scope: 'required',
        ...(module.checksum ? { hashes: [{ alg: 'SHA-256', content: module.checksum }] } : {})
      });
    }
  }

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${stableUuid(`${pkg.name ?? 'app'}-${timestamp}`)}`,
    version: 1,
    metadata: {
      timestamp,
      tools: [{ vendor: 'Starter', name: 'starter', version: cliVersion }],
      component: {
        type: 'application',
        name: pkg.name ?? 'starter-app',
        version: pkg.version ?? '0.0.0'
      }
    },
    components
  };
}

function stringRecord(value: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') result[key] = entry;
  }
  return result;
}

function cleanRange(range: string): string {
  return range.replace(/^[\^~>=<]+/, '').split(' ')[0] ?? range;
}

/** Deterministic UUID-shaped serial from a seed (no crypto randomness in SBOMs). */
function stableUuid(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < seed.length; i++) {
    const code = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + code, 0x85ebca6b) >>> 0;
  }
  const hex = (value: number): string => value.toString(16).padStart(8, '0');
  const raw = `${hex(h1)}${hex(h2)}${hex(h1 ^ h2)}${hex((h1 + h2) >>> 0)}`;
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-5${raw.slice(13, 16)}-a${raw.slice(17, 20)}-${raw.slice(20, 32)}`;
}
