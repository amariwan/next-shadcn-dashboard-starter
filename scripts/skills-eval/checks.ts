import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { scanArchitecture } from '../starter/project';

export interface EvalTask {
  id: string;
  title: string;
  prompt: string;
  expectedSkills: string[];
  checks: string[];
  dependencyAllowlist: string[];
}

export interface CheckResult {
  check: string;
  ok: boolean;
  findings: string[];
}

const ALLOWED_DURATIONS = new Set([100, 150, 200, 300, 500, 1000]);
const FORBIDDEN_DEPENDENCIES = ['gsap', 'three', 'framer-motion', 'animejs', 'lottie-react'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function loadTasks(file = path.join(import.meta.dir, 'tasks.json')): EvalTask[] {
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (!isRecord(parsed) || !Array.isArray(parsed.tasks)) throw new Error('tasks.json must contain a tasks array');
  return parsed.tasks.map((entry, index) => {
    if (!isRecord(entry)) throw new Error(`tasks[${index}] is not an object`);
    const { id, title, prompt, expectedSkills, checks, dependencyAllowlist } = entry;
    if (typeof id !== 'string' || typeof title !== 'string' || typeof prompt !== 'string') {
      throw new Error(`tasks[${index}] is missing id/title/prompt`);
    }
    return {
      id,
      title,
      prompt,
      expectedSkills: stringArray(expectedSkills, `tasks[${index}].expectedSkills`),
      checks: stringArray(checks, `tasks[${index}].checks`),
      dependencyAllowlist: stringArray(dependencyAllowlist, `tasks[${index}].dependencyAllowlist`)
    };
  });
}

function stringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw new Error(`${label} must be an array of strings`);
  }
  return value.filter((entry): entry is string => typeof entry === 'string');
}

function walk(root: string, extensions: string[]): string[] {
  if (!existsSync(root)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(root)) {
    const absolute = path.join(root, entry);
    if (statSync(absolute).isDirectory()) {
      if (entry === 'node_modules' || entry.startsWith('.')) continue;
      files.push(...walk(absolute, extensions));
    } else if (extensions.some((extension) => entry.endsWith(extension))) {
      files.push(absolute);
    }
  }
  return files.sort();
}

function lines(file: string): Array<{ line: string; number: number }> {
  return readFileSync(file, 'utf8')
    .split('\n')
    .map((line, index) => ({ line, number: index + 1 }));
}

export function runChecks(task: EvalTask, outputDir: string): CheckResult[] {
  return task.checks.map((check) => runCheck(check, task, outputDir));
}

