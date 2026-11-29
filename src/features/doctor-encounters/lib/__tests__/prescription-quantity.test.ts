import { describe, expect, it } from 'vitest';
import { calcTotalQuantity, parseDoseAmount } from '../prescription-quantity';

describe('parseDoseAmount & calcTotalQuantity', () => {
  it('parse được số nguyên, số thập phân và phân số như 1/2 viên', () => {
    expect(parseDoseAmount('1 viên')).toBe(1);
    expect(parseDoseAmount('1/2 viên')).toBe(0.5);
    expect(parseDoseAmount('2')).toBe(2);
    expect(parseDoseAmount('')).toBeNull();
  });

  it('tính tổng số lượng và làm tròn lên số nguyên', () => {
    expect(calcTotalQuantity({ dosage: '1 viên', timesPerDay: 2, durationDays: 7 })).toBe(14);
    expect(calcTotalQuantity({ dosage: '1/2 viên', timesPerDay: 3, durationDays: 5 })).toBe(8);
    expect(calcTotalQuantity({ dosage: '', timesPerDay: 2, durationDays: 7 })).toBeNull();
    expect(calcTotalQuantity({ dosage: '1 viên', timesPerDay: 2, durationDays: 0 })).toBeNull();
  });
});
