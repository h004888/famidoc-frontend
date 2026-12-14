import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { LandingHeader } from '../landing-header';
import { LandingHero } from '../landing-hero';
import { LandingStats } from '../landing-stats';
import { LandingPackages } from '../landing-packages';
import { LandingProcess } from '../landing-process';
import { LandingDoctors } from '../landing-doctors';
import { LandingCtaBanner } from '../landing-cta-banner';
import { LandingFooter } from '../landing-footer';
import {
  mockPortalMetrics,
  mockPublicDoctors,
  mockPublicPackages,
} from '@/test/mocks/handlers/landing.handler';

describe('UT-CMP: Landing UI Components (High-End Concierge Medical Compliance)', () => {
  it('UT-CMP-01: Header hiển thị đầy đủ Logo, Concierge Navigation, nút Khẩn Cấp và Auth button pair', () => {
    render(<LandingHeader />);
    expect(screen.getByAltText(/FamiDoc Logo/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Trang chủ' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gói chăm sóc' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bác sĩ gia đình' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cơ sở y tế đối tác' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Liên hệ & Tư vấn' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Đăng ký/i })).toBeInTheDocument();
  });

  it('UT-CMP-02: Header điều hướng đúng liên kết cho khách vãng lai theo các chương', () => {
    render(<LandingHeader />);
    expect(screen.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Gói chăm sóc' })).toHaveAttribute('href', '/packages');
    expect(screen.getByRole('link', { name: 'Bác sĩ gia đình' })).toHaveAttribute('href', '/doctors');
    expect(screen.getByRole('link', { name: 'Cơ sở y tế đối tác' })).toHaveAttribute('href', '/facilities');
    expect(screen.getByRole('link', { name: 'Liên hệ & Tư vấn' })).toHaveAttribute('href', '/contact');
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Đăng ký/i })).toHaveAttribute('href', '/register');
  });

  it('UT-CMP-03: Hero Section hiển thị tiêu đề và nút đăng ký', () => {
    render(<LandingHero />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Y học Gia đình Tận tâm/i);
    expect(screen.getByRole('link', { name: /Đăng ký Bác sĩ Riêng/i })).toBeInTheDocument();
  });

  it('UT-CMP-04: Hero hiển thị đúng hình ảnh bác sĩ đối thoại tư gia', () => {
    render(<LandingHero />);
    expect(
      screen.getByAltText(/Bác sĩ gia đình đối thoại chuyên môn tại tư gia/i)
    ).toBeInTheDocument();
  });

  it('UT-CMP-05: Stats Banner hiển thị số liệu thật từ Backend và ẩn hộ gia đình khi chưa đủ ngưỡng', () => {
    const { rerender } = render(<LandingStats metrics={mockPortalMetrics} />);
    expect(screen.getByText('320+')).toBeInTheDocument();
    expect(screen.getByText('48+')).toBeInTheDocument();
    expect(screen.getByText('<25 phút')).toBeInTheDocument();
    expect(screen.getAllByText('100%')).toHaveLength(2);

    rerender(<LandingStats metrics={null} />);
    expect(screen.queryByText('Hộ gia đình tin dùng')).not.toBeInTheDocument();
    expect(screen.getByText('Đang cập nhật')).toBeInTheDocument();
  });

  it('UT-CMP-06: Packages Section render đủ 4 gói từ Backend và truyền UUID vào packageId', () => {
    render(<LandingPackages packages={mockPublicPackages} />);
    expect(screen.getByText('Gói Trải Nghiệm')).toBeInTheDocument();
    expect(screen.getByText('Gói Đồng Hành')).toBeInTheDocument();
    expect(screen.getByText('Gói An Tâm')).toBeInTheDocument();
    expect(screen.getByText('Gói Toàn Diện')).toBeInTheDocument();

    expect(screen.getByText('Phổ biến nhất')).toBeInTheDocument();
    expect(screen.getByText('1.000.000đ')).toBeInTheDocument();
    expect(screen.getByText('2.850.000đ')).toBeInTheDocument();
    expect(screen.getByText('6.475.000đ')).toBeInTheDocument();
    expect(screen.getByText('12.600.000đ')).toBeInTheDocument();

    const registerButtons = screen.getAllByRole('link', { name: /Chọn gói này|Đăng ký ngay/i });
    expect(registerButtons).toHaveLength(4);
    expect(registerButtons[0]).toHaveAttribute(
      'href',
      '/register?packageId=10000000-0000-4000-8000-000000000001'
    );
    expect(registerButtons[1]).toHaveAttribute(
      'href',
      '/register?packageId=20000000-0000-4000-8000-000000000002'
    );
  });

  it('UT-CMP-07: Process Section render đủ trụ cột chăm sóc, cam kết 4 bên và link Telehealth hợp lệ', () => {
    render(<LandingProcess />);
    expect(screen.getByText('4 Trụ Cột Chăm Sóc Sức Khỏe Gia Đình Toàn Diện')).toBeInTheDocument();
    expect(screen.getByText(/Hiện Diện Y Tế Tận Gia Kín Đáo/i)).toBeInTheDocument();
    expect(screen.getByText(/Hội Đồng Chuyên Gia Đầu Ngành/i)).toBeInTheDocument();
    expect(screen.getByText(/Biên Niên Sử Y Bạ Gia Tộc/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Dành cho Cơ sở y tế đối tác/i })
    ).toHaveAttribute('href', '/facilities');
    const telehealthLink = screen.getByRole('link', { name: /Tư Vấn Telehealth/i });
    expect(telehealthLink).toHaveAttribute('href', '/blog/tu-van-telehealth');
  });

  it('UT-CMP-08: Doctors Grid hiển thị bác sĩ từ Backend và link tổng số bác sĩ', () => {
    render(<LandingDoctors doctors={mockPublicDoctors} totalDoctors={48} />);
    expect(screen.getByText(/Bác Sĩ Tiêu Biểu & Chuyên Gia Đầu Ngành/i)).toBeInTheDocument();
    expect(screen.getByText(/PGS.TS Nguyễn Trọng Nghĩa/i)).toBeInTheDocument();
    expect(screen.getByText(/BSCKII Trần Mai Phương/i)).toBeInTheDocument();
    expect(screen.getByText(/ThS.BS Lê Hoàng Nam/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Xem toàn bộ 48 bác sĩ/i })
    ).toHaveAttribute('href', '/doctors');
  });

  it('UT-CMP-08a: Doctors Grid hiển thị trạng thái rỗng thân thiện khi không có bác sĩ', () => {
    render(<LandingDoctors doctors={[]} totalDoctors={0} />);
    expect(screen.getByText(/Danh sách bác sĩ tiêu biểu đang được cập nhật/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Khám phá danh bạ bác sĩ/i })).toHaveAttribute(
      'href',
      '/doctors'
    );
  });

  it('UT-CMP-09: Link "Xem hồ sơ chi tiết" trên thẻ bác sĩ trỏ tới UUID thật', () => {
    render(<LandingDoctors doctors={mockPublicDoctors} totalDoctors={48} />);
    const links = screen.getAllByRole('link', { name: /xem hồ sơ chi tiết/i });
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveAttribute(
      'href',
      '/doctors/11111111-1111-4111-8111-111111111111'
    );
  });

  it('UT-CMP-10: CTA Banner render form đầy đủ trường và gửi thành công trả về ticketId', async () => {
    const user = userEvent.setup();
    render(<LandingCtaBanner packages={mockPublicPackages} />);

    expect(
      screen.getByText('Trao Gửi Sức Khỏe Gia Đình Cho Bác Sĩ Tận Tâm Hôm Nay')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Hotline: 1900 8821/i })).toHaveAttribute(
      'href',
      'tel:19008821'
    );
    expect(screen.getByLabelText(/Gói dịch vụ quan tâm/i)).toHaveValue('');

    await user.type(screen.getByLabelText(/Họ và tên người đại diện/i), 'Nguyễn Văn Minh');
    await user.type(screen.getByLabelText(/Số điện thoại liên hệ/i), '0987654321');
    await user.type(screen.getByLabelText(/Email nhận phản hồi/i), 'minh@famidoc.vn');
    await user.type(
      screen.getByLabelText(/Nhu cầu chăm sóc sức khỏe gia đình/i),
      'Gia đình có bố mẹ lớn tuổi cần theo dõi định kỳ.'
    );

    await user.click(screen.getByRole('button', { name: /Đăng ký tư vấn miễn phí/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/CRQ-TEST-999/);
    });
  });

  it('UT-CMP-11: Footer render dạng thanh ngang tinh gọn với tiêu chuẩn BYT, hotline 1900 8821 và không có link #', () => {
    const { container } = render(<LandingFooter />);
    expect(screen.getAllByText(/FamiDoc/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Bộ Y Tế/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: /Chính sách bảo mật/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Tiêu chuẩn HIPAA\/HL7/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Quy chuẩn Bộ Y Tế/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Điều khoản dịch vụ/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Hotline: 1900 8821/i })).toBeInTheDocument();
    expect(screen.getByText('1900 8821')).toBeInTheDocument();
    expect(container.querySelectorAll('a[href="#"]')).toHaveLength(0);
  });

  it('standardizes typography across LandingStats, LandingPackages, LandingProcess, LandingDoctors', () => {
    const { container } = render(
      <>
        <LandingStats metrics={mockPortalMetrics} />
        <LandingPackages packages={mockPublicPackages} />
        <LandingProcess />
        <LandingDoctors doctors={mockPublicDoctors} totalDoctors={48} />
      </>
    );
    expect(container.innerHTML).not.toMatch(/\bfont-mono\b/);
    expect(screen.getByText('48+')).toHaveClass('tabular-nums');
    expect(screen.getByText('1.000.000đ')).toHaveClass('tabular-nums');
  });

  it('UT-CMP-12: Mobile bottom nav hiển thị 5 mục trên 1 hàng (grid-cols-5) theo thứ tự ưu tiên Bác sĩ trước Gói khám', () => {
    const { rerender } = render(<LandingHeader />);
    const bottomNav = screen.getByRole('navigation', {
      name: 'Thanh điều hướng di động chân trang',
    });
    const grid = bottomNav.firstElementChild;
    expect(grid).toHaveClass('grid-cols-5');
    expect(grid).not.toHaveClass('grid-cols-4');

    const links = Array.from(bottomNav.querySelectorAll('a'));
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/doctors',
      '/packages',
      '/facilities',
      '/contact',
    ]);
    expect(links.map((link) => link.querySelector('span[aria-hidden="true"]')?.textContent)).toEqual([
      'Trang chủ',
      'Bác sĩ',
      'Gói khám',
      'Cơ sở',
      'Tư vấn',
    ]);

    rerender(<LandingHeader hideMobileBottomNav />);
    expect(
      screen.queryByRole('navigation', { name: 'Thanh điều hướng di động chân trang' })
    ).not.toBeInTheDocument();
  });
});
