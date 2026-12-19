import { describe, it, expect } from 'vitest';
import {
  getNotificationDetailHref,
  getSecondaryActionHref,
  type NotificationRole,
} from '../notification-detail-links';

const n = (type: string, referenceId: string | null = 'ref-1') => ({ type, referenceId });

describe('"Xem chi tiết" opens the exact record the notification refers to', () => {
  it.each<[NotificationRole, string, string]>([
    ['family', 'CONTRACT', '/family/subscription/ref-1'],
    ['family', 'ADDENDUM_ACTIVE', '/family/subscription/ref-1'],
    ['family', 'COMPLAINT', '/family/feedback/complaints/ref-1'],
    ['family', 'TELEHEALTH_ROOM_OPENED', '/family/telemedicine?encounterId=ref-1'],
    ['family', 'ENCOUNTER_VIDEO_DUE_NOW', '/family/telemedicine?encounterId=ref-1'],
    ['family', 'ENCOUNTER_CADENCE_FINALIZED', '/family/appointments?contractId=ref-1'],
    ['family', 'CONTRACT_PENDING_DOCTOR_REVIEW', '/booking/tracking?contractId=ref-1'],
    ['family', 'CONTRACT_CLINICAL_REVIEW_ACCEPTED', '/booking/tracking?contractId=ref-1'],
    ['family', 'CONTRACT_APPROVAL_REJECTED', '/booking/tracking?contractId=ref-1'],
    ['family', 'CONTRACT_CLINICAL_REVIEW_EXPIRED', '/booking/tracking?contractId=ref-1'],
    ['family', 'MATCHING_QUEUE_ASSIGNED', '/doctors/matching'],
    ['family', 'MATCHING_QUEUE_EXPIRED', '/doctors/matching'],
    ['family', 'CARE_MESSAGE_RECEIVED', '/family/messages?contractId=ref-1'],
    ['doctor', 'CARE_MESSAGE_RECEIVED', '/doctor/messages?contractId=ref-1'],
    ['doctor', 'CONTRACT', '/doctor/contracts/ref-1'],
    ['doctor', 'COMPLAINT', '/doctor/complaints/ref-1'],
    ['doctor', 'COMPLAINT_DOCTOR_RESPONSE', '/doctor/complaints/ref-1'],
    ['doctor', 'ENCOUNTER_CADENCE_DRAFT_READY', '/doctor/contracts/ref-1'],
    ['doctor', 'ENCOUNTER_CADENCE_CONFIRMED', '/doctor/contracts/ref-1'],
    ['doctor', 'ENCOUNTER_CADENCE_FINALIZED', '/doctor/contracts/ref-1'],
    ['doctor', 'ENCOUNTER_MANUAL_SCHEDULE_REQUIRED', '/doctor/timetable/manual-schedule'],
    ['doctor', 'ENCOUNTER_AUTO_CONFIRMED', '/doctor/timetable'],
    ['doctor', 'ENCOUNTER_VIDEO_DUE_NOW', '/doctor/telemedicine?encounterId=ref-1'],
    ['doctor', 'TELEHEALTH_SESSION_AUTO_CLOSED', '/doctor/encounters/ref-1/wrap-up'],
    ['facility', 'CONTRACT', '/facility/coordination/ref-1'],
    ['facility', 'COMPLAINT', '/facility/complaints/ref-1'],
    ['facility', 'RENEWAL_ACTIVATION_BLOCKED', '/facility/coordination/ref-1'],
    ['facility', 'ENCOUNTER_RECORD_OVERDUE_ESCALATION', '/facility/encounters/ref-1'],
    ['facility', 'ENCOUNTER_AUTO_SCHEDULE_FAILED', '/facility/coordination/ref-1'],
    ['facility', 'STAFFING_CONTRACT_ACTIVE', '/facility/contracts/ref-1'],
    ['facility', 'B2B_CONTRACT_EXPIRING_30D', '/facility/contracts/ref-1'],
    ['facility', 'FACILITY_ACCOUNT_CREATED', '/facility/legal-profile'],
    ['facility', 'DOCTOR_CREDENTIALS_SUBMITTED', '/facility/doctors/ref-1'],
    ['admin', 'COMPLAINT', '/admin/disputes?complaintId=ref-1'],
    ['admin', 'SUPPORT_CASE_COMPLAINT', '/admin/disputes?tab=SUPPORT_CASES&supportCaseId=ref-1'],
    ['admin', 'SUPPORT_CASE_PAYMENT', '/admin/reconciliation?tab=payment-issues&supportCaseId=ref-1'],
    ['admin', 'SETTLEMENT', '/admin/reconciliation?tab=settlements'],
    ['admin', 'ENCOUNTER_RECORD_OVERDUE_ESCALATION', '/admin/disputes?tab=DUAL_LANE'],
    ['admin', 'DOCTOR_FACILITY_VERIFIED', '/admin/doctors/ref-1'],
    ['admin', 'FACILITY_LEGAL_PROFILE_SUBMITTED', '/admin/facilities/ref-1'],
    ['admin', 'STAFFING_CONTRACT_CREATED', '/admin/contracts/staffing/ref-1'],
    ['admin', 'B2B_CONTRACT_EXPIRING_30D', '/admin/contracts/staffing/ref-1'],
    ['admin', 'CONTRACT', '/admin/contracts/ref-1/review'],
    ['admin', 'RENEWAL_ACTIVATION_BLOCKED', '/admin/contracts/ref-1/review'],
  ])('%s %s → %s', (role, type, href) => {
    expect(getNotificationDetailHref(role, n(type), '/fallback')).toBe(href);
  });

  it('falls back to the group page when there is no record page or no referenceId', () => {
    expect(getNotificationDetailHref('facility', n('SETTLEMENT'), '/facility/revenue')).toBe('/facility/revenue');
    expect(getNotificationDetailHref('family', n('CONTRACT', null), '/family/subscription')).toBe(
      '/family/subscription',
    );
    expect(getNotificationDetailHref('admin', n('DOCTOR_QUOTA_PROPOSAL'), '/admin/doctors')).toBe('/admin#admin-quota-proposals');
    expect(getNotificationDetailHref('admin', n('DOCTOR_INCIDENT_REPORTED'), '/admin/contracts')).toBe('/admin/contracts');
    expect(getNotificationDetailHref('admin', n('DOCTOR_INCIDENT_REPORTED', null), '/notifications')).toBe('/admin/contracts');
    expect(getNotificationDetailHref('facility', n('DOCTOR_INCIDENT_REPORTED', null), '/notifications')).toBe('/facility/staff');
    expect(getNotificationDetailHref('doctor', n('DOCTOR_INCIDENT_REPORTED', null), '/notifications')).toBe('/doctor/contracts');
    expect(getNotificationDetailHref('admin', n('DOCTOR_REPLACEMENT_COMPLETED'), '/admin/contracts')).toBe('/admin/contracts');
    expect(getNotificationDetailHref('admin', n('DOCTOR_INCIDENT_REPORTED', 'inc-1'), '/admin/contracts')).toBe(
      '/admin/contracts',
    );
    expect(getNotificationDetailHref('facility', n('DOCTOR_INCIDENT_REPORTED', 'inc-1'), '/facility/contracts')).toBe(
      '/facility/contracts',
    );
    expect(getNotificationDetailHref('admin', n('DOCTOR_REPLACEMENT_ASSIGNED', 'inc-1'), '/admin/contracts')).toBe(
      '/admin/contracts',
    );
    expect(
      getNotificationDetailHref('facility', n('DOCTOR_REPLACEMENT_ASSIGNED', 'inc-1'), '/facility/contracts'),
    ).toBe('/facility/contracts');
  });

  it('never links back to the notification center itself', () => {
    expect(getNotificationDetailHref('admin', n('SYSTEM', null), '/notifications')).toBeNull();
    expect(getNotificationDetailHref('family', n('SYSTEM', null), undefined)).toBeNull();
  });

  it('encodes referenceId safely', () => {
    expect(getNotificationDetailHref('family', n('CONTRACT', 'a/b?c'), null)).toBe('/family/subscription/a%2Fb%3Fc');
  });

  it('shows the secondary action only when it leads somewhere else', () => {
    expect(getSecondaryActionHref('/admin/disputes', '/admin/disputes?complaintId=x')).toBe('/admin/disputes');
    expect(getSecondaryActionHref('/admin/reconciliation', '/admin/reconciliation')).toBeNull();
    expect(getSecondaryActionHref('/notifications', null)).toBeNull();
  });
});
