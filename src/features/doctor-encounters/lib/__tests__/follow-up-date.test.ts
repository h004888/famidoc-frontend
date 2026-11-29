import { describe, expect, it } from 'vitest';
import { addDaysToIsoDate, diffDaysIsoDate } from '../follow-up-date';

describe('follow-up-date (Task 6)', () => {
  it('addDaysToIsoDate cộng đúng số ngày theo UTC', () => {
    expect(addDaysToIsoDate('2026-11-29', 7)).toBe('2026-12-06');
    expect(addDaysToIsoDate('2026-11-29', 30)).toBe('2026-12-29');
    expect(addDaysToIsoDate('invalid', 7)).toBe('');
  });

  it('diffDaysIsoDate tính đúng số ngày chênh lệch', () => {
    expect(diffDaysIsoDate('2026-11-29', '2026-12-06')).toBe(7);
    expect(diffDaysIsoDate('2026-11-29', '2026-11-29')).toBe(0);
    expect(diffDaysIsoDate('2026-11-29', '2026-11-20')).toBeNull();
  });
});
