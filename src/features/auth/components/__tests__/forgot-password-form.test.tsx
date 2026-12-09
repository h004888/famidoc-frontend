'use client';

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ForgotPasswordForm } from '../forgot-password-form';
import { authApi } from '@/lib/api/auth.api';
import { ApiError } from '@/lib/http/errors';

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
  }),
}));

vi.mock('@/lib/api/auth.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/auth.api')>();
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      forgotPassword: vi.fn(),
      verifyResetOtp: vi.fn(),
      resetPassword: vi.fn(),
    },
  };
});

describe('ForgotPasswordForm (email -> verifyResetOtp -> new password -> redirect /login)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it('validates email-only input before calling forgotPassword API', async () => {
    render(<ForgotPasswordForm />);

    const emailInput = screen.getByLabelText(/Email/i);
    fireEvent.change(emailInput, { target: { value: '0912345678' } });
    fireEvent.submit(emailInput.closest('form')!);

    expect(await screen.findByText(/Email không đúng định dạng/i)).toBeInTheDocument();
    expect(authApi.forgotPassword).not.toHaveBeenCalled();
  });

  it('submits email, calls forgotPassword API, persists metadata, and shows 6-slot OTP step', async () => {
    vi.mocked(authApi.forgotPassword).mockResolvedValueOnce({
      message: 'A confirmation email has been sent to user@famidoc.vn',
      success: true,
      devOtp: '654321',
    });

    render(<ForgotPasswordForm />);

    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'User@FamiDoc.vn' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi mã xác thực OTP/i }));

    await waitFor(() => {
      expect(authApi.forgotPassword).toHaveBeenCalledWith({ email: 'user@famidoc.vn' });
    });

    expect(await screen.findByText(/Nhập mã xác thực OTP/i)).toBeInTheDocument();
    expect(screen.getByText('user@famidoc.vn')).toBeInTheDocument();
    expect(screen.getByTestId('dev-otp-hint')).toHaveTextContent('654321');
    expect(screen.getAllByLabelText(/Chữ số OTP thứ/i)).toHaveLength(6);
  });

  it('restores OTP step and remaining cooldown from sessionStorage after reload', () => {
    sessionStorage.setItem(
      'famidoc_forgot_password_meta',
      JSON.stringify({
        email: 'saved@famidoc.vn',
        cooldownUntil: Date.now() + 45_000,
        devOtp: '112233',
      }),
    );

    render(<ForgotPasswordForm />);

    expect(screen.getByText(/Nhập mã xác thực OTP/i)).toBeInTheDocument();
    expect(screen.getByText('saved@famidoc.vn')).toBeInTheDocument();
    expect(screen.getByTestId('dev-otp-hint')).toHaveTextContent('112233');
    expect(screen.getByRole('button', { name: /Gửi lại mã \(\d+s\)/i })).toBeDisabled();
  });

  it('syncs countdown from backend 429 cooldown error on resend', async () => {
    sessionStorage.setItem(
      'famidoc_forgot_password_meta',
      JSON.stringify({
        email: 'saved@famidoc.vn',
        cooldownUntil: Date.now() - 1000,
      }),
    );

    vi.mocked(authApi.forgotPassword).mockRejectedValueOnce(
      new ApiError('Please wait 42 seconds before requesting a new OTP', 429, {
        error: { detail: 'Please wait 42 seconds before requesting a new OTP' },
      }),
    );

    render(<ForgotPasswordForm />);

    const resendBtn = screen.getByRole('button', { name: /Gửi lại mã OTP/i });
    expect(resendBtn).not.toBeDisabled();
    fireEvent.click(resendBtn);

    expect(
      await screen.findByText(/Vui lòng chờ 42 giây trước khi yêu cầu gửi lại mã OTP/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gửi lại mã \(42s\)/i })).toBeDisabled();
  });

  it('blocks invalid OTP right at Step 2 via verifyResetOtp without advancing to password step', async () => {
    sessionStorage.setItem(
      'famidoc_forgot_password_meta',
      JSON.stringify({
        email: 'saved@famidoc.vn',
        cooldownUntil: Date.now() + 30_000,
      }),
    );

    vi.mocked(authApi.verifyResetOtp).mockRejectedValueOnce(
      new ApiError('Invalid or expired OTP', 401),
    );

    render(<ForgotPasswordForm />);

    const otpInputs = screen.getAllByLabelText(/Chữ số OTP thứ/i);
    act(() => {
      fireEvent.paste(otpInputs[0], {
        clipboardData: { getData: () => '999999' },
      });
    });
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));

    await waitFor(() => {
      expect(authApi.verifyResetOtp).toHaveBeenCalledWith({
        email: 'saved@famidoc.vn',
        otp: '999999',
      });
    });

    expect(
      await screen.findByText(/Mã OTP không hợp lệ hoặc đã hết hạn/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Tạo mật khẩu mới/i)).not.toBeInTheDocument();
  });

  it('shows full email without back/change-OTP buttons in Step 3 and redirects to /login?reset=success', async () => {
    sessionStorage.setItem(
      'famidoc_forgot_password_meta',
      JSON.stringify({
        email: 'he187172ngoyenlinh@gmail.com',
        cooldownUntil: Date.now() + 30_000,
      }),
    );

    vi.mocked(authApi.verifyResetOtp).mockResolvedValueOnce({
      message: 'OTP verified successfully',
      success: true,
    });
    vi.mocked(authApi.resetPassword).mockResolvedValueOnce({
      message: 'Update password successfully',
      success: true,
    });

    render(<ForgotPasswordForm />);

    const otpInputs = screen.getAllByLabelText(/Chữ số OTP thứ/i);
    act(() => {
      fireEvent.paste(otpInputs[0], {
        clipboardData: { getData: () => '123456' },
      });
    });
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));

    expect(await screen.findByText(/Tạo mật khẩu mới/i)).toBeInTheDocument();
    expect(screen.getByText('he187172ngoyenlinh@gmail.com')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đổi OTP/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quay lại nhập mã OTP/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới/i), {
      target: { value: 'NewPass@123' },
    });
    fireEvent.change(screen.getByLabelText(/^Xác nhận mật khẩu mới/i), {
      target: { value: 'NewPass@123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Đặt lại mật khẩu/i }));

    await waitFor(() => {
      expect(authApi.resetPassword).toHaveBeenCalledWith({
        email: 'he187172ngoyenlinh@gmail.com',
        otp: '123456',
        newPassword: 'NewPass@123',
      });
    });

    expect(sessionStorage.getItem('famidoc_forgot_password_meta')).toBeNull();
    expect(mockPush).toHaveBeenCalledWith('/login?reset=success');
  });
});
