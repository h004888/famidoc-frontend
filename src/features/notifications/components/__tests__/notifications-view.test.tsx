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
      title: 'Phản ánh mới từ gia đình',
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
    expect(action?.href).toBe('/family/medical-book');
  });

  it('renders real ADMIN notifications with disputes/reconciliation links and no self-loop link', async () => {
    mockAdminAuth();
    vi.mocked(httpClient.get).mockResolvedValue({ items: adminItems, total: 3, unreadCount: 2 });

    const { container } = render(<NotificationsView />);

    expect(screen.getByRole('heading', { level: 1, name: /Thông báo Admin/i })).toBeInTheDocument();
    expect(await screen.findByText('Phản ánh mới từ gia đình')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem chi tiết: Phản ánh mới từ gia đình' })).toHaveAttribute(
      'href',
      '/admin/disputes?complaintId=c-1',
    );
    expect(screen.getByRole('link', { name: /Thụ lý phản ánh/i })).toHaveAttribute('href', '/admin/disputes');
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

  it('marks all unread ADMIN notifications as read via read-all API', async () => {
    mockAdminAuth();
    vi.mocked(httpClient.get).mockResolvedValue({ items: adminItems, total: 3, unreadCount: 2 });
    vi.mocked(httpClient.patch).mockResolvedValue({ updatedCount: 2, unreadCount: 0 });

    render(<NotificationsView />);
    fireEvent.click(await screen.findByRole('button', { name: /Đánh dấu tất cả đã đọc/i }));

    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/read-all');
    });
  });

  it('shows an error state with Tải lại button when the ADMIN feed fails to load', async () => {
    mockAdminAuth();
    vi.mocked(httpClient.get).mockRejectedValueOnce(new Error('network'));

    render(<NotificationsView />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa tải được thông báo Admin/i);
    const retryBtn = screen.getByRole('button', { name: 'Tải lại' });
    expect(retryBtn).toBeInTheDocument();

    vi.mocked(httpClient.get).mockResolvedValueOnce({ items: adminItems, total: 3, unreadCount: 2 });
    fireEvent.click(retryBtn);
    expect(await screen.findByText('Phản ánh mới từ gia đình')).toBeInTheDocument();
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
      '/facility/schedules',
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

    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));

    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/read-all');
    });
  });

  it('paginates ADMIN notifications across pages, supports changing page size, and resets to page 1 on filter change', async () => {
    mockAdminAuth();
    vi.mocked(httpClient.get).mockImplementation(async (_url, params) => {
      const p = (params ?? {}) as { page?: number; limit?: number; unreadOnly?: string };
      const page = p.page ?? 1;
      return {
        items: [
          {
            id: `adm-page-${page}`,
            title: `Thông báo trang ${page}`,
            content: `Nội dung trang ${page}`,
            type: 'SYSTEM',
            referenceId: null,
            isRead: false,
            createdAt: '2026-12-08T08:00:00Z',
          },
        ],
        total: p.unreadOnly === 'true' ? 5 : 25,
        unreadCount: 5,
      };
    });

    render(<NotificationsView />);

    expect(await screen.findByText('Thông báo trang 1')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Phân trang thông báo' })).toBeInTheDocument();
    expect(screen.getByText(/1–10/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByText('Thông báo trang 2')).toBeInTheDocument();
    expect(httpClient.get).toHaveBeenLastCalledWith(
      '/api/v1/notifications',
      expect.objectContaining({ page: 2, limit: 10 }),
      expect.any(Object),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trang 3' }));
    expect(await screen.findByText('Thông báo trang 3')).toBeInTheDocument();
    expect(httpClient.get).toHaveBeenLastCalledWith(
      '/api/v1/notifications',
      expect.objectContaining({ page: 3, limit: 10 }),
      expect.any(Object),
    );

    fireEvent.change(screen.getByLabelText('Số thông báo mỗi trang'), {
      target: { value: '20' },
    });
    expect(await screen.findByText('Thông báo trang 1')).toBeInTheDocument();
    expect(httpClient.get).toHaveBeenLastCalledWith(
      '/api/v1/notifications',
      expect.objectContaining({ page: 1, limit: 20 }),
      expect.any(Object),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }));
    expect(await screen.findByText('Thông báo trang 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chưa đọc/i }));
    await waitFor(() => {
      expect(httpClient.get).toHaveBeenLastCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({ page: 1, limit: 20, unreadOnly: 'true' }),
        expect.any(Object),
      );
    });
  });

  it('paginates DOCTOR notifications via API page and limit parameters', async () => {
    vi.spyOn(authContext, 'useAuth').mockReturnValue({
      role: 'DOCTOR',
      user: {
        id: 'DOC-USER-1',
        name: 'BS Nguyễn Văn An',
        phone: '0909111222',
        role: 'DOCTOR',
        avatarText: 'NA',
      },
      isAuthenticated: true,
      isLoading: false,
      applySession: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      getDefaultPathForRole: () => '/doctor',
    });

    vi.mocked(httpClient.get).mockImplementation(async (_url, params) => {
      const p = (params ?? {}) as { page?: number };
      const page = p.page ?? 1;
      return {
        items: [
          {
            id: `doc-page-${page}`,
            title: `Lịch khám bác sĩ trang ${page}`,
            content: 'Chi tiết lịch hẹn.',
            type: 'ENCOUNTER_CONFIRMED',
            referenceId: `enc-${page}`,
            isRead: false,
            createdAt: '2026-12-08T09:00:00Z',
          },
        ],
        total: 15,
        unreadCount: 15,
      };
    });

    render(<NotificationsView />);
    expect(await screen.findByText('Lịch khám bác sĩ trang 1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByText('Lịch khám bác sĩ trang 2')).toBeInTheDocument();
    expect(httpClient.get).toHaveBeenLastCalledWith(
      '/api/v1/notifications',
      expect.objectContaining({ page: 2, limit: 10 }),
      expect.any(Object),
    );
  });

  it('shows Chưa đọc (N), EmptyState, whitespace-pre-line and scoped read-all type on FAMILY Đơn thuốc tab', async () => {
    vi.spyOn(authContext, 'useAuth').mockReturnValue({
      role: 'FAMILY',
      user: {
        id: 'FAM-USER-1',
        name: 'Gia đình Nguyễn Văn A',
        phone: '0901234567',
        role: 'FAMILY',
        avatarText: 'NA',
      },
      isAuthenticated: true,
      isLoading: false,
      applySession: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      getDefaultPathForRole: () => '/family',
    });

    vi.mocked(httpClient.get).mockResolvedValue({
      items: [
        {
          id: 'fam-rx-1',
          title: 'Đơn thuốc mới từ bác sĩ',
          content: 'Dòng 1\nDòng 2',
          type: 'PRESCRIPTION_SHARED',
          referenceId: 'rx-1',
          isRead: false,
          createdAt: '2026-12-09T09:00:00Z',
        },
      ],
      total: 1,
      unreadCount: 4,
    });
    vi.mocked(httpClient.patch).mockResolvedValue({ updatedCount: 1, unreadCount: 3 });

    render(<NotificationsView />);

    expect(await screen.findByText('Đơn thuốc mới từ bác sĩ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chưa đọc \(4\)/i })).toBeInTheDocument();
    expect(screen.getByText(/Dòng 1/).className).toContain('whitespace-pre-line');

    fireEvent.click(screen.getByRole('button', { name: 'Đơn thuốc' }));
    await waitFor(() => {
      expect(httpClient.get).toHaveBeenLastCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({ type: 'PRESCRIPTION_SHARED' }),
        expect.any(Object),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith(
        '/api/v1/notifications/read-all?type=PRESCRIPTION_SHARED',
      );
    });
  });

  it('sends type, from, and to query parameters when filtering ADMIN notifications by category and date range', async () => {
    mockAdminAuth();
    vi.mocked(httpClient.get).mockResolvedValue({
      items: adminItems,
      total: 3,
      unreadCount: 2,
    });

    render(<NotificationsView />);
    expect(await screen.findByText('Phản ánh mới từ gia đình')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Loại thông báo'), {
      target: { value: 'CONTRACT_' },
    });
    await waitFor(() => {
      expect(httpClient.get).toHaveBeenLastCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({ page: 1, limit: 10, type: 'CONTRACT_' }),
        expect.any(Object),
      );
    });

    fireEvent.change(screen.getByLabelText('Từ ngày'), {
      target: { value: '2026-12-01' },
    });
    fireEvent.change(screen.getByLabelText('Đến ngày'), {
      target: { value: '2026-12-19' },
    });
    await waitFor(() => {
      expect(httpClient.get).toHaveBeenLastCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({
          page: 1,
          limit: 10,
          type: 'CONTRACT_',
          from: '2026-12-01',
          to: '2026-12-19',
        }),
        expect.any(Object),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    await waitFor(() => {
      expect(httpClient.get).toHaveBeenLastCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({
          page: 1,
          limit: 10,
          type: undefined,
          from: undefined,
          to: undefined,
        }),
        expect.any(Object),
      );
    });
  });
});
