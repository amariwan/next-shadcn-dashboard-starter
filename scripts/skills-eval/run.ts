#!/usr/bin/env bun
import { existsSync } from 'node:fs';
import path from 'node:path';
import { loadTasks, runChecks, summarize, type CheckResult, type EvalTask } from './checks';
import { approximateTokens, loadSkills, routeAll, routeTask, type RouteResult } from './route';

interface TaskReport {
  task: string;
  title: string;
  routing: RouteResult;
  good: { ok: boolean; passed: number; total: number; failures: CheckResult[] };
  flawed: { ok: boolean; failed: number; total: number; failures: CheckResult[] };
}

function parseFlags(argv: string[]): Map<string, string | boolean> {
  const flags = new Map<string, string | boolean>();
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index] ?? '';
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags.set(key, next);
      index++;
    } else {
      flags.set(key, true);
    }
  }
  return flags;
}

function flag(flags: Map<string, string | boolean>, name: string): string | undefined {
  const value = flags.get(name);
  return typeof value === 'string' ? value : undefined;
}

function bool(flags: Map<string, string | boolean>, name: string): boolean {
  return flags.get(name) === true;
}

function findTask(tasks: EvalTask[], id: string | undefined): EvalTask {
  if (!id) throw new Error('Pass --task <id>');
  const task = tasks.find((entry) => entry.id === id);
  if (!task) throw new Error(`Unknown task: ${id}`);
  return task;
}

function report(tasks: EvalTask[], fixtureRoot: string, skillsRoot: string): TaskReport[] {
  const skills = loadSkills(skillsRoot);
  const routing = new Map(routeAll(tasks, skills).map((entry) => [entry.taskId, entry]));
  return tasks.map((task) => {
    const route = routing.get(task.id);
    if (!route) throw new Error(`No routing result for ${task.id}`);
    const goodResults = runChecks(task, path.join(fixtureRoot, task.id, 'good'));
    const flawedResults = runChecks(task, path.join(fixtureRoot, task.id, 'flawed'));
    const good = summarize(goodResults);
    const flawed = summarize(flawedResults);
    return {
      task: task.id,
      title: task.title,
      routing: route,
      good: {
        ok: good.ok,
        passed: good.passed,
        total: good.total,
        failures: goodResults.filter((result) => !result.ok)
      },
      flawed: {
        ok: !flawed.ok,
        failed: flawed.total - flawed.passed,
        total: flawed.total,
        failures: flawedResults.filter((result) => !result.ok)
      }
    };
  });
}

function printReport(reports: TaskReport[]): void {
  console.log('task                        route           good     flawed   context saved');
  for (const entry of reports) {
    const routed = entry.routing.selected.map((skill) => skill.name).join(',') || '(none)';
    const good = `${entry.good.passed}/${entry.good.total}`;
    const flawed = `${entry.flawed.failed}/${entry.flawed.total}`;
    const saved = `${entry.routing.savedContextBytes}B (~${approximateTokens(entry.routing.savedContextBytes)} tok)`;
    console.log(
      `${entry.task.padEnd(27)} ${routed.slice(0, 15).padEnd(15)} ${good.padEnd(8)} ${flawed.padEnd(8)} ${saved}`
    );
    if (!entry.routing.expectedHit) {
      console.log(`  ! router did not select an expected skill for ${entry.task}`);
    }
    if (!entry.good.ok) {
      for (const failure of entry.good.failures) {
        console.log(`  x good/${failure.check}: ${failure.findings.join('; ')}`);
      }
    }
    if (!entry.flawed.ok) {
      console.log(`  ! flawed fixture did not fail any check for ${entry.task}`);
    }
  }
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const command = argv[0] ?? 'report';
  const flags = parseFlags(argv.slice(1));
  const tasks = loadTasks();
  const skillsRoot = path.resolve(flag(flags, 'skills') ?? process.cwd());
  const fixtureRoot = path.join(import.meta.dir, 'fixtures');

  if (command === 'route') {
    const skills = loadSkills(skillsRoot);
    if (!existsSync(path.join(skillsRoot, '.agents', 'skills'))) {
      throw new Error(`No .agents/skills under ${skillsRoot}`);
    }
    const taskId = flag(flags, 'task');
    const results = taskId
      ? [routeTask(findTask(tasks, taskId), skills)]
      : routeAll(tasks, skills);
    if (bool(flags, 'json')) {
      console.log(JSON.stringify({ ok: true, results }, null, 2));
    } else {
      for (const result of results) {
        const selected = result.selected.map((skill) => `${skill.name} (${skill.score})`).join(', ');
        console.log(
          `${result.taskId}: ${selected || '(none)'} | saved ${result.savedContextBytes}B (~${approximateTokens(result.savedContextBytes)} tokens)`
        );
      }
    }
    return 0;
  }

  if (command === 'check') {
    const task = findTask(tasks, flag(flags, 'task'));
    const output = flag(flags, 'output');
    if (!output) throw new Error('Pass --output <dir>');
    const results = runChecks(task, path.resolve(output));
    const summary = summarize(results);
    if (bool(flags, 'json')) {
      console.log(JSON.stringify({ task: task.id, ...summary, results }, null, 2));
    } else {
      for (const result of results) {
        console.log(`${result.ok ? '✔' : 'x'} ${result.check}`);
        for (const finding of result.findings) console.log(`  ${finding}`);
      }
      console.log(`\n${summary.passed}/${summary.total} checks passed`);
    }
    return summary.ok ? 0 : 1;
  }

  if (command === 'report') {
    const reports = report(tasks, fixtureRoot, skillsRoot);
    const ok =
      reports.every((entry) => entry.good.ok && entry.flawed.ok && entry.routing.expectedHit);
    if (bool(flags, 'json')) {
      console.log(JSON.stringify({ ok, reports }, null, 2));
    } else {
      printReport(reports);
      console.log(
        `\n${ok ? '✔' : 'x'} instrument ${ok ? 'validated' : 'has gaps'}: good fixtures pass, flawed fixtures fail, routing selects an expected skill`
      );
    }
    return ok ? 0 : 1;
  }

  throw new Error(`Unknown command: ${command} (use route, check or report)`);
}

if (import.meta.main) {
  try {
    process.exit(await main());
  } catch (error) {
    console.error(`x ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
