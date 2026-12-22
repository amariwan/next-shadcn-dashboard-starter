import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { hashContent, hashFile } from './checksum';

export interface PlannedWrite {
  kind: 'write';
  path: string;
  content: string;
  /** Hash of the file the operation was planned against; null means "must not exist". */
  expectedHash: string | null;
  owner?: string;
}

export interface PlannedDelete {
  kind: 'delete';
  path: string;
  expectedHash: string;
  owner?: string;
}

export type PlannedOperation = PlannedWrite | PlannedDelete;

export type OperationAction = 'created' | 'updated' | 'deleted' | 'skipped' | 'conflict';

export interface OperationResult {
  path: string;
  action: OperationAction;
  reason?: string;
  backupPath?: string;
}

export interface TransactionOptions {
  root: string;
  force?: boolean;
  dryRun?: boolean;
  backupDir?: string;
}

export interface TransactionResult {
  ok: boolean;
  dryRun: boolean;
  results: OperationResult[];
  errors: string[];
  backupDir: string | null;
}

interface BackupEntry {
  relativePath: string;
  backupPath: string;
}

function resolveInside(root: string, relative: string): string {
  const resolved = path.resolve(root, relative);
  const rootResolved = path.resolve(root);
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) {
    throw new Error(`Path escapes project root: ${relative}`);
  }
  return resolved;
}

/**
 * Applies a set of file operations atomically from the caller's perspective:
 * every existing file is backed up first, conflicts abort the entire set, and
 * a failure rolls back created/updated/deleted files from the backup.
 */
export function applyTransaction(
  operations: readonly PlannedOperation[],
  options: TransactionOptions
): TransactionResult {
  const { root, force = false, dryRun = false } = options;
  const errors: string[] = [];
  const results: OperationResult[] = [];

  const planned: Array<{
    op: PlannedOperation;
    action: 'created' | 'updated' | 'deleted' | 'skipped';
  }> = [];

  for (const op of operations) {
    const absolute = resolveInside(root, op.path);
    const current = hashFile(absolute);
    if (op.kind === 'write') {
      if (op.expectedHash === null) {
        if (current !== null && !force) {
          errors.push(`Refusing to overwrite unowned file: ${op.path}`);
          results.push({ path: op.path, action: 'conflict', reason: 'file already exists' });
          continue;
        }
        planned.push({ op, action: current === null ? 'created' : 'updated' });
        continue;
      }
      if (current === null) {
        errors.push(`Expected file is missing: ${op.path}`);
        results.push({ path: op.path, action: 'conflict', reason: 'missing expected file' });
        continue;
      }
      if (current !== op.expectedHash && !force) {
        errors.push(`Local modifications detected: ${op.path}`);
        results.push({ path: op.path, action: 'conflict', reason: 'modified since installation' });
        continue;
      }
      planned.push({ op, action: 'updated' });
      continue;
    }

    if (current === null) {
      results.push({ path: op.path, action: 'skipped', reason: 'already absent' });
      continue;
    }
    if (current !== op.expectedHash && !force) {
      errors.push(`Refusing to delete modified file: ${op.path}`);
      results.push({ path: op.path, action: 'conflict', reason: 'modified since installation' });
      continue;
    }
    planned.push({ op, action: 'deleted' });
  }

  if (errors.length > 0) {
    return { ok: false, dryRun, results, errors, backupDir: null };
  }

  if (dryRun) {
    for (const { op, action } of planned) {
      results.push({ path: op.path, action });
    }
    return { ok: true, dryRun: true, results, errors: [], backupDir: null };
  }

  const backupDir =
    options.backupDir ??
    path.join(root, '.starter', 'backups', new Date().toISOString().replace(/[:.]/g, '-'));
  const backups: BackupEntry[] = [];

  try {
    for (const { op } of planned) {
      const absolute = resolveInside(root, op.path);
      if (!existsSync(absolute)) continue;
      const backupPath = path.join(backupDir, op.path);
      mkdirSync(path.dirname(backupPath), { recursive: true });
      copyFileSync(absolute, backupPath);
      backups.push({ relativePath: op.path, backupPath });
    }

    for (const { op, action } of planned) {
      const absolute = resolveInside(root, op.path);
      if (op.kind === 'write') {
        mkdirSync(path.dirname(absolute), { recursive: true });
        writeFileSync(absolute, op.content, 'utf8');
      } else {
        rmSync(absolute, { force: true });
      }
      results.push({
        path: op.path,
        action,
        ...(action === 'updated' || action === 'deleted'
          ? { backupPath: path.join(backupDir, op.path) }
          : {})
      });
    }

    if (backups.length === 0 && existsSync(backupDir)) rmSync(backupDir, { recursive: true });
    return {
      ok: true,
      dryRun: false,
      results,
      errors: [],
      backupDir: backups.length > 0 ? backupDir : null
    };
  } catch (error) {
    // Roll back: restore backups, remove files that did not exist before.
    for (const { op } of planned) {
      const absolute = resolveInside(root, op.path);
      const backup = backups.find((entry) => entry.relativePath === op.path);
      if (backup) {
        copyFileSync(backup.backupPath, absolute);
      } else if (existsSync(absolute)) {
        rmSync(absolute, { force: true });
      }
    }
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      dryRun: false,
      results,
      errors: [`Transaction failed and was rolled back: ${message}`],
      backupDir: backups.length > 0 ? backupDir : null
    };
  }
}

export function readText(root: string, relative: string): string | null {
  const absolute = resolveInside(root, relative);
  return existsSync(absolute) ? readFileSync(absolute, 'utf8') : null;
}

export function hashText(content: string): string {
  return hashContent(content);
}
