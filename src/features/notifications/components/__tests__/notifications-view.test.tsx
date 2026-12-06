import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NotificationsView } from '../notifications-view';
import * as authContext from '@/features/auth/context/auth-context';
import { isRestrictedFamilyPath } from '@/components/layout/family-subscription-gate';
import { getNotificationAction } from '../../hooks/use-family-notifications';
import { httpClient } from '@/lib/api/http-client';

vi.mock('@/lib/api/http-client', () => ({
  httpClient: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('UT-NOTIF: Multi-Channel Notification Hub', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['SUPPORT_CASE_PAYMENT', '/family/billing'],
    ['SUPPORT_CASE_COMPLAINT', '/family/feedback'],
  ])('links %s to the specific support case even without an active contract', (type, path) => {
    const action = getNotificationAction({
      id: 'notification-1',
      title: 'Cập nhật hồ sơ',
      content: '',
      type,
      referenceId: 'case-1',
      isRead: false,
      createdAt: '2026-11-22T09:00:00Z',
    });
    expect(action?.href).toBe(path + '?supportCaseId=case-1');
    expect(isRestrictedFamilyPath(action?.href)).toBe(false);
    expect(isRestrictedFamilyPath('/family/appointments')).toBe(true);
  });
  it('renders heading and notification items correctly', () => {
    render(<NotificationsView />);

    expect(
      screen.getByRole('heading', { level: 1, name: /Thông Báo Gia Đình|Multi-Channel Notification Hub/i })
    ).toBeInTheDocument();

    expect(screen.getByText(/Huyết áp của Ông Nguyễn Văn Phúc hơi cao/i)).toBeInTheDocument();
    expect(screen.getByText(/Đã cập nhật đơn thuốc mới cho Ông Nguyễn Văn Phúc/i)).toBeInTheDocument();
  });

  it('marks all notifications as read when clicking "Đọc tất cả"', () => {
    render(<NotificationsView />);

    const markAllBtn = screen.getByRole('button', { name: /Đọc tất cả|Đánh dấu đã đọc/i });
    expect(markAllBtn).toBeInTheDocument();

    fireEvent.click(markAllBtn);

    // Unread count badge should disappear and display "Đã xem tất cả"
    expect(screen.queryByText(/tin chưa đọc/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Đã xem tất cả/i)).toBeInTheDocument();
  });

  it('filters notifications when selecting category tabs', () => {
    render(<NotificationsView />);

    const healthTab = screen.getByRole('button', { name: /Sức khỏe/i });
    fireEvent.click(healthTab);

    expect(screen.getByText(/Huyết áp của Ông Nguyễn Văn Phúc hơi cao/i)).toBeInTheDocument();
    expect(screen.queryByText(/Đã phát hành biên lai điện tử/i)).not.toBeInTheDocument();
  });

  it('standardizes typography on NotificationsView (tabular-nums without tracking-wide, font-bold without font-extrabold)', () => {
    const { container } = render(<NotificationsView />);
    expect(container.innerHTML).not.toMatch(/\bfont-(mono|black|extrabold)\b/);
    expect(container.innerHTML).toContain('tabular-nums');
  });

  it('loads real admin notifications via useAdminNotifications, maps deep links, and marks unread as read for ADMIN', async () => {
    vi.spyOn(authContext, 'useAuth').mockReturnValue({
      role: 'ADMIN',
      user: {
        id: 'ADM-001',
        name: 'Super Admin',
        phone: '0901888999',
        role: 'ADMIN',
        avatarText: 'AD',
      },
      isAuthenticated: true,
      isLoading: false,
      applySession: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      getDefaultPathForRole: () => '/admin',
    });

    vi.mocked(httpClient.get).mockResolvedValue({
      items: [
        {
          id: 'adm-n-1',
          title: 'Sự cố bác sĩ cần điều phối',
          content: 'BS. Trần Minh báo ốm dài ngày, cần điều phối thay thế.',
          type: 'DOCTOR_INCIDENT_REPORTED',
          referenceId: 'inc-1',
          isRead: false,
          createdAt: '2026-12-05T09:00:00.000Z',
        },
        {
          id: 'adm-n-2',
          title: 'Hợp đồng mới cần duyệt',
          content: 'Hợp đồng MC-2026-99 chờ bên D ký.',
          type: 'CONTRACT_READY_FOR_ADMIN',
          referenceId: 'ct-99',
          isRead: false,
          createdAt: '2026-12-05T08:30:00.000Z',
        },
        {
          id: 'adm-n-3',
          title: 'Lỗi đối soát VietQR',
          content: 'Giao dịch thiếu 50.000 đ.',
          type: 'PAYMENT_MISMATCH',
          referenceId: 'pay-1',
          isRead: true,
          createdAt: '2026-12-05T08:00:00.000Z',
        },
      ],
      total: 3,
      unreadCount: 2,
    });
    vi.mocked(httpClient.patch).mockResolvedValue({ isRead: true });

    render(<NotificationsView />);

    expect(
      await screen.findByRole('heading', { level: 1, name: /Thông báo Quản trị viên/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Sự cố bác sĩ cần điều phối')).toBeInTheDocument();
    expect(screen.getByText('Hợp đồng mới cần duyệt')).toBeInTheDocument();
    expect(screen.getByText('Lỗi đối soát VietQR')).toBeInTheDocument();
    expect(screen.queryByText(/FAM-88219/i)).not.toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Xử lý sự cố bác sĩ' })).toHaveAttribute(
      'href',
      '/admin/contracts',
    );
    expect(screen.getByRole('link', { name: 'Xem hợp đồng' })).toHaveAttribute(
      'href',
      '/admin/contracts/ct-99/review',
    );
    expect(screen.getByRole('link', { name: 'Xử lý đối soát' })).toHaveAttribute(
      'href',
      '/admin/reconciliation',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Đọc tất cả trên trang' }));

    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/adm-n-1/read');
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/adm-n-2/read');
    });
  });

  it('loads real facility notifications, maps /facility/* links, and marks all unread as read for FACILITY', async () => {
    vi.spyOn(authContext, 'useAuth').mockReturnValue({
      role: 'FACILITY',
      user: {
        id: 'FAC-USER-1',
        name: 'Bệnh viện Cà Mau',
        phone: '02903888999',
        role: 'FACILITY',
        avatarText: 'CM',
      },
      isAuthenticated: true,
      isLoading: false,
      applySession: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      getDefaultPathForRole: () => '/facility',
    });

    vi.mocked(httpClient.get).mockResolvedValue({
      items: [
        {
          id: 'fac-n-1',
          title: 'Đồng bộ lịch khám mới',
          content: 'Buổi khám Telehealth đã được gia đình xác nhận.',
          type: 'ENCOUNTER_SYNC_FACILITY',
          referenceId: 'enc-1',
          isRead: false,
          createdAt: '2026-11-22T09:00:00.000Z',
        },
        {
          id: 'fac-n-2',
          title: 'Hợp đồng B2B đã có hiệu lực',
          content: 'Hợp đồng B2B-CAMAU-2026 đã được ký hoàn tất.',
          type: 'STAFFING_CONTRACT_ACTIVE',
          referenceId: 'b2b-1',
          isRead: false,
          createdAt: '2026-11-21T09:00:00.000Z',
        },
      ],
      total: 2,
      unreadCount: 2,
    });
    vi.mocked(httpClient.patch).mockResolvedValue({ isRead: true });

    render(<NotificationsView />);

    expect(
      await screen.findByRole('heading', { level: 1, name: /Thông báo Cơ sở Y tế/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Đồng bộ lịch khám mới')).toBeInTheDocument();
    expect(screen.getByText('Hợp đồng B2B đã có hiệu lực')).toBeInTheDocument();
    expect(screen.queryByText(/Huyết áp của Ông Nguyễn Văn Phúc hơi cao/i)).not.toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Xem điều phối' })).toHaveAttribute(
      'href',
      '/facility/coordination',
    );
    expect(screen.getByRole('link', { name: 'Xem hợp đồng' })).toHaveAttribute(
      'href',
      '/facility/contracts',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Đọc tất cả trên trang' }));

    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/fac-n-1/read');
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/fac-n-2/read');
    });
  });
});
