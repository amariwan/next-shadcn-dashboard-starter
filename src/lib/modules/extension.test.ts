import { describe, expect, it } from 'bun:test';
import { resolveExtensions, type ExtensionContribution } from './extension';

const contribution = (
  id: string,
  source: ExtensionContribution['source'],
  order?: number,
  moduleId?: string
): ExtensionContribution<string> => ({
  point: 'navigation',
  id,
  value: `${source}:${moduleId ?? 'foundation'}`,
  source,
  ...(moduleId ? { moduleId } : {}),
  ...(order !== undefined ? { order } : {})
});

describe('extension precedence', () => {
  it('prefers app over module over foundation', () => {
    const resolved = resolveExtensions('navigation', [
      contribution('x', 'foundation'),
      contribution('x', 'module', 0, 'b'),
      contribution('x', 'app')
    ]);
    expect(resolved).toHaveLength(1);
    expect(resolved[0]?.value).toBe('app:foundation');
    expect(resolved[0]?.shadowed).toEqual([
      { source: 'module', moduleId: 'b' },
      { source: 'foundation' }
    ]);
  });

  it('uses order then module id inside one source rank', () => {
    const resolved = resolveExtensions('navigation', [
      contribution('x', 'module', 10, 'b'),
      contribution('x', 'module', 1, 'z'),
      contribution('x', 'module', 1, 'a')
    ]);
    expect(resolved[0]?.moduleId).toBe('a');
  });

  it('is deterministic for shuffled input', () => {
    const entries = [
      contribution('b', 'module', 2, 'm'),
      contribution('a', 'module', 1, 'm'),
      contribution('a', 'app')
    ];
    const first = resolveExtensions('navigation', entries);
    const second = resolveExtensions('navigation', [...entries].toReversed());
    expect(first).toEqual(second);
  });

  it('ignores other extension points', () => {
    const other: ExtensionContribution<string> = { ...contribution('x', 'app'), point: 'theme' };
    expect(resolveExtensions('navigation', [other])).toEqual([]);
  });
});
