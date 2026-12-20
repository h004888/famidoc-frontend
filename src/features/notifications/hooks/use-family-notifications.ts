'use client';

import { isFamilyRole } from '@/components/layout/family-subscription-gate';
import { useAuth } from '@/features/auth/context/auth-context';
import {
  formatNotificationTime,
  markAllNotificationsRead,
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
  if (type === 'CARE_MESSAGE_RECEIVED') {
    return {
      href: item.referenceId
        ? `/family/messages?contractId=${encodeURIComponent(item.referenceId)}`
        : '/family/messages',
      label: 'Mở tin nhắn',
      icon: 'chat',
      type: 'Tin nhắn mới',
    };
  }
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
  if (type.startsWith('MATCHING_QUEUE_')) {
    return {
      href: '/doctors/matching',
      label: 'Xem hàng chờ ghép nối',
      icon: 'person_search',
      type: 'Ghép nối bác sĩ',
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
  // Lời dặn sau buổi Tư vấn Video (bác sĩ gửi ngay / hoàn tất ca).
  if (
    type === 'TELEHEALTH_CONSULT_NOTE_SHARED' ||
    type === 'TELEHEALTH_ENCOUNTER_COMPLETED'
  ) {
    return {
      href: '/family/medical-book',
      label: 'Xem kết quả trong Sổ khám',
      icon: 'medication',
      type: 'Kết quả khám',
    };
  }
  if (type === 'TELEHEALTH_ROOM_OPENED' || type === 'ENCOUNTER_VIDEO_DUE_NOW') {
    return {
      href: item.referenceId
        ? `/family/telemedicine?encounterId=${encodeURIComponent(item.referenceId)}`
        : '/family/telemedicine',
      label:
        type === 'TELEHEALTH_ROOM_OPENED'
          ? 'Vào phòng gọi Video'
          : 'Mở phòng chờ Video',
      icon: 'video_call',
      type:
        type === 'TELEHEALTH_ROOM_OPENED'
          ? 'Bác sĩ đã mở phòng'
          : 'Đến giờ Video',
    };
  }
  if (type === 'ENCOUNTER_START_OVERDUE_30M') {
    const isVideoHint = /tư vấn video|telehealth|video/i.test(
      `${item.title} ${item.content}`,
    );
    return {
      href: isVideoHint && item.referenceId
        ? `/family/telemedicine?encounterId=${encodeURIComponent(item.referenceId)}`
        : '/family/appointments',
      label: isVideoHint ? 'Mở phòng chờ Video' : 'Xem lịch hẹn',
      icon: isVideoHint ? 'video_call' : 'calendar_month',
      type: 'Nhắc quá giờ hẹn',
    };
  }
  if (type === 'REFERRAL_ORDER_ISSUED' || type === 'REFERRAL_ORDER_REMINDER_5D') {
    return {
      href: item.referenceId
        ? `/family/medical-book?encounterId=${encodeURIComponent(item.referenceId)}`
        : '/family/medical-book',
      label:
        type === 'REFERRAL_ORDER_REMINDER_5D'
          ? 'Cập nhật kết quả'
          : 'Xem phiếu chỉ định',
      icon: 'assignment',
      type:
        type === 'REFERRAL_ORDER_REMINDER_5D'
          ? 'Nhắc chỉ định khám'
          : 'Chỉ định khám',
    };
  }
  if (type === 'ENCOUNTER_CADENCE_FINALIZED') {
    const contractQuery = item.referenceId
      ? `?contractId=${encodeURIComponent(item.referenceId)}`
      : '';
    return {
      href: `/family/appointments${contractQuery}`,
      label: 'Xem lịch định kỳ',
      icon: 'calendar_month',
      type: 'Lộ trình định kỳ',
    };
  }
  // Xếp lịch tự động sau thanh toán chưa xong: referenceId là mã hợp đồng.
  if (
    type === 'ENCOUNTER_MANUAL_SCHEDULE_REQUIRED' ||
    type === 'ENCOUNTER_AUTO_SCHEDULE_FAILED' ||
    type === 'ENCOUNTER_AUTO_SCHEDULE_MISSING_DATA'
  ) {
    const contractQuery = item.referenceId
      ? `?contractId=${encodeURIComponent(item.referenceId)}`
      : '';
    return {
      href: `/family/appointments${contractQuery}`,
      label: 'Xem lịch hẹn',
      icon: 'event_busy',
      type:
        type === 'ENCOUNTER_MANUAL_SCHEDULE_REQUIRED'
          ? 'Chờ bác sĩ xếp lịch'
          : type === 'ENCOUNTER_AUTO_SCHEDULE_FAILED'
            ? 'Xếp lịch chưa thành công'
            : 'Cần bổ sung thông tin',
    };
  }
  if (
    type.startsWith('ENCOUNTER_') ||
    type.startsWith('RESCHEDULE_') ||
    type === 'HOME_VISIT'
  ) {
    return {
      href: '/family/appointments',
      label: 'Xem lịch hẹn',
      icon: 'calendar_month',
      type: 'Lịch khám',
    };
  }
  if (
    type === 'CONTRACT' ||
    type.startsWith('CONTRACT_') ||
    type.startsWith('ADDENDUM_')
  ) {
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
    type === 'COMPLAINT' ||
    type.startsWith('COMPLAINT_') ||
    type === 'SUPPORT_CASE_COMPLAINT'
  ) {
    return {
      href:
        type === 'SUPPORT_CASE_COMPLAINT'
          ? '/family/feedback' + supportQuery
          : '/family/feedback?tab=disputes',
      label: 'Xem phản ánh & giải trình',
      icon: 'gavel',
      type: 'Phản ánh',
    };
  }
  if (
    type === 'SUPPORT_CASE_PAYMENT' ||
    type === 'SUPPORT_CASE'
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
  extra?: { type?: string; from?: string; to?: string },
) {
  return useNotificationFeed<FamilyNotification>({
    refreshEvent,
    errorMessage: 'Chưa tải được thông báo.',
    userId,
    page,
    limit,
    filter,
    type: filter === 'prescriptions' ? PRESCRIPTION_NOTIFICATION : extra?.type,
    from: extra?.from,
    to: extra?.to,
  });
}

export async function markFamilyNotificationsRead(ids: string[]) {
  return markNotificationsRead(ids, refreshEvent);
}

export async function markAllFamilyNotificationsRead(type?: string) {
  return markAllNotificationsRead(refreshEvent, type);
}
