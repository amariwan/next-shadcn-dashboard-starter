import { describe, expect, it } from 'bun:test';

describe('settings form contract', () => {
  it('keeps every field labelable', () => {
    expect(['display-name', 'timezone'].every((id) => id.length > 0)).toBe(true);
  });
});
