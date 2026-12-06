import { describe, it, expect } from 'vitest';
import {
  getAdminNotificationAction,
  type AdminNotification,
} from '../use-admin-notifications';

function makeNotification(
  type: string,
  referenceId?: string | null,
): AdminNotification {
  return {
    id: 'n-1',
    title: 'Test notification',
    content: 'Body',
    type,
    referenceId: referenceId ?? null,
    isRead: false,
    createdAt: '2026-12-05T09:00:00.000Z',
  };
}

describe('getAdminNotificationAction', () => {
  it('routes DOCTOR_INCIDENT_* and DOCTOR_REPLACEMENT_* to /admin/contracts', () => {
    expect(getAdminNotificationAction(makeNotification('DOCTOR_INCIDENT_REPORTED'))).toEqual(
      expect.objectContaining({
        href: '/admin/contracts',
        label: 'Xử lý sự cố bác sĩ',
        type: 'Sự cố bác sĩ',
      }),
    );
    expect(getAdminNotificationAction(makeNotification('DOCTOR_REPLACEMENT_ESCALATED'))).toEqual(
      expect.objectContaining({
        href: '/admin/contracts',
        label: 'Xử lý sự cố bác sĩ',
      }),
    );
  });

  it('routes PAYMENT*, INVOICE*, and SUPPORT_CASE_PAYMENT to /admin/reconciliation', () => {
    expect(getAdminNotificationAction(makeNotification('PAYMENT_FAILED'))).toEqual(
      expect.objectContaining({
        href: '/admin/reconciliation',
        label: 'Xử lý đối soát',
      }),
    );
    expect(getAdminNotificationAction(makeNotification('SUPPORT_CASE_PAYMENT'))).toEqual(
      expect.objectContaining({
        href: '/admin/reconciliation',
      }),
    );
  });

  it('routes COMPLAINT*, DISPUTE*, and SUPPORT_CASE_COMPLAINT to /admin/disputes', () => {
    expect(getAdminNotificationAction(makeNotification('DISPUTE_OPENED'))).toEqual(
      expect.objectContaining({
        href: '/admin/disputes',
        label: 'Thụ lý khiếu nại',
      }),
    );
    expect(getAdminNotificationAction(makeNotification('SUPPORT_CASE_COMPLAINT'))).toEqual(
      expect.objectContaining({
        href: '/admin/disputes',
      }),
    );
  });

  it('routes CONTRACT_* with referenceId to /admin/contracts/:id/review and falls back to /admin/contracts without referenceId', () => {
    expect(
      getAdminNotificationAction(makeNotification('CONTRACT_PENDING_ADMIN_SIGN', 'ct-42')),
    ).toEqual(
      expect.objectContaining({
        href: '/admin/contracts/ct-42/review',
        label: 'Xem hợp đồng',
      }),
    );
    expect(getAdminNotificationAction(makeNotification('STAFFING_CONTRACT_ACTIVE', 'b2b-1'))).toEqual(
      expect.objectContaining({
        href: '/admin/contracts',
        label: 'Xem hợp đồng',
      }),
    );
  });

  it('falls back to /notifications for unknown notification types', () => {
    expect(getAdminNotificationAction(makeNotification('SYSTEM_ANNOUNCEMENT'))).toEqual(
      expect.objectContaining({
        href: '/notifications',
        label: 'Xem thông báo',
        type: 'Hệ thống',
      }),
    );
  });
});
