import { describe, expect, it } from 'vitest';
import {
  getDoctorNotificationAction,
  type DoctorNotification,
} from '../use-doctor-notifications';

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
  it('điều hướng ENCOUNTER_RESCHEDULE_APPROVED về /doctor/encounters?encounterId=E1', () => {
    const action = getDoctorNotificationAction(
      makeNotif({ type: 'ENCOUNTER_RESCHEDULE_APPROVED', referenceId: 'E1' }),
    );
    expect(action.href).toBe('/doctor/encounters?encounterId=E1');
  });

  it('điều hướng ENCOUNTER_RESCHEDULE_REQUESTED về /doctor/timetable', () => {
    const action = getDoctorNotificationAction(
      makeNotif({ type: 'ENCOUNTER_RESCHEDULE_REQUESTED', referenceId: 'E1' }),
    );
    expect(action.href.startsWith('/doctor/timetable')).toBe(true);
  });
});
