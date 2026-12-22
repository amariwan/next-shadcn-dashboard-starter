import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hashContent } from './checksum';
import { planMigrations, runMigrations, type MigrationCandidate } from './migration';
import type { AppliedMigration, ModuleMigration } from './types';

const roots: string[] = [];

function tempProject(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'starter-migrations-'));
  roots.push(root);
  writeFileSync(
    path.join(root, 'package.json'),
    JSON.stringify({ name: 'app', version: '1.0.0' }, null, 2)
  );
  writeFileSync(path.join(root, '.env.example'), 'NEXT_PUBLIC_APP_NAME=app\n');
  return root;
}

afterEach(() => {
  while (roots.length > 0) {
    const root = roots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

const migration = (
  id: string,
  version: string,
  operations: ModuleMigration['operations']
): ModuleMigration => ({
  id,
  version,
  description: id,
  reversible: true,
  operations: operations ?? []
});

const applied = (id: string): AppliedMigration => ({
  id,
  moduleId: 'm',
  version: '1.1.0',
  appliedAt: new Date(0).toISOString()
});

function candidate(
  migrations: ModuleMigration[],
  installed = '1.0.0',
  target = '1.2.0'
): MigrationCandidate {
  return { moduleId: 'm', installedVersion: installed, targetVersion: target, migrations };
}

describe('migration planning', () => {
  it('plans only the (installed, target] window and skips applied ids', () => {
    const plan = planMigrations(
      [
        candidate([
          migration('m-1.0', '1.0.0', []),
          migration('m-1.1', '1.1.0', []),
          migration('m-1.2', '1.2.0', []),
          migration('m-2.0', '2.0.0', [])
        ])
      ],
      [applied('m-1.1')]
    );
    expect(plan.ok).toBe(true);
    expect(plan.pending.map((entry) => entry.migration.id)).toEqual(['m-1.2']);
    expect(plan.alreadyApplied).toEqual(['m-1.1']);
  });

  it('does not plan migrations for up-to-date modules', () => {
    const plan = planMigrations(
      [candidate([migration('m-1.1', '1.1.0', [])], '1.2.0', '1.2.0')],
      []
    );
    expect(plan.pending).toEqual([]);
  });
});

describe('migration execution', () => {
  it('applies append-line idempotently', () => {
    const root = tempProject();
    const plan = planMigrations(
      [
        candidate([
          migration('m-1.1', '1.1.0', [
            { kind: 'append-line', path: '.env.example', line: 'FLAG=1' }
          ])
        ])
      ],
      []
    );
    const first = runMigrations(plan, { root });
    expect(first.ok).toBe(true);
    expect(readFileSync(path.join(root, '.env.example'), 'utf8')).toContain('FLAG=1');

    const second = runMigrations(plan, { root });
    expect(second.ok).toBe(true);
    const content = readFileSync(path.join(root, '.env.example'), 'utf8');
    expect(content.match(/FLAG=1/g)).toHaveLength(1);
  });

  it('detects conflicts on modified files', () => {
    const root = tempProject();
    writeFileSync(path.join(root, 'config.ts'), 'custom', 'utf8');
    const plan = planMigrations(
      [
        candidate([
          migration('m-1.1', '1.1.0', [
            {
              kind: 'write-file',
              path: 'config.ts',
              content: 'upstream',
              expectedHash: hashContent('original')
            }
          ])
        ])
      ],
      []
    );
    const result = runMigrations(plan, { root });
    expect(result.ok).toBe(false);
    expect(result.failed).toHaveLength(1);
    expect(result.errors[0]).toContain('Local modifications detected');
    expect(readFileSync(path.join(root, 'config.ts'), 'utf8')).toBe('custom');
  });

  it('does not write during a dry run', () => {
    const root = tempProject();
    const plan = planMigrations(
      [
        candidate([
          migration('m-1.1', '1.1.0', [
            { kind: 'append-line', path: '.env.example', line: 'FLAG=1' }
          ])
        ])
      ],
      []
    );
    const result = runMigrations(plan, { root, dryRun: true });
    expect(result.ok).toBe(true);
    expect(readFileSync(path.join(root, '.env.example'), 'utf8')).not.toContain('FLAG=1');
  });

  it('updates package.json dependencies', () => {
    const root = tempProject();
    const plan = planMigrations(
      [
        candidate([
          migration('m-1.1', '1.1.0', [
            { kind: 'package-dependency', name: '@ai-sdk/openai', range: '^1.0.0' }
          ])
        ])
      ],
      []
    );
    const result = runMigrations(plan, { root });
    expect(result.ok).toBe(true);
    const pkg: unknown = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
    expect((pkg as { dependencies: Record<string, string> }).dependencies['@ai-sdk/openai']).toBe(
      '^1.0.0'
    );
  });

  it('keeps earlier migrations when a later one fails', () => {
    const root = tempProject();
    writeFileSync(path.join(root, 'conflict.ts'), 'custom', 'utf8');
    const plan = planMigrations(
      [
        candidate([
          migration('m-1.1', '1.1.0', [
            { kind: 'append-line', path: '.env.example', line: 'FIRST=1' }
          ]),
          migration('m-1.2', '1.2.0', [
            { kind: 'write-file', path: 'conflict.ts', content: 'x', expectedHash: 'deadbeef' }
          ])
        ])
      ],
      []
    );
    const result = runMigrations(plan, { root });
    expect(result.ok).toBe(false);
    expect(result.applied.map((entry) => entry.migration.id)).toEqual(['m-1.1']);
    expect(result.failed.map((entry) => entry.migration.id)).toEqual(['m-1.2']);
    expect(readFileSync(path.join(root, '.env.example'), 'utf8')).toContain('FIRST=1');
  });
});
