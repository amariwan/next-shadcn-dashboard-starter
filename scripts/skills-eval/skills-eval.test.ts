import { describe, expect, it } from 'bun:test';
import path from 'node:path';

interface TaskReport {
  task: string;
  routing: { expectedHit: boolean; selected: Array<{ name: string }>; savedContextBytes: number };
  good: { ok: boolean; passed: number; total: number };
  flawed: { ok: boolean; failed: number; total: number };
}

const RUN = path.join(import.meta.dir, 'run.ts');
const ROOT = path.resolve(import.meta.dir, '../..');

function report(): { ok: boolean; reports: TaskReport[] } {
  const result = Bun.spawnSync({
    cmd: ['bun', RUN, 'report', '--json', '--skills', ROOT],
    cwd: ROOT,
    stdout: 'pipe',
    stderr: 'pipe'
  });
  expect(result.exitCode).toBe(0);
  return JSON.parse(result.stdout.toString()) as { ok: boolean; reports: TaskReport[] };
}

describe('skill evaluation harness', () => {
  it('validates the instrument on every representative task', () => {
    const { ok, reports } = report();
    expect(ok).toBe(true);
    expect(reports).toHaveLength(7);
    for (const entry of reports) {
      expect(entry.good.ok, `${entry.task} good fixture`).toBe(true);
      expect(entry.flawed.ok, `${entry.task} flawed fixture`).toBe(true);
      expect(entry.flawed.failed).toBeGreaterThan(0);
      expect(entry.routing.expectedHit, `${entry.task} routing`).toBe(true);
      expect(entry.routing.savedContextBytes).toBeGreaterThan(0);
    }
  });

  it('routes without loading every skill', () => {
    const { reports } = report();
    for (const entry of reports) {
      expect(entry.routing.selected.length).toBeLessThanOrEqual(2);
    }
  });
});
