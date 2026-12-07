import { describe, expect, it } from 'vitest';
import { combineSurcharge, doctorGroupLabel, facilityTierLabel } from '../pricing-policy.api';

describe('combineSurcharge', () => {
  const policy = {
    version: 1,
    facilityTiers: [{ tier: 'CENTRAL' as const, label: '', homeVisitVnd: 200000, videoVnd: 60000 }],
    doctorGroups: [{ group: 'GROUP_3' as const, label: '', homeVisitVnd: 200000, videoVnd: 80000 }],
  };

  it('cộng phụ thu hạng CSYT và trình độ', () => {
    expect(combineSurcharge(policy, 'CENTRAL', 'GROUP_3')).toEqual({ homeVisitVnd: 400000, videoVnd: 140000 });
  });

  it('chưa tải được chính sách thì phụ thu 0', () => {
    expect(combineSurcharge(null, 'CENTRAL', 'GROUP_3')).toEqual({ homeVisitVnd: 0, videoVnd: 0 });
  });

  it('nhãn mặc định là mức cơ bản', () => {
    expect(facilityTierLabel(undefined)).toBe('Phòng khám thông thường');
    expect(doctorGroupLabel(null)).toBe('Bác sĩ đa khoa');
  });
});
