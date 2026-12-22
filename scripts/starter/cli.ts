#!/usr/bin/env bun
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  availableModuleNames,
  benchmark,
  CLI_VERSION,
  createProject,
  doctor,
  installModules,
  loadProject,
  migrateModules,
  moduleGraph,
  regenerate,
  removeModules,
  scaffoldModule,
  upgradeModules,
  upgradeFoundationVersion,
  ResolutionError,
  findRegistryRoot,
  FOUNDATION_ROOT,
  type ProjectContext
} from './project';
import { generateApiClient } from './openapi';
import { buildSbom } from './sbom';
import {
  findItem,
  loadModuleManifest,
  loadRegistry,
  registryModules,
  registryPresets,
  registryProfiles,
  presetForProfile,
  type RegistryLoad
} from './registry';

export const EXIT = {
  ok: 0,
  error: 1,
  usage: 2,
  resolution: 3,
  migration: 4,
  validation: 5,
  conflict: 6
} as const;

export interface CliError {
  code: string;
  message: string;
}

export interface Envelope {
  ok: boolean;
  command: string;
  data?: unknown;
  errors: CliError[];
  warnings: string[];
  meta: { cliVersion: string; at: string; dryRun: boolean };
}

type FlagValue = string | string[] | boolean;

const BOOLEAN_FLAGS = new Set([
  'json',
  'dry-run',
  'force',
  'yes',
  'quiet',
  'no-install',
  'install',
  'help',
  'no-color'
]);

export interface ParsedArgs {
  positionals: string[];
  flags: Map<string, FlagValue>;
}

export function parseArgs(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags = new Map<string, FlagValue>();
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index] ?? '';
    if (!arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }
    const body = arg.slice(2);
    const eq = body.indexOf('=');
    const key = eq >= 0 ? body.slice(0, eq) : body;
    let value: FlagValue;
    if (eq >= 0) {
      value = body.slice(eq + 1);
    } else {
      const next = argv[index + 1];
      if (!BOOLEAN_FLAGS.has(key) && next !== undefined && !next.startsWith('--')) {
        value = next;
        index++;
      } else {
        value = true;
      }
    }
    const existing = flags.get(key);
    if (existing === undefined) flags.set(key, value);
    else if (Array.isArray(existing)) existing.push(String(value));
    else flags.set(key, [String(existing), String(value)]);
  }
  return { positionals, flags };
}

function flagString(flags: Map<string, FlagValue>, name: string): string | undefined {
  const value = flags.get(name);
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[value.length - 1];
  return undefined;
}

function flagBool(flags: Map<string, FlagValue>, name: string): boolean {
  const value = flags.get(name);
  if (value === true) return true;
  if (typeof value === 'string') return value !== 'false';
  return false;
}

function flagList(flags: Map<string, FlagValue>, name: string): string[] {
  const value = flags.get(name);
  if (value === undefined || value === true || value === false) return [];
  const list = Array.isArray(value) ? value : [value];
  return list.flatMap((entry) => entry.split(',')).map((entry) => entry.trim()).filter(Boolean);
}

function envelopeError(code: string, message: string): CliError {
  return { code, message };
}

function makeEnvelope(
  command: string,
  dryRun: boolean,
  ok: boolean,
  errors: CliError[],
  warnings: string[],
  data?: unknown
): Envelope {
  return {
    ok,
    command,
    ...(data !== undefined ? { data } : {}),
    errors,
    warnings,
    meta: { cliVersion: CLI_VERSION, at: new Date().toISOString(), dryRun }
  };
}

export interface RunResult {
  envelope: Envelope;
  exitCode: number;
}

