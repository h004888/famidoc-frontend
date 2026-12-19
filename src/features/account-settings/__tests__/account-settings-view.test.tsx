import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AccountSettingsView } from '../components/account-settings-view';
import { authApi } from '@/lib/api/auth.api';
import { usersApi } from '@/lib/api/users.api';

let mockRole: 'ADMIN' | 'FACILITY' | 'DOCTOR' | 'FAMILY' = 'ADMIN';
let mockApplySession = vi.fn();
let mockUser = {
  id: 'adm-1',
  name: 'Quản trị viên Hệ thống',
  email: 'admin@famidoc.vn',
  phone: '0901888999',
  role: 'ADMIN' as const,
  avatarText: 'QT',
};

vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({
    role: mockRole,
    user: mockUser,
    isAuthenticated: true,
    applySession: mockApplySession,
    logout: vi.fn(),
  }),
}));

vi.mock('@/lib/api/users.api', () => ({
  usersApi: {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
  },
}));

describe('AccountSettingsView - thích ứng theo vai trò', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApplySession = vi.fn();
    mockRole = 'ADMIN';
    mockUser = {
      id: 'adm-1',
      name: 'Quản trị viên Hệ thống',
      email: 'admin@famidoc.vn',
      phone: '0901888999',
      role: 'ADMIN',
      avatarText: 'QT',
    };
    vi.mocked(usersApi.getProfile).mockResolvedValue({
      id: 'adm-1',
      fullName: 'Quản trị viên Hệ thống',
      email: 'admin@famidoc.vn',
      phone: '0901888999',
      role: 'ADMIN',
      status: 'ACTIVE',
    });
  });

  it('ẩn badge BYT và các trường y tế gia đình khi vai trò là ADMIN', () => {
    render(<AccountSettingsView />);

    expect(screen.getByRole('heading', { name: 'Quản trị viên Hệ thống' })).toBeInTheDocument();
    expect(screen.queryByText(/Quản trị viên Hệ thống/i, { selector: '[data-slot="badge"]' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Đã Định Danh BYT/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bảo hiểm Y tế & Ký quỹ/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Nhóm máu/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Tiền sử dị ứng/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Quản lý Tài khoản & RBAC/i })).toHaveAttribute(
      'href',
      '/admin/users',
    );
  });

  it('tải hồ sơ thật từ DB, lưu qua PATCH /api/v1/users/profile và không còn tab BHYT khi vai trò là FAMILY', async () => {
    const user = userEvent.setup();
    mockRole = 'FAMILY';
    mockUser = {
      id: 'FAM-123',
      name: 'Nguyễn Gia Đình',
      email: 'family@famidoc.vn',
      phone: '0912345678',
      role: 'FAMILY' as unknown as 'ADMIN',
      avatarText: 'NG',
    };

    vi.mocked(usersApi.getProfile).mockResolvedValueOnce({
      id: 'FAM-123',
      fullName: 'Nguyễn Văn Vinh',
      email: 'vinh@n0ai.cloud',
      phone: '0912345678',
      role: 'FAMILY_REP',
      status: 'ACTIVE',
      address: '123 Nguyễn Trãi, Quận 1, TP.HCM',
      birthDate: '1990-05-15',
      gender: 'MALE',
      bloodType: 'O+',
      allergies: 'Penicillin',
    });
    vi.mocked(usersApi.updateProfile).mockResolvedValueOnce({
      id: 'FAM-123',
      fullName: 'Nguyễn Văn Vinh',
      email: 'vinh@n0ai.cloud',
      phone: '0912345678',
      role: 'FAMILY_REP',
      status: 'ACTIVE',
      address: '456 Lê Lợi, Quận 1, TP.HCM',
      birthDate: '1990-05-15',
      gender: 'MALE',
      bloodType: 'O+',
      allergies: 'Penicillin, Hải sản',
    });

    render(<AccountSettingsView />);

    expect(screen.getByText(/Tài khoản Hộ gia đình/i)).toBeInTheDocument();
    expect(screen.queryByText(/Bảo hiểm Y tế & Ký quỹ/i)).not.toBeInTheDocument();

    const addressInput = await screen.findByDisplayValue('123 Nguyễn Trãi, Quận 1, TP.HCM');
    expect(screen.getByDisplayValue('1990-05-15')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Penicillin')).toBeInTheDocument();

    await user.clear(addressInput);
    await user.type(addressInput, '456 Lê Lợi, Quận 1, TP.HCM');
    const allergiesInput = screen.getByLabelText(/Tiền sử dị ứng/i);
    await user.clear(allergiesInput);
    await user.type(allergiesInput, 'Penicillin, Hải sản');
    await user.click(screen.getByRole('button', { name: /Lưu thay đổi hồ sơ/i }));

    expect(usersApi.updateProfile).toHaveBeenCalledWith({
      fullName: 'Nguyễn Văn Vinh',
      address: '456 Lê Lợi, Quận 1, TP.HCM',
      birthDate: '1990-05-15',
      gender: 'MALE',
      bloodType: 'O+',
      allergies: 'Penicillin, Hải sản',
    });
    expect(mockApplySession).toHaveBeenCalledWith(
      'FAMILY',
      expect.objectContaining({ name: 'Nguyễn Văn Vinh' }),
    );
  });

  it('gọi authApi.changePassword khi gửi biểu mẫu đổi mật khẩu hợp lệ', async () => {
    const user = userEvent.setup();
    const changePwdSpy = vi
      .spyOn(authApi, 'changePassword')
      .mockResolvedValueOnce({ message: 'Đổi mật khẩu thành công' });

    render(<AccountSettingsView />);

    await user.click(screen.getByRole('button', { name: /Bảo mật & Mật khẩu/i }));
    await user.type(screen.getByLabelText(/Mật khẩu hiện tại/i), 'OldPass@123');
    await user.type(screen.getByLabelText(/^Mật khẩu mới$/i), 'NewPass@123');
    await user.type(screen.getByLabelText(/Nhập lại mật khẩu mới/i), 'NewPass@123');
    await user.click(screen.getByRole('button', { name: /Cập nhật mật khẩu/i }));

    expect(changePwdSpy).toHaveBeenCalledWith({
      oldPassword: 'OldPass@123',
      newPassword: 'NewPass@123',
    });

    changePwdSpy.mockRestore();
  });

  it('tải profile từ GET /api/v1/users/profile và lưu qua PATCH /api/v1/users/profile khi vai trò là FACILITY', async () => {
    const user = userEvent.setup();
    mockRole = 'FACILITY';
    mockUser = {
      id: 'fac-user-1',
      name: 'Bệnh viện Cà Mau',
      email: 'bvcamau@famidoc.vn',
      phone: '02903888999',
      role: 'FACILITY' as unknown as 'ADMIN',
      avatarText: 'BC',
    };

    vi.mocked(usersApi.getProfile).mockResolvedValueOnce({
      id: 'fac-user-1',
      fullName: 'Đại diện BV Cà Mau',
      email: 'bvcamau@famidoc.vn',
      phone: '02903888999',
      role: 'HEALTHCARE_FACILITY',
      status: 'ACTIVE',
    });
    vi.mocked(usersApi.updateProfile).mockResolvedValueOnce({
      id: 'fac-user-1',
      fullName: 'Nguyễn Văn Quản Lý',
      email: 'bvcamau@famidoc.vn',
      phone: '02903888999',
      role: 'HEALTHCARE_FACILITY',
      status: 'ACTIVE',
    });

    render(<AccountSettingsView />);

    const fullNameInput = await screen.findByDisplayValue('Đại diện BV Cà Mau');
    expect(screen.getByLabelText(/Số điện thoại/i)).toBeDisabled();

    await user.clear(fullNameInput);
    await user.type(fullNameInput, 'Nguyễn Văn Quản Lý');
    await user.click(screen.getByRole('button', { name: /Lưu thay đổi hồ sơ/i }));

    expect(usersApi.updateProfile).toHaveBeenCalledWith({
      fullName: 'Nguyễn Văn Quản Lý',
    });
    expect(mockApplySession).toHaveBeenCalledWith(
      'FACILITY',
      expect.objectContaining({ name: 'Nguyễn Văn Quản Lý' }),
    );
  });

  it('hiển thị lỗi và không ghi đè session khi PATCH /api/v1/users/profile thất bại ở FACILITY', async () => {
    const user = userEvent.setup();
    mockRole = 'FACILITY';
    mockUser = {
      id: 'fac-user-1',
      name: 'Bệnh viện Cà Mau',
      email: 'bvcamau@famidoc.vn',
      phone: '02903888999',
      role: 'FACILITY' as unknown as 'ADMIN',
      avatarText: 'BC',
    };

    vi.mocked(usersApi.getProfile).mockResolvedValueOnce({
      id: 'fac-user-1',
      fullName: 'Bệnh viện Cà Mau',
      email: 'bvcamau@famidoc.vn',
      phone: '02903888999',
      role: 'HEALTHCARE_FACILITY',
      status: 'ACTIVE',
    });
    vi.mocked(usersApi.updateProfile).mockRejectedValueOnce(new Error('Không thể lưu lên máy chủ'));

    render(<AccountSettingsView />);

    const fullNameInput = await screen.findByDisplayValue('Bệnh viện Cà Mau');
    await user.clear(fullNameInput);
    await user.type(fullNameInput, 'Tên Mới');
    await user.click(screen.getByRole('button', { name: /Lưu thay đổi hồ sơ/i }));

    expect(await screen.findByText(/Không thể lưu lên máy chủ/i)).toBeInTheDocument();
    expect(mockApplySession).not.toHaveBeenCalled();
  });
});
