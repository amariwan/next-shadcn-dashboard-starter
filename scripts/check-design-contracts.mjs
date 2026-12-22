import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

// Enforces the machine-checkable half of docs/DESIGN-CONTRACTS.md. Subjective
// contracts (hierarchy, density, product truth) stay manual by design.

const ROOT = process.cwd();
const CONTRACT_FILE = path.join(ROOT, 'design-contracts.json');
const failures = [];

if (!existsSync(CONTRACT_FILE)) {
  console.error('x design-contracts.json is missing');
  process.exit(1);
}
const contract = JSON.parse(readFileSync(CONTRACT_FILE, 'utf8'));

function fail(file, message) {
  failures.push(`${file}: ${message}`);
}

function allowed(file, patterns) {
  return patterns.some((pattern) =>
    pattern.endsWith('/**') ? file.startsWith(pattern.slice(0, -2)) : file === pattern
  );
}

function walk(dir, extensions) {
  const absolute = path.join(ROOT, dir);
  if (!existsSync(absolute)) return [];
  const files = [];
  for (const entry of readdirSync(absolute)) {
    const full = path.join(absolute, entry);
    const relative = path.relative(ROOT, full);
    if (statSync(full).isDirectory()) {
      if (entry === 'node_modules' || entry.startsWith('.')) continue;
      files.push(...walk(relative, extensions));
    } else if (extensions.some((extension) => entry.endsWith(extension))) {
      files.push(relative);
    }
  }
  return files.sort();
}

// --- theme token contract -------------------------------------------------
const themeDir = contract.themes.directory;
for (const file of walk(themeDir, ['.css'])) {
  const css = readFileSync(path.join(ROOT, file), 'utf8');
  const darkIndex = css.search(/\[data-theme='[^']+'\]\.dark/);
  const lightPart = darkIndex >= 0 ? css.slice(0, darkIndex) : css;
  const darkPart = darkIndex >= 0 ? css.slice(darkIndex) : '';
  const declared = new Set([...css.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map((match) => match[1]));
  for (const token of contract.themes.requiredTokens) {
    if (!declared.has(`--${token}`)) fail(file, `missing required token --${token}`);
  }
  for (const token of contract.themes.darkRequiredTokens) {
    if (darkPart && !new RegExp(`--${token}\\s*:`).test(darkPart)) {
      fail(file, `dark theme block is missing --${token}`);
    }
  }
  const mapped = new Map(
    [...css.matchAll(/--color-([a-z0-9-]+)\s*:\s*var\(--([a-z0-9-]+)\)/g)].map((match) => [
      match[1],
      match[2]
    ])
  );
  for (const utility of contract.themes.requiredColorUtilities) {
    if (!mapped.has(utility)) fail(file, `missing @theme mapping --color-${utility}`);
  }
  for (const [utility, target] of mapped) {
    if (!declared.has(`--${target}`)) {
      fail(file, `--color-${utility} maps to undeclared --${target}`);
    }
  }
  if (!lightPart.includes('--background')) fail(file, 'light block does not define --background');
}

// --- motion contract ------------------------------------------------------
const motion = contract.motion;
const reducedMotionFile = path.join(ROOT, motion.reducedMotionFile);
if (!existsSync(reducedMotionFile)) fail(motion.reducedMotionFile, 'reduced-motion file is missing');
else if (!readFileSync(reducedMotionFile, 'utf8').includes(motion.reducedMotionMediaQuery)) {
  fail(motion.reducedMotionFile, `missing @media (${motion.reducedMotionMediaQuery})`);
}
const allowedDurations = new Set(motion.allowedDurationsMs);

// --- source scans ---------------------------------------------------------
const files = walk('src', ['.ts', '.tsx']);
for (const file of files) {
  const lines = readFileSync(path.join(ROOT, file), 'utf8').split('\n');
  lines.forEach((line, index) => {
    const where = `${file}:${index + 1}`;
    for (const match of line.matchAll(/\bduration-(\d+)\b/g)) {
      const value = Number(match[1]);
      if (!allowedDurations.has(value)) {
        fail(where, `motion duration ${value}ms is outside ${[...allowedDurations].join(', ')}`);
      }
    }
    for (const match of line.matchAll(/\bduration-\[([^\]]+)\]/g)) {
      fail(where, `arbitrary motion duration "${match[1]}" is not tokenized`);
    }
    for (const match of line.matchAll(/\b(?:min|max)-\[[^\]]+\]:/g)) {
      if (!allowed(file, contract.responsive.arbitraryAllowedPaths)) {
        fail(where, `custom breakpoint "${match[0]}" is not part of the responsive contract`);
      }
    }
    for (const match of line.matchAll(/\bfont-\[[^\]]+\]/g)) {
      if (!allowed(file, contract.typography.arbitraryFontFamilyAllowedPaths)) {
        fail(where, `arbitrary font family "${match[0]}" bypasses typography tokens`);
      }
    }
    for (const match of line.matchAll(/\b(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|space-x|space-y)-\[[^\]]+\]/g)) {
      if (!allowed(file, contract.spacing.arbitraryAllowedPaths)) {
        fail(where, `arbitrary spacing "${match[0]}" bypasses the spacing scale`);
      }
    }
    for (const match of line.matchAll(/\b(?:bg|text|border|ring|fill|stroke|from|to|via|outline|decoration|divide|accent|caret)-\[(?:#|rgb|hsl|oklch|color:)[^\]]*\]/g)) {
      if (!allowed(file, contract.color.arbitraryAllowedPaths)) {
        fail(where, `arbitrary color "${match[0]}" bypasses semantic color tokens`);
      }
    }
    for (const match of line.matchAll(/\bshadow-\[[^\]]+\]/g)) {
      if (!allowed(file, contract.elevation.arbitraryAllowedPaths)) {
        fail(where, `arbitrary elevation "${match[0]}" bypasses shadow tokens`);
      }
    }
  });
}

if (failures.length > 0) {
  console.error(`Design contract check failed (${failures.length}):`);
  for (const failure of failures.slice(0, 40)) console.error(`x ${failure}`);
  if (failures.length > 40) console.error(`... ${failures.length - 40} more`);
  process.exit(1);
}
console.log('Design contracts OK (theme tokens, motion, typography, spacing, color, elevation).');
