import type { NotificationItem } from './use-notification-feed';

/**
 * Trang CHI TIẾT của bản ghi mà thông báo nói tới (nút "Xem chi tiết").
 *
 * `referenceId` do backend gán theo loại thông báo:
 * - CONTRACT / CONTRACT_* / ADDENDUM_* / COMPLAINT gửi cho các bên hợp đồng → mã hợp đồng 4 bên.
 * - COMPLAINT gửi cho Admin → mã khiếu nại.
 * - STAFFING_CONTRACT_* → mã hợp đồng B2B nhân lực.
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

function detailFor(role: NotificationRole, type: string, ref: string | null): string | null {
  if (role === 'family' && type.startsWith('MATCHING_QUEUE_')) {
    return '/doctors/matching';
  }
  if (!ref) return null;
  switch (role) {
    case 'family':
      if (FAMILY_PRE_ACTIVATION_CONTRACT_TYPES.has(type)) {
        return `/booking/tracking?contractId=${ref}`;
      }
      if (isCareContractType(type)) return `/family/subscription/${ref}`;
      return null;
    case 'doctor':
      if (type === 'COMPLAINT' || type.startsWith('COMPLAINT_')) {
        return '/doctor/complaints';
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
      return null;
    case 'facility':
      if (type.startsWith('STAFFING_CONTRACT_')) return `/facility/contracts/${ref}`;
      if (type === 'RENEWAL_ACTIVATION_BLOCKED' || isCareContractType(type)) {
        return `/facility/coordination/${ref}`;
      }
      if (type === 'ENCOUNTER_RECORD_OVERDUE_ESCALATION') {
        return `/facility/encounters?encounterId=${ref}`;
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
      if (type === 'ENCOUNTER_RECORD_OVERDUE_ESCALATION') {
        return '/admin/disputes?tab=DUAL_LANE';
      }
      if (type === 'COMPLAINT' || type.startsWith('COMPLAINT_')) {
        return `/admin/disputes?complaintId=${ref}`;
      }
      if (type.startsWith('DOCTOR_QUOTA')) return '/admin#admin-quota-proposals';
      if (isDoctorProfileType(type)) return `/admin/doctors/${ref}`;
      if (type.startsWith('FACILITY_')) return `/admin/facilities/${ref}`;
      if (type.startsWith('STAFFING_CONTRACT_')) return `/admin/contracts/staffing/${ref}`;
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
