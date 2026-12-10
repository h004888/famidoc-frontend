import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  DashboardTopbarNotifications,
  TopbarNotificationProvider,
} from '../dashboard-topbar-notifications';
import { httpClient } from '@/lib/api/http-client';

const mockUseAuth = vi.fn();

vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/api/http-client', () => ({
  httpClient: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('DashboardTopbarNotifications - Nút thông báo tiếp nhận 2 loại đơn', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const adminFeed = {
    items: [
      {
        id: 'notif-adm-1',
        title: 'Khiếu nại mới từ gia đình',
        content: 'Hộ gia đình phản ánh buổi khám ngày 20/11.',
        type: 'COMPLAINT',
        referenceId: 'cmp-1',
        isRead: false,
        createdAt: '2026-11-22T10:00:00.000Z',
      },
      {
        id: 'notif-adm-2',
        title: 'Thanh toán cần đối soát',
        content: 'Giao dịch VietQR chưa khớp số tiền.',
        type: 'PAYMENT_FAILED',
        referenceId: 'pay-1',
        isRead: false,
        createdAt: '2026-11-22T09:00:00.000Z',
      },
    ],
    total: 2,
    unreadCount: 2,
  };

  it('loads real ADMIN notifications from the API (no mock data) and shows the unread badge', async () => {
    mockUseAuth.mockReturnValue({
      role: 'ADMIN',
      isAuthenticated: true,
      user: { id: 'adm-1', name: 'Super Admin' },
    });
    vi.mocked(httpClient.get).mockResolvedValue(adminFeed);

    render(<DashboardTopbarNotifications />);

    await waitFor(() => {
      expect(screen.getByTestId('notification-unread-badge')).toHaveTextContent('2');
    });
    expect(httpClient.get).toHaveBeenCalledWith(
      '/api/v1/notifications',
      expect.objectContaining({ page: 1, limit: 8 }),
      expect.any(Object),
    );

    const bellBtn = screen.getByRole('button', { name: /Thông báo hệ thống/i });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(bellBtn);

    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByText('Thông báo Quản trị viên')).toBeInTheDocument();
    expect(screen.queryByText(/FAM-88219/)).not.toBeInTheDocument();
  });

  it('maps ADMIN complaint and payment notifications to disputes and reconciliation pages', async () => {
    mockUseAuth.mockReturnValue({
      role: 'ADMIN',
      isAuthenticated: true,
      user: { id: 'adm-1', name: 'Super Admin' },
    });
    vi.mocked(httpClient.get).mockResolvedValue(adminFeed);

    render(<DashboardTopbarNotifications />);
    fireEvent.click(screen.getByRole('button', { name: /Thông báo hệ thống/i }));

    expect(await screen.findByText('Khiếu nại mới từ gia đình')).toBeInTheDocument();
    expect(screen.getByText('Thanh toán cần đối soát')).toBeInTheDocument();
    // "Xem chi tiết" mở thẳng hồ sơ khiếu nại; hành động nhóm dẫn về danh sách.
    expect(screen.getByRole('link', { name: 'Xem chi tiết: Khiếu nại mới từ gia đình' })).toHaveAttribute(
      'href',
      '/admin/disputes?complaintId=cmp-1',
    );
    expect(screen.getByRole('link', { name: /Thụ lý khiếu nại/i })).toHaveAttribute('href', '/admin/disputes');
    // Không có trang chi tiết riêng → chỉ một nút "Xem chi tiết", không lặp link trùng đích.
    expect(screen.getByRole('link', { name: 'Xem chi tiết: Thanh toán cần đối soát' })).toHaveAttribute(
      'href',
      '/admin/reconciliation',
    );
    expect(screen.queryByRole('link', { name: /Xử lý đối soát/i })).not.toBeInTheDocument();
  });

  it('marks all ADMIN notifications read via read-all API and links to the full notification center', async () => {
    mockUseAuth.mockReturnValue({
      role: 'ADMIN',
      isAuthenticated: true,
      user: { id: 'adm-1', name: 'Super Admin' },
    });
    vi.mocked(httpClient.get).mockResolvedValue(adminFeed);
    vi.mocked(httpClient.patch).mockResolvedValue({ updatedCount: 2, unreadCount: 0 });

    render(<DashboardTopbarNotifications />);
    fireEvent.click(screen.getByRole('button', { name: /Thông báo hệ thống/i }));
    await screen.findByText('Khiếu nại mới từ gia đình');

    fireEvent.click(screen.getByRole('button', { name: /Đánh dấu tất cả đã đọc/i }));
    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/read-all');
    });

    expect(screen.getByRole('link', { name: /Xem tất cả tại Trung tâm thông báo/i })).toHaveAttribute(
      'href',
      '/notifications',
    );
  });

  it('shows an error message in the dropdown when the feed fails to load', async () => {
    mockUseAuth.mockReturnValue({
      role: 'DOCTOR',
      isAuthenticated: true,
      user: { id: 'doc-1', name: 'BS An' },
    });
    vi.mocked(httpClient.get).mockRejectedValue(new Error('network'));

    render(<DashboardTopbarNotifications />);
    fireEvent.click(screen.getByRole('button', { name: /Thông báo hệ thống/i }));

    expect(await screen.findByText(/Chưa tải được/i)).toBeInTheDocument();
  });

  it('renders the compact bell for the mobile header', () => {
    mockUseAuth.mockReturnValue({ role: undefined, isAuthenticated: false, user: undefined });
    render(<DashboardTopbarNotifications compact />);
    const bellBtn = screen.getByRole('button', { name: /Thông báo hệ thống/i });
    expect(bellBtn.className).toContain('h-10');
    expect(screen.queryByTestId('notification-unread-badge')).not.toBeInTheDocument();
  });

  it('fetches real notifications and marks as read via API when role is FACILITY', async () => {
    mockUseAuth.mockReturnValue({
      role: 'FACILITY',
      isAuthenticated: true,
      user: { id: 'fac-user-1', name: 'Bệnh viện Cà Mau' },
    });

    vi.mocked(httpClient.get).mockResolvedValue({
      items: [
        {
          id: 'notif-fac-1',
          title: 'Hồ sơ chứng chỉ bác sĩ mới cần thẩm định',
          content: 'Bác sĩ Nguyễn Văn An đã nộp đủ 3 tài liệu.',
          type: 'DOCTOR_CREDENTIALS_SUBMITTED',
          referenceId: 'doc-1',
          isRead: false,
          createdAt: '2026-11-22T10:00:00.000Z',
        },
      ],
      total: 1,
      unreadCount: 1,
    });
    vi.mocked(httpClient.patch).mockResolvedValue({ id: 'notif-fac-1', isRead: true });

    render(<DashboardTopbarNotifications />);

    await waitFor(() => {
      expect(httpClient.get).toHaveBeenCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({ page: 1, limit: 8 }),
        expect.any(Object),
      );
    });

    const bellBtn = screen.getByRole('button', { name: /Thông báo hệ thống/i });
    fireEvent.click(bellBtn);

    expect(await screen.findByText('Thông báo Cơ sở Y tế')).toBeInTheDocument();
    expect(screen.getByText('Hồ sơ chứng chỉ bác sĩ mới cần thẩm định')).toBeInTheDocument();
    expect(screen.queryByText(/Xác nhận lịch bác sĩ khám tại nhà/i)).not.toBeInTheDocument();

    const actionLink = screen.getByRole('link', { name: /Quản lý bác sĩ/i });
    expect(actionLink).toHaveAttribute('href', '/facility/doctors');
    expect(
      screen.getByRole('link', { name: 'Xem chi tiết: Hồ sơ chứng chỉ bác sĩ mới cần thẩm định' }),
    ).toHaveAttribute('href', '/facility/doctors/doc-1');

    fireEvent.click(screen.getByRole('button', { name: 'Đã đọc' }));
    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/notif-fac-1/read');
    });
  });

  it('fetches real notifications, generates /doctor/encounters?encounterId=... deep-link, and marks as read via API when role is DOCTOR', async () => {
    mockUseAuth.mockReturnValue({
      role: 'DOCTOR',
      isAuthenticated: true,
      user: { id: 'doc-user-1', name: 'BS. Trần Minh Tâm' },
    });

    vi.mocked(httpClient.get).mockResolvedValue({
      items: [
        {
          id: 'notif-doc-1',
          title: 'Hồ sơ ca khám đã quá hạn',
          content: 'Ca khám ngày hôm qua chưa được hoàn tất.',
          type: 'ENCOUNTER_RECORD_OVERDUE',
          referenceId: 'enc-123',
          isRead: false,
          createdAt: '2026-11-25T08:00:00.000Z',
        },
        {
          id: 'notif-doc-2',
          title: 'Gia đình đã xác nhận bác sĩ có mặt',
          content: 'Đại diện gia đình đã xác nhận 1 chạm.',
          type: 'ENCOUNTER_ARRIVAL_CONFIRMED',
          referenceId: 'enc-123',
          isRead: false,
          createdAt: '2026-11-25T07:30:00.000Z',
        },
      ],
      total: 2,
      unreadCount: 2,
    });
    vi.mocked(httpClient.patch).mockResolvedValue({ id: 'notif-doc-1', isRead: true });

    render(<DashboardTopbarNotifications />);

    await waitFor(() => {
      expect(httpClient.get).toHaveBeenCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({ page: 1, limit: 8 }),
        expect.any(Object),
      );
    });

    const bellBtn = screen.getByRole('button', { name: /Thông báo hệ thống/i });
    fireEvent.click(bellBtn);

    expect(await screen.findByText('Hồ sơ ca khám đã quá hạn')).toBeInTheDocument();
    expect(screen.queryByText(/Xác nhận lịch bác sĩ khám tại nhà/i)).not.toBeInTheDocument();

    const links = screen.getAllByRole('link', { name: /^Xem chi tiết/i });
    expect(links.length).toBeGreaterThanOrEqual(2);
    expect(links[0]).toHaveAttribute('href', '/doctor/encounters?encounterId=enc-123');

    const markReadButtons = screen.getAllByRole('button', { name: 'Đã đọc' });
    fireEvent.click(markReadButtons[0]);
    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/notif-doc-1/read');
    });
  });

  it('fetches live notifications and updated multi-stream subtitle when authenticated as ADMIN', async () => {
    mockUseAuth.mockReturnValue({
      role: 'ADMIN',
      isAuthenticated: true,
      user: { id: 'admin-user-1', name: 'Super Admin' },
    });

    vi.mocked(httpClient.get).mockResolvedValue({
      items: [
        {
          id: 'notif-adm-live-1',
          title: 'Sự cố bác sĩ bất khả kháng mới',
          content: 'BS Nguyễn Văn A tạm ngừng nhận hợp đồng mới.',
          type: 'DOCTOR_INCIDENT_REPORTED',
          referenceId: 'inc-live-1',
          isRead: false,
          createdAt: '2026-12-05T10:00:00.000Z',
        },
      ],
      total: 1,
      unreadCount: 1,
    });
    vi.mocked(httpClient.patch).mockResolvedValue({ id: 'notif-adm-live-1', isRead: true });

    render(<DashboardTopbarNotifications />);

    await waitFor(() => {
      expect(httpClient.get).toHaveBeenCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({ page: 1, limit: 8 }),
        expect.any(Object),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Thông báo hệ thống/i }));

    expect(await screen.findByText('Sự cố bác sĩ bất khả kháng mới')).toBeInTheDocument();
    expect(screen.getByText(/Sự cố bác sĩ/i, { selector: 'strong' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Xem chi tiết: Sự cố bác sĩ bất khả kháng mới' }),
    ).toHaveAttribute('href', '/admin/contracts');
    expect(screen.queryByRole('link', { name: /Xử lý sự cố bác sĩ/i })).not.toBeInTheDocument();
  });

  it('supports quick pagination inside the topbar dropdown when total exceeds 8 notifications', async () => {
    mockUseAuth.mockReturnValue({
      role: 'ADMIN',
      isAuthenticated: true,
      user: { id: 'admin-page-user', name: 'Super Admin' },
    });

    vi.mocked(httpClient.get).mockImplementation(async (_url, params) => {
      const p = (params ?? {}) as { page?: number };
      const page = p.page ?? 1;
      return {
        items: [
          {
            id: `topbar-adm-${page}`,
            title: `Thông báo chuông trang ${page}`,
            content: 'Nội dung tóm tắt.',
            type: 'SYSTEM',
            referenceId: null,
            isRead: false,
            createdAt: '2026-12-08T10:00:00.000Z',
          },
        ],
        total: 18,
        unreadCount: 18,
      };
    });

    render(<DashboardTopbarNotifications />);

    fireEvent.click(screen.getByRole('button', { name: /Thông báo hệ thống/i }));

    expect(await screen.findByText('Thông báo chuông trang 1')).toBeInTheDocument();
    const quickPagination = screen.getByRole('navigation', { name: 'Phân trang thông báo nhanh' });
    expect(quickPagination).toHaveTextContent('Trang 1 / 3 (18)');

    fireEvent.click(screen.getByRole('button', { name: 'Trang thông báo tiếp theo' }));
    expect(await screen.findByText('Thông báo chuông trang 2')).toBeInTheDocument();
    expect(httpClient.get).toHaveBeenLastCalledWith(
      '/api/v1/notifications',
      expect.objectContaining({ page: 2, limit: 8 }),
      expect.any(Object),
    );
    expect(screen.getByRole('navigation', { name: 'Phân trang thông báo nhanh' })).toHaveTextContent(
      'Trang 2 / 3 (18)',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trang thông báo trước' }));
    expect(await screen.findByText('Thông báo chuông trang 1')).toBeInTheDocument();
    expect(httpClient.get).toHaveBeenLastCalledWith(
      '/api/v1/notifications',
      expect.objectContaining({ page: 1, limit: 8 }),
      expect.any(Object),
    );
  });

  it('DOCTOR COMPLAINT links "Xem chi tiết" to /doctor/complaints?complaintId=... and read-all works', async () => {
    mockUseAuth.mockReturnValue({
      role: 'DOCTOR',
      isAuthenticated: true,
      user: { id: 'doc-1', name: 'BS Minh' },
    });
    vi.mocked(httpClient.get).mockResolvedValue({
      items: [
        {
          id: 'doc-cmp-1',
          title: 'Admin đã gửi kết quả giải quyết khiếu nại',
          content: '[MC-261204-TEST01] Đã có kết quả giải quyết khiếu nại.',
          type: 'COMPLAINT',
          referenceId: 'eae30030-0231-454b-98ac-876920290831',
          isRead: false,
          createdAt: '2026-12-09T10:19:30.454Z',
        },
      ],
      total: 16,
      unreadCount: 16,
    });
    vi.mocked(httpClient.patch).mockResolvedValue({ updatedCount: 16, unreadCount: 0 });

    render(<DashboardTopbarNotifications />);
    fireEvent.click(screen.getByRole('button', { name: /Thông báo hệ thống/i }));

    const detailLink = await screen.findByRole('link', {
      name: 'Xem chi tiết: Admin đã gửi kết quả giải quyết khiếu nại',
    });
    expect(detailLink).toHaveAttribute(
      'href',
      '/doctor/complaints?complaintId=eae30030-0231-454b-98ac-876920290831',
    );

    fireEvent.click(screen.getByRole('button', { name: /Đánh dấu tất cả đã đọc/i }));
    await waitFor(() => {
      expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/notifications/read-all');
    });
  });

  it('avoids double-polling when desktop and mobile bells share TopbarNotificationProvider', async () => {
    mockUseAuth.mockReturnValue({
      role: 'FAMILY',
      isAuthenticated: true,
      user: { id: 'fam-shared-1', name: 'Gia đình A' },
    });
    vi.mocked(httpClient.get).mockResolvedValue({
      items: [
        {
          id: 'n-shared-1',
          title: 'Hợp đồng bị từ chối',
          content: 'Bác sĩ không thể tiếp nhận.',
          type: 'CONTRACT_APPROVAL_REJECTED',
          referenceId: 'ctr-1',
          isRead: false,
          createdAt: '2026-12-08T10:00:00.000Z',
        },
      ],
      total: 1,
      unreadCount: 1,
    });

    render(
      <TopbarNotificationProvider>
        <DashboardTopbarNotifications />
        <DashboardTopbarNotifications compact />
      </TopbarNotificationProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByTestId('notification-unread-badge')).toHaveLength(2);
    });
    expect(httpClient.get).toHaveBeenCalledTimes(1);
  });

  it('supports Tất cả / Chưa đọc quick filter and resets page to 1 when reopening the bell', async () => {
    mockUseAuth.mockReturnValue({
      role: 'FAMILY',
      isAuthenticated: true,
      user: { id: 'fam-filter-1', name: 'Gia đình B' },
    });
    vi.mocked(httpClient.get).mockImplementation(async (_url, params) => {
      const p = (params ?? {}) as { page?: number; unreadOnly?: string };
      return {
        items: [
          {
            id: `n-${p.page ?? 1}-${p.unreadOnly ?? 'all'}`,
            title: p.unreadOnly === 'true' ? 'Tin chưa đọc' : `Tin trang ${p.page ?? 1}`,
            content: 'Nội dung',
            type: 'CONTRACT_APPROVAL_REJECTED',
            referenceId: 'ctr-1',
            isRead: false,
            createdAt: '2026-12-08T10:00:00.000Z',
          },
        ],
        total: 16,
        unreadCount: 3,
      };
    });

    render(<DashboardTopbarNotifications />);
    const bell = screen.getByRole('button', { name: /Thông báo hệ thống/i });
    fireEvent.click(bell);

    expect(await screen.findByText('Tin trang 1')).toBeInTheDocument();
    // Phân màu khẩn cấp (rose) cho CONTRACT_APPROVAL_REJECTED của gia đình
    expect(screen.getByText('Thẩm định hồ sơ').className).toContain('bg-rose-50');

    // Chuyển trang 2 rồi đóng và mở lại -> tự reset về trang 1
    fireEvent.click(screen.getByRole('button', { name: 'Trang thông báo tiếp theo' }));
    expect(await screen.findByText('Tin trang 2')).toBeInTheDocument();
    fireEvent.click(bell); // close
    fireEvent.click(bell); // reopen
    await waitFor(() => {
      expect(httpClient.get).toHaveBeenLastCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({ page: 1, limit: 8 }),
        expect.any(Object),
      );
    });

    // Bật bộ lọc Chưa đọc
    fireEvent.click(screen.getByRole('button', { name: /^Chưa đọc/ }));
    expect(await screen.findByText('Tin chưa đọc')).toBeInTheDocument();
    expect(httpClient.get).toHaveBeenLastCalledWith(
      '/api/v1/notifications',
      expect.objectContaining({ page: 1, limit: 8, unreadOnly: 'true' }),
      expect.any(Object),
    );
  });
});
