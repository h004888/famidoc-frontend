import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  DoctorPackageSelector,
  calculatePackagePrice,
  clampSelectorMemberCount,
} from '../doctor-package-selector';
import type { PublicDoctorCarePackageDto } from '@/lib/api';
import {
  quoteCarePackage,
  type CarePackageQuoteDto,
} from '@/lib/api/pricing-policy.api';

vi.mock('@/lib/api/pricing-policy.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/pricing-policy.api')>();
  return {
    ...actual,
    quoteCarePackage: vi.fn(),
  };
});

const samplePackages: PublicDoctorCarePackageDto[] = [
  {
    id: 'pkg-1m',
    packageCode: 'TRAI_NGHIEM_V2',
    packageName: 'Trải nghiệm',
    durationMonths: 1,
    basePrice: 1000000,
    formattedPrice: '1.000.000đ',
    monthlyPrice: '1.000.000đ/tháng',
    periodicVisitsQuota: 1,
    telehealthQuota: 1,
    includedMembers: 1,
    maxMembers: 2,
    additionalMemberMonthlyPrice: 75000,
  },
  {
    id: 'pkg-3m',
    packageCode: 'DONG_HANH_V2',
    packageName: 'Đồng hành',
    durationMonths: 3,
    basePrice: 2850000,
    formattedPrice: '2.850.000đ',
    monthlyPrice: '950.000đ/tháng',
    periodicVisitsQuota: 3,
    telehealthQuota: 4,
    includedMembers: 3,
    maxMembers: 6,
    additionalMemberMonthlyPrice: 75000,
  },
];

/** Phụ thu hạng giả lập: CSYT trung ương + PGS/GS (200.000đ/lượt nhà, 80.000đ/lượt video). */
const PER_VISIT = 200000;
const PER_VIDEO = 80000;

function buildQuote(
  pkg: PublicDoctorCarePackageDto,
  memberCount: number
): CarePackageQuoteDto {
  const extra = Math.max(0, memberCount - pkg.includedMembers);
  const additionalMembersTotalVnd =
    extra * pkg.additionalMemberMonthlyPrice * pkg.durationMonths;
  const tierTotal =
    pkg.periodicVisitsQuota * PER_VISIT + pkg.telehealthQuota * PER_VIDEO;
  return {
    members: {
      requestedCount: memberCount,
      includedCount: pkg.includedMembers,
      additionalCount: extra,
      maxCount: pkg.maxMembers,
    },
    pricing: {
      facilityTier: 'CENTRAL',
      doctorGroup: 'GROUP_3',
      pricingPolicyVersion: 1,
      doctorSurchargePerVisitVnd: PER_VISIT,
      tierSurchargePerVideoVnd: PER_VIDEO,
      doctorSurchargeTotalVnd: tierTotal,
      basePriceVnd: pkg.basePrice,
      additionalMembersTotalVnd,
      totalPriceVnd: pkg.basePrice + additionalMembersTotalVnd + tierTotal,
    },
    benefits: {
      quotas: {
        homeVisits: pkg.periodicVisitsQuota,
        videoConsultations: pkg.telehealthQuota,
      },
    },
  };
}

function stubQuoteSuccess() {
  vi.mocked(quoteCarePackage).mockImplementation(async (packageId, payload) => {
    const pkg = samplePackages.find((p) => p.id === packageId)!;
    return buildQuote(pkg, payload.memberCount);
  });
}

