'use client';

import { useAuth } from '@/features/auth/context/auth-context';
import {
  formatNotificationTime,
  markNotificationsRead,
  useNotificationFeed,
  type NotificationItem,
} from './use-notification-feed';

export type DoctorNotification = NotificationItem;

const refreshEvent = 'famidoc:doctor-notifications-refresh';

export function getDoctorNotificationTime(item: DoctorNotification) {
  return formatNotificationTime(item);
}
export function getDoctorNotificationAction(item: DoctorNotification) {
  // Thông báo xếp lịch tự động sau thanh toán: referenceId là mã HỢP ĐỒNG, không phải mã ca khám.
  if (item.type === 'ENCOUNTER_MANUAL_SCHEDULE_REQUIRED') {
    return {
      href: '/doctor/timetable/manual-schedule',
      label: 'Xếp lịch thủ công',
      icon: 'edit_calendar',
      type: 'Cần xếp lịch tay',
    };
  }
  if (item.type === 'ENCOUNTER_AUTO_CONFIRMED') {
    return {
      href: '/doctor/timetable',
      label: 'Xem lịch trực',
      icon: 'calendar_month',
      type: 'Lịch tự động',
    };
  }
  if (item.type === 'ENCOUNTER_RESCHEDULE_REQUESTED') {
    return {
      href: '/doctor/timetable',
      label: 'Xem yêu cầu đổi lịch',
      icon: 'event_repeat',
      type: 'Đổi lịch',
    };
  }
  if (item.type.startsWith('ENCOUNTER_')) {
    if (item.referenceId) {
      return {
        href: `/doctor/encounters?encounterId=${encodeURIComponent(item.referenceId)}`,
        label: 'Mở ca khám',
        icon: 'clinical_notes',
        type:
          item.type === 'ENCOUNTER_RECORD_OVERDUE'
            ? 'Quá hạn hồ sơ'
            : item.type === 'ENCOUNTER_RECORD_DUE_SOON'
              ? 'Nhắc hạn hồ sơ'
              : 'Ca khám',
      };
    }
    return {
      href: '/doctor/timetable',
      label: 'Xem lịch trực',
      icon: 'calendar_month',
      type: 'Lịch khám',
    };
  }
  if (item.type === 'REFERRAL_RESULT_SUBMITTED') {
    return {
      href: item.referenceId
        ? `/doctor/encounters?encounterId=${encodeURIComponent(item.referenceId)}`
        : '/doctor/encounters',
      label: 'Xem kết quả chỉ định',
      icon: 'assignment_turned_in',
      type: 'Kết quả chỉ định',
    };
  }
  if (item.type.startsWith('STAFFING_CONTRACT_')) {
    return {
      href: item.referenceId
        ? `/doctor/contracts/${encodeURIComponent(item.referenceId)}`
        : '/doctor/contracts',
      label: 'Xem hợp đồng',
      icon: 'contract_edit',
      type: 'Hợp đồng',
    };
  }
  if (
    item.type.startsWith('DOCTOR_CREDENTIALS_') ||
    item.type.startsWith('DOCTOR_FACILITY_') ||
    item.type.startsWith('DOCTOR_PLATFORM_') ||
    item.type === 'DOCTOR_ONBOARDING_COMPLETED'
  ) {
    return {
      href: '/doctor/verification',
      label: 'Xem hồ sơ xác minh',
      icon: 'verified_user',
      type: 'Xác minh',
    };
  }
  if (item.type === 'HOME_VISIT' || item.type.startsWith('RESCHEDULE_')) {
    return {
      href: '/doctor/timetable',
      label: 'Xem lịch trực',
      icon: 'calendar_month',
      type: 'Lịch khám',
    };
  }
  return {
    href: '/notifications',
    label: 'Xem thông báo',
    icon: 'notifications',
    type: 'Thông báo',
  };
}

export function useDoctorNotificationOwner() {
  const { user, role, isAuthenticated } = useAuth();
  return isAuthenticated && role === 'DOCTOR' ? user?.id : undefined;
}

export function useDoctorNotifications(
  userId: string | undefined,
  page = 1,
  limit = 20,
  filter = 'all',
) {
  return useNotificationFeed<DoctorNotification>({
    refreshEvent,
    errorMessage: 'Chưa tải được thông báo.',
    userId,
    page,
    limit,
    filter,
  });
}

export async function markDoctorNotificationsRead(ids: string[]) {
  return markNotificationsRead(ids, refreshEvent);
}
