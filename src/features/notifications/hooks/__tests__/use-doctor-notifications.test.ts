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
});
