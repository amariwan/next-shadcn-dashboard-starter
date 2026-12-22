import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { resolveModules } from '../../src/lib/modules/resolve';

const FIXTURES = path.join(import.meta.dir, '../starter-fixtures/modules');

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8'));
}

function codes(inputs: unknown[], options: Record<string, unknown> = {}): string[] {
  const result = resolveModules(inputs, { foundationVersion: '1.0.0', ...options });
  return result.ok ? [] : result.errors.map((error) => error.code);
}

describe('manifest fixtures', () => {
  it('resolves a valid dependency chain', () => {
    const result = resolveModules([fixture('valid-dashboard'), fixture('valid-core')], {
      foundationVersion: '1.0.0',
      availableProviders: ['session']
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.order).toEqual(['fixture-core', 'fixture-dashboard']);
  });

  it('rejects an invalid manifest', () => {
    expect(codes([fixture('invalid-version')])).toContain('MANIFEST_INVALID');
  });

  it('rejects an incompatible foundation', () => {
    expect(codes([fixture('incompatible-foundation')])).toContain('INCOMPATIBLE_FOUNDATION');
  });

  it('rejects circular dependencies', () => {
    expect(codes([fixture('circular-a'), fixture('circular-b')])).toContain('CIRCULAR_DEPENDENCY');
  });

  it('rejects duplicate routes', () => {
    expect(codes([fixture('duplicate-route-a'), fixture('duplicate-route-b')])).toContain('DUPLICATE_ROUTE');
  });

  it('rejects missing providers', () => {
    expect(codes([fixture('missing-provider')])).toContain('MISSING_PROVIDER');
  });

  it('rejects missing dependencies', () => {
    expect(codes([fixture('valid-dashboard')])).toContain('MISSING_DEPENDENCY');
  });

  it('rejects duplicate module ids', () => {
    expect(codes([fixture('valid-core'), fixture('valid-core')])).toContain('DUPLICATE_MODULE');
  });
});
