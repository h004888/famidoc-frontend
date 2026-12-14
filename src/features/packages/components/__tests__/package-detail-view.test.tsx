import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PackagesCatalogView } from '../packages-catalog-view';
import { PackageDetailView } from '../package-detail-view';
import { publicApi, type PublicPackageDetailDto, type PublicPackageItemDto } from '@/lib/api';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
  usePathname: () => '/packages/pkg-live-1',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/features/landing', () => ({
  LandingHeader: () => <div data-testid="landing-header" />,
  LandingFooter: () => <div data-testid="landing-footer" />,
}));

const NOTE = 'chưa gồm phụ thu hạng CSYT/trình độ bác sĩ';

const LIVE_PACKAGES: PublicPackageItemDto[] = [
  {
    id: 'pkg-live-1',
    packageCode: 'TRAI_NGHIEM',
    packageName: 'Gói Trải Nghiệm',
    durationMonths: 1,
    basePrice: 1000000,
    periodicVisitsQuota: 1,
    telehealthQuota: 2,
    maxMembers: 4,
    includedMembers: 2,
    additionalMemberMonthlyPrice: 75000,
    quotaPeriod: 'PER_TERM',
    description: 'Gói dùng thử chăm sóc ngoại trú',
  },
];

const LIVE_PACKAGE_DETAIL: PublicPackageDetailDto = {
  ...LIVE_PACKAGES[0]!,
  benefits: {
    periodicVisitsQuota: 1,
    telehealthQuota: 2,
    clinicalServices: ['Khám tổng quát tại nhà định kỳ'],
  },
};

describe('Giá niêm yết vs phụ thu hạng', () => {
  it('catalog ghi rõ "Giá niêm yết (chưa gồm phụ thu hạng CSYT/trình độ bác sĩ)" thay cho tổng dự toán', () => {
    render(<PackagesCatalogView initialPackages={LIVE_PACKAGES} />);

    expect(screen.getByText(/Giá niêm yết \(chưa gồm phụ thu hạng CSYT\/trình độ bác sĩ\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/TỔNG DỰ TOÁN THANH TOÁN/i)).toBeNull();
  });

  it('trang chi tiết gói có ghi chú cùng nội dung dưới giá headline', () => {
    render(<PackageDetailView initialPackage={LIVE_PACKAGE_DETAIL} />);

    const headline = screen.getByText('1.000.000đ');
    expect(headline).toBeInTheDocument();

    const notes = screen.getAllByText(new RegExp(NOTE, 'i'));
    expect(notes.length).toBeGreaterThanOrEqual(1);
  });

  beforeEach(() => {
    replaceMock.mockReset();
  });

  it('hiển thị điều khoản, hỗ trợ khẩn cấp và đồng bộ ?members= lên URL khi tăng thành viên', () => {
    render(
      <PackageDetailView
        initialPackage={{
          ...LIVE_PACKAGE_DETAIL,
          benefits: {
            ...LIVE_PACKAGE_DETAIL.benefits!,
            emergencySupport: 'Đường dây nóng bác sĩ trực 24/7',
          },
          sampleTerms: {
            rescheduleNoticeHours: 'Báo trước tối thiểu 12 giờ',
            cancellationPolicy: 'Hoàn tiền theo tỷ lệ thời gian còn lại',
          },
        }}
      />
    );

    expect(screen.getByText('Điều Khoản & Cam Kết Dịch Vụ')).toBeInTheDocument();
    expect(screen.getByText('Đường dây nóng bác sĩ trực 24/7')).toBeInTheDocument();
    expect(screen.getByText('Báo trước tối thiểu 12 giờ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tăng số thành viên' }));
    expect(replaceMock).toHaveBeenCalledWith('/packages/pkg-live-1?members=3', {
      scroll: false,
    });
  });

  it('hiển thị nút Thử lại khi gặp lỗi kết nối', async () => {
    vi.spyOn(publicApi, 'getPackageDetail').mockRejectedValueOnce(new Error('Network down'));
    render(<PackageDetailView packageId="pkg-err-1" />);

    await waitFor(() => {
      expect(screen.getByText('Không thể tải gói chăm sóc')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
  });
});
