import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DashboardTopbarUser } from '../dashboard-topbar-user';

let avatarUrl: string | null = null;

vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({
    role: 'DOCTOR',
    isAuthenticated: true,
    user: {
      id: 'd1',
      name: 'Trần Thanh Mai',
      phone: '0901888999',
      role: 'DOCTOR',
      avatarText: 'TM',
      avatarUrl,
    },
    logout: vi.fn(),
  }),
}));

/** jsdom không tải ảnh thật nên giả lập trạng thái "đã tải xong" cho Radix Avatar. */
class LoadedImage extends EventTarget {
  complete = true;
  naturalWidth = 96;
  src = '';
  referrerPolicy = '';
  crossOrigin: string | null = null;
}

describe('DashboardTopbarUser avatar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('hiện ảnh đại diện khi phiên có avatarUrl', async () => {
    vi.stubGlobal('Image', LoadedImage);
    avatarUrl = 'https://media.example/avatar.webp';
    const { container } = render(<DashboardTopbarUser />);
    expect(
      await screen.findByRole('button', { name: 'Mở menu tài khoản' }),
    ).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(container.querySelector('img')).toHaveAttribute('src', avatarUrl),
    );
  });

  it('dùng chữ viết tắt khi chưa có ảnh', () => {
    avatarUrl = null;
    const { container } = render(<DashboardTopbarUser />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('TM')).toBeInTheDocument();
  });
});
