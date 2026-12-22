import { readFileSync } from 'node:fs';
import path from 'node:path';
import { hashContent } from './checksum';
import { applyTransaction, type PlannedOperation, type TransactionResult } from './files';
import { compareSemver } from './semver';
import type {
  AppliedMigration,
  MigrationOperation,
  ModuleManifest,
  ModuleMigration
} from './types';

export interface MigrationCandidate {
  moduleId: string;
  installedVersion: string;
  targetVersion: string;
  migrations: ModuleMigration[];
}

export interface PendingMigration {
  moduleId: string;
  migration: ModuleMigration;
}

export interface MigrationPlan {
  ok: boolean;
  pending: PendingMigration[];
  alreadyApplied: string[];
  errors: string[];
  warnings: string[];
}

/**
 * Plans migrations for an upgrade window (installedVersion, targetVersion].
 * Applied ids are idempotent, migrations outside the window are ignored.
 */
export function planMigrations(
  candidates: MigrationCandidate[],
  applied: readonly AppliedMigration[]
): MigrationPlan {
  const appliedIds = new Set(applied.map((entry) => entry.id));
  const errors: string[] = [];
  const warnings: string[] = [];
  const pending: PendingMigration[] = [];
  const alreadyApplied: string[] = [];

  for (const candidate of candidates) {
    const sorted = [...candidate.migrations].toSorted(
      (a, b) => compareSemver(a.version, b.version) || a.id.localeCompare(b.id)
    );
    for (const migration of sorted) {
      if (appliedIds.has(migration.id)) {
        alreadyApplied.push(migration.id);
        continue;
      }
      if (compareSemver(migration.version, candidate.installedVersion) <= 0) continue;
      if (compareSemver(migration.version, candidate.targetVersion) > 0) continue;
      pending.push({ moduleId: candidate.moduleId, migration });
    }
  }

  // A module's migrations must be applied in order; report gaps in the plan.
  const byModule = new Map<string, PendingMigration[]>();
  for (const entry of pending) {
    const list = byModule.get(entry.moduleId) ?? [];
    list.push(entry);
    byModule.set(entry.moduleId, list);
  }
  for (const [moduleId, list] of byModule) {
    const versions = list.map((entry) => entry.migration.version);
    const unique = new Set(versions);
    if (unique.size !== versions.length) {
      warnings.push(
        `Module "${moduleId}" has multiple migrations for one version; order falls back to id.`
      );
    }
  }

  return { ok: errors.length === 0, pending, alreadyApplied, errors, warnings };
}

export interface MigrationRunOptions {
  root: string;
  dryRun?: boolean;
  force?: boolean;
}

export interface MigrationRunResult {
  ok: boolean;
  dryRun: boolean;
  applied: PendingMigration[];
  failed: PendingMigration[];
  skipped: PendingMigration[];
  transactions: TransactionResult[];
  errors: string[];
}

export function migrationOperations(
  root: string,
  moduleId: string,
  migration: ModuleMigration
): { operations: PlannedOperation[]; errors: string[] } {
  const operations: PlannedOperation[] = [];
  const errors: string[] = [];
  for (const op of migration.operations ?? []) {
    const planned = planOperation(root, moduleId, op);
    if ('error' in planned) errors.push(planned.error);
    else operations.push(...planned.operations);
  }
  return { operations, errors };
}

