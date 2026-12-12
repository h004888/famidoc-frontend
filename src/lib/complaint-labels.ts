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
  | 'B2B_CONTRACT_REVISION'
  | 'FACILITY_TIER_DISPUTE'
  | 'B2B_PRICING_DISPUTE'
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
  // Danh mục phía Cơ sở y tế gửi lên Nền tảng (Hợp đồng 2 bên B2B)
  B2B_CONTRACT_REVISION: 'Đề nghị sửa đổi điều khoản hợp đồng 2 bên',
  FACILITY_TIER_DISPUTE: 'Phản ánh phân hạng cơ sở y tế chưa chính xác',
  B2B_PRICING_DISPUTE: 'Thương lượng mức giá & phụ thu gói dịch vụ',
  OTHER: 'Sự cố khác',
  // Dự phòng hiển thị tiếng Việt cho dữ liệu cũ nếu có trong lịch sử
  BILLING: 'Thanh toán & Gói dịch vụ',
  COMMUNICATION: 'Liên lạc & Phối hợp',
};

export function isPlatformSystemComplaint(category?: string | null): boolean {
  return category === 'PLATFORM_SYSTEM_ERROR';
}

export function isFacilityB2bComplaint(item?: {
  complainantUser?: { role?: string | null } | null;
  b2bContractId?: string | null;
} | null): boolean {
  return (
    item?.complainantUser?.role === 'HEALTHCARE_FACILITY' ||
    Boolean(item?.b2bContractId)
  );
}

// Lỗi nền tảng (gọi video, chat, lưu hồ sơ) không còn là khiếu nại: dùng nút "Báo lỗi kỹ thuật" (technical-issues).
export const FACILITY_B2B_COMPLAINT_CATEGORIES: Array<{
  value: ComplaintCategory;
  label: string;
}> = [
  {
    value: 'FACILITY_TIER_DISPUTE',
    label: COMPLAINT_CATEGORY_LABELS.FACILITY_TIER_DISPUTE,
  },
  { value: 'OTHER', label: COMPLAINT_CATEGORY_LABELS.OTHER },
];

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
  ACCEPTED_REASON: {
    label: 'Lý do chính đáng được hai bên chấp thuận',
    desc: 'Bác sĩ vắng vì lý do chính đáng (ví dụ phẫu thuật đột xuất) và gia đình đồng ý: hoàn lại lượt khám, tự động xếp lịch khám bù, không nhắc nhở hay ghi nhận lỗi. Ghi rõ lý do và sự đồng ý của hai bên trong nội dung giải quyết.',
  },
};

export function getComplaintCategoryLabel(category?: string | null): string {
  if (!category) return 'Phản ánh sự cố';
  return COMPLAINT_CATEGORY_LABELS[category] ?? category;
}

export interface ComplaintPartySource {
  b2bContractId?: string | null;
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
  b2bContract?: {
    id?: string;
    contractCode?: string | null;
    facility?: { facilityName?: string | null } | null;
  } | null;
}

export function resolveComplaintParties(
  primary?: ComplaintPartySource | null,
  fallback?: ComplaintPartySource | null,
): {
  isDoctorFiled: boolean;
  isFacilityB2bFiled: boolean;
  familyName: string;
  doctorName: string;
  facilityName: string;
  doctorWithFacility: string;
} {
  const role =
    primary?.complainantUser?.role ?? fallback?.complainantUser?.role ?? null;
  const isDoctorFiled = role === 'DOCTOR';
  const isFacilityB2bFiled =
    role === 'HEALTHCARE_FACILITY' ||
    Boolean(primary?.b2bContractId || fallback?.b2bContractId);
  const complainantFullName =
    primary?.complainantUser?.fullName?.trim() ||
    fallback?.complainantUser?.fullName?.trim() ||
    '';

  const facilityName =
    primary?.b2bContract?.facility?.facilityName?.trim() ||
    fallback?.b2bContract?.facility?.facilityName?.trim() ||
    primary?.contract?.facility?.facilityName?.trim() ||
    fallback?.contract?.facility?.facilityName?.trim() ||
    (isFacilityB2bFiled && complainantFullName ? complainantFullName : '') ||
    'Chưa xác định cơ sở y tế';

  if (isFacilityB2bFiled) {
    return {
      isDoctorFiled: false,
      isFacilityB2bFiled: true,
      familyName: facilityName,
      doctorName: 'Nền tảng FamiDoc',
      facilityName,
      doctorWithFacility: 'Nền tảng FamiDoc (Hợp đồng 2 bên B2B)',
    };
  }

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

  return {
    isDoctorFiled,
    isFacilityB2bFiled: false,
    familyName,
    doctorName,
    facilityName,
    doctorWithFacility: `${doctorName} (thuộc ${facilityName})`,
  };
}

/**
 * Hệ thống 4 màu trạng thái phản ánh đồng bộ toàn hệ thống (Admin, CSYT, Bác sĩ, Gia đình):
 * - SUBMITTED (Đang chờ): Vàng hổ phách (amber)
 * - INVESTIGATING (Đang xử lý): Xanh dương (blue)
 * - RESOLVED (Hoàn thành / Đã giải quyết): Xanh lá (emerald)
 * - CLOSED (Đã đóng / Xong rồi): Xám (slate)
 */
export interface ComplaintStatusVisual {
  cardClass: string;
  rowClass: string;
  badgeClass: string;
  titleClass: string;
  descClass: string;
}

export function getComplaintStatusVisual(
  status: ComplaintStatus | string,
): ComplaintStatusVisual {
  switch (status) {
    case 'SUBMITTED':
      return {
        cardClass:
          'border-amber-200 border-l-4 border-l-amber-500 bg-amber-50/40 hover:border-amber-300',
        rowClass:
          'border-l-4 border-l-amber-500 bg-amber-50/35 hover:bg-amber-50/65',
        badgeClass: 'border-amber-300 bg-amber-100 text-amber-900',
        titleClass: 'text-slate-900',
        descClass: 'text-slate-800',
      };
    case 'INVESTIGATING':
      return {
        cardClass:
          'border-blue-200 border-l-4 border-l-blue-500 bg-blue-50/40 hover:border-blue-300',
        rowClass:
          'border-l-4 border-l-blue-500 bg-blue-50/35 hover:bg-blue-50/65',
        badgeClass: 'border-blue-300 bg-blue-100 text-blue-900',
        titleClass: 'text-slate-900',
        descClass: 'text-slate-800',
      };
    case 'RESOLVED':
      return {
        cardClass:
          'border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50/40 hover:border-emerald-300',
        rowClass:
          'border-l-4 border-l-emerald-500 bg-emerald-50/35 hover:bg-emerald-50/65',
        badgeClass: 'border-emerald-300 bg-emerald-100 text-emerald-900',
        titleClass: 'text-slate-900',
        descClass: 'text-slate-800',
      };
    case 'CLOSED':
    default:
      return {
        cardClass:
          'border-slate-200 border-l-4 border-l-slate-400 bg-slate-50/85 hover:border-slate-300',
        rowClass:
          'border-l-4 border-l-slate-400 bg-slate-50/80 hover:bg-slate-100/75',
        badgeClass: 'border-slate-300 bg-slate-200/80 text-slate-700',
        titleClass: 'text-slate-600',
        descClass: 'text-slate-500',
      };
  }
}
