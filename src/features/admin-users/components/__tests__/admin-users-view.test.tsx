import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { adminApi, type AdminUser } from '@/lib/api/admin.api';
import { AdminUsersView } from '../admin-users-view';

vi.mock('@/lib/api/admin.api', () => ({
  adminApi: {
    users: vi.fn(),
    auditLogs: vi.fn(),
    changeUserStatus: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockUsers: AdminUser[] = Array.from({ length: 10 }, (_, i) => ({
  id: `user-${i + 1}`,
  fullName: `Nguyễn Văn ${String.fromCharCode(65 + i)}`,
  email: `user${i + 1}@famidoc.pro`,
  phone: `09012345${String(i).padStart(2, '0')}`,
  role: i === 0 ? 'ADMIN' : i % 2 === 0 ? 'DOCTOR' : 'FAMILY_REP',
  status: i % 3 === 0 ? 'SUSPENDED' : 'ACTIVE',
  canRestore: true,
}));

describe('AdminUsersView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(adminApi.users).mockResolvedValue({
      items: mockUsers,
      total: 25,
      page: 1,
      limit: 10,
    });
  });

  it('renders title as "Quản lý tài khoản và phân quyền" without static security cards or activity log tab', async () => {
    render(<AdminUsersView />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Quản lý tài khoản và phân quyền' }),
    ).toBeInTheDocument();

    expect(screen.queryByText(/Phân quyền RBAC/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Chính sách Truy cập/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nhật ký Kiểm toán/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/An ninh Mạng/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Nhật ký hoạt động/i })).not.toBeInTheDocument();
  });

  it('loads user list with limit=10 and displays 10 users per page badge & pagination info', async () => {
    render(<AdminUsersView />);

    await waitFor(() => {
      expect(adminApi.users).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 10 }),
      );
    });

    expect(screen.getByText(/Hiển thị tối đa/i)).toHaveTextContent('10 tài khoản');
    expect((await screen.findAllByText('Nguyễn Văn A')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Nguyễn Văn B')).length).toBeGreaterThan(0);
  });

  it('allows searching and role filtering in user list', async () => {
    render(<AdminUsersView />);

    const searchInput = screen.getByLabelText('Tìm tài khoản');
    fireEvent.change(searchInput, { target: { value: 'Nguyễn Văn B' } });

    const searchButton = screen.getByRole('button', { name: 'Tìm kiếm' });
    fireEvent.click(searchButton);

    await waitFor(() => {
      expect(adminApi.users).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 10, q: 'Nguyễn Văn B' }),
      );
    });
  });

  it('opens dialog to suspend or restore an account and validates minimum 5 chars reason', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.changeUserStatus).mockResolvedValue({
      ...mockUsers[1],
      status: 'SUSPENDED',
    });

    render(<AdminUsersView />);

    await screen.findAllByText('Nguyễn Văn B');

    // Find the action button for Nguyễn Văn B (ACTIVE -> Tạm khóa)
    const suspendButtons = screen.getAllByRole('button', { name: /Tạm khóa/i });
    expect(suspendButtons.length).toBeGreaterThan(0);
    await user.click(suspendButtons[0]);

    // Dialog opens
    expect(screen.getByText(/Tạm khóa quyền truy cập/i)).toBeInTheDocument();

    const textarea = screen.getByLabelText(/Lý do thực hiện/i);
    const confirmButton = screen.getByRole('button', { name: 'Xác nhận thay đổi' });

    // Confirm button disabled when reason < 5 chars
    expect(confirmButton).toBeDisabled();

    await user.type(textarea, 'Tài khoản vi phạm bảo mật');
    expect(confirmButton).not.toBeDisabled();

    await user.click(confirmButton);

    await waitFor(() => {
      expect(adminApi.changeUserStatus).toHaveBeenCalledWith(
        expect.any(String),
        'SUSPENDED',
        'Tài khoản vi phạm bảo mật',
      );
      expect(toast.success).toHaveBeenCalled();
    });
  });
});
