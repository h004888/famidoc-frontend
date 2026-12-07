import { describe, it, expect } from 'vitest';
import {
  getAdminNotificationAction,
  type AdminNotification,
} from '../use-admin-notifications';
import { getNotificationDetailHref } from '../notification-detail-links';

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

  it('routes CONTRACT_* group action to /admin/contracts and resolves record detail to /admin/contracts/:id/review', () => {
    const pendingContract = makeNotification('CONTRACT_PENDING_ADMIN_SIGN', 'ct-42');
    const action = getAdminNotificationAction(pendingContract);
    expect(action).toEqual(
      expect.objectContaining({
        href: '/admin/contracts',
        label: 'Danh sách hợp đồng',
      }),
    );
    expect(getNotificationDetailHref('admin', pendingContract, action.href)).toBe(
      '/admin/contracts/ct-42/review',
    );
    expect(
      getNotificationDetailHref(
        'admin',
        makeNotification('CONTRACT_PENDING_ADMIN_SIGN', null),
        action.href,
      ),
    ).toBe('/admin/contracts');
    expect(getAdminNotificationAction(makeNotification('STAFFING_CONTRACT_ACTIVE', 'b2b-1'))).toEqual(
      expect.objectContaining({
        href: '/admin/contracts',
        label: 'Danh sách hợp đồng',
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
