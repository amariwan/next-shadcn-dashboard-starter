import { describe, expect, it } from 'bun:test';
import { evaluateBudget } from './bundle-budget-lib.mjs';

describe('bundle budget evaluation', () => {
  const budget = { jsBytes: 1000, cssBytes: 200 };

  it('passes when both payloads are within budget', () => {
    expect(evaluateBudget({ route: '/', jsBytes: 900, cssBytes: 150, budget })).toEqual({
      ok: true,
      failures: []
    });
  });

  it('fails when JavaScript exceeds its budget', () => {
    const result = evaluateBudget({ route: '/', jsBytes: 1001, cssBytes: 150, budget });
    expect(result.ok).toBe(false);
    expect(result.failures.join('\n')).toMatch(/JS 1001 B exceeds budget 1000 B/);
  });

  it('fails when CSS exceeds its budget', () => {
    const result = evaluateBudget({ route: '/', jsBytes: 900, cssBytes: 201, budget });
    expect(result.ok).toBe(false);
    expect(result.failures.join('\n')).toMatch(/CSS 201 B exceeds budget 200 B/);
  });

  it('fails closed when a route has no budget', () => {
    const result = evaluateBudget({ route: '/unknown', jsBytes: 1, cssBytes: 1 });
    expect(result.ok).toBe(false);
    expect(result.failures).toEqual(['/unknown: no budget configured']);
  });
});
