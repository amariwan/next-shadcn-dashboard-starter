import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CHECK_EXTERNAL = process.argv.includes('--external');
const MARKDOWN_ROOTS = ['README.md', 'docs'];

function listMarkdownFiles() {
  return MARKDOWN_ROOTS.flatMap((entry) => {
    const absolute = path.join(ROOT, entry);
    if (!existsSync(absolute)) return [];
    if (entry.endsWith('.md')) return [entry];
    return readdirSync(absolute, { recursive: true, withFileTypes: true })
      .filter((dirent) => dirent.isFile() && dirent.name.endsWith('.md'))
      .map((dirent) => path.relative(ROOT, path.join(dirent.parentPath, dirent.name)))
      .sort();
  });
}

function slugify(heading) {
  return heading
    .toLowerCase()
    .trim()
    .replace(/[`*_~]/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s/g, '-');
}

function headingsOf(markdown) {
  const seen = new Map();
  return markdown
    .split('\n')
    .filter((line) => /^#{1,6}\s/.test(line))
    .map((line) => {
      const base = slugify(line.replace(/^#{1,6}\s+/, ''));
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      return count === 0 ? base : `${base}-${count}`;
    });
}

function linksOf(markdown) {
  const links = [];
  const inline = /\[[^\]]*\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g;
  for (const match of markdown.matchAll(inline)) links.push(match[1]);
  return links;
}

async function externalLinkIsReachable(url) {
  try {
    const response = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(15_000) });
    return response.ok || response.status === 405;
  } catch {
    return false;
  }
}

const failures = [];
let checked = 0;

for (const file of listMarkdownFiles()) {
  const markdown = readFileSync(path.join(ROOT, file), 'utf8');
  const ownHeadings = headingsOf(markdown);

  for (const rawTarget of linksOf(markdown)) {
    if (rawTarget.startsWith('mailto:')) continue;
    checked += 1;

    if (/^https?:\/\//.test(rawTarget)) {
      if (CHECK_EXTERNAL && !(await externalLinkIsReachable(rawTarget))) {
        failures.push(`${file}: unreachable external link ${rawTarget}`);
      }
      continue;
    }
    if (rawTarget.startsWith('/')) continue; // site route, not a repository path

    const [targetPath, anchor] = rawTarget.split('#');
    const resolved = targetPath
      ? path.resolve(path.dirname(path.join(ROOT, file)), targetPath)
      : path.join(ROOT, file);

    if (!existsSync(resolved)) {
      failures.push(`${file}: missing link target ${rawTarget}`);
      continue;
    }
    if (anchor) {
      const targetMarkdown = readFileSync(resolved, 'utf8');
      if (!headingsOf(targetMarkdown).includes(anchor)) {
        failures.push(`${file}: missing anchor #${anchor} in ${targetPath || file}`);
      }
    }
  }

  if (ownHeadings.length === 0 && markdown.trim().length > 0) {
    failures.push(`${file}: no headings found; anchor checks would be meaningless`);
  }
}

if (failures.length > 0) {
  console.error(`Documentation check failed (${failures.length} of ${checked} links):`);
  for (const failure of failures) console.error(`x ${failure}`);
  process.exit(1);
}

console.log(`Documentation links OK (${checked} checked${CHECK_EXTERNAL ? ', external included' : ', external links skipped'}).`);
