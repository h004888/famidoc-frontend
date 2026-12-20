import {
  DOCTOR_GROUP_OPTIONS,
  FACILITY_TIER_OPTIONS,
  type DoctorPriceGroup,
  type FacilityTier,
  type SurchargeRate,
} from '@/lib/api';

/** Form input phụ thu dưới dạng chuỗi (đang hiển thị trên ô nhập). */
export type RateForm = { homeVisitVnd: string; videoVnd: string };

export const AMOUNT_MAX = 50_000_000;
export const AMOUNT_STEP = 1_000;

/** 6 câu message dùng chung cho validation phụ thu (khớp backend DTO). */
export const AMOUNT_MESSAGES = {
  EMPTY: 'Bắt buộc nhập phụ thu.',
  NOT_INT: 'Phụ thu phải là số nguyên.',
  MIN: 'Phụ thu không được nhỏ hơn 0 đ.',
  MAX: 'Phụ thu không được vượt quá 50.000.000 đ.',
  STEP: 'Phụ thu phải là bội số của 1.000 đ.',
} as const;

export function stripSeparators(raw: string): string {
  return raw.replace(/[.,\s]/g, '');
}

/** Chuỗi input → số hợp lệ, vi phạm rule nào cũng trả null. */
export function parseAmountInput(raw: string): number | null {
  const digits = stripSeparators(raw);
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  if (!Number.isInteger(n) || n < 0 || n > AMOUNT_MAX || n % AMOUNT_STEP !== 0) {
    return null;
  }
  return n;
}

/** Câu lỗi đầu tiên của ô nhập, hợp lệ thì trả null. */
export function amountError(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return AMOUNT_MESSAGES.EMPTY;
  const digits = stripSeparators(trimmed);
  if (/^-\d+$/.test(digits)) return AMOUNT_MESSAGES.MIN;
  if (!/^\d+$/.test(digits)) return AMOUNT_MESSAGES.NOT_INT;
  const n = Number(digits);
  if (n < 0) return AMOUNT_MESSAGES.MIN;
  if (n > AMOUNT_MAX) return AMOUNT_MESSAGES.MAX;
  if (n % AMOUNT_STEP !== 0) return AMOUNT_MESSAGES.STEP;
  return null;
}

export function formatAmountInput(n: number): string {
  return n.toLocaleString('vi-VN');
}

/** Gõ/dán số thì tự chèn dấu chấm ngăn cách hàng nghìn; giữ nguyên nếu không phải số. */
export function reformatAmountInput(raw: string): string {
  const digits = stripSeparators(raw);
  return /^\d+$/.test(digits) ? formatAmountInput(Number(digits)) : raw;
}

const FACILITY_ORDER: FacilityTier[] = FACILITY_TIER_OPTIONS.map((o) => o.value);
const GROUP_ORDER: DoctorPriceGroup[] = DOCTOR_GROUP_OPTIONS.map((o) => o.value);

/**
 * Cảnh báo vàng R2/R3: phụ thu hạng cao không nên thấp hơn hạng liền kề thấp hơn.
 * Chỉ cảnh báo, không chặn lưu.
 */
export function monotonicWarnings(
  facility: Record<FacilityTier, SurchargeRate>,
  group: Record<DoctorPriceGroup, SurchargeRate>,
  options?: {
    facilityTiers?: Array<{ tier: FacilityTier; label: string }>;
    doctorGroups?: Array<{ group: DoctorPriceGroup; label: string }>;
  },
): string[] {
  const warnings: string[] = [];
  const comparePairs = <K extends string>(
    order: K[],
    rates: Record<K, SurchargeRate>,
    labels: Record<K, string>,
    hint: string,
  ) => {
    for (let i = 1; i < order.length; i++) {
      const prev = order[i - 1];
      const next = order[i];
      const prevRate = rates[prev];
      const nextRate = rates[next];
      if (!prevRate || !nextRate) continue;
      if (
        nextRate.homeVisitVnd < prevRate.homeVisitVnd ||
        nextRate.videoVnd < prevRate.videoVnd
      ) {
        warnings.push(
          `Phụ thu ${labels[next]} đang thấp hơn ${labels[prev]} — kiểm tra lại ${hint}.`,
        );
      }
    }
  };
  const facilityOrder =
    options?.facilityTiers?.map((o) => o.tier) ?? FACILITY_ORDER;
  const groupOrder =
    options?.doctorGroups?.map((o) => o.group) ?? GROUP_ORDER;
  const facilityLabels = Object.fromEntries(
    (options?.facilityTiers ?? FACILITY_TIER_OPTIONS.map((o) => ({ tier: o.value, label: o.label }))).map(
      (o) => [o.tier, o.label],
    ),
  ) as Record<FacilityTier, string>;
  const groupLabels = Object.fromEntries(
    (options?.doctorGroups ?? DOCTOR_GROUP_OPTIONS.map((o) => ({ group: o.value, label: o.label }))).map(
      (o) => [o.group, o.label],
    ),
  ) as Record<DoctorPriceGroup, string>;
  const warnIfNoZeroTier = <K extends string>(
    order: K[],
    rates: Record<K, SurchargeRate>,
    dimensionLabel: string,
  ) => {
    if (order.length === 0) return;
    const hasZero = order.some((code) => {
      const rate = rates[code];
      return rate && rate.homeVisitVnd === 0 && rate.videoVnd === 0;
    });
    if (!hasZero) {
      warnings.push(
        `Không có ${dimensionLabel} nào ở mức 0 đ — giá gói thực tế sẽ luôn cộng thêm phụ thu.`,
      );
    }
  };
  comparePairs(facilityOrder, facility, facilityLabels, 'thứ tự hạng CSYT');
  comparePairs(groupOrder, group, groupLabels, 'thứ tự trình độ bác sĩ');
  warnIfNoZeroTier(facilityOrder, facility, 'hạng CSYT');
  warnIfNoZeroTier(groupOrder, group, 'nhóm bác sĩ');
  return warnings;
}
