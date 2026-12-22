import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { EvalTask } from './checks';

export interface SkillSummary {
  name: string;
  description: string;
  bytes: number;
  file: string;
}

export interface RoutedSkill {
  name: string;
  score: number;
  reasons: string[];
}

export interface RouteResult {
  taskId: string;
  selected: RoutedSkill[];
  expectedHit: boolean;
  totalContextBytes: number;
  routedContextBytes: number;
  savedContextBytes: number;
}

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'use',
  'when',
  'this',
  'that',
  'from',
  'into',
  'your',
  'you',
  'are',
  'not',
  'all',
  'any',
  'add',
  'new',
  'has',
  'have',
  'its',
  'via',
  'per',
  'without',
  'only',
  'each',
  'every',
  'where',
  'what',
  'how',
  'does',
  'can',
  'should',
  'must'
]);

function stem(token: string): string {
  return token
    .toLowerCase()
    .replace(/(ability|ibility)$/, 'ab')
    .replace(/(ation|itions|ition)$/, 'at')
    .replace(/(ing|ed|es|s)$/, '')
    .slice(0, 8);
}

function tokens(text: string): Set<string> {
  return new Set(
    text
      .split(/[^A-Za-z0-9]+/)
      .map((token) => token.trim())
      .filter((token) => token.length > 2 && !STOPWORDS.has(token.toLowerCase()))
      .map(stem)
  );
}

function frontmatterValue(frontmatter: string, key: string): string | undefined {
  const match = new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(frontmatter);
  if (!match) return undefined;
  const inline = (match[1] ?? '').trim();
  if (inline && inline !== '|' && inline !== '>') return inline;
  const collected: string[] = [];
  for (const line of frontmatter.slice(match.index + match[0].length).split('\n')) {
    if (line.trim() === '') continue;
    if (!/^\s+/.test(line)) break;
    collected.push(line.trim());
  }
  return collected.join(' ');
}

export function loadSkills(root = process.cwd()): SkillSummary[] {
  const directory = path.join(root, '.agents', 'skills');
  if (!existsSync(directory)) return [];
  const skills: SkillSummary[] = [];
  for (const entry of readdirSync(directory).sort()) {
    const file = path.join(directory, entry, 'SKILL.md');
    if (!existsSync(file)) continue;
    const markdown = readFileSync(file, 'utf8');
    const end = markdown.indexOf('\n---', 3);
    const frontmatter = end > 0 ? markdown.slice(3, end) : '';
    const name = frontmatterValue(frontmatter, 'name') ?? entry;
    const description = frontmatterValue(frontmatter, 'description') ?? '';
    skills.push({ name, description, bytes: statSync(file).size, file });
  }
  return skills;
}

/** Ranks skills against a task prompt; loads nothing, only reads metadata. */
export function routeTask(task: EvalTask, skills: SkillSummary[], limit = 2): RouteResult {
  const promptTokens = tokens(`${task.title} ${task.prompt}`);
  const ranked: RoutedSkill[] = [];
  for (const skill of skills) {
    const nameTokens = tokens(skill.name);
    const descriptionTokens = tokens(skill.description);
    const reasons: string[] = [];
    let score = 0;
    for (const token of promptTokens) {
      if (nameTokens.has(token)) {
        score += 4;
        reasons.push(`name:${token}`);
      } else if (descriptionTokens.has(token)) {
        score += 1;
        reasons.push(`description:${token}`);
      }
    }
    if (score > 0) ranked.push({ name: skill.name, score, reasons: reasons.slice(0, 6) });
  }
  ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const selected = ranked.slice(0, limit);
  const totalContextBytes = skills.reduce((total, skill) => total + skill.bytes, 0);
  const routedContextBytes = skills
    .filter((skill) => selected.some((entry) => entry.name === skill.name))
    .reduce((total, skill) => total + skill.bytes, 0);
  return {
    taskId: task.id,
    selected,
    expectedHit: selected.some((entry) => task.expectedSkills.includes(entry.name)),
    totalContextBytes,
    routedContextBytes,
    savedContextBytes: totalContextBytes - routedContextBytes
  };
}

export function routeAll(tasks: EvalTask[], skills: SkillSummary[], limit = 2): RouteResult[] {
  return tasks.map((task) => routeTask(task, skills, limit));
}

export function approximateTokens(bytes: number): number {
  return Math.ceil(bytes / 4);
}