export async function run(argv: string[], cwd = process.cwd()): Promise<RunResult> {
  const { positionals, flags } = parseArgs(argv);
  const dryRun = flagBool(flags, 'dry-run');
  const force = flagBool(flags, 'force');
  const root = path.resolve(cwd, flagString(flags, 'cwd') ?? '.');
  const registryRoot = flagString(flags, 'registry');
  const command = positionals[0] ?? 'help';
  const rest = positionals.slice(1);

  const projectOptions = { dryRun, force };

  try {
    switch (command) {
      case 'help':
      case '--help':
        return { envelope: makeEnvelope('help', false, true, [], [], { usage: HELP }), exitCode: EXIT.ok };
      case 'version':
        return {
          envelope: makeEnvelope('version', false, true, [], [], { cliVersion: CLI_VERSION }),
          exitCode: EXIT.ok
        };
      case 'create': {
        const target = rest[0];
        if (!target) {
          return {
            envelope: makeEnvelope('create', dryRun, false, [envelopeError('USAGE', 'Usage: starter create <directory> [--preset <name> | --profile <name>] [--module a,b] [--no-install]')], []),
            exitCode: EXIT.usage
          };
        }
        const profile = flagString(flags, 'profile');
        const presetFlag = flagString(flags, 'preset');
        if (profile && presetFlag) {
          return {
            envelope: makeEnvelope('create', dryRun, false, [envelopeError('USAGE', 'Use either --profile or --preset, not both')], []),
            exitCode: EXIT.usage
          };
        }
        const effectiveRegistryRoot = registryRoot ?? findRegistryRoot(FOUNDATION_ROOT);
        let preset = presetFlag ?? 'preset-minimal';
        if (profile) {
          try {
            preset = presetForProfile(loadRegistry(effectiveRegistryRoot), profile);
          } catch (error) {
            return {
              envelope: makeEnvelope('create', dryRun, false, [envelopeError('USAGE', error instanceof Error ? error.message : String(error))], []),
              exitCode: EXIT.usage
            };
          }
        }
        const modules = flagList(flags, 'module');
        const projectName = flagString(flags, 'name');
        const result = createProject(path.resolve(root, target), {
          preset,
          modules,
          registryRoot: effectiveRegistryRoot,
          dryRun,
          force,
          ...(projectName ? { projectName } : {})
        });
        let validation: unknown;
        let exitCode: number = result.ok ? EXIT.ok : EXIT.error;
        if (result.ok && !dryRun) {
          const project = loadProject(path.resolve(root, target), effectiveRegistryRoot);
          const report = doctor(project);
          validation = report;
          if (!report.ok) exitCode = EXIT.validation;
          if (flagBool(flags, 'install')) {
            const install = Bun.spawnSync({
              cmd: ['bun', 'install'],
              cwd: project.root,
              stdout: 'pipe',
              stderr: 'pipe'
            });
            if (install.exitCode !== 0) {
              return {
                envelope: makeEnvelope('create', dryRun, false, [envelopeError('INSTALL_FAILED', install.stderr.toString())], [], result),
                exitCode: EXIT.error
              };
            }
          }
        }
        return {
          envelope: makeEnvelope(
            'create',
            dryRun,
            result.ok && exitCode === EXIT.ok,
            result.errors.map((message) => envelopeError('CREATE_FAILED', message)),
            result.warnings,
            { ...result, validation }
          ),
          exitCode
        };
      }
      case 'add': {
        const project = loadProject(root, registryRoot);
        if (rest.length === 0) {
          return { envelope: makeEnvelope('add', dryRun, false, [envelopeError('USAGE', 'Usage: starter add <module...>')], []), exitCode: EXIT.usage };
        }
        const result = installModules(project, rest, projectOptions);
        if (result.ok && !dryRun) regenerate(project, projectOptions);
        return {
          envelope: makeEnvelope('add', dryRun, result.ok, result.errors.map((message) => envelopeError('INSTALL_FAILED', message)), result.warnings, result),
          exitCode: result.ok ? EXIT.ok : EXIT.conflict
        };
      }
      case 'remove':
      case 'rm': {
        const project = loadProject(root, registryRoot);
        if (rest.length === 0) {
          return { envelope: makeEnvelope('remove', dryRun, false, [envelopeError('USAGE', 'Usage: starter remove <module...>')], []), exitCode: EXIT.usage };
        }
        const result = removeModules(project, rest, projectOptions);
        if (result.ok && !dryRun) regenerate(project, projectOptions);
        return {
          envelope: makeEnvelope('remove', dryRun, result.ok, result.errors.map((message) => envelopeError('REMOVE_FAILED', message)), result.warnings, result),
          exitCode: result.ok ? EXIT.ok : EXIT.conflict
        };
      }
      case 'upgrade': {
        const project = loadProject(root, registryRoot);
        if (flagBool(flags, 'foundation')) {
          const result = upgradeFoundationVersion(project, projectOptions);
          return {
            envelope: makeEnvelope('upgrade foundation', dryRun, result.ok, result.errors.map((message) => envelopeError('UPGRADE_FAILED', message)), [], result),
            exitCode: result.ok ? EXIT.ok : EXIT.resolution
          };
        }
        const result = upgradeModules(project, rest, projectOptions);
        if (result.ok && !dryRun) regenerate(project, projectOptions);
        return {
          envelope: makeEnvelope('upgrade', dryRun, result.ok, result.errors.map((message) => envelopeError('UPGRADE_FAILED', message)), result.warnings, result),
          exitCode: result.ok ? EXIT.ok : EXIT.migration
        };
      }
      case 'migrate': {
        const project = loadProject(root, registryRoot);
        const result = migrateModules(project, projectOptions);
        return {
          envelope: makeEnvelope('migrate', dryRun, result.ok, result.errors.map((message) => envelopeError('MIGRATION_FAILED', message)), result.warnings, result),
          exitCode: result.ok ? EXIT.ok : EXIT.migration
        };
      }
      case 'generate': {
        if (rest[0] === 'client') {
          const specPath = rest[1];
          if (!specPath) {
            return {
              envelope: makeEnvelope('generate client', dryRun, false, [envelopeError('USAGE', 'Usage: starter generate client <openapi.json> [--out path]')], []),
              exitCode: EXIT.usage
            };
          }
          const absoluteSpec = path.resolve(root, specPath);
          const specRaw: unknown = JSON.parse(readFileSync(absoluteSpec, 'utf8'));
          const generated = generateApiClient(specRaw);
          const relativeOut = flagString(flags, 'out') ?? 'src/generated/api-client.ts';
          const absoluteOut = path.resolve(root, relativeOut);
          if (!dryRun) {
            mkdirSync(path.dirname(absoluteOut), { recursive: true });
            writeFileSync(absoluteOut, generated.content, 'utf8');
          }
          return {
            envelope: makeEnvelope('generate client', dryRun, true, [], [], {
              out: path.relative(root, absoluteOut),
              operations: generated.operations,
              types: generated.types,
              bytes: generated.content.length,
              written: !dryRun
            }),
            exitCode: EXIT.ok
          };
        }
        if (rest[0] === 'module') {
          const id = rest[1];
          if (!id) {
            return { envelope: makeEnvelope('generate module', dryRun, false, [envelopeError('USAGE', 'Usage: starter generate module <id> [--title T] [--route /path] [--capability c] [--requires a,b]')], []), exitCode: EXIT.usage };
          }
          const registry = loadRegistry(findRegistryRoot(root, registryRoot));
          const route = flagString(flags, 'route');
          const capability = flagString(flags, 'capability');
          const result = scaffoldModule(registry.root, {
            id,
            title: flagString(flags, 'title') ?? id,
            ...(route ? { route } : {}),
            ...(capability ? { capability } : {}),
            requires: flagList(flags, 'requires')
          });
          return {
            envelope: makeEnvelope('generate module', dryRun, result.ok, result.errors.map((message) => envelopeError('SCAFFOLD_FAILED', message)), [], result),
            exitCode: result.ok ? EXIT.ok : EXIT.error
          };
        }
        const project = loadProject(root, registryRoot);
        const result = regenerate(project, projectOptions);
        return {
          envelope: makeEnvelope('generate', dryRun, result.ok, result.errors.map((message) => envelopeError('GENERATE_FAILED', message)), result.warnings, result),
          exitCode: result.ok ? EXIT.ok : EXIT.conflict
        };
      }
      case 'list': {
        const project = loadProject(root, registryRoot);
        const installed = project.state.modules.map((record) => ({ id: record.id, version: record.version }));
        const installedIds = new Set(installed.map((entry) => entry.id));
        const available = availableModuleNames(project.registry)
          .filter((name) => !installedIds.has(name))
          .map((name) => ({ id: name }));
        const presets = registryPresets(project.registry).map((item) => item.name);
        const profiles = registryProfiles(project.registry);
        return {
          envelope: makeEnvelope('list', dryRun, true, [], [], { installed, available, presets, profiles }),
          exitCode: EXIT.ok
        };
      }
      case 'graph': {        const project = loadProject(root, registryRoot);
        const graph = moduleGraph(project);
        const format = flagString(flags, 'format') ?? 'text';
        const rendered =
          format === 'mermaid'
            ? renderMermaid(graph)
            : format === 'json'
              ? graph
              : renderTextGraph(graph);
        return { envelope: makeEnvelope('graph', dryRun, true, [], [], { format, graph: rendered }), exitCode: EXIT.ok };
      }
      case 'bench': {
        const result = benchmark(registryRoot);
        return {
          envelope: makeEnvelope('bench', dryRun, true, [], [], result),
          exitCode: EXIT.ok
        };
      }
      case 'sbom': {
        const sbom = buildSbom(root, CLI_VERSION);
        const out = flagString(flags, 'out');
        if (out) {
          const absoluteOut = path.resolve(root, out);
          mkdirSync(path.dirname(absoluteOut), { recursive: true });
          writeFileSync(absoluteOut, `${JSON.stringify(sbom, null, 2)}\n`, 'utf8');
        }
        return {
          envelope: makeEnvelope('sbom', dryRun, true, [], [], { ...sbom, out: out ?? null }),
          exitCode: EXIT.ok
        };
      }
      case 'doctor':
      case 'validate': {
        const project = loadProject(root, registryRoot);
        const report = doctor(project);
        return {
          envelope: makeEnvelope(command, dryRun, report.ok, report.errors.map((message) => envelopeError('VALIDATION', message)), report.warnings, report),
          exitCode: report.ok ? EXIT.ok : EXIT.validation
        };
      }
      case 'registry': {
        const registry = loadRegistry(findRegistryRoot(root, registryRoot));
        const sub = rest[0] ?? 'list';
        if (sub === 'list') {
          return {
            envelope: makeEnvelope('registry list', dryRun, true, [], [], {
              modules: registryModules(registry).map((item) => item.name),
              presets: registryPresets(registry).map((item) => item.name)
            }),
            exitCode: EXIT.ok
          };
        }
        if (sub === 'search') {
          const query = (rest[1] ?? '').toLowerCase();
          const matches = registry.index.items.filter(
            (item) => item.name.includes(query) || item.title.toLowerCase().includes(query)
          );
          return { envelope: makeEnvelope('registry search', dryRun, true, [], [], matches.map((item) => ({ name: item.name, title: item.title, description: item.description }))), exitCode: EXIT.ok };
        }
        if (sub === 'info') {
          const name = rest[1];
          if (!name) {
            return { envelope: makeEnvelope('registry info', dryRun, false, [envelopeError('USAGE', 'Usage: starter registry info <name>')], []), exitCode: EXIT.usage };
          }
          const item = findItem(registry, name);
          const manifest = item.meta?.starter?.kind === 'module' ? loadModuleManifest(registry, item) : null;
          return { envelope: makeEnvelope('registry info', dryRun, true, [], [], { item, manifest }), exitCode: EXIT.ok };
        }
        return { envelope: makeEnvelope('registry', dryRun, false, [envelopeError('USAGE', `Unknown registry subcommand: ${sub}`)], []), exitCode: EXIT.usage };
      }
      default:
        return {
          envelope: makeEnvelope(command, dryRun, false, [envelopeError('USAGE', `Unknown command: ${command}\n\n${HELP}`)], []),
          exitCode: EXIT.usage
        };
    }
  } catch (error) {
    if (error instanceof ResolutionError) {
      return {
        envelope: makeEnvelope(command, dryRun, false, [envelopeError('RESOLUTION', error.message)], [], { codes: error.codes }),
        exitCode: EXIT.resolution
      };
    }
    return {
      envelope: makeEnvelope(command, dryRun, false, [envelopeError('ERROR', error instanceof Error ? error.message : String(error))], []),
      exitCode: EXIT.error
    };
  }
}

