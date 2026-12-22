import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

// Local agent skills must stay loadable and traceable. This check fails when a
// skill loses its frontmatter, duplicates another name, links to a missing file
// or floats an upstream source instead of pinning a commit.

const ROOT = path.join(process.cwd(), '.agents', 'skills');
const failures = [];
const names = new Map();

function linkTargets(markdown) {
  const inline = /\[[^\]]*\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g;
  return [...markdown.matchAll(inline)].map((match) => match[1]);
}

function frontmatterValue(frontmatter, key) {
  const match = new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(frontmatter);
  if (!match) return undefined;
  const inline = (match[1] ?? '').trim();
  if (inline && inline !== '|' && inline !== '>') return inline;
  const lines = [];
  for (const line of frontmatter.slice(match.index + match[0].length).split('\n')) {
    if (line.trim() === '') {
      lines.push('');
      continue;
    }
    if (!/^\s+/.test(line)) break;
    lines.push(line.trim());
  }
  return lines.join(' ').trim();
}

if (!existsSync(ROOT)) {
  console.error(`x missing skills directory: ${ROOT}`);
  process.exit(1);
}

for (const entry of readdirSync(ROOT).sort()) {
  const dir = path.join(ROOT, entry);
  if (!statSync(dir).isDirectory()) continue;
  const skillFile = path.join(dir, 'SKILL.md');
  if (!existsSync(skillFile)) {
    failures.push(`${entry}: missing SKILL.md`);
    continue;
  }
  const markdown = readFileSync(skillFile, 'utf8');
  if (!markdown.startsWith('---')) {
    failures.push(`${entry}: SKILL.md must start with YAML frontmatter`);
    continue;
  }
  const frontmatter = markdown.slice(3, markdown.indexOf('\n---', 3));
  const name = frontmatterValue(frontmatter, 'name');
  const description = frontmatterValue(frontmatter, 'description');
  if (!name) failures.push(`${entry}: frontmatter is missing name`);
  else if (name !== entry) failures.push(`${entry}: name "${name}" does not match directory`);
  else if (names.has(name)) failures.push(`${entry}: duplicate skill name also used by ${names.get(name)}`);
  else names.set(name, entry);
  if (!description || description.length < 20) {
    failures.push(`${entry}: description must be specific (>= 20 chars)`);
  }

  const upstream = frontmatterValue(frontmatter, 'upstream');
  if (upstream && !/[0-9a-f]{40}/.test(upstream)) {
    failures.push(`${entry}: upstream source must pin a 40-char commit, got ${upstream}`);
  }
  if (upstream && !existsSync(path.join(dir, 'LICENSE.txt'))) {
    failures.push(`${entry}: adapted upstream skill must keep a LICENSE.txt`);
  }

  for (const target of linkTargets(markdown)) {
    if (target.startsWith('#') || /^[a-z]+:/i.test(target)) continue;
    const resolved = path.resolve(dir, target.split('#')[0] ?? '');
    if (!existsSync(resolved)) failures.push(`${entry}: broken link ${target}`);
  }
}

if (failures.length > 0) {
  console.error(`Skills check failed (${failures.length}):`);
  for (const failure of failures) console.error(`x ${failure}`);
  process.exit(1);
}
console.log(`Skills OK (${names.size} skills with valid frontmatter and links).`);
