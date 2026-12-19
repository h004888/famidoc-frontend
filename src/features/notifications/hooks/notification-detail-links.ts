import type { NotificationItem } from './use-notification-feed';

/**
 * Trang CHI TIẾT của bản ghi mà thông báo nói tới (nút "Xem chi tiết").
 *
 * `referenceId` do backend gán theo loại thông báo:
 * - CONTRACT / CONTRACT_* / ADDENDUM_* → mã hợp đồng 4 bên.
 * - COMPLAINT → mã phản ánh (thống nhất cho cả 4 vai trò).
 * - STAFFING_CONTRACT_* / B2B_CONTRACT_EXPIRING_30D → mã hợp đồng B2B nhân lực.
 * - DOCTOR_* → mã bác sĩ (trừ DOCTOR_QUOTA_* là mã đề xuất, DOCTOR_REVIEW là mã đánh giá).
 * - FACILITY_* → mã cơ sở y tế.
 *
 * Trả về `null` khi không có trang chi tiết riêng; khi đó dùng trang của nhóm (`fallbackHref`).
 */
export type NotificationRole = 'family' | 'facility' | 'doctor' | 'admin';

const NOTIFICATION_CENTER = '/notifications';

function isCareContractType(type: string) {
  return type === 'CONTRACT' || type.startsWith('CONTRACT_') || type.startsWith('ADDENDUM_');
}

const FAMILY_PRE_ACTIVATION_CONTRACT_TYPES = new Set([
  'CONTRACT_PENDING_DOCTOR_REVIEW',
  'CONTRACT_CLINICAL_REVIEW_ACCEPTED',
  'CONTRACT_APPROVAL_REJECTED',
  'CONTRACT_CLINICAL_REVIEW_EXPIRED',
]);

function isDoctorProfileType(type: string) {
  return (
    type.startsWith('DOCTOR_') &&
    !type.startsWith('DOCTOR_QUOTA') &&
    !type.startsWith('DOCTOR_INCIDENT_') &&
    !type.startsWith('DOCTOR_REPLACEMENT_') &&
    type !== 'DOCTOR_REVIEW'
  );
}

/** Thông báo của luồng bản chỉnh sửa hồ sơ; `referenceId` là mã bản chỉnh sửa. */
function profileRevisionHref(role: NotificationRole, type: string): string | null {
  if (type === 'DOCTOR_REVISION_SUBMITTED') {
    if (role === 'facility') return '/facility/doctors?tab=revisions';
    if (role === 'admin') return '/admin/doctors?tab=revisions';
  }
  if (type === 'FACILITY_REVISION_SUBMITTED' && role === 'admin') {
    return '/admin/facilities?tab=revisions';
  }
  if (type === 'PROFILE_REVISION_APPROVED' || type === 'PROFILE_REVISION_REJECTED') {
    if (role === 'doctor') return '/doctor/profile';
    if (role === 'facility') return '/facility/legal-profile';
  }
  return null;
}

