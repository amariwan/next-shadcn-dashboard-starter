import { describe, expect, it } from 'bun:test';
import { isContact } from '../api/queries';

describe('isContact', () => {
  it('accepts a complete contact', () => {
    expect(isContact({ id: '1', name: 'Ada', email: 'ada@example.com' })).toBe(true);
  });

  it('rejects incomplete values', () => {
    expect(isContact({ id: '1' })).toBe(false);
    expect(isContact(null)).toBe(false);
  });
});
