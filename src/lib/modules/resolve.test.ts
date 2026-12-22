import { describe, expect, it } from 'bun:test';
import { parseManifest, resolveModules } from './resolve';

const base = {
  version: '1.0.0',
  kind: 'feature' as const,
  name: 'X',
  description: 'x',
  foundation: {
    name: 'next-shadcn-dashboard-starter',
    compatibleRange: '^1.0.0',
    framework: 'next' as const,
    router: 'app-router' as const
  }
};

describe('module manifest parsing', () => {
  it('accepts a valid manifest and normalizes defaults', () => {
    const res = parseManifest({ ...base, id: 'dashboard.overview' });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.manifest.requires).toEqual([]);
      expect(res.manifest.capabilities).toEqual([]);
    }
  });

  it('rejects invalid manifest', () => {
    const res = parseManifest({ ...base, id: 'Bad ID', version: '1' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors[0]?.code).toBe('MANIFEST_INVALID');
    }
  });
});

describe('module resolution', () => {
  it('resolves dependency order deterministically', () => {
    const a = { ...base, id: 'a' };
    const b = { ...base, id: 'b', requires: ['a'] };
    const c = { ...base, id: 'c', requires: ['b'] };
    const res = resolveModules([c, a, b], { foundationVersion: '1.0.0' });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.order).toEqual(['a', 'b', 'c']);
  });

  it('rejects missing dependency', () => {
    const b = { ...base, id: 'b', requires: ['a'] };
    const res = resolveModules([b], { foundationVersion: '1.0.0' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.code === 'MISSING_DEPENDENCY')).toBe(true);
  });

  it('rejects cycles', () => {
    const a = { ...base, id: 'a', requires: ['b'] };
    const b = { ...base, id: 'b', requires: ['a'] };
    const res = resolveModules([a, b], { foundationVersion: '1.0.0' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.code === 'CIRCULAR_DEPENDENCY')).toBe(true);
  });

  it('rejects duplicate routes', () => {
    const a = {
      ...base,
      id: 'a',
      routes: [{ id: 'r1', path: '/dashboard/x', kind: 'page' as const }]
    };
    const b = {
      ...base,
      id: 'b',
      routes: [{ id: 'r2', path: '/dashboard/x', kind: 'page' as const }]
    };
    const res = resolveModules([a, b], { foundationVersion: '1.0.0' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.code === 'DUPLICATE_ROUTE')).toBe(true);
  });

  it('rejects capability conflicts', () => {
    const a = { ...base, id: 'a', capabilities: ['billing'] };
    const b = { ...base, id: 'b', capabilities: ['billing'] };
    const res = resolveModules([a, b], { foundationVersion: '1.0.0' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.code === 'CAPABILITY_CONFLICT')).toBe(true);
  });

  it('rejects incompatible foundation version', () => {
    const a = { ...base, id: 'a', foundation: { ...base.foundation, compatibleRange: '^2.0.0' } };
    const res = resolveModules([a], { foundationVersion: '1.2.0' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.code === 'INCOMPATIBLE_FOUNDATION')).toBe(true);
  });

  it('rejects missing provider', () => {
    const a = { ...base, id: 'a', providers: ['payments.stripe'] };
    const res = resolveModules([a], { foundationVersion: '1.0.0' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.code === 'MISSING_PROVIDER')).toBe(true);
  });
});
