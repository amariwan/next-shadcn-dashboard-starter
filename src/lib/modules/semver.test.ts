import { describe, expect, it } from 'bun:test';
import { compareSemver, parseSemver, satisfiesRange } from './semver';

describe('semver', () => {
  it('parses and compares versions', () => {
    expect(parseSemver('1.2.3')?.major).toBe(1);
    expect(parseSemver('1.2.0')?.minor).toBe(2);
    expect(parseSemver('1.2')).toBeNull();
    expect(compareSemver('1.2.3', '1.2.4')).toBeLessThan(0);
    expect(compareSemver('2.0.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
  });

  it('orders prereleases before releases', () => {
    expect(compareSemver('1.0.0-beta.1', '1.0.0')).toBeLessThan(0);
    expect(satisfiesRange('1.0.0-beta.1', '^1.0.0')).toBe(false);
  });

  it('supports caret ranges with the 0.x rule', () => {
    expect(satisfiesRange('1.9.0', '^1.2.3')).toBe(true);
    expect(satisfiesRange('2.0.0', '^1.2.3')).toBe(false);
    expect(satisfiesRange('0.2.9', '^0.2.3')).toBe(true);
    expect(satisfiesRange('0.3.0', '^0.2.3')).toBe(false);
  });

  it('supports tilde and comparator ranges', () => {
    expect(satisfiesRange('1.2.9', '~1.2.3')).toBe(true);
    expect(satisfiesRange('1.3.0', '~1.2.3')).toBe(false);
    expect(satisfiesRange('1.5.0', '>=1.2.0 <2.0.0')).toBe(true);
    expect(satisfiesRange('2.0.0', '>=1.2.0 <2.0.0')).toBe(false);
    expect(satisfiesRange('1.2.3', '1.2.3')).toBe(true);
    expect(satisfiesRange('1.2.4', '1.2.3')).toBe(false);
    expect(satisfiesRange('1.2.3', '*')).toBe(true);
  });
});
