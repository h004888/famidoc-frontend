import type { AdminFacilityItem } from '@/lib/api/facilities.api';

export type FacilityOnboardingStatus = AdminFacilityItem['onboardingStatus'];

export interface FacilityStatusMeta {
  label: string;
  dotClass: string;
  pillClass: string;
  bannerClass: string;
  bannerTitle: string;
  getDescription: (facility: AdminFacilityItem) => string;
}

export const FACILITY_ACTIVE_AWAITING_B2B_META: FacilityStatusMeta = {
  label: 'Đã duyệt pháp lý — Chờ hợp đồng',
  dotClass: 'bg-sky-500',
  pillClass: 'bg-sky-500/10 text-sky-700 border-sky-200',
  bannerClass: 'bg-gradient-to-r from-slate-900 via-slate-800 to-sky-950 text-white border-slate-800',
  bannerTitle: 'ĐÃ DUYỆT PHÁP LÝ — CHỜ HỢP ĐỒNG',
  getDescription: () =>
    'Hồ sơ pháp lý đã được thẩm định. Cơ sở cần hoàn tất ký kết Hợp đồng B2B để hoạt động chính thức.',
};

export function getFacilityStatusMeta(facility: AdminFacilityItem): FacilityStatusMeta {
  if (facility.onboardingStatus === 'ACTIVE' && !facility.hasActiveStaffingContract) {
    return FACILITY_ACTIVE_AWAITING_B2B_META;
  }
  return FACILITY_STATUS_META[facility.onboardingStatus] ?? FACILITY_STATUS_META.PENDING_LEGAL;
}

export const FACILITY_STATUS_META: Record<FacilityOnboardingStatus, FacilityStatusMeta> = {
  PENDING_LEGAL: {
    label: 'Chờ nộp hồ sơ pháp lý',
    dotClass: 'bg-slate-500',
    pillClass: 'bg-slate-100 text-slate-700 border-slate-200',
    bannerClass: 'bg-slate-900 text-white border-slate-800',
    bannerTitle: 'CHỜ NỘP HỒ SƠ PHÁP LÝ',
    getDescription: () =>
      'Tài khoản Cổng thông tin đã tạo. Cơ sở y tế chưa nộp đủ số GPHĐ, Mã số thuế và 2 bản scan bắt buộc.',
  },
  LEGAL_SUBMITTED: {
    label: 'Chờ thẩm định pháp lý',
    dotClass: 'bg-blue-500',
    pillClass: 'bg-blue-500/10 text-blue-700 border-blue-200',
    bannerClass: 'bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white border-slate-800',
    bannerTitle: 'CHỜ THẨM ĐỊNH HỒ SƠ PHÁP LÝ',
    getDescription: () =>
      'Cơ sở đã nộp hồ sơ. Đối chiếu GPHĐ, MST và 2 bản scan bên dưới trước khi kích hoạt chính thức.',
  },
  ACTIVE: {
    label: 'Đang hoạt động chính thức',
    dotClass: 'bg-emerald-500',
    pillClass: 'bg-emerald-500/10 text-emerald-700 border-emerald-200',
    bannerClass: 'bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white border-slate-800',
    bannerTitle: 'ĐANG HOẠT ĐỘNG CHÍNH THỨC',
    getDescription: () =>
      'Cơ sở đã được thẩm định pháp lý và đủ điều kiện tiếp nhận bác sĩ, ký kết hợp đồng B2B.',
  },
  REJECTED: {
    label: 'Bị từ chối / Cần bổ sung',
    dotClass: 'bg-rose-500',
    pillClass: 'bg-rose-500/10 text-rose-700 border-rose-200',
    bannerClass: 'bg-rose-950 text-white border-rose-900',
    bannerTitle: 'BỊ TỪ CHỐI / YÊU CẦU BỔ SUNG',
    getDescription: (facility) =>
      `Lý do: ${facility.legalRejectionReason || 'Đang chờ cơ sở y tế cập nhật và nộp lại hồ sơ.'}`,
  },
  SUSPENDED: {
    label: 'Đang tạm ngưng hoạt động',
    dotClass: 'bg-amber-500',
    pillClass: 'bg-amber-500/10 text-amber-800 border-amber-300',
    bannerClass: 'bg-amber-950 text-white border-amber-900',
    bannerTitle: 'ĐANG TẠM NGƯNG HOẠT ĐỘNG',
    getDescription: (facility) =>
      `Lý do: ${facility.suspensionReason || 'Tài khoản cơ sở đang bị tạm ngưng bởi Quản trị viên.'}`,
  },
};

export function formatFacilityDateTime(value?: string | null, fallback = '—'): string {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toLocaleString('vi-VN');
}

export function formatFacilityDate(value?: string | null, fallback = '—'): string {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toLocaleDateString('vi-VN');
}
