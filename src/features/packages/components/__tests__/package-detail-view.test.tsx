import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PackagesCatalogView } from '../packages-catalog-view';
import { PackageDetailView } from '../package-detail-view';
import type { PublicPackageDetailDto, PublicPackageItemDto } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/packages',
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
});
