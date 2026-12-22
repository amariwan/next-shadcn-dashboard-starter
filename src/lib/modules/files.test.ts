import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hashContent } from './checksum';
import { applyTransaction } from './files';

const roots: string[] = [];

function tempProject(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'starter-files-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) {
    const root = roots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

describe('file transactions', () => {
  it('creates new files', () => {
    const root = tempProject();
    const result = applyTransaction(
      [{ kind: 'write', path: 'src/a.ts', content: 'export const a = 1;\n', expectedHash: null }],
      { root }
    );
    expect(result.ok).toBe(true);
    expect(result.results[0]?.action).toBe('created');
    expect(readFileSync(path.join(root, 'src/a.ts'), 'utf8')).toContain('a = 1');
  });

  it('updates owned files and rejects modified ones', () => {
    const root = tempProject();
    mkdirSync(path.join(root, 'src'), { recursive: true });
    writeFileSync(path.join(root, 'src/a.ts'), 'old', 'utf8');
    const expected = hashContent('old');

    const conflict = applyTransaction(
      [{ kind: 'write', path: 'src/a.ts', content: 'new', expectedHash: expected }],
      { root }
    );
    expect(conflict.ok).toBe(true);

    const modified = applyTransaction(
      [{ kind: 'write', path: 'src/a.ts', content: 'newer', expectedHash: expected }],
      { root }
    );
    expect(modified.ok).toBe(false);
    expect(modified.errors[0]).toContain('Local modifications detected');
    expect(readFileSync(path.join(root, 'src/a.ts'), 'utf8')).toBe('new');
  });

  it('force overwrites but keeps a backup', () => {
    const root = tempProject();
    mkdirSync(path.join(root, 'src'), { recursive: true });
    writeFileSync(path.join(root, 'src/a.ts'), 'custom', 'utf8');
    const result = applyTransaction(
      [{ kind: 'write', path: 'src/a.ts', content: 'upstream', expectedHash: hashContent('old') }],
      { root, force: true }
    );
    expect(result.ok).toBe(true);
    expect(readFileSync(path.join(root, 'src/a.ts'), 'utf8')).toBe('upstream');
    expect(result.backupDir).toBeTruthy();
    if (result.backupDir) {
      expect(readFileSync(path.join(result.backupDir, 'src/a.ts'), 'utf8')).toBe('custom');
    }
  });

  it('rolls back the whole set when one operation fails', () => {
    const root = tempProject();
    writeFileSync(path.join(root, 'a.txt'), 'old', 'utf8');
    writeFileSync(path.join(root, 'blocker'), 'not a directory', 'utf8');
    const result = applyTransaction(
      [
        { kind: 'write', path: 'a.txt', content: 'new', expectedHash: hashContent('old') },
        { kind: 'write', path: 'blocker/child.txt', content: 'x', expectedHash: null }
      ],
      { root }
    );
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain('rolled back');
    expect(readFileSync(path.join(root, 'a.txt'), 'utf8')).toBe('old');
    expect(existsSync(path.join(root, 'blocker/child.txt'))).toBe(false);
  });

  it('deletes owned files and treats missing files as idempotent', () => {
    const root = tempProject();
    writeFileSync(path.join(root, 'a.txt'), 'owned', 'utf8');
    const first = applyTransaction(
      [{ kind: 'delete', path: 'a.txt', expectedHash: hashContent('owned') }],
      { root }
    );
    expect(first.ok).toBe(true);
    expect(first.results[0]?.action).toBe('deleted');
    const second = applyTransaction(
      [{ kind: 'delete', path: 'a.txt', expectedHash: hashContent('owned') }],
      { root }
    );
    expect(second.ok).toBe(true);
    expect(second.results[0]?.action).toBe('skipped');
  });

  it('dry runs without writing', () => {
    const root = tempProject();
    const result = applyTransaction(
      [{ kind: 'write', path: 'x/y.ts', content: 'hello', expectedHash: null }],
      { root, dryRun: true }
    );
    expect(result.ok).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(existsSync(path.join(root, 'x/y.ts'))).toBe(false);
  });

  it('rejects paths outside the project root', () => {
    const root = tempProject();
    expect(() =>
      applyTransaction(
        [{ kind: 'write', path: '../escape.txt', content: 'x', expectedHash: null }],
        { root }
      )
    ).toThrow('escapes project root');
  });
});