function planOperation(
  root: string,
  moduleId: string,
  op: MigrationOperation
): { operations: PlannedOperation[] } | { error: string } {
  const owner = `migration:${moduleId}`;
  switch (op.kind) {
    case 'write-file':
      return {
        operations: [
          {
            kind: 'write',
            path: op.path,
            content: op.content,
            expectedHash: op.expectedHash ?? null,
            owner
          }
        ]
      };
    case 'delete-file':
      return {
        operations: [{ kind: 'delete', path: op.path, expectedHash: op.expectedHash, owner }]
      };
    case 'append-line': {
      const file = path.join(root, op.path);
      let current: string;
      try {
        current = readFileSync(file, 'utf8');
      } catch {
        return { error: `append-line target is missing: ${op.path}` };
      }
      if ((op.once ?? true) && current.split('\n').some((line) => line === op.line)) {
        // Idempotent no-op: rewrite identical content.
        return {
          operations: [
            { kind: 'write', path: op.path, content: current, expectedHash: hashOf(current), owner }
          ]
        };
      }
      const next =
        current.endsWith('\n') || current === ''
          ? `${current}${op.line}\n`
          : `${current}\n${op.line}\n`;
      return {
        operations: [
          { kind: 'write', path: op.path, content: next, expectedHash: hashOf(current), owner }
        ]
      };
    }
    case 'rename': {
      const file = path.join(root, op.from);
      let current: string;
      try {
        current = readFileSync(file, 'utf8');
      } catch {
        return { error: `rename source is missing: ${op.from}` };
      }
      return {
        operations: [
          { kind: 'write', path: op.to, content: current, expectedHash: null, owner },
          { kind: 'delete', path: op.from, expectedHash: hashOf(current), owner }
        ]
      };
    }
    case 'package-dependency': {
      const pkgPath = path.join(root, 'package.json');
      let pkg: Record<string, unknown>;
      try {
        const parsed: unknown = JSON.parse(readFileSync(pkgPath, 'utf8'));
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          return { error: 'package.json is not an object' };
        }
        pkg = { ...parsed };
      } catch {
        return { error: 'package.json is missing or invalid' };
      }
      const key = op.dev ? 'devDependencies' : 'dependencies';
      const current = pkg[key];
      const deps: Record<string, string> = {};
      if (typeof current === 'object' && current !== null && !Array.isArray(current)) {
        for (const [name, value] of Object.entries(current)) {
          if (typeof value === 'string') deps[name] = value;
        }
      }
      deps[op.name] = op.range;
      pkg[key] = deps;
      return {
        operations: [
          {
            kind: 'write',
            path: 'package.json',
            content: `${JSON.stringify(pkg, null, 2)}\n`,
            expectedHash: hashOf(readFileSync(pkgPath, 'utf8')),
            owner
          }
        ]
      };
    }
    default: {
      const exhaustive: never = op;
      return { error: `Unsupported migration operation: ${JSON.stringify(exhaustive)}` };
    }
  }
}

function hashOf(content: string): string {
  return hashContent(content);
}

/**
 * Runs migrations one transaction at a time. A failure stops the run but keeps
 * successfully applied migrations; each migration has its own backup.
 */
export function runMigrations(
  plan: MigrationPlan,
  options: MigrationRunOptions
): MigrationRunResult {
  const { root, dryRun = false, force = false } = options;
  const applied: PendingMigration[] = [];
  const failed: PendingMigration[] = [];
  const skipped: PendingMigration[] = [];
  const transactions: TransactionResult[] = [];
  const errors: string[] = [...plan.errors];

  if (!plan.ok) {
    return { ok: false, dryRun, applied, failed, skipped, transactions, errors };
  }

  for (const entry of plan.pending) {
    const { operations, errors: opErrors } = migrationOperations(
      root,
      entry.moduleId,
      entry.migration
    );
    if (opErrors.length > 0) {
      errors.push(...opErrors.map((message) => `${entry.migration.id}: ${message}`));
      failed.push(entry);
      break;
    }
    const transaction = applyTransaction(operations, { root, dryRun, force });
    transactions.push(transaction);
    if (!transaction.ok) {
      errors.push(...transaction.errors.map((message) => `${entry.migration.id}: ${message}`));
      failed.push(entry);
      break;
    }
    if (transaction.results.every((result) => result.action === 'skipped')) {
      skipped.push(entry);
    } else {
      applied.push(entry);
    }
  }

  return { ok: failed.length === 0, dryRun, applied, failed, skipped, transactions, errors };
}

export function toAppliedMigration(
  entry: PendingMigration,
  at = new Date().toISOString()
): AppliedMigration {
  return {
    id: entry.migration.id,
    moduleId: entry.moduleId,
    version: entry.migration.version,
    appliedAt: at
  };
}

export function moduleMigrations(manifest: ModuleManifest): ModuleMigration[] {
  return manifest.migrations ?? [];
}
