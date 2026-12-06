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
  const mockAdminAuth = () =>
    vi.spyOn(authContext, 'useAuth').mockReturnValue({
      role: 'ADMIN',
      user: { id: 'ADM-001', name: 'Super Admin', phone: '0901888999', role: 'ADMIN', avatarText: 'AD' },
      isAuthenticated: true,
      isLoading: false,
      applySession: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      getDefaultPathForRole: () => '/admin',
    });

  const adminItems = [
    {
      id: 'adm-n1',
      title: 'Khiếu nại mới từ gia đình',
      content: 'Hộ gia đình phản ánh buổi khám.',
      type: 'COMPLAINT_CREATED',
      referenceId: 'c-1',
      isRead: false,
      createdAt: '2026-11-22T10:00:00Z',
    },
    {
      id: 'adm-n2',
      title: 'Thanh toán cần đối soát',
      content: 'Giao dịch chưa khớp.',
      type: 'PAYMENT_FAILED',
      referenceId: 'p-1',
      isRead: false,
      createdAt: '2026-11-22T09:00:00Z',
    },
    {
      id: 'adm-n3',
      title: 'Bảo trì hệ thống',
      content: 'Thông báo chung.',
      type: 'SYSTEM',
      referenceId: null,
      isRead: true,
      createdAt: '2026-11-21T09:00:00Z',
    },
  ];

  it('asks the visitor to sign in instead of showing mock notifications when unauthenticated', () => {
    render(<NotificationsView />);
    expect(screen.getByText('Đăng nhập để xem thông báo')).toBeInTheDocument();
    expect(screen.queryByText(/Huyết áp của Ông Nguyễn Văn Phúc/i)).not.toBeInTheDocument();
  });

  it('maps family consult-note notifications to the doctor notes page', () => {
    const action = getNotificationAction({
      id: 'n-note',
      title: 'Bác sĩ đã gửi lời dặn',
      content: '',
      type: 'TELEHEALTH_CONSULT_NOTE_SHARED',
      referenceId: 'enc-1',
      isRead: false,
      createdAt: '2026-11-22T09:00:00Z',
    });
    expect(action?.href).toBe('/family/doctor-notes');
  });

  it('renders real ADMIN notifications with disputes/reconciliation links and no self-loop link', async () => {
    mockAdminAuth();
    vi.mocked(httpClient.get).mockResolvedValue({ items: adminItems, total: 3, unreadCount: 2 });

    const { container } = render(<NotificationsView />);

    expect(screen.getByRole('heading', { level: 1, name: /Thông báo Quản trị viên/i })).toBeInTheDocument();
    expect(await screen.findByText('Khiếu nại mới từ gia đình')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem chi tiết: Khiếu nại mới từ gia đình' })).toHaveAttribute(
      'href',
      '/admin/disputes?complaintId=c-1',
    );
    expect(screen.getByRole('link', { name: /Thụ lý khiếu nại/i })).toHaveAttribute('href', '/admin/disputes');
    expect(screen.getByRole('link', { name: 'Xem chi tiết: Thanh toán cần đối soát' })).toHaveAttribute(
      'href',
      '/admin/reconciliation',
    );
    // Loại "Hệ thống" không có nút dẫn ngược về /notifications.
    expect(screen.getByText('Bảo trì hệ thống')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Xem thông báo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Xem chi tiết: Bảo trì hệ thống' })).not.toBeInTheDocument();

    expect(container.innerHTML).not.toMatch(/\bfont-(mono|black|extrabold)\b/);
    expect(container.innerHTML).toContain('tabular-nums');
  });

  it('marks all unread ADMIN notifications as read via API', async () => {
    mockAdminAuth();
    vi.mocked(httpClient.get).mockResolvedValue({ items: adminItems, total: 3, unreadCount: 2 });
    vi.mocked(httpClient.patch).mockResolvedValue({ isRead: true });

    render(<NotificationsView />);
    fireEvent.click(await screen.findByRole('button', { name: /Đọc tất cả trên trang/i }));

    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/adm-n1/read');
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/adm-n2/read');
    });
    expect(httpClient.patch).not.toHaveBeenCalledWith('/api/v1/notifications/adm-n3/read');
  });

  it('shows an error state when the ADMIN feed fails to load', async () => {
    mockAdminAuth();
    vi.mocked(httpClient.get).mockRejectedValue(new Error('network'));

    render(<NotificationsView />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa tải được thông báo quản trị/i);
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

    expect(screen.getByRole('link', { name: 'Xem chi tiết: Đồng bộ lịch khám mới' })).toHaveAttribute(
      'href',
      '/facility/coordination',
    );
    // Hợp đồng B2B: "Xem chi tiết" mở đúng hợp đồng, nút phụ về danh sách.
    expect(screen.getByRole('link', { name: 'Xem chi tiết: Hợp đồng B2B đã có hiệu lực' })).toHaveAttribute(
      'href',
      '/facility/contracts/b2b-1',
    );
    expect(screen.getByRole('link', { name: 'Danh sách hợp đồng B2B' })).toHaveAttribute(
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
