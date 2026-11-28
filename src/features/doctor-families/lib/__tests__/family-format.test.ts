import { describe, expect, it } from 'vitest';
import { ageFrom } from '../family-format';

describe('ageFrom', () => {
  it('returns null when value is null', () => {
    expect(ageFrom(null as never)).toBeNull();
  });

  it('computes age for valid date string', () => {
    const age = ageFrom('2000-01-01');
    expect(typeof age).toBe('number');
    expect(age!).toBeGreaterThanOrEqual(26);
  });
});