function renderMermaid(graph: { nodes: string[]; edges: Array<{ from: string; to: string; kind: string }> }): string {
  const lines = ['graph TD'];
  for (const node of graph.nodes) lines.push(`  ${safeId(node)}["${node}"]`);
  for (const edge of graph.edges) {
    lines.push(`  ${safeId(edge.from)} ${edge.kind === 'optional' ? '-. optional .->' : '-->'} ${safeId(edge.to)}`);
  }
  return lines.join('\n');
}

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

function renderTextGraph(graph: { nodes: string[]; edges: Array<{ from: string; to: string; kind: string }> }): string {
  if (graph.nodes.length === 0) return '(no installed modules)';
  const lines: string[] = [];
  for (const node of graph.nodes) {
    const dependencies = graph.edges.filter((edge) => edge.from === node);
    if (dependencies.length === 0) lines.push(node);
    else lines.push(`${node} -> ${dependencies.map((edge) => `${edge.to}${edge.kind === 'optional' ? ' (optional)' : ''}`).join(', ')}`);
  }
  return lines.join('\n');
}

const HELP = `Starter CLI ${CLI_VERSION}

Usage: starter <command> [options]

Commands:
  create <dir>            Scaffold an application from a preset
  add <module...>         Install modules (dependencies resolved first)
  remove <module...>      Remove modules without deleting customized files
  upgrade [module...]     Apply migrations and update module files
  upgrade --foundation    Move the foundation lock to the CLI's foundation version
  migrate                 Apply pending migrations only
  generate                Regenerate route, navigation and provider composition
  generate module <id>    Scaffold a new registry module
  generate client <spec>  Generate a typed client from an OpenAPI document
  bench                   Measure create, generate and install timings
  sbom                    Emit a CycloneDX SBOM [--out path]
  list                    Show installed and available modules
  graph                   Print the module dependency graph
  doctor                  Validate manifests, generated files, env and boundaries
  registry [list|search|info]
  version                 Print the CLI version

Global options:
  --json                  Machine-readable output
  --dry-run               Plan without writing
  --force                 Overwrite conflicts (still backs up files)
  --cwd <dir>             Project directory (default: current)
  --registry <dir>        Registry directory (default: discovered)
  --preset <name>         Preset for create (default: preset-minimal)
  --profile <name>        Application profile for create (resolves to its preset)
  --module <a,b>          Extra modules for create
  --install               Run bun install after create

Exit codes: 0 ok, 1 error, 2 usage, 3 resolution, 4 migration, 5 validation, 6 conflict`;

