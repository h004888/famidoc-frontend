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
    ['doctor', 'CONTRACT', '/doctor/contracts/ref-1'],
    ['doctor', 'COMPLAINT', '/doctor/contracts/ref-1'],
    ['facility', 'CONTRACT', '/facility/coordination/ref-1'],
    ['facility', 'STAFFING_CONTRACT_ACTIVE', '/facility/contracts/ref-1'],
    ['facility', 'DOCTOR_CREDENTIALS_SUBMITTED', '/facility/doctors/ref-1'],
    ['admin', 'COMPLAINT', '/admin/disputes?complaintId=ref-1'],
    ['admin', 'DOCTOR_FACILITY_VERIFIED', '/admin/doctors/ref-1'],
    ['admin', 'FACILITY_LEGAL_PROFILE_SUBMITTED', '/admin/facilities/ref-1'],
    ['admin', 'STAFFING_CONTRACT_CREATED', '/admin/contracts/staffing/ref-1'],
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
    expect(getNotificationDetailHref('admin', n('DOCTOR_QUOTA_PROPOSAL'), '/admin/doctors')).toBe('/admin/doctors');
    expect(getNotificationDetailHref('admin', n('DOCTOR_INCIDENT_REPORTED'), '/admin/contracts')).toBe('/admin/contracts');
    expect(getNotificationDetailHref('admin', n('DOCTOR_REPLACEMENT_COMPLETED'), '/admin/contracts')).toBe('/admin/contracts');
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
