'use client';

import { isFacilityRole } from '@/components/layout/facility-verification-gate';
import { useAuth } from '@/features/auth/context/auth-context';
import {
  formatNotificationTime,
  markAllNotificationsRead,
  markNotificationsRead,
  useNotificationFeed,
  type NotificationItem,
} from './use-notification-feed';

export type FacilityNotification = NotificationItem;

const refreshEvent = 'famidoc:facility-notifications-refresh';

export function getFacilityNotificationTime(item: FacilityNotification) {
  return formatNotificationTime(item);
}
export function getFacilityNotificationAction(item: FacilityNotification) {
  const type = (item.type || '').toUpperCase();

  if (type === 'SUPPORT_CASE_FACILITY') {
    return {
      href: '/facility/support',
      label: 'Xem trao đổi Nền tảng',
      icon: 'forum',
      type: 'Yêu cầu gửi Nền tảng',
    };
  }

  // Xếp lịch tự động sau thanh toán thất bại / thiếu dữ liệu: referenceId là mã hợp đồng.
  if (
    type === 'ENCOUNTER_AUTO_SCHEDULE_FAILED' ||
    type === 'ENCOUNTER_AUTO_SCHEDULE_MISSING_DATA'
  ) {
    return {
      href: item.referenceId
        ? `/facility/coordination/${encodeURIComponent(item.referenceId)}`
        : '/facility/contracts?type=FOUR_PARTY',
      label: 'Xếp lịch lại',
      icon: 'event_repeat',
      type:
        type === 'ENCOUNTER_AUTO_SCHEDULE_FAILED'
          ? 'Lỗi xếp lịch'
          : 'Thiếu thông tin xếp lịch',
    };
  }

  if (type === 'ENCOUNTER_RECORD_OVERDUE_ESCALATION') {
    return {
      href: item.referenceId
        ? `/facility/encounters/${encodeURIComponent(item.referenceId)}`
        : '/facility/encounters',
      label: 'Xem ca khám quá hạn',
      icon: 'assignment_late',
      type: 'Quá hạn hồ sơ',
    };
  }

  if (type.startsWith('ENCOUNTER_') || type.startsWith('RESCHEDULE_')) {
    return {
      href: '/facility/schedules',
      label: 'Xem lịch khám',
      icon: 'calendar_month',
      type: 'Điều phối khám',
    };
  }
  if (type === 'RENEWAL_ACTIVATION_BLOCKED') {
    return {
      href: '/facility/contracts?type=FOUR_PARTY',
      label: 'Xem hợp đồng gia hạn',
      icon: 'contract_edit',
      type: 'Gia hạn bị chặn',
    };
  }
  if (
    type.startsWith('DOCTOR_INCIDENT_') ||
    type.startsWith('DOCTOR_REPLACEMENT_')
  ) {
    return {
      href: '/facility/contracts',
      label: 'Xử lý thay thế bác sĩ',
      icon: 'swap_horiz',
      type: 'Sự cố bác sĩ',
    };
  }
  if (
    type === 'CONTRACT_PENDING_DOCTOR_REVIEW' ||
    type === 'CONTRACT_APPROVAL_REJECTED' ||
    type === 'CONTRACT_CLINICAL_REVIEW_ACCEPTED' ||
    type === 'CONTRACT_CLINICAL_REVIEW_EXPIRED'
  ) {
    return {
      href: item.referenceId
        ? `/facility/coordination/${encodeURIComponent(item.referenceId)}`
        : '/facility/contracts',
      label: 'Xem chi tiết hợp đồng',
      icon: 'contract_edit',
      type: 'Thẩm định hợp đồng',
    };
  }
  // Hợp đồng B2B cung ứng nhân lực với nền tảng.
  if (
    type === 'B2B_CONTRACT_EXPIRING_30D' ||
    type.startsWith('STAFFING_CONTRACT_') ||
    type.startsWith('MATCHING_QUEUE_')
  ) {
    return {
      href: '/facility/contracts',
      label: 'Danh sách hợp đồng B2B',
      icon: 'contract_edit',
      type:
        type === 'B2B_CONTRACT_EXPIRING_30D'
          ? 'Hợp đồng B2B sắp hết hạn'
          : 'Hợp đồng B2B',
    };
  }
  // Hợp đồng chăm sóc 4 bên (referenceId là mã hợp đồng) → danh sách hợp đồng 4 bên.
  if (type === 'CONTRACT' || type.startsWith('CONTRACT_') || type.startsWith('ADDENDUM_')) {
    return {
      href: '/facility/contracts?type=FOUR_PARTY',
      label: 'Danh sách hợp đồng 4 bên',
      icon: 'contract',
      type: 'Hợp đồng',
    };
  }
  if (type.startsWith('DOCTOR_') || type.startsWith('QUOTA_')) {
    return {
      href: '/facility/doctors',
      label: 'Quản lý bác sĩ',
      icon: 'stethoscope',
      type: 'Nhân sự bác sĩ',
    };
  }
  if (type.startsWith('COMPLAINT') || type.startsWith('DISPUTE')) {
    return {
      href: '/facility/complaints',
      label: 'Xử lý phản ánh',
      icon: 'support_agent',
      type: 'Phản ánh',
    };
  }
  if (
    type.startsWith('SETTLEMENT') ||
    type.startsWith('INVOICE') ||
    type.startsWith('PAYMENT')
  ) {
    return {
      href: '/facility/revenue',
      label: 'Xem doanh thu',
      icon: 'payments',
      type: 'Đối soát B2B',
    };
  }
  if (type === 'FACILITY_ACCOUNT_CREATED' || type.startsWith('FACILITY_LEGAL_')) {
    return {
      href: '/facility/legal-profile',
      label: 'Hồ sơ pháp lý',
      icon: 'policy',
      type: 'Pháp lý CSYT',
    };
  }
  return {
    href: '/notifications',
    label: 'Xem thông báo',
    icon: 'notifications',
    type: 'Hệ thống',
  };
}

export function useFacilityNotificationOwner() {
  const { user, role, isAuthenticated } = useAuth();
  return isAuthenticated && isFacilityRole(role) ? user?.id : undefined;
}

export function useFacilityNotifications(
  userId: string | undefined,
  page = 1,
  limit = 20,
  filter = 'all',
  extra?: { type?: string; from?: string; to?: string },
) {
  return useNotificationFeed<FacilityNotification>({
    refreshEvent,
    errorMessage: 'Chưa tải được thông báo cơ sở y tế.',
    userId,
    page,
    limit,
    filter,
    type: extra?.type,
    from: extra?.from,
    to: extra?.to,
  });
}

export async function markFacilityNotificationsRead(ids: string[]) {
  return markNotificationsRead(ids, refreshEvent);
}

export async function markAllFacilityNotificationsRead(type?: string) {
  return markAllNotificationsRead(refreshEvent, type);
}
