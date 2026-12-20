import { describe, expect, it } from 'vitest';
import type { DoctorPriceGroup, FacilityTier, SurchargeRate } from '@/lib/api';
import {
  amountError,
  monotonicWarnings,
  parseAmountInput,
  reformatAmountInput,
} from '../pricing-rules';

const rates = (homeVisitVnd: number, videoVnd: number): SurchargeRate => ({
  homeVisitVnd,
  videoVnd,
});

const ascendingFacility: Record<FacilityTier, SurchargeRate> = {
  STANDARD_CLINIC: rates(0, 0),
  PREMIUM_PRIVATE: rates(50_000, 20_000),
  PROVINCIAL: rates(100_000, 30_000),
  CENTRAL: rates(200_000, 60_000),
};

const ascendingGroup: Record<DoctorPriceGroup, SurchargeRate> = {
  BASIC: rates(0, 0),
  GROUP_1: rates(15_000, 10_000),
  GROUP_2: rates(30_000, 20_000),
  GROUP_3: rates(50_000, 40_000),
};

describe('parseAmountInput', () => {
  it('(a) chuỗi hợp lệ → số', () => {
    expect(parseAmountInput('')).toBeNull();
    expect(parseAmountInput('12.000')).toBe(12_000);
    expect(parseAmountInput('1500')).toBeNull(); // 1.500 không là bội số 1.000
    expect(parseAmountInput('0')).toBe(0);
  });

  it('(b) vi phạm rule → null', () => {
    expect(parseAmountInput('1234')).toBeNull();
    expect(parseAmountInput('50000001')).toBeNull();
    expect(parseAmountInput('-5')).toBeNull();
    expect(parseAmountInput('abc')).toBeNull();
    expect(parseAmountInput('1.5')).toBeNull();
  });
});

describe('amountError', () => {
  it('(c) trả đúng câu lỗi theo thứ tự rule', () => {
    expect(amountError('')).toBe('Bắt buộc nhập phụ thu.');
    expect(amountError('   ')).toBe('Bắt buộc nhập phụ thu.');
    expect(amountError('abc')).toBe('Phụ thu phải là số nguyên.');
    expect(amountError('-5')).toBe('Phụ thu không được nhỏ hơn 0 đ.');
    expect(amountError('50000001')).toBe('Phụ thu không được vượt quá 50.000.000 đ.');
    expect(amountError('1234')).toBe('Phụ thu phải là bội số của 1.000 đ.');
    expect(amountError('12.000')).toBeNull();
    expect(amountError('0')).toBeNull();
  });
});

describe('reformatAmountInput', () => {
  it('(d) chuẩn hoá dấu ngăn cách', () => {
    expect(reformatAmountInput('12000')).toBe('12.000');
    expect(reformatAmountInput('12,000')).toBe('12.000');
    expect(reformatAmountInput('abc')).toBe('abc');
  });
});

describe('monotonicWarnings', () => {
  it('(e) không cảnh báo khi dãy tăng dần hợp lệ', () => {
    expect(monotonicWarnings(ascendingFacility, ascendingGroup)).toEqual([]);
  });

  it('(e2) cảnh báo khi hạng CSYT giảm', () => {
    const facility: Record<FacilityTier, SurchargeRate> = {
      ...ascendingFacility,
      CENTRAL: rates(80_000, 200_000),
    };
    const warnings = monotonicWarnings(facility, ascendingGroup);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('tuyến trung ương');
    expect(warnings[0]).toContain('tuyến tỉnh/huyện');
  });

  it('(e3) cảnh báo khi trình độ bác sĩ giảm', () => {
    const group: Record<DoctorPriceGroup, SurchargeRate> = {
      ...ascendingGroup,
      GROUP_3: rates(50_000, 15_000),
    };
    const warnings = monotonicWarnings(ascendingFacility, group);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('PGS / GS');
  });

  it('(e4) giá trị bằng nhau không cảnh báo', () => {
    const facility: Record<FacilityTier, SurchargeRate> = {
      ...ascendingFacility,
      CENTRAL: rates(100_000, 30_000),
    };
    expect(monotonicWarnings(facility, ascendingGroup)).toEqual([]);
  });

  it('(e5) cảnh báo khi không có hạng CSYT nào bằng 0 đ', () => {
    const facility: Record<FacilityTier, SurchargeRate> = {
      ...ascendingFacility,
      STANDARD_CLINIC: rates(20_000, 0),
    };
    const warnings = monotonicWarnings(facility, ascendingGroup);
    expect(warnings.some((w) => w.includes('hạng CSYT') && w.includes('0 đ'))).toBe(true);
  });

  it('(e6) cảnh báo khi không có nhóm bác sĩ nào bằng 0 đ', () => {
    const group: Record<DoctorPriceGroup, SurchargeRate> = {
      ...ascendingGroup,
      BASIC: rates(0, 10_000),
    };
    const warnings = monotonicWarnings(ascendingFacility, group);
    expect(warnings.some((w) => w.includes('nhóm bác sĩ') && w.includes('0 đ'))).toBe(true);
  });
});