function detailFor(role: NotificationRole, type: string, ref: string | null): string | null {
  const revisionHref = profileRevisionHref(role, type);
  if (revisionHref) return revisionHref;
  if (role === 'family' && type.startsWith('MATCHING_QUEUE_')) {
    return '/doctors/matching';
  }
  if (role === 'facility' && type === 'FACILITY_ACCOUNT_CREATED') {
    return '/facility/legal-profile';
  }
  if (role === 'admin' && (type === 'SETTLEMENT' || type.startsWith('SETTLEMENT_'))) {
    return '/admin/reconciliation?tab=settlements';
  }
  if (role === 'admin' && type === 'ENCOUNTER_RECORD_OVERDUE_ESCALATION') {
    return '/admin/disputes?tab=DUAL_LANE';
  }
  if (role === 'admin' && type === 'TECHNICAL_ISSUE' && ref) {
    return `/admin/disputes?tab=TECHNICAL_ISSUES&issueId=${ref}`;
  }
  if (type === 'DOCTOR_INCIDENT_REPORTED' && !ref) {
    if (role === 'admin') return '/admin/contracts';
    if (role === 'facility') return '/facility/staff';
    if (role === 'doctor') return '/doctor/contracts';
  }
  if (!ref) return null;
  switch (role) {
    case 'family':
      if (type === 'CARE_MESSAGE_RECEIVED') {
        return `/family/messages?contractId=${ref}`;
      }
      if (type === 'COMPLAINT' || type.startsWith('COMPLAINT_')) {
        return `/family/feedback/complaints/${ref}`;
      }
      if (type === 'TELEHEALTH_ROOM_OPENED' || type === 'ENCOUNTER_VIDEO_DUE_NOW') {
        return `/family/telemedicine?encounterId=${ref}`;
      }
      if (type === 'ENCOUNTER_CADENCE_FINALIZED') {
        return `/family/appointments?contractId=${ref}`;
      }
      if (FAMILY_PRE_ACTIVATION_CONTRACT_TYPES.has(type)) {
        return `/booking/tracking?contractId=${ref}`;
      }
      if (isCareContractType(type) || type === 'CARE_DOCTOR_PROFILE_UPDATED') {
        return `/family/subscription/${ref}`;
      }
      return null;
    case 'doctor':
      if (type === 'CARE_MESSAGE_RECEIVED') {
        return `/doctor/messages?contractId=${ref}`;
      }
      if (type === 'COMPLAINT' || type.startsWith('COMPLAINT_')) {
        return `/doctor/complaints/${ref}`;
      }
      if (isCareContractType(type)) return `/doctor/contracts/${ref}`;
      if (type === 'ENCOUNTER_MANUAL_SCHEDULE_REQUIRED') {
        return '/doctor/timetable/manual-schedule';
      }
      if (type === 'ENCOUNTER_AUTO_CONFIRMED') return '/doctor/timetable';
      if (type.startsWith('ENCOUNTER_CADENCE_')) return `/doctor/contracts/${ref}`;
      if (type === 'TELEHEALTH_SESSION_AUTO_CLOSED') {
        return `/doctor/encounters/${ref}/wrap-up`;
      }
      if (
        type === 'ENCOUNTER_VIDEO_DUE_NOW' ||
        type === 'TELEHEALTH_ROOM_OPENED' ||
        type === 'TELEHEALTH_FAMILY_WAITING'
      ) {
        return `/doctor/telemedicine?encounterId=${ref}`;
      }
      return null;
    case 'facility':
      if (type.startsWith('STAFFING_CONTRACT_') || type === 'B2B_CONTRACT_EXPIRING_30D') {
        return `/facility/contracts/${ref}`;
      }
      if (type === 'COMPLAINT' || type.startsWith('COMPLAINT_')) {
        return `/facility/complaints/${ref}`;
      }
      if (type === 'RENEWAL_ACTIVATION_BLOCKED' || isCareContractType(type)) {
        return `/facility/coordination/${ref}`;
      }
      if (type === 'ENCOUNTER_RECORD_OVERDUE_ESCALATION') {
        return `/facility/encounters/${ref}`;
      }
      if (
        type === 'ENCOUNTER_AUTO_SCHEDULE_FAILED' ||
        type === 'ENCOUNTER_AUTO_SCHEDULE_MISSING_DATA'
      ) {
        return `/facility/coordination/${ref}`;
      }
      if (isDoctorProfileType(type)) {
        return `/facility/doctors/${ref}`;
      }
      return null;
    case 'admin':
      if (type === 'SUPPORT_CASE_COMPLAINT') {
        return `/admin/disputes?tab=SUPPORT_CASES&supportCaseId=${ref}`;
      }
      if (type === 'SUPPORT_CASE_PAYMENT' || type === 'SUPPORT_CASE') {
        return `/admin/reconciliation?tab=payment-issues&supportCaseId=${ref}`;
      }
      if (type === 'COMPLAINT' || type.startsWith('COMPLAINT_')) {
        return `/admin/disputes?complaintId=${ref}`;
      }
      if (type.startsWith('DOCTOR_QUOTA')) return '/admin#admin-quota-proposals';
      if (isDoctorProfileType(type)) return `/admin/doctors/${ref}`;
      if (type.startsWith('FACILITY_')) return `/admin/facilities/${ref}`;
      if (type.startsWith('STAFFING_CONTRACT_') || type === 'B2B_CONTRACT_EXPIRING_30D') {
        return `/admin/contracts/staffing/${ref}`;
      }
      if (type === 'RENEWAL_ACTIVATION_BLOCKED' || isCareContractType(type)) {
        return `/admin/contracts/${ref}/review`;
      }
      return null;
  }
}

