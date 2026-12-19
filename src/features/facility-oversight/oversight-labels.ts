import type {
  OversightEncounterStatus,
  OversightEncounterType,
  RecordState,
} from '@/lib/api/facility-oversight.api';

export const encounterTypeLabel: Record<OversightEncounterType, string> = {
  HOME_VISIT: 'Khám tại nhà',
  TELEHEALTH: 'Tư vấn Video',
};

export const encounterStatusLabel: Record<OversightEncounterStatus, string> = {
  REQUESTED: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  ON_THE_WAY: 'Đang di chuyển',
  ARRIVED: 'Đã đến nơi',
  IN_PROGRESS: 'Đang khám',
  PENDING_RECORD: 'Chờ hoàn tất hồ sơ',
  WRAP_UP: 'Đang chốt hồ sơ',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  NO_SHOW: 'Vắng mặt',
  DISPUTED: 'Đang tranh chấp',
};

export const encounterStatusClass: Record<OversightEncounterStatus, string> = {
  REQUESTED: 'border-amber-200 bg-amber-50 text-amber-800',
  CONFIRMED: 'border-blue-200 bg-blue-50 text-blue-800',
  ON_THE_WAY: 'border-blue-200 bg-blue-50 text-blue-800',
  ARRIVED: 'border-blue-200 bg-blue-50 text-blue-800',
  IN_PROGRESS: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  PENDING_RECORD: 'border-amber-200 bg-amber-50 text-amber-800',
  WRAP_UP: 'border-amber-200 bg-amber-50 text-amber-800',
  COMPLETED: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  CANCELLED: 'border-slate-200 bg-slate-100 text-slate-600',
  NO_SHOW: 'border-rose-200 bg-rose-50 text-rose-700',
  DISPUTED: 'border-rose-200 bg-rose-50 text-rose-700',
};

export const recordStateMeta: Record<Exclude<RecordState, null>, { label: string; className: string }> = {
  ON_TIME: { label: 'Hồ sơ đúng hạn', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  LATE: { label: 'Nộp hồ sơ trễ', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  OVERDUE: { label: 'Quá hạn hồ sơ', className: 'border-rose-200 bg-rose-50 text-rose-700' },
};

export const complaintStatusText: Record<string, string> = {
  SUBMITTED: 'Mới gửi',
  INVESTIGATING: 'Đang xử lý',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
};

export const accessBasisLabel: Record<string, string> = {
  OPEN_COMPLAINT: 'Xác minh phản ánh',
  QUALITY_AUDIT: 'Kiểm tra chất lượng',
  AUTO_FACILITY_OVERSIGHT: 'Giám sát chuyên môn CSYT',
};

export const attendanceStatusLabel: Record<string, string> = {
  PLANNED: 'Dự kiến khám',
  ATTENDED: 'Có mặt khám',
  PRESENT: 'Có mặt',
  EXAMINED: 'Đã khám',
  ABSENT: 'Vắng mặt',
  EXCUSED: 'Xin vắng',
};

export const slotWindowLabel: Record<string, string> = {
  MORNING: 'Sáng',
  AFTERNOON: 'Chiều',
  EVENING: 'Tối',
};

/** Loại bỏ tiền tố metadata nội bộ `[SCHEDULE_META:{...}]` nếu còn sót từ backend. */
export function cleanScheduleReason(value: string | null | undefined): string {
  if (!value) return '';
  return value.replace(/^\[SCHEDULE_META:\{.*?\}\]\s*/i, '').trim();
}

export const progressionLabel: Record<string, string> = {
  IMPROVED: 'Tiến triển tốt',
  STABLE: 'Ổn định',
  WORSENED: 'Diễn tiến nặng hơn',
  NEW_SYMPTOM: 'Xuất hiện triệu chứng mới',
  UNCHANGED: 'Chưa thay đổi',
};

export const adherenceStatusLabel: Record<string, string> = {
  GOOD: 'Tuân thủ tốt',
  PARTIAL: 'Tuân thủ một phần',
  POOR: 'Kém tuân thủ',
  STOPPED: 'Ngưng thuốc',
  UNKNOWN: 'Chưa rõ',
};

export const homeMedicationAssessmentLabel: Record<string, string> = {
  CONTINUE: 'Tiếp tục dùng',
  ADJUST: 'Điều chỉnh liều',
  STOP: 'Ngưng sử dụng',
  OBSERVE: 'Theo dõi thêm',
};

export const referralStatusLabel: Record<string, string> = {
  ISSUED: 'Đã cấp phiếu',
  SUBMITTED: 'Đã nộp tuyến trên',
  REVIEWED: 'Đã tiếp nhận / phản hồi',
  CANCELLED: 'Đã hủy',
};

export function doctorDisplayName(doctor: { doctorName: string; academicTitle: string | null }) {
  return doctor.academicTitle ? `${doctor.academicTitle} ${doctor.doctorName}` : doctor.doctorName;
}

/** "2026-12-05" → "05/12/2026". */
export function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const [y, m, d] = value.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : value;
}

const dateTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatDateTime(value: string | null | undefined) {
  return value ? dateTimeFormat.format(new Date(value)) : '—';
}
