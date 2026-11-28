import { describe, expect, it } from 'vitest';
import { patientAgeMonths } from '../prescription-rules';

describe('patientAgeMonths', () => {
  it('returns null when dateOfBirth is null, undefined, or empty string', () => {
    expect(patientAgeMonths(null, '2026-11-21')).toBeNull();
    expect(patientAgeMonths(undefined, '2026-11-21')).toBeNull();
    expect(patientAgeMonths('', '2026-11-21')).toBeNull();
  });

  it('computes age in months for valid dateOfBirth', () => {
    expect(patientAgeMonths('2020-11-22', '2026-11-21')).toBe(71);
    expect(patientAgeMonths('2020-11-21', '2026-11-21')).toBe(72);
  });
});
