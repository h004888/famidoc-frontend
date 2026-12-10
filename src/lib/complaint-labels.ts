import type { ComplaintOutcome, ComplaintStatus } from './api/admin.api';

export type ComplaintCategory =
  | 'DOCTOR_ABSENT'
  | 'MISSED_VISIT'
  | 'CLINICAL_QUALITY'
  | 'ATTITUDE'
  | 'UNAUTHORIZED_FEE'
  | 'PLATFORM_SYSTEM_ERROR'
  | 'FAMILY_UNCOOPERATIVE'
  | 'FAMILY_NO_SHOW'
  | 'FAMILY_INAPPROPRIATE_BEHAVIOR'
  | 'OTHER';

export const COMPLAINT_CATEGORY_LABELS: Record<string, string> = {
  // Danh mục phía Gia đình (rõ ràng từng vấn đề cụ thể, khớp 100% với backend)
  DOCTOR_ABSENT: 'Bác sĩ không đến khám theo lịch',
  MISSED_VISIT: 'Bác sĩ đến trễ hoặc hủy lịch đột xuất',
  CLINICAL_QUALITY: 'Chất lượng khám chữa bệnh chưa đạt yêu cầu',
  ATTITUDE: 'Thái độ giao tiếp của bác sĩ chưa phù hợp',
  UNAUTHORIZED_FEE: 'Thu thêm phụ phí ngoài hợp đồng',
  PLATFORM_SYSTEM_ERROR: 'Lỗi hệ thống / nền tảng FamiDoc',
  // Danh mục phía Bác sĩ (tách bạch từng sự cố cụ thể)
  FAMILY_UNCOOPERATIVE: 'Gia đình không phối hợp khi khám',
  FAMILY_NO_SHOW: 'Gia đình vắng nhà / không nghe máy khi bác sĩ đến',
  FAMILY_INAPPROPRIATE_BEHAVIOR: 'Thái độ ứng xử thiếu tôn trọng với bác sĩ',
  OTHER: 'Sự cố khác',
  // Dự phòng hiển thị tiếng Việt cho dữ liệu cũ nếu có trong lịch sử
  BILLING: 'Thanh toán & Gói dịch vụ',
  COMMUNICATION: 'Liên lạc & Phối hợp',
};

export function isPlatformSystemComplaint(category?: string | null): boolean {
  return category === 'PLATFORM_SYSTEM_ERROR';
}

export const FAMILY_COMPLAINT_CATEGORIES: Array<{
  value: ComplaintCategory;
  label: string;
}> = [
  { value: 'DOCTOR_ABSENT', label: COMPLAINT_CATEGORY_LABELS.DOCTOR_ABSENT },
  { value: 'MISSED_VISIT', label: COMPLAINT_CATEGORY_LABELS.MISSED_VISIT },
  {
    value: 'CLINICAL_QUALITY',
    label: COMPLAINT_CATEGORY_LABELS.CLINICAL_QUALITY,
  },
  { value: 'ATTITUDE', label: COMPLAINT_CATEGORY_LABELS.ATTITUDE },
  {
    value: 'UNAUTHORIZED_FEE',
    label: COMPLAINT_CATEGORY_LABELS.UNAUTHORIZED_FEE,
  },
  {
    value: 'PLATFORM_SYSTEM_ERROR',
    label: COMPLAINT_CATEGORY_LABELS.PLATFORM_SYSTEM_ERROR,
  },
  { value: 'OTHER', label: COMPLAINT_CATEGORY_LABELS.OTHER },
];

export const DOCTOR_COMPLAINT_CATEGORIES: Array<{
  value: ComplaintCategory;
  label: string;
}> = [
  {
    value: 'FAMILY_UNCOOPERATIVE',
    label: COMPLAINT_CATEGORY_LABELS.FAMILY_UNCOOPERATIVE,
  },
  {
    value: 'FAMILY_NO_SHOW',
    label: COMPLAINT_CATEGORY_LABELS.FAMILY_NO_SHOW,
  },
  {
    value: 'FAMILY_INAPPROPRIATE_BEHAVIOR',
    label: COMPLAINT_CATEGORY_LABELS.FAMILY_INAPPROPRIATE_BEHAVIOR,
  },
  {
    value: 'PLATFORM_SYSTEM_ERROR',
    label: COMPLAINT_CATEGORY_LABELS.PLATFORM_SYSTEM_ERROR,
  },
  { value: 'OTHER', label: COMPLAINT_CATEGORY_LABELS.OTHER },
];