describe('DoctorPackageSelector', () => {
  beforeEach(() => {
    vi.mocked(quoteCarePackage).mockReset();
    stubQuoteSuccess();
  });

  it('calculates base and extra member fees correctly', () => {
    expect(calculatePackagePrice(samplePackages[1], 3)).toEqual({
      extraMembers: 0,
      additionalCost: 0,
      totalPrice: 2850000,
    });
    expect(calculatePackagePrice(samplePackages[1], 5)).toEqual({
      extraMembers: 2,
      additionalCost: 450000,
      totalPrice: 3300000,
    });
  });

  it('clamps selector member count strictly within includedMembers and maxMembers', () => {
    expect(clampSelectorMemberCount(0, 3, 6)).toBe(3);
    expect(clampSelectorMemberCount(2, 3, 6)).toBe(3);
    expect(clampSelectorMemberCount(4, 3, 6)).toBe(4);
    expect(clampSelectorMemberCount(9, 3, 6)).toBe(6);
  });

  it('resets to includedMembers when switching packages, locks bounds, and builds booking link', async () => {
    render(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="ThS. BS Trương Hán Siêu"
        isAvailable={true}
        facilityId="fac-1"
        carePackages={samplePackages}
      />
    );

    expect(screen.getByText('Tối đa 2 người')).toBeInTheDocument();
    expect(screen.getByText('Tối đa 6 người')).toBeInTheDocument();

    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('1 người');
    // Tổng tiền lấy từ quote backend (gồm phụ thu hạng), không dùng giá nội bộ.
    await waitFor(() => {
      expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('1.280.000đ');
    });

    const decreaseBtn = screen.getByRole('button', { name: 'Giảm số thành viên' });
    const increaseBtn = screen.getByRole('button', { name: 'Tăng số thành viên' });
    expect(decreaseBtn).toBeDisabled();

    fireEvent.click(increaseBtn);
    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('2 người');
    await waitFor(() => {
      expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('1.355.000đ');
    });
    expect(increaseBtn).toBeDisabled();

    // Chuyển sang gói Đồng hành -> tự đặt về mặc định 3 người và khóa nút giảm tại 3
    fireEvent.click(screen.getByRole('button', { name: /Đồng hành/i }));
    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('3 người');
    await waitFor(() => {
      expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('3.770.000đ');
    });
    expect(decreaseBtn).toBeDisabled();

    // Tăng từ 3 lên 6 (trần tối đa) và khóa nút tăng ở 6
    fireEvent.click(increaseBtn);
    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('4 người');
    await waitFor(() => {
      expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('3.995.000đ');
    });

    fireEvent.click(increaseBtn);
    fireEvent.click(increaseBtn);
    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('6 người');
    await waitFor(() => {
      expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('4.445.000đ');
    });
    expect(increaseBtn).toBeDisabled();

    // Chuyển ngược về gói Trải nghiệm -> giữ memberCount được clamp về trần 2 người (maxMembers của gói)
    fireEvent.click(screen.getByRole('button', { name: /Trải nghiệm/i }));
    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('2 người');
    expect(increaseBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Đồng hành/i }));
    // Đang là 2 người -> clamp lên includedMembers = 3 người, tăng lên 4 người
    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('3 người');
    fireEvent.click(increaseBtn);
    const ctaLink = await screen.findByRole('link', {
      name: /Đăng ký dịch vụ với bác sĩ/i,
    });
    expect(ctaLink).toHaveAttribute(
      'href',
      '/booking?packageId=pkg-3m&doctorId=doc-1&facilityId=fac-1&members=4'
    );
  });

  it('pre-selects the package passed from /doctors?packageId by packageCode or id', async () => {
    const first = render(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="ThS. BS Trương Hán Siêu"
        isAvailable={true}
        facilityId="fac-1"
        carePackages={samplePackages}
        initialPackageCode="DONG_HANH_V2"
      />
    );

    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('3 người');
    await waitFor(() => {
      expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('3.770.000đ');
    });
    expect(screen.getByRole('button', { name: /Đồng hành/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    first.unmount();

    // Pre-select bằng id cũng hoạt động
    const second = render(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="ThS. BS Trương Hán Siêu"
        isAvailable={true}
        facilityId="fac-1"
        carePackages={samplePackages}
        initialPackageCode="pkg-3m"
      />
    );
    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('3 người');
    second.unmount();

    // Mã không khớp quay về gói đầu tiên
    render(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="ThS. BS Trương Hán Siêu"
        isAvailable={true}
        facilityId="fac-1"
        carePackages={samplePackages}
        initialPackageCode="KHONG_TON_TAI"
      />
    );
    expect(screen.getByTestId('selected-members-count')).toHaveTextContent('1 người');
  });

  it('disables registration when doctor is full-quota, paused unavailable, or missing facility', async () => {
    const { rerender } = render(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="BS Test"
        isAvailable={false}
        isQuotaFull={true}
        remainingSlots={0}
        facilityId="fac-1"
        carePackages={samplePackages}
      />
    );

    expect(
      screen.getByRole('button', { name: /Đăng ký dịch vụ với bác sĩ/i })
    ).toBeDisabled();
    expect(
      screen.getByText(/Bác sĩ hiện đã kín lịch nhận hộ gia đình mới/i)
    ).toBeInTheDocument();

    rerender(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="BS Test"
        isAvailable={false}
        isQuotaFull={false}
        remainingSlots={5}
        facilityId="fac-1"
        carePackages={samplePackages}
      />
    );
    expect(
      screen.getByRole('button', { name: /Đăng ký dịch vụ với bác sĩ/i })
    ).toBeDisabled();
    expect(
      screen.getByText(/Bác sĩ hiện đang tạm ngừng tiếp nhận hợp đồng mới/i)
    ).toBeInTheDocument();

    rerender(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="BS Test"
        isAvailable={true}
        facilityId={null}
        carePackages={samplePackages}
      />
    );
    expect(
      screen.getByRole('button', { name: /Đăng ký dịch vụ với bác sĩ/i })
    ).toBeDisabled();
    await waitFor(() => {
      expect(
        screen.getByText('Bác sĩ chưa gắn cơ sở y tế phụ trách để đăng ký gói.')
      ).toBeInTheDocument();
    });
  });

  it('hiện "Đang tính giá" + khóa CTA khi quote chưa về', () => {
    vi.mocked(quoteCarePackage).mockImplementation(() => new Promise(() => {}));

    render(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="BS Test"
        isAvailable={true}
        facilityId="fac-1"
        carePackages={samplePackages}
      />
    );

    expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('Đang tính giá');
    expect(screen.getByTestId('selector-price-skeleton')).toBeInTheDocument();
    expect(screen.queryByText('1.280.000đ')).toBeNull();
    expect(
      screen.getByRole('button', { name: /Đăng ký dịch vụ với bác sĩ/i })
    ).toBeDisabled();
  });

  it('hiện "Không tính được giá" + khóa CTA khi quote lỗi', async () => {
    vi.mocked(quoteCarePackage).mockRejectedValue(new Error('pricing unavailable'));

    render(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="BS Test"
        isAvailable={true}
        facilityId="fac-1"
        carePackages={samplePackages}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('estimated-package-total')).toHaveTextContent(
        'Không tính được giá'
      );
    });
    expect(
      screen.getByRole('button', { name: /Đăng ký dịch vụ với bác sĩ/i })
    ).toBeDisabled();
    expect(screen.queryByTestId('selector-price-skeleton')).toBeNull();
  });

  it('hiện tổng từ quote + breakdown "Phụ thu hạng"', async () => {
    render(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="BS Test"
        isAvailable={true}
        facilityId="fac-1"
        carePackages={samplePackages}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('1.280.000đ');
    });
    const tierBreakdown = screen.getByTestId('selector-tier-surcharge');
    expect(tierBreakdown).toHaveTextContent('Phụ thu hạng');
    expect(tierBreakdown).toHaveTextContent('+280.000đ');
    expect(screen.getByTestId('selector-tier-home-surcharge')).toHaveTextContent(
      /1 lượt tại nhà × 200\.000đ/i
    );
    expect(screen.getByTestId('selector-tier-home-surcharge')).toHaveTextContent('200.000đ');
    expect(screen.getByTestId('selector-tier-video-surcharge')).toHaveTextContent(
      /1 lượt video × 80\.000đ/i
    );
    expect(screen.getByTestId('selector-tier-video-surcharge')).toHaveTextContent('80.000đ');
  });

  it('không hiện giá của bác sĩ cũ khi đổi doctorId và quote mới chưa về', async () => {
    const { rerender } = render(
      <DoctorPackageSelector
        doctorId="doc-1"
        doctorName="BS Test"
        isAvailable={true}
        facilityId="fac-1"
        carePackages={samplePackages}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('1.280.000đ');
    });

    vi.mocked(quoteCarePackage).mockImplementation(() => new Promise(() => {}));

    rerender(
      <DoctorPackageSelector
        doctorId="doc-2"
        doctorName="BS Test"
        isAvailable={true}
        facilityId="fac-1"
        carePackages={samplePackages}
      />
    );

    expect(screen.getByTestId('estimated-package-total')).toHaveTextContent('Đang tính giá');
    expect(screen.queryByText('1.280.000đ')).toBeNull();
  });
});
