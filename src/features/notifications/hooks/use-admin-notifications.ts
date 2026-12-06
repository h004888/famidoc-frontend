'use client';

import { useAuth } from '@/features/auth/context/auth-context';
import {
  formatNotificationTime,
  markNotificationsRead,
  useNotificationFeed,
  type NotificationItem,
} from './use-notification-feed';

export type AdminNotification = NotificationItem;

const refreshEvent = 'famidoc:admin-notifications-refresh';

export function getAdminNotificationTime(item: AdminNotification) {
  return formatNotificationTime(item);
}

/** Trang đích theo loại thông báo backend gửi cho quản trị viên. */
export function getAdminNotificationAction(item: AdminNotification) {
  const type = (item.type || '').toUpperCase();

  if (type.startsWith('COMPLAINT') || type.startsWith('DISPUTE') || type === 'SUPPORT_CASE_COMPLAINT') {
    return { href: '/admin/disputes', label: 'Thụ lý khiếu nại', icon: 'gavel', type: 'Khiếu nại' };
  }
  if (
    type.startsWith('PAYMENT') ||
    type.startsWith('SETTLEMENT') ||
    type.startsWith('INVOICE') ||
    type.startsWith('RECONCILIATION') ||
    type === 'SUPPORT_CASE_PAYMENT' ||
    type === 'SUPPORT_CASE'
  ) {
    return {
      href: '/admin/reconciliation',
      label: 'Xử lý đối soát',
      icon: 'receipt_long',
      type: 'Thanh toán / Đối soát',
    };
  }
  if (type.startsWith('DOCTOR_')) {
    return { href: '/admin/doctors', label: 'Danh sách bác sĩ', icon: 'stethoscope', type: 'Bác sĩ' };
  }
  if (type.startsWith('FACILITY_')) {
    return { href: '/admin/facilities', label: 'Danh sách CSYT', icon: 'local_hospital', type: 'Cơ sở y tế' };
  }
  if (
    type === 'CONTRACT' ||
    type.startsWith('CONTRACT_') ||
    type.startsWith('STAFFING_CONTRACT_') ||
    type.startsWith('ADDENDUM_')
  ) {
    return { href: '/admin/contracts', label: 'Danh sách hợp đồng', icon: 'contract', type: 'Hợp đồng' };
  }
  return { href: '/notifications', label: 'Xem thông báo', icon: 'notifications', type: 'Hệ thống' };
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
) {
  return useNotificationFeed<AdminNotification>({
    refreshEvent,
    errorMessage: 'Chưa tải được thông báo quản trị.',
    userId,
    page,
    limit,
    filter,
  });
}

export async function markAdminNotificationsRead(ids: string[]) {
  return markNotificationsRead(ids, refreshEvent);
}
