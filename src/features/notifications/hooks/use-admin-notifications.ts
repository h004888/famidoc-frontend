'use client';

import { useAuth } from '@/features/auth/context/auth-context';
import {
  formatNotificationTime,
  markAllNotificationsRead,
  markNotificationsRead,
  useNotificationFeed,
  type NotificationItem,
} from './use-notification-feed';

export type AdminNotification = NotificationItem;

const refreshEvent = 'famidoc:admin-notifications-refresh';

export function getAdminNotificationTime(item: AdminNotification) {
  return formatNotificationTime(item);
}

/** Trang đích theo loại thông báo backend gửi cho Admin. */
export function getAdminNotificationAction(item: AdminNotification) {
  const type = (item.type || '').toUpperCase();

  if (
    type.startsWith('DOCTOR_INCIDENT_') ||
    type.startsWith('DOCTOR_REPLACEMENT_')
  ) {
    return {
      href: '/admin/contracts',
      label: 'Xử lý sự cố bác sĩ',
      icon: 'swap_horiz',
      type: 'Sự cố bác sĩ',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }

  if (type === 'TECHNICAL_ISSUE') {
    return {
      href: '/admin/disputes?tab=TECHNICAL_ISSUES',
      label: 'Xử lý lỗi kỹ thuật',
      icon: 'build',
      type: 'Báo lỗi kỹ thuật',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }

  if (type === 'SUPPORT_CASE_FACILITY') {
    return {
      href: '/admin/facility-requests',
      label: 'Xem yêu cầu CSYT',
      icon: 'forum',
      type: 'Yêu cầu từ CSYT',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }

  if (
    type.startsWith('COMPLAINT') ||
    type.startsWith('DISPUTE') ||
    type === 'SUPPORT_CASE_COMPLAINT'
  ) {
    return {
      href: '/admin/disputes',
      label: 'Thụ lý phản ánh',
      icon: 'gavel',
      type: 'Phản ánh tranh chấp',
      badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    };
  }

  if (type === 'SETTLEMENT' || type.startsWith('SETTLEMENT_')) {
    return {
      href: '/admin/reconciliation?tab=settlements',
      label: 'Xem đối soát quyết toán',
      icon: 'receipt_long',
      type: 'Quyết toán CSYT',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }

  if (
    type.startsWith('PAYMENT') ||
    type.startsWith('INVOICE') ||
    type.startsWith('RECONCILIATION') ||
    type === 'SUPPORT_CASE_PAYMENT' ||
    type === 'SUPPORT_CASE'
  ) {
    return {
      href: '/admin/reconciliation',
      label: 'Xử lý đối soát',
      icon: 'receipt_long',
      type: 'Đối soát thanh toán',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }

  if (type.startsWith('DOCTOR_QUOTA')) {
    return {
      href: '/admin#admin-quota-proposals',
      label: 'Duyệt đề xuất hạn mức',
      icon: 'tune',
      type: 'Đề xuất hạn mức',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }

  if (type.startsWith('DOCTOR_')) {
    return {
      href: '/admin/doctors',
      label: 'Danh sách bác sĩ',
      icon: 'stethoscope',
      type: 'Bác sĩ',
      badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    };
  }

  if (type.startsWith('FACILITY_')) {
    return {
      href: '/admin/facilities',
      label: 'Danh sách CSYT',
      icon: 'local_hospital',
      type: 'Cơ sở y tế',
      badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    };
  }

  if (type === 'RENEWAL_ACTIVATION_BLOCKED') {
    return {
      href: '/admin/contracts',
      label: 'Điều phối hợp đồng gia hạn',
      icon: 'contract_edit',
      type: 'Gia hạn hợp đồng',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }

  if (type === 'ENCOUNTER_RECORD_OVERDUE_ESCALATION') {
    return {
      href: '/admin/disputes?tab=DUAL_LANE',
      label: 'Xử lý ca quá hạn',
      icon: 'assignment_late',
      type: 'Quá hạn hồ sơ',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }

  if (type.startsWith('ENCOUNTER_')) {
    return {
      href: '/admin/telehealth',
      label: 'Kiểm tra ca khám quá hạn',
      icon: 'clinical_notes',
      type: 'Cảnh báo ca khám',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (
    type === 'B2B_CONTRACT_EXPIRING_30D' ||
    type === 'CONTRACT' ||
    type.startsWith('CONTRACT_') ||
    type.startsWith('STAFFING_CONTRACT_') ||
    type.startsWith('ADDENDUM_')
  ) {
    return {
      href: '/admin/contracts',
      label: 'Danh sách hợp đồng',
      icon: 'contract_edit',
      type:
        type === 'B2B_CONTRACT_EXPIRING_30D'
          ? 'Hợp đồng B2B sắp hết hạn'
          : 'Hợp đồng',
      badgeClass:
        type === 'B2B_CONTRACT_EXPIRING_30D'
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }

  return {
    href: '/notifications',
    label: 'Xem thông báo',
    icon: 'notifications',
    type: 'Hệ thống',
    badgeClass: 'bg-slate-50 text-slate-700 border-slate-200',
  };
}

export function useAdminNotificationOwner() {
  const { user, role, isAuthenticated } = useAuth();
  return isAuthenticated && role === 'ADMIN' ? user?.id : undefined;
}

export function useAdminNotifications(
  userId: string | undefined,
  page = 1,
  limit = 20,
  filter = 'all',
  extra?: { type?: string; from?: string; to?: string },
) {
  return useNotificationFeed<AdminNotification>({
    refreshEvent,
    errorMessage: 'Chưa tải được thông báo Admin.',
    userId,
    page,
    limit,
    filter,
    type: extra?.type,
    from: extra?.from,
    to: extra?.to,
  });
}

export async function markAdminNotificationsRead(ids: string[]) {
  return markNotificationsRead(ids, refreshEvent);
}

export async function markAllAdminNotificationsRead(type?: string) {
  return markAllNotificationsRead(refreshEvent, type);
}
