export interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

export function parseSemver(input: string): Semver | null {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
    input.trim()
  );
  if (!match) return null;
  const [, major = '0', minor = '0', patch = '0', prerelease] = match;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    prerelease: prerelease ?? null
  };
}

export function compareSemver(a: string, b: string): number {
  const aa = parseSemver(a);
  const bb = parseSemver(b);
  if (!aa || !bb) return 0;
  for (const key of ['major', 'minor', 'patch'] as const) {
    const diff = aa[key] - bb[key];
    if (diff !== 0) return diff;
  }
  // A prerelease is lower than the corresponding release.
  if (aa.prerelease === bb.prerelease) return 0;
  if (aa.prerelease === null) return 1;
  if (bb.prerelease === null) return -1;
  return aa.prerelease.localeCompare(bb.prerelease);
}

/**
 * Supports a deliberately small, documented subset of semver ranges:
 * `*`, exact `x.y.z`, `^x.y.z`, `~x.y.z`, `>=`, `>`, `<=`, `<`, `=`.
 * Space-separated comparators are combined with AND.
 */
export function satisfiesRange(version: string, range: string): boolean {
  const trimmed = range.trim();
  if (trimmed === '*' || trimmed === '') return true;
  const parts = trimmed.split(/\s+/).filter(Boolean);
  return parts.every((part) => satisfiesComparator(version, part));
}

function satisfiesComparator(version: string, comparator: string): boolean {
  if (comparator.startsWith('^')) {
    const base = comparator.slice(1);
    const parsed = parseSemver(base);
    if (!parsed) return false;
    if (compareSemver(version, base) < 0) return false;
    // ^0.x.y is constrained to the same minor; otherwise same major.
    const upper =
      parsed.major === 0 ? `${parsed.major}.${parsed.minor + 1}.0` : `${parsed.major + 1}.0.0`;
    return compareSemver(version, upper) < 0;
  }
  if (comparator.startsWith('~')) {
    const base = comparator.slice(1);
    const parsed = parseSemver(base);
    if (!parsed) return false;
    return (
      compareSemver(version, base) >= 0 &&
      compareSemver(version, `${parsed.major}.${parsed.minor + 1}.0`) < 0
    );
  }
  if (comparator.startsWith('>=')) return compareSemver(version, comparator.slice(2)) >= 0;
  if (comparator.startsWith('<=')) return compareSemver(version, comparator.slice(2)) <= 0;
  if (comparator.startsWith('>')) return compareSemver(version, comparator.slice(1)) > 0;
  if (comparator.startsWith('<')) return compareSemver(version, comparator.slice(1)) < 0;
  if (comparator.startsWith('=')) return compareSemver(version, comparator.slice(1)) === 0;
  return compareSemver(version, comparator) === 0;
}
