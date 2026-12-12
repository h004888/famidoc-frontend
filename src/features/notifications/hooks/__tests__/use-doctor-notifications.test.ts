import { describe, expect, it } from 'vitest';
import {
  getDoctorNotificationAction,
  type DoctorNotification,
} from '../use-doctor-notifications';
import { getFacilityNotificationAction } from '../use-facility-notifications';
import { getNotificationAction as getFamilyNotificationAction } from '../use-family-notifications';
import { getAdminNotificationAction } from '../use-admin-notifications';

function makeNotif(overrides: Partial<DoctorNotification>): DoctorNotification {
  return {
    id: 'n-1',
    type: 'ENCOUNTER_CONFIRMED',
    title: 'Thông báo',
    content: 'Nội dung',
    referenceId: null,
    isRead: false,
    createdAt: '2026-11-29T01:00:00.000Z',
    ...overrides,
  };
}

describe('getDoctorNotificationAction', () => {
  it('điều hướng ENCOUNTER_RESCHEDULE_APPROVED/REJECTED/WITHDRAWN về /doctor/timetable', () => {
    const action = getDoctorNotificationAction(
      makeNotif({ type: 'ENCOUNTER_RESCHEDULE_APPROVED', referenceId: 'E1' }),
    );
    expect(action.href).toBe('/doctor/timetable');
  });

  it('điều hướng ENCOUNTER_RESCHEDULE_REQUESTED về /doctor/timetable', () => {
    const action = getDoctorNotificationAction(
      makeNotif({ type: 'ENCOUNTER_RESCHEDULE_REQUESTED', referenceId: 'E1' }),
    );
    expect(action.href.startsWith('/doctor/timetable')).toBe(true);
  });

  it('điều hướng clinical review và doctor continuity đúng route trên cả 4 vai trò', () => {
    expect(
      getDoctorNotificationAction(
        makeNotif({ type: 'CONTRACT_PENDING_DOCTOR_REVIEW', referenceId: 'C1' }),
      ).href,
    ).toBe('/doctor/contracts/C1');
    expect(
      getDoctorNotificationAction(
        makeNotif({ type: 'DOCTOR_REPLACEMENT_PROPOSED', referenceId: 'INC1' }),
      ).href,
    ).toBe('/doctor/contracts');

    expect(
      getFacilityNotificationAction({
        id: 'f1',
        type: 'DOCTOR_INCIDENT_REPORTED',
        title: 'Sự cố BS',
        content: 'Nội dung',
        referenceId: 'INC1',
        isRead: false,
        createdAt: '2026-11-29T01:00:00.000Z',
      }).href,
    ).toBe('/facility/contracts');
    expect(
      getFacilityNotificationAction({
        id: 'f2',
        type: 'CONTRACT_PENDING_DOCTOR_REVIEW',
        title: 'Chờ BS duyệt',
        content: 'Nội dung',
        referenceId: 'C2',
        isRead: false,
        createdAt: '2026-11-29T01:00:00.000Z',
      }).href,
    ).toBe('/facility/coordination/C2');

    expect(
      getFamilyNotificationAction({
        id: 'fm1',
        type: 'CONTRACT_CLINICAL_REVIEW_ACCEPTED',
        title: 'BS đồng ý',
        content: 'Nội dung',
        referenceId: 'C3',
        isRead: false,
        createdAt: '2026-11-29T01:00:00.000Z',
      })?.href,
    ).toBe('/booking/tracking?contractId=C3');
    expect(
      getFamilyNotificationAction({
        id: 'fm2',
        type: 'DOCTOR_REPLACEMENT_PROPOSED',
        title: 'Đề xuất đổi BS',
        content: 'Nội dung',
        referenceId: 'INC2',
        isRead: false,
        createdAt: '2026-11-29T01:00:00.000Z',
      })?.href,
    ).toBe('/family/subscription');

    expect(
      getFamilyNotificationAction({
        id: 'fm3',
        type: 'encounter_cadence_finalized',
        title: 'Chốt lộ trình định kỳ',
        content: 'Nội dung',
        referenceId: 'C4',
        isRead: false,
        createdAt: '2026-11-29T01:00:00.000Z',
      })?.href,
    ).toBe('/family/appointments?contractId=C4');

    expect(
      getAdminNotificationAction({
        id: 'a1',
        type: 'DOCTOR_INCIDENT_ESCALATED',
        title: 'Leo thang sự cố',
        content: 'Nội dung',
        referenceId: 'INC3',
        isRead: false,
        createdAt: '2026-11-29T01:00:00.000Z',
      }).href,
    ).toBe('/admin/contracts');
  });

  it('điều hướng DOCTOR_QUOTA_PROPOSAL_* về /doctor/profile thay vì hồ sơ hành nghề', () => {
    const action = getDoctorNotificationAction(
      makeNotif({ type: 'DOCTOR_QUOTA_PROPOSAL_APPROVED', referenceId: 'P1' }),
    );
    expect(action.href).toBe('/doctor/profile');
  });

  it('điều hướng ca Video ENCOUNTER_* thẳng sang phòng Video hoặc wrap-up', () => {
    expect(
      getDoctorNotificationAction(
        makeNotif({
          type: 'ENCOUNTER_CONFIRMED',
          content: '[Gia đình · #MC-01] [Tư vấn Video] Lịch Tư vấn Video ngày 14/12/2026 đã xác nhận.',
          referenceId: 'E-VIDEO-1',
        }),
      ).href,
    ).toBe('/doctor/telemedicine?encounterId=E-VIDEO-1');

    expect(
      getDoctorNotificationAction(
        makeNotif({
          type: 'ENCOUNTER_RECORD_OVERDUE',
          content: '[#MC-01] [Tư vấn Video] Ca khám đã quá hạn nộp hồ sơ 23:59 ngày khám.',
          referenceId: 'E-VIDEO-2',
        }),
      ).href,
    ).toBe('/doctor/encounters/E-VIDEO-2/wrap-up');
  });

  it('điều hướng TELEHEALTH_ROOM_OPENED, ENCOUNTER_VIDEO_DUE_NOW và ENCOUNTER_START_OVERDUE_30M đúng phòng', () => {
    expect(
      getFamilyNotificationAction({
        id: 'fm-room-opened',
        type: 'TELEHEALTH_ROOM_OPENED',
        title: 'Bác sĩ đã mở phòng Tư vấn Video',
        content: 'Bác sĩ đã mở phòng gọi.',
        referenceId: 'E-VID-OPEN-1',
        isRead: false,
        createdAt: '2026-12-11T08:00:00.000Z',
      })?.href,
    ).toBe('/family/telemedicine?encounterId=E-VID-OPEN-1');

    expect(
      getFamilyNotificationAction({
        id: 'fm-due-now',
        type: 'ENCOUNTER_VIDEO_DUE_NOW',
        title: 'Đến giờ Tư vấn Video',
        content: 'Lịch Tư vấn Video lúc 09:00 đã tới giờ.',
        referenceId: 'E-VID-DUE-1',
        isRead: false,
        createdAt: '2026-12-11T08:50:00.000Z',
      })?.href,
    ).toBe('/family/telemedicine?encounterId=E-VID-DUE-1');

    expect(
      getFamilyNotificationAction({
        id: 'fm-overdue-30m',
        type: 'ENCOUNTER_START_OVERDUE_30M',
        title: 'Nhắc lịch Tư vấn Video quá giờ hẹn 30 phút',
        content: 'Lịch Tư vấn Video lúc 09:00 đã quá giờ hẹn.',
        referenceId: 'E-VID-DUE-1',
        isRead: false,
        createdAt: '2026-12-11T09:30:00.000Z',
      })?.href,
    ).toBe('/family/telemedicine?encounterId=E-VID-DUE-1');

    expect(
      getDoctorNotificationAction(
        makeNotif({
          type: 'ENCOUNTER_VIDEO_DUE_NOW',
          title: 'Đến giờ mở phòng Tư vấn Video',
          content: 'Ca Tư vấn Video đã đến giờ.',
          referenceId: 'E-VID-DUE-1',
        }),
      ).href,
    ).toBe('/doctor/telemedicine?encounterId=E-VID-DUE-1');
  });
});
