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

function detailFor(role: NotificationRole, type: string, ref: string | null): string | null {
  if (!ref) return null;
  switch (role) {
    case 'family':
      if (isCareContractType(type)) return `/family/subscription/${ref}`;
      return null;
    case 'doctor':
      // Phản ánh dịch vụ gắn với hợp đồng: bác sĩ không có trang khiếu nại riêng.
      if (isCareContractType(type) || type === 'COMPLAINT') return `/doctor/contracts/${ref}`;
      return null;
    case 'facility':
      if (type.startsWith('STAFFING_CONTRACT_')) return `/facility/contracts/${ref}`;
      if (isCareContractType(type)) return `/facility/coordination/${ref}`;
      if (type.startsWith('DOCTOR_') && !type.startsWith('DOCTOR_QUOTA')) {
        return `/facility/doctors/${ref}`;
      }
      return null;
    case 'admin':
      if (type === 'COMPLAINT' || type.startsWith('COMPLAINT_')) {
        return `/admin/disputes?complaintId=${ref}`;
      }
      if (
        type.startsWith('DOCTOR_QUOTA') ||
        type.startsWith('DOCTOR_INCIDENT_') ||
        type.startsWith('DOCTOR_REPLACEMENT_')
      ) {
        return null;
      }
      if (type.startsWith('DOCTOR_')) return `/admin/doctors/${ref}`;
      if (type.startsWith('FACILITY_')) return `/admin/facilities/${ref}`;
      if (type.startsWith('STAFFING_CONTRACT_')) return `/admin/contracts/staffing/${ref}`;
      if (isCareContractType(type) || type === 'RENEWAL_ACTIVATION_BLOCKED') {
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
