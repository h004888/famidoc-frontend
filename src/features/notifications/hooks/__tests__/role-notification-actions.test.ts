import { describe, it, expect } from 'vitest';
import { getDoctorNotificationAction } from '../use-doctor-notifications';
import { getFacilityNotificationAction } from '../use-facility-notifications';
import { getAdminNotificationAction } from '../use-admin-notifications';

const item = (type: string) => ({
  id: 'n-1',
  title: 't',
  content: '',
  type,
  referenceId: 'ref-1',
  isRead: false,
  createdAt: '2026-11-22T09:00:00Z',
});

describe('Role notification actions route to real pages (no /notifications loop)', () => {
  it.each([
    ['ENCOUNTER_ADHOC_REQUESTED', '/doctor/timetable'],
    ['CONTRACT', '/doctor/contracts'],
    ['STAFFING_CONTRACT_SIGNED', '/doctor/contracts'],
    ['MATCHING_QUEUE_ASSIGNED', '/doctor/contracts'],
    ['DOCTOR_REVIEW', '/doctor/profile'],
    ['DOCTOR_CREDENTIALS_APPROVED', '/doctor/verification'],
  ])('doctor %s → %s', (type, href) => {
    expect(getDoctorNotificationAction(item(type)).href).toBe(href);
  });

  it('facility 4-party CONTRACT → /facility/coordination; B2B staffing → /facility/contracts', () => {
    expect(getFacilityNotificationAction(item('CONTRACT')).href).toBe('/facility/coordination');
    expect(getFacilityNotificationAction(item('STAFFING_CONTRACT_ACTIVE')).href).toBe('/facility/contracts');
  });

  it('doctor COMPLAINT routes directly to /doctor/complaints (no /notifications loop)', () => {
    expect(getDoctorNotificationAction(item('COMPLAINT')).href).toBe('/doctor/complaints');
  });

  it.each([
    ['COMPLAINT_CREATED', '/admin/disputes'],
    ['SUPPORT_CASE_COMPLAINT', '/admin/disputes'],
    ['PAYMENT_FAILED', '/admin/reconciliation'],
    ['SUPPORT_CASE_PAYMENT', '/admin/reconciliation'],
    ['DOCTOR_CREDENTIALS_SUBMITTED', '/admin/doctors'],
    ['FACILITY_REGISTERED', '/admin/facilities'],
    ['CONTRACT_SIGNED', '/admin/contracts'],
    ['SOMETHING_ELSE', '/notifications'],
  ])('admin %s → %s', (type, href) => {
    expect(getAdminNotificationAction(item(type)).href).toBe(href);
  });
});
