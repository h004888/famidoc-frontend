'use client';

import { useAuth } from '@/features/auth/context/auth-context';
import {
  formatNotificationTime,
  markAllNotificationsRead,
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
  const type = (item.type || '').toUpperCase();

  if (type === 'CARE_MESSAGE_RECEIVED') {
    return {
      href: item.referenceId
        ? `/doctor/messages?contractId=${encodeURIComponent(item.referenceId)}`
        : '/doctor/messages',
      label: 'Mở tin nhắn',
      icon: 'chat',
      type: 'Tin nhắn mới',
    };
  }

  if (
    type.startsWith('DOCTOR_INCIDENT_') ||
    type.startsWith('DOCTOR_REPLACEMENT_')
  ) {
    return {
      href: '/doctor/contracts',
      label: 'Xem bàn giao & sự cố',
      icon: 'swap_horiz',
      type: 'Thay thế bác sĩ',
    };
  }
  if (
    type === 'CONTRACT_PENDING_DOCTOR_REVIEW' ||
    type === 'CONTRACT_APPROVAL_REJECTED' ||
    type === 'CONTRACT_CLINICAL_REVIEW_ACCEPTED' ||
    type === 'CONTRACT_CLINICAL_REVIEW_EXPIRED' ||
    type.startsWith('CONTRACT_')
  ) {
    return {
      href: item.referenceId
        ? `/doctor/contracts/${encodeURIComponent(item.referenceId)}`
        : '/doctor/contracts',
      label:
        type === 'CONTRACT_PENDING_DOCTOR_REVIEW'
          ? 'Thẩm định hồ sơ'
          : 'Xem hợp đồng',
      icon: 'contract_edit',
      type:
        type === 'CONTRACT_PENDING_DOCTOR_REVIEW'
          ? 'Thẩm định hồ sơ'
          : 'Hợp đồng',
    };
  }
  // Thông báo xếp lịch tự động sau thanh toán: referenceId là mã HỢP ĐỒNG, không phải mã ca khám.
  if (type === 'ENCOUNTER_MANUAL_SCHEDULE_REQUIRED') {
    return {
      href: '/doctor/timetable/manual-schedule',
      label: 'Xếp lịch thủ công',
      icon: 'edit_calendar',
      type: 'Cần xếp lịch tay',
    };
  }
  if (type === 'ENCOUNTER_AUTO_CONFIRMED') {
    return {
      href: '/doctor/timetable',
      label: 'Xem lịch trực',
      icon: 'calendar_month',
      type: 'Lịch tự động',
    };
  }
  if (type.startsWith('ENCOUNTER_CADENCE_')) {
    return {
      href: item.referenceId
        ? `/doctor/contracts/${encodeURIComponent(item.referenceId)}`
        : '/doctor/contracts',
      label: 'Xem lộ trình định kỳ',
      icon: 'calendar_month',
      type: 'Lộ trình định kỳ',
    };
  }
  if (type === 'TELEHEALTH_SESSION_AUTO_CLOSED') {
    return {
      href: item.referenceId
        ? `/doctor/encounters/${encodeURIComponent(item.referenceId)}/wrap-up`
        : '/doctor/encounters',
      label: 'Hoàn tất ca khám',
      icon: 'video_call',
      type: 'Telehealth tự đóng',
    };
  }
  if (type === 'ENCOUNTER_VIDEO_DUE_NOW' || type === 'TELEHEALTH_FAMILY_WAITING') {
    return {
      href: item.referenceId
        ? `/doctor/telemedicine?encounterId=${encodeURIComponent(item.referenceId)}`
        : '/doctor/telemedicine',
      label:
        type === 'TELEHEALTH_FAMILY_WAITING'
          ? 'Vào phòng (gia đình đang chờ)'
          : 'Mở cuộc gọi Video',
      icon: 'video_call',
      type:
        type === 'TELEHEALTH_FAMILY_WAITING'
          ? 'Gia đình đang chờ'
          : 'Đến giờ khám Video',
    };
  }
  // Gia đình xin tư vấn/khám đột xuất → cần bác sĩ duyệt ở mục "Cần Bác sĩ phản hồi ngay".
  if (type === 'ENCOUNTER_ADHOC_REQUESTED') {
    return {
      href: '/doctor/timetable',
      label: 'Duyệt yêu cầu',
      icon: 'pending_actions',
      type: 'Yêu cầu khám mới',
    };
  }
  if (type === 'ENCOUNTER_RESCHEDULE_REQUESTED') {
    return {
      href: '/doctor/timetable',
      label: 'Xem yêu cầu đổi lịch',
      icon: 'event_repeat',
      type: 'Đổi lịch',
    };
  }
  if (type.startsWith('ENCOUNTER_RESCHEDULE_')) {
    return {
      href: '/doctor/timetable',
      label: 'Xem lịch làm việc',
      icon: 'event_repeat',
      type: 'Đổi lịch',
    };
  }
  if (type.startsWith('ENCOUNTER_')) {
    if (item.referenceId) {
      const refId = encodeURIComponent(item.referenceId);
      const isVideoHint = /tư vấn video|telehealth|trực tuyến \(video\)/i.test(
        `${item.title} ${item.content}`,
      );
      const isWrapUpReminder =
        item.type === 'ENCOUNTER_RECORD_OVERDUE' ||
        item.type === 'ENCOUNTER_RECORD_DUE_SOON';
      const href = isVideoHint
        ? isWrapUpReminder
          ? `/doctor/encounters/${refId}/wrap-up`
          : `/doctor/telemedicine?encounterId=${refId}`
        : `/doctor/encounters?encounterId=${refId}`;
      return {
        href,
        label: isVideoHint
          ? isWrapUpReminder
            ? 'Hoàn tất ca Video'
            : 'Mở phòng Video'
          : 'Mở ca khám',
        icon: isVideoHint ? 'video_call' : 'clinical_notes',
        type:
          type === 'ENCOUNTER_RECORD_OVERDUE'
            ? 'Quá hạn hồ sơ'
            : type === 'ENCOUNTER_RECORD_DUE_SOON'
              ? 'Nhắc hạn hồ sơ'
              : isVideoHint
                ? 'Tư vấn Video'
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
  if (type === 'REFERRAL_RESULT_SUBMITTED') {
    return {
      href: item.referenceId
        ? `/doctor/encounters?encounterId=${encodeURIComponent(item.referenceId)}`
        : '/doctor/encounters',
      label: 'Xem kết quả chỉ định',
      icon: 'assignment_turned_in',
      type: 'Kết quả chỉ định',
    };
  }
  if (
    type === 'CONTRACT' ||
    type.startsWith('CONTRACT_') ||
    type.startsWith('ADDENDUM_') ||
    type.startsWith('STAFFING_CONTRACT_') ||
    type.startsWith('MATCHING_QUEUE_')
  ) {
    return {
      href: '/doctor/contracts',
      label: 'Danh sách hợp đồng',
      icon: 'contract',
      type: 'Hợp đồng',
    };
  }
  // Phản ánh dịch vụ: điều hướng thẳng tới màn hình Phản ánh & Giải trình của bác sĩ.
  if (type === 'COMPLAINT' || type.startsWith('COMPLAINT_')) {
    return {
      href: '/doctor/complaints',
      label: 'Xem phản ánh & giải trình',
      icon: 'gavel',
      type: 'Phản ánh dịch vụ',
    };
  }
  if (type === 'DOCTOR_REVIEW') {
    return {
      href: '/doctor/profile',
      label: 'Xem đánh giá',
      icon: 'star',
      type: 'Đánh giá',
    };
  }
  if (type.startsWith('DOCTOR_QUOTA')) {
    return {
      href: '/doctor/profile',
      label: 'Xem hạn mức hồ sơ',
      icon: 'groups',
      type: 'Hạn mức bác sĩ',
    };
  }
  if (type.startsWith('DOCTOR_')) {
    return {
      href: '/doctor/verification',
      label: 'Xem hồ sơ hành nghề',
      icon: 'badge',
      type: 'Hồ sơ hành nghề',
    };
  }
  if (type === 'HOME_VISIT' || type.startsWith('RESCHEDULE_')) {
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
  extra?: { type?: string; from?: string; to?: string },
) {
  return useNotificationFeed<DoctorNotification>({
    refreshEvent,
    errorMessage: 'Chưa tải được thông báo.',
    userId,
    page,
    limit,
    filter,
    type: extra?.type,
    from: extra?.from,
    to: extra?.to,
  });
}

export async function markDoctorNotificationsRead(ids: string[]) {
  return markNotificationsRead(ids, refreshEvent);
}

export async function markAllDoctorNotificationsRead(type?: string) {
  return markAllNotificationsRead(refreshEvent, type);
}
