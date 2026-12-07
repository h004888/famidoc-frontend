'use client';

import { isFamilyRole } from '@/components/layout/family-subscription-gate';
import { useAuth } from '@/features/auth/context/auth-context';
import {
  formatNotificationTime,
  markNotificationsRead,
  useNotificationFeed,
  type NotificationItem,
} from './use-notification-feed';

export type FamilyNotification = NotificationItem;

export const PRESCRIPTION_NOTIFICATION = 'PRESCRIPTION_SHARED';
const refreshEvent = 'famidoc:notifications-refresh';

export function getNotificationTime(item: FamilyNotification) {
  return formatNotificationTime(item);
}
export function getNotificationAction(item: FamilyNotification) {
  const type = (item.type || '').toUpperCase();
  const supportQuery = item.referenceId
    ? '?supportCaseId=' + encodeURIComponent(item.referenceId)
    : '';
  if (type === PRESCRIPTION_NOTIFICATION && item.referenceId) {
    return {
      href: `/family/prescriptions/${encodeURIComponent(item.referenceId)}`,
      label: 'Xem đơn thuốc',
      icon: 'medication',
      type: 'Đơn thuốc',
    };
  }
  if (
    type === 'CONTRACT_CLINICAL_REVIEW_ACCEPTED' ||
    type === 'CONTRACT_APPROVAL_REJECTED' ||
    type === 'CONTRACT_CLINICAL_REVIEW_EXPIRED' ||
    type === 'CONTRACT_PENDING_DOCTOR_REVIEW'
  ) {
    return {
      href: item.referenceId
        ? `/booking/tracking?contractId=${encodeURIComponent(item.referenceId)}`
        : '/booking/tracking',
      label: 'Theo dõi hợp đồng',
      icon: 'contract_edit',
      type: 'Thẩm định hồ sơ',
    };
  }
  if (
    type.startsWith('DOCTOR_INCIDENT_') ||
    type.startsWith('DOCTOR_REPLACEMENT_')
  ) {
    return {
      href: '/family/subscription',
      label: 'Xem bác sĩ thay thế',
      icon: 'swap_horiz',
      type: 'Thay thế bác sĩ',
    };
  }
  // Xếp lịch tự động sau thanh toán chưa xong: referenceId là mã hợp đồng.
  if (
    item.type === 'ENCOUNTER_MANUAL_SCHEDULE_REQUIRED' ||
    item.type === 'ENCOUNTER_AUTO_SCHEDULE_FAILED' ||
    item.type === 'ENCOUNTER_AUTO_SCHEDULE_MISSING_DATA'
  ) {
    const contractQuery = item.referenceId
      ? `?contractId=${encodeURIComponent(item.referenceId)}`
      : '';
    return {
      href: `/family/appointments${contractQuery}`,
      label: 'Xem lịch hẹn',
      icon: 'event_busy',
      type:
        item.type === 'ENCOUNTER_MANUAL_SCHEDULE_REQUIRED'
          ? 'Chờ bác sĩ xếp lịch'
          : item.type === 'ENCOUNTER_AUTO_SCHEDULE_FAILED'
            ? 'Xếp lịch chưa thành công'
            : 'Cần bổ sung thông tin',
    };
  }
  if (
    item.type.startsWith('ENCOUNTER_') ||
    item.type.startsWith('RESCHEDULE_')
  ) {
    return {
      href: '/family/appointments',
      label: 'Xem lịch hẹn',
      icon: 'calendar_month',
      type: 'Lịch khám',
    };
  }
  if (item.type === 'CONTRACT_EXPIRY_15D') {
    return {
      href: item.referenceId
        ? `/family/subscription/${encodeURIComponent(item.referenceId)}`
        : '/family/subscription',
      label: 'Xem hợp đồng',
      icon: 'event_note',
      type: 'Hợp đồng',
    };
  }
  if (
    item.type === 'COMPLAINT' ||
    item.type === 'SUPPORT_CASE_COMPLAINT'
  ) {
    return {
      href: '/family/feedback' + (item.type === 'SUPPORT_CASE_COMPLAINT' ? supportQuery : ''),
      label: 'Xem khiếu nại',
      icon: 'gavel',
      type: 'Khiếu nại',
    };
  }
  if (
    item.type === 'SUPPORT_CASE_PAYMENT' ||
    item.type === 'SUPPORT_CASE'
  ) {
    return {
      href: '/family/billing' + supportQuery,
      label: 'Xem hỗ trợ thanh toán',
      icon: 'payments',
      type: 'Thanh toán',
    };
  }
  return null;
}

export function useFamilyNotificationOwner() {
  const { user, role, isAuthenticated } = useAuth();
  return isAuthenticated && isFamilyRole(role) ? user?.id : undefined;
}

export function useFamilyNotifications(
  userId: string | undefined,
  page = 1,
  limit = 20,
  filter = 'all',
) {
  return useNotificationFeed<FamilyNotification>({
    refreshEvent,
    errorMessage: 'Chưa tải được thông báo.',
    userId,
    page,
    limit,
    filter,
    type: filter === 'prescriptions' ? PRESCRIPTION_NOTIFICATION : undefined,
  });
}

export async function markFamilyNotificationsRead(ids: string[]) {
  return markNotificationsRead(ids, refreshEvent);
}