export function printEnvelope(envelope: Envelope, json: boolean): void {
  if (json) {
    console.log(JSON.stringify(envelope, null, 2));
    return;
  }
  const mark = envelope.ok ? '✔' : '✖';
  console.log(`${mark} ${envelope.command}`);
  if (envelope.data !== undefined) printHumanData(envelope.command, envelope.data);
  for (const warning of envelope.warnings) console.warn(`! ${warning}`);
  for (const error of envelope.errors) console.error(`x ${error.code}: ${error.message}`);
}

function printHumanData(command: string, data: unknown): void {
  if (command === 'help') {
    const usage = (data as { usage?: string }).usage;
    if (usage) console.log(usage);
    return;
  }
  if (command === 'version') {
    console.log((data as { cliVersion: string }).cliVersion);
    return;
  }
  if (command === 'list') {
    const list = data as { installed: Array<{ id: string; version: string }>; available: Array<{ id: string }>; presets: string[]; profiles?: Record<string, string> };
    console.log('Installed:');
    for (const module of list.installed) console.log(`  ${module.id}@${module.version}`);
    if (list.installed.length === 0) console.log('  (none)');
    console.log('Available:');
    for (const module of list.available) console.log(`  ${module.id}`);
    console.log(`Presets: ${list.presets.join(', ')}`);
    if (list.profiles && Object.keys(list.profiles).length > 0) {
      console.log(`Profiles: ${Object.entries(list.profiles).map(([profile, preset]) => `${profile}=${preset}`).join(', ')}`);
    }
    return;
  }
  if (command === 'graph') {
    const graph = data as { format: string; graph: unknown };
    console.log(typeof graph.graph === 'string' ? graph.graph : JSON.stringify(graph.graph, null, 2));
    return;
  }
  if (command === 'doctor' || command === 'validate') {
    const report = data as { modules: string[]; generated: Array<{ path: string; status: string }>; env: { missing: string[] }; architecture: { issues: Array<{ file: string; message: string }> } };
    console.log(`Modules: ${report.modules.join(', ') || '(none)'}`);
    for (const file of report.generated) console.log(`  ${file.status === 'current' ? '✔' : '!'} ${file.path} (${file.status})`);
    if (report.env.missing.length > 0) console.log(`Missing env: ${report.env.missing.join(', ')}`);
    for (const issue of report.architecture.issues) console.log(`  x ${issue.file}: ${issue.message}`);
    return;
  }
  if (command === 'create') {
    const result = data as { preset: string; modules: string[]; created: string[] };
    console.log(`Preset: ${result.preset}`);
    console.log(`Modules: ${result.modules.join(', ')}`);
    console.log(`Created ${result.created.length} files`);
    return;
  }
  if (command === 'add' || command === 'remove' || command === 'upgrade' || command === 'generate') {
    const result = data as { changes?: Array<{ moduleId: string; action: string; files: string[] }>; generated?: string[]; installed?: string[]; upgraded?: Array<{ id: string; from: string; to: string }> };
    for (const change of result.changes ?? []) console.log(`  ${change.action} ${change.moduleId} (${change.files.length} files)`);
    for (const entry of result.upgraded ?? []) console.log(`  ${entry.id}: ${entry.from} -> ${entry.to}`);
    for (const file of result.generated ?? []) console.log(`  generated ${file}`);
    return;
  }
  if (command === 'migrate') {
    const result = data as { pending: Array<{ id: string; version: string }>; dryRun: boolean };
    for (const migration of result.pending) console.log(`  ${result.dryRun ? 'would apply' : 'applied'} ${migration.id} (${migration.version})`);
    if (result.pending.length === 0) console.log('  no pending migrations');
    return;
  }
  if (command === 'registry list') {
    const result = data as { modules: string[]; presets: string[] };
    console.log(`Modules: ${result.modules.join(', ')}`);
    console.log(`Presets: ${result.presets.join(', ')}`);
    return;
  }
  console.log(JSON.stringify(data, null, 2));
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const { envelope, exitCode } = await run(argv);
  const json = parseArgs(argv).flags.get('json') === true;
  printEnvelope(envelope, json);
  return exitCode;
}

if (import.meta.main) {
  process.exit(await main());
}