export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatus, string> = {
  SUBMITTED: 'Chờ Admin xác nhận',
  INVESTIGATING: 'Đang xác minh',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
};

export const COMPLAINT_OUTCOME_DESCRIPTIONS: Record<
  ComplaintOutcome,
  { label: string; desc: string }
> = {
  NO_VIOLATION: {
    label: 'Không có vi phạm',
    desc: 'Đã xác minh không có lỗi vi phạm từ các bên liên quan.',
  },
  WARNING: {
    label: 'Nhắc nhở rút kinh nghiệm',
    desc: 'Gửi nhắc nhở tới bác sĩ hoặc bên liên quan; nếu là ca khám tại nhà bác sĩ vắng mặt, hệ thống tự động xếp lịch khám bù cho gia đình (khám Video sẽ hoàn +1 lượt).',
  },
  SERVICE_CORRECTION: {
    label: 'Bù lượt khám hoặc khắc phục sự cố',
    desc: 'Hoàn trả lượt khám bị ảnh hưởng, tự động sắp xếp lại lịch khám bù sớm nhất cho gia đình và gửi thông báo cho cả Gia đình lẫn Bác sĩ.',
  },
  REFERRED_TO_FACILITY: {
    label: 'Chuyển Cơ sở y tế xử lý nội bộ',
    desc: 'Chuyển hồ sơ về Cơ sở y tế quản lý bác sĩ để xem xét và xử lý theo quy định nội bộ.',
  },
};

export function getComplaintCategoryLabel(category?: string | null): string {
  if (!category) return 'Khiếu nại sự cố';
  return COMPLAINT_CATEGORY_LABELS[category] ?? category;
}

export interface ComplaintPartySource {
  complainantUser?: { fullName?: string | null; role?: string | null } | null;
  contract?: {
    contractNumber?: string | null;
    careGroupName?: string | null;
    facility?: { facilityName?: string | null } | null;
    doctor?: { doctorName?: string | null } | null;
    familyUnit?: {
      representativeUser?: { fullName?: string | null } | null;
    } | null;
  } | null;
}

export function resolveComplaintParties(
  primary?: ComplaintPartySource | null,
  fallback?: ComplaintPartySource | null,
): {
  isDoctorFiled: boolean;
  familyName: string;
  doctorName: string;
  facilityName: string;
  doctorWithFacility: string;
} {
  const role =
    primary?.complainantUser?.role ?? fallback?.complainantUser?.role ?? null;
  const isDoctorFiled = role === 'DOCTOR';
  const complainantFullName =
    primary?.complainantUser?.fullName?.trim() ||
    fallback?.complainantUser?.fullName?.trim() ||
    '';

  const repName =
    primary?.contract?.familyUnit?.representativeUser?.fullName?.trim() ||
    fallback?.contract?.familyUnit?.representativeUser?.fullName?.trim() ||
    '';
  const careGroupName =
    primary?.contract?.careGroupName?.trim() ||
    fallback?.contract?.careGroupName?.trim() ||
    '';

  const familyName =
    repName ||
    careGroupName ||
    (!isDoctorFiled && complainantFullName ? complainantFullName : '') ||
    'Đại diện hộ gia đình';

  const doctorName =
    primary?.contract?.doctor?.doctorName?.trim() ||
    fallback?.contract?.doctor?.doctorName?.trim() ||
    (isDoctorFiled && complainantFullName ? complainantFullName : '') ||
    'Chưa phân công bác sĩ';

  const facilityName =
    primary?.contract?.facility?.facilityName?.trim() ||
    fallback?.contract?.facility?.facilityName?.trim() ||
    'Chưa xác định cơ sở y tế';

  return {
    isDoctorFiled,
    familyName,
    doctorName,
    facilityName,
    doctorWithFacility: `${doctorName} (thuộc ${facilityName})`,
  };
}