/**
 * Đích của nút "Xem chi tiết": trang chi tiết bản ghi nếu có, nếu không thì trang của nhóm.
 * `null` nghĩa là thông báo không dẫn tới đâu (vd. SYSTEM) — chỉ đọc nội dung.
 */
export function getNotificationDetailHref(
  role: NotificationRole,
  item: Pick<NotificationItem, 'type' | 'referenceId'>,
  fallbackHref: string | null | undefined,
): string | null {
  const type = (item.type || '').toUpperCase();
  const ref = item.referenceId ? encodeURIComponent(item.referenceId) : null;
  const detail = detailFor(role, type, ref);
  if (detail) return detail;
  return fallbackHref && fallbackHref !== NOTIFICATION_CENTER ? fallbackHref : null;
}

/** Hành động phụ chỉ hiện khi nó dẫn tới nơi khác với "Xem chi tiết". */
export function getSecondaryActionHref(
  actionHref: string | null | undefined,
  detailHref: string | null,
) {
  if (!actionHref || actionHref === NOTIFICATION_CENTER || actionHref === detailHref) return null;
  return actionHref;
}

const URGENT_NOTIFICATION_TYPES = new Set([
  'ENCOUNTER_RECORD_OVERDUE',
  'ENCOUNTER_RECORD_OVERDUE_ESCALATION',
  'ENCOUNTER_AUTO_SCHEDULE_FAILED',
  'CONTRACT_APPROVAL_REJECTED',
  'CONTRACT_CLINICAL_REVIEW_EXPIRED',
  'ENCOUNTER_RESCHEDULE_REJECTED',
  'RENEWAL_ACTIVATION_BLOCKED',
  'DOCTOR_REPLACEMENT_REJECTED_BY_FAMILY',
  'MATCHING_QUEUE_EXPIRED',
  'PAYMENT_FAILED',
]);

const WARNING_NOTIFICATION_TYPES = new Set([
  'B2B_CONTRACT_EXPIRING_30D',
  'ENCOUNTER_RECORD_DUE_SOON',
  'ENCOUNTER_MANUAL_SCHEDULE_REQUIRED',
  'ENCOUNTER_AUTO_SCHEDULE_MISSING_DATA',
  'TELEHEALTH_SESSION_AUTO_CLOSED',
  'ENCOUNTER_ATTENDANCE_CHECK',
  'CONTRACT_PENDING_DOCTOR_REVIEW',
]);

/** Phân màu badge theo mức độ khẩn cấp đồng nhất cho cả 4 vai trò. */
export function getNotificationSeverityBadgeClass(
  rawType: string | null | undefined,
  defaultBadgeClass: string,
): string {
  const type = (rawType || '').toUpperCase();
  if (URGENT_NOTIFICATION_TYPES.has(type)) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (
    WARNING_NOTIFICATION_TYPES.has(type) ||
    type.startsWith('DOCTOR_INCIDENT_') ||
    type.startsWith('DOCTOR_REPLACEMENT_') ||
    type === 'COMPLAINT' ||
    type.startsWith('COMPLAINT_') ||
    type.startsWith('DISPUTE') ||
    type === 'SUPPORT_CASE_COMPLAINT' ||
    type.startsWith('ENCOUNTER_RESCHEDULE_') ||
    type.startsWith('RESCHEDULE_')
  ) {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return defaultBadgeClass;
}