function runCheck(check: string, task: EvalTask, outputDir: string): CheckResult {
  const files = walk(outputDir, ['.ts', '.tsx', '.css', '.json', '.md']);
  const sources = files.filter((file) => /\.(ts|tsx)$/.test(file));
  switch (check) {
    case 'architecture': {
      const report = scanArchitecture(outputDir);
      return {
        check,
        ok: report.ok,
        findings: report.issues.map((issue) => `${issue.file}: ${issue.rule}: ${issue.message}`)
      };
    }
    case 'types': {
      const findings: string[] = [];
      for (const file of sources) {
        for (const { line, number } of lines(file)) {
          if (/\bany\b/.test(line) && !/\/\//.test(line.split('any')[0] ?? '')) {
            findings.push(`${path.relative(outputDir, file)}:${number}: any`);
          }
          if (/@ts-(ignore|expect-error)/.test(line)) {
            findings.push(`${path.relative(outputDir, file)}:${number}: suppressed type error`);
          }
        }
      }
      return { check, ok: findings.length === 0, findings };
    }
    case 'a11y': {
      const findings: string[] = [];
      for (const file of sources.filter((entry) => entry.endsWith('.tsx'))) {
        const content = readFileSync(file, 'utf8');
        const relative = path.relative(outputDir, file);
        for (const match of content.matchAll(/<img\b[^>]*>/g)) {
          if (!/\balt=/.test(match[0])) findings.push(`${relative}: <img> without alt`);
        }
        for (const match of content.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
          const attrs = match[1] ?? '';
          const children = (match[2] ?? '').trim();
          const iconOnly = children.startsWith('<') && !/\{t\(|\{tVal\(|[A-Za-z]/.test(children.replace(/<[^>]+>/g, '').trim());
          if (iconOnly && !/aria-label=/.test(attrs) && !/sr-only/.test(children)) {
            findings.push(`${relative}: icon-only button without aria-label`);
          }
        }
        for (const match of content.matchAll(/<div\b([^>]*onClick[^>]*)>/g)) {
          if (!/\brole=/.test(match[1] ?? '')) findings.push(`${relative}: clickable div without role`);
        }
        for (const match of content.matchAll(/<input\b([^>]*)>/g)) {
          const attrs = match[1] ?? '';
          if (!/\b(id|aria-label|aria-labelledby)=/.test(attrs)) {
            findings.push(`${relative}: input without id or accessible name`);
          }
        }
        if (/<h1\b/.test(content) && /<h3\b/.test(content) && !/<h2\b/.test(content)) {
          findings.push(`${relative}: heading level skipped (h1 -> h3)`);
        }
      }
      return { check, ok: findings.length === 0, findings };
    }
    case 'localization': {
      const findings: string[] = [];
      for (const file of sources.filter((entry) => entry.endsWith('.tsx'))) {
        const content = readFileSync(file, 'utf8');
        const relative = path.relative(outputDir, file);
        if (!/useTranslations|getTranslations|useFormatter/.test(content) && /[A-Za-z]{3,}/.test(content)) {
          findings.push(`${relative}: no next-intl translation hook`);
        }
        for (const { line, number } of lines(file)) {
          const jsxText = /(?:>|children=)[\s]*['"]([A-Z][^'"]{2,})['"]/.exec(line);
          if (jsxText) findings.push(`${relative}:${number}: hardcoded copy "${jsxText[1]}"`);
          const literalProp = /\b(placeholder|title|aria-label|label)=['"]([^'"]{3,})['"]/.exec(line);
          if (literalProp) findings.push(`${relative}:${number}: hardcoded ${literalProp[1]} "${literalProp[2]}"`);
        }
      }
      return { check, ok: findings.length === 0, findings };
    }
    case 'design-tokens': {
      const findings: string[] = [];
      for (const file of files.filter((entry) => /\.(ts|tsx|css)$/.test(entry))) {
        const relative = path.relative(outputDir, file);
        for (const { line, number } of lines(file)) {
          if (/(?:bg|text|border|ring|fill|stroke)-\[(?:#|rgb|hsl|oklch)/.test(line)) {
            findings.push(`${relative}:${number}: arbitrary color`);
          }
          if (/font-\[[^\]]+\]/.test(line)) findings.push(`${relative}:${number}: arbitrary font family`);
          if (/\b(?:p|m|gap|space-[xy])-\[[^\]]+\]/.test(line)) {
            findings.push(`${relative}:${number}: arbitrary spacing`);
          }
          for (const match of line.matchAll(/duration-(\d+)/g)) {
            if (!ALLOWED_DURATIONS.has(Number(match[1]))) {
              findings.push(`${relative}:${number}: untokenized duration ${match[1]}ms`);
            }
          }
          if (/\b(?:bg|text|border)-(?:purple|pink|indigo|violet|fuchsia)-\d00/.test(line)) {
            findings.push(`${relative}:${number}: decorative palette color`);
          }
        }
      }
      return { check, ok: findings.length === 0, findings };
    }
    case 'dependencies': {
      const packageFile = path.join(outputDir, 'package.json');
      if (!existsSync(packageFile)) return { check, ok: true, findings: [] };
      const parsed: unknown = JSON.parse(readFileSync(packageFile, 'utf8'));
      const findings: string[] = [];
      if (isRecord(parsed)) {
        for (const key of ['dependencies', 'devDependencies']) {
          const deps = parsed[key];
          if (!isRecord(deps)) continue;
          for (const name of Object.keys(deps)) {
            if (FORBIDDEN_DEPENDENCIES.includes(name)) findings.push(`forbidden dependency ${name}`);
            else if (!task.dependencyAllowlist.includes(name)) {
              findings.push(`unexpected dependency ${name} (not in task allowlist)`);
            }
          }
        }
      }
      return { check, ok: findings.length === 0, findings };
    }
    case 'tests': {
      const testFiles = files.filter((file) => /\.(test|spec)\.(ts|tsx)$/.test(file));
      const findings: string[] = [];
      if (testFiles.length === 0) findings.push('no test file');
      for (const file of testFiles) {
        const content = readFileSync(file, 'utf8');
        if (!/expect\(/.test(content)) findings.push(`${path.relative(outputDir, file)}: no assertions`);
        if (!/describe\(|it\(|test\(/.test(content)) findings.push(`${path.relative(outputDir, file)}: no test cases`);
      }
      return { check, ok: findings.length === 0, findings };
    }
    case 'theme-tokens': {
      const findings: string[] = [];
      const cssFiles = files.filter((file) => file.endsWith('.css'));
      if (cssFiles.length === 0) findings.push('no theme CSS');
      for (const file of cssFiles) {
        const css = readFileSync(file, 'utf8');
        const relative = path.relative(outputDir, file);
        for (const token of ['background', 'foreground', 'primary', 'border', 'radius', 'font-sans']) {
          if (!new RegExp(`--${token}\\s*:`).test(css)) findings.push(`${relative}: missing --${token}`);
        }
        if (!/\.dark|\[data-theme[^\]]*\]\.dark/.test(css)) findings.push(`${relative}: missing dark block`);
        if (!/@theme inline/.test(css)) findings.push(`${relative}: missing @theme inline mapping`);
        for (const match of css.matchAll(/--color-([a-z0-9-]+)\s*:\s*var\(--([a-z0-9-]+)\)/g)) {
          if (!new RegExp(`--${match[2]}\\s*:`).test(css)) {
            findings.push(`${relative}: --color-${match[1]} maps to undeclared --${match[2]}`);
          }
        }
      }
      return { check, ok: findings.length === 0, findings };
    }
    case 'audit-report': {
      const report = files.find((file) => file.endsWith('report.md'));
      if (!report) return { check, ok: false, findings: ['no report.md'] };
      const content = readFileSync(report, 'utf8');
      const findings: string[] = [];
      for (const heading of ['## Verdict', '## Checked scope', '## Findings']) {
        if (!content.includes(heading)) findings.push(`missing ${heading}`);
      }
      if (!/\|\s*P[0-3]\s*\|/.test(content)) findings.push('no prioritized finding row');
      if (!/src\/|\.tsx?/.test(content)) findings.push('no concrete file evidence');
      if (/slop score|score:\s*\d|\d+\s*\/\s*100/i.test(content)) findings.push('numeric taste score');
      if (!/largest improvement|biggest improvement/i.test(content)) findings.push('no closing recommendation');
      return { check, ok: findings.length === 0, findings };
    }
    case 'motion': {
      const findings: string[] = [];
      const cssFiles = files.filter((file) => file.endsWith('.css'));
      const tsxFiles = files.filter((file) => file.endsWith('.tsx'));
      if (!cssFiles.some((file) => /prefers-reduced-motion/.test(readFileSync(file, 'utf8')))) {
        findings.push('no prefers-reduced-motion fallback');
      }
      for (const file of [...cssFiles, ...tsxFiles]) {
        const relative = path.relative(outputDir, file);
        for (const { line, number } of lines(file)) {
          if (/transition-(?:\[[^\]]*(?:width|height|top|left|margin|padding)[^\]]*\]|(?:width|height|top|left|margin|padding))/.test(line)) {
            findings.push(`${relative}:${number}: animates layout properties`);
          }
          for (const match of line.matchAll(/duration-(\d+)/g)) {
            if (!ALLOWED_DURATIONS.has(Number(match[1]))) {
              findings.push(`${relative}:${number}: untokenized duration ${match[1]}ms`);
            }
          }
        }
      }
      return { check, ok: findings.length === 0, findings };
    }
    default:
      return { check, ok: false, findings: [`unknown check "${check}"`] };
  }
}

export function summarize(results: CheckResult[]): { ok: boolean; passed: number; total: number } {
  const passed = results.filter((result) => result.ok).length;
  return { ok: passed === results.length, passed, total: results.length };
}
