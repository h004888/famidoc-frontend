import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DoctorMatchingWizard } from '../doctor-matching-wizard';
import { matchingApi, publicApi } from '@/lib/api';
import { quoteCarePackage } from '@/lib/api/pricing-policy.api';

const pushMock = vi.fn();

vi.mock('@/lib/api/pricing-policy.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/pricing-policy.api')>();
  return {
    ...actual,
    quoteCarePackage: vi.fn(),
  };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams('packageId=pkg-1&members=4'),
}));

vi.mock('@/features/landing', () => ({
  LandingHeader: () => <div data-testid="landing-header" />,
  LandingFooter: () => <div data-testid="landing-footer" />,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    publicApi: {
      ...actual.publicApi,
      getPackages: vi.fn(),
    },
    matchingApi: {
      ...actual.matchingApi,
      getMatchingOptions: vi.fn().mockResolvedValue({
        areas: [
          { city: 'TP. Hồ Chí Minh', districts: ['Quận 1', 'Quận 3', 'Quận 7'] },
          { city: 'Hà Nội', districts: ['Đống Đa', 'Cầu Giấy'] },
        ],
        ageGroups: [
          { id: 'children', label: 'Trẻ nhỏ (<12 tuổi)' },
          { id: 'adults', label: 'Người lớn (12–59 tuổi)' },
          { id: 'elderly', label: 'Người cao tuổi (≥60 tuổi)' },
          { id: 'maternity', label: 'Mẹ bầu & sau sinh' },
        ],
        careCategories: [
          { id: 'routine_family', label: 'Khám định kỳ cả nhà', specialtyKeywords: [] },
          { id: 'cardiology', label: 'Tim mạch · Huyết áp', specialtyKeywords: [] },
        ],
        academicTitles: [],
      }),
      getFamilyContext: vi.fn().mockResolvedValue({
        hasFamilyProfile: false,
        memberCount: 1,
        ageGroups: [],
        suggestedCareCategories: [],
        chronicConditionLabels: [],
        districtArea: null,
      }),
      matchDoctors: vi.fn(),
      getMyQueueRequests: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    },
    pricingPolicyApi: {
      ...actual.pricingPolicyApi,
      getPublic: vi.fn().mockResolvedValue({
        version: 1,
        facilityTiers: [
          { tier: 'STANDARD_CLINIC', label: 'Phòng khám thông thường', homeVisitVnd: 0, videoVnd: 0 },
          { tier: 'PREMIUM_PRIVATE', label: 'Tư nhân cao cấp', homeVisitVnd: 150000, videoVnd: 50000 },
          { tier: 'PROVINCIAL', label: 'CSYT tuyến tỉnh/huyện', homeVisitVnd: 100000, videoVnd: 30000 },
          { tier: 'CENTRAL', label: 'CSYT tuyến trung ương', homeVisitVnd: 200000, videoVnd: 60000 },
        ],
        doctorGroups: [
          { group: 'BASIC', label: 'BS', homeVisitVnd: 0, videoVnd: 0 },
          { group: 'GROUP_1', label: 'ThS/CKI', homeVisitVnd: 50000, videoVnd: 20000 },
          { group: 'GROUP_2', label: 'CKII / Tiến sĩ', homeVisitVnd: 100000, videoVnd: 40000 },
          { group: 'GROUP_3', label: 'PGS/GS', homeVisitVnd: 200000, videoVnd: 80000 },
        ],
      }),
    },
  };
});

describe('DoctorMatchingWizard (/doctors/matching - Task 6.1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.mocked(quoteCarePackage).mockResolvedValue({
      members: { requestedCount: 4, includedCount: 3, additionalCount: 1, maxCount: 6 },
      pricing: {
        facilityTier: 'PROVINCIAL',
        doctorGroup: 'GROUP_2',
        pricingPolicyVersion: 1,
        doctorSurchargePerVisitVnd: 200000,
        tierSurchargePerVideoVnd: 70000,
        doctorSurchargeTotalVnd: 2000000,
        basePriceVnd: 2850000,
        additionalMembersTotalVnd: 225000,
        totalPriceVnd: 5075000,
      },
      benefits: { quotas: { homeVisits: 3, videoConsultations: 20 } },
    });
    vi.mocked(publicApi.getPackages).mockResolvedValue({
      items: [
        {
          id: 'pkg-1',
          packageCode: 'DONG_HANH',
          packageName: 'Gói Đồng Hành',
          durationMonths: 3,
          basePrice: 2850000,
          periodicVisitsQuota: 3,
          telehealthQuota: 20,
          includedMembers: 3,
          maxMembers: 6,
          additionalMemberMonthlyPrice: 75000,
          quotaPeriod: 'PER_TERM',
        },
      ],
    });
  });

  it('displays Screen 5A with Top 1 doctor, up to 3 alternatives, and relaxed banner when MATCHED', async () => {
    vi.mocked(matchingApi.matchDoctors).mockResolvedValue({
      outcome: 'MATCHED',
      matchingSessionId: 'sess-track-b-1',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      jevModelVersion: 'jev-1.14.0',
      rankingSource: 'AI',
      relaxedAcademicTitle: true,
      requestedAcademicTitle: 'BS.CKI',
      scores: { jevFitScore: 0.88, vacancyScore: 0.9, compositeScore: 0.886 },
      rationale: 'Phù hợp chuyên môn lão khoa',
      comparisonRows: [
        {
          criterion: 'Nhu cầu sức khỏe',
          familyNeed: 'Khám định kỳ cả nhà',
          doctorMatch: 'Khớp chuyên khoa Y học gia đình',
          isMatched: true,
        },
        {
          criterion: 'Khu vực sống',
          familyNeed: 'Quận 1, TP. Hồ Chí Minh',
          doctorMatch: 'Đúng khu vực (Quận 1, TP.HCM)',
          isMatched: true,
        },
      ],
      package: {
        id: 'pkg-1',
        packageCode: 'DONG_HANH',
        packageName: 'Gói Đồng Hành',
        durationMonths: 3,
        basePrice: 2850000,
        includedMembers: 3,
        maxMembers: 6,
        additionalMemberMonthlyPrice: 75000,
        periodicVisitsQuota: 3,
        telehealthQuota: 20,
      },
      memberCount: 4,
      doctor: {
        id: 'doc-1',
        doctorName: 'BS. Nguyễn Văn An',
        specialty: 'Y học gia đình',
        academicTitle: 'ThS.BS',
        experienceYears: 8,
        clinicalTier: 'STANDARD',
        ratingAvg: 4.9,
        totalReviews: 40,
        remainingSlots: 20,
        maxPanelCapacity: 30,
        avatarUrl: null,
      },
      facility: {
        id: 'fac-1',
        facilityName: 'Phòng khám FamiDoc',
        address: 'Quận 1, TP.HCM',
        hotline: '1900 1234',
      },
      alternatives: [
        {
          rank: 2,
          scores: { jevFitScore: 0.82, vacancyScore: 0.8, compositeScore: 0.814 },
          rationale: 'Sát nhu cầu nhi khoa',
          shortReason: 'Rất hợp chăm trẻ nhỏ nhưng ở khác khu vực bạn chọn.',
          doctor: {
            id: 'doc-2',
            doctorName: 'BS. Lâm Khánh Chi',
            specialty: 'Nhi khoa',
            academicTitle: 'BS.CKI',
            experienceYears: 9,
            clinicalTier: 'STANDARD',
            ratingAvg: 4.8,
            totalReviews: 12,
            remainingSlots: 10,
            maxPanelCapacity: 20,
            avatarUrl: '/images/doc-2.jpg',
          },
          facility: {
            id: 'fac-2',
            facilityName: 'BV Nhi Đồng 1',
            address: 'Quận 10, TP.HCM',
            hotline: '1900 5678',
          },
        },
      ],
    });

    render(<DoctorMatchingWizard />);

    await waitFor(() => {
      expect(screen.getByTestId('matching-member-count')).toHaveTextContent('4 người');
    });

    fireEvent.change(screen.getByLabelText('Tỉnh / Thành phố'), {
      target: { value: 'TP. Hồ Chí Minh' },
    });
    fireEvent.change(screen.getByLabelText('Phường / Xã'), {
      target: { value: 'Quận 1' },
    });
    expect(screen.getByTestId('pricing-tier-estimate')).toHaveTextContent('Mức cơ bản');
    fireEvent.click(screen.getByRole('radio', { name: /CSYT tuyến tỉnh\/huyện/ }));
    fireEvent.click(screen.getByRole('radio', { name: /CKII \/ Tiến sĩ/ }));
    await waitFor(() => {
      // Gói 3 lượt nhà × (100k + 100k) + 20 lượt video × (30k + 40k) = 600k + 1.400k
      expect(screen.getByTestId('pricing-tier-estimate')).toHaveTextContent('2.000.000đ');
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Tìm bác sĩ phù hợp ngay/i })
    );

    await waitFor(() => {
      expect(matchingApi.matchDoctors).toHaveBeenCalledWith(
        expect.objectContaining({
          packageId: 'pkg-1',
          memberCount: 4,
          requestedFacilityTier: 'PROVINCIAL',
          requestedDoctorGroup: 'GROUP_2',
          districtArea: 'Quận 1, TP. Hồ Chí Minh',
        })
      );
      expect(screen.getByTestId('matching-relaxed-banner')).toBeInTheDocument();
      const top1 = screen.getByTestId('matching-top1-card');
      expect(top1).toHaveTextContent('BS. Nguyễn Văn An');
      expect(top1).toHaveTextContent('So sánh độ phù hợp với nhu cầu gia đình');
      expect(top1).toHaveTextContent('Khớp chuyên khoa Y học gia đình');

      // Giá Top-1 lấy từ quote theo đúng phiên ghép nối
      expect(quoteCarePackage).toHaveBeenCalledWith('pkg-1', {
        matchingSessionId: 'sess-track-b-1',
        memberCount: 4,
      });
      const top1Price = screen.getByTestId('matching-top1-price');
      expect(top1Price).toHaveTextContent('5.075.000đ');
      expect(top1Price).toHaveTextContent('Phụ thu hạng');
      expect(top1Price).toHaveTextContent('+2.000.000đ');

      expect(
        screen.getByRole('link', { name: /Chọn bác sĩ này & Tiếp tục đặt gói/i })
      ).toHaveAttribute('href', '/booking?matchSessionId=sess-track-b-1');

      const alt2 = screen.getByTestId('matching-alt-card-2');
      expect(alt2).toHaveTextContent('BS. Lâm Khánh Chi');
      expect(alt2).toHaveTextContent('Rất hợp chăm trẻ nhỏ nhưng ở khác khu vực bạn chọn.');
      expect(screen.getByAltText('BS. Lâm Khánh Chi')).toHaveAttribute('src', '/images/doc-2.jpg');
      expect(
        screen.getByRole('link', { name: 'Chọn bác sĩ này' })
      ).toHaveAttribute(
        'href',
        '/booking?packageId=pkg-1&doctorId=doc-2&facilityId=fac-2&members=4&matchSessionId=sess-track-b-1'
      );

      // Kiểm tra thông tin độ tin cậy ở Top 1
      expect(top1).toHaveTextContent('4.9');
      expect(top1).toHaveTextContent('40 đánh giá');
      expect(top1).toHaveTextContent('Rất phù hợp');
      expect(top1).toHaveTextContent('Phù hợp chuyên môn lão khoa');

      // Kiểm tra thông tin & báo giá ở Top 2-4
      expect(alt2).toHaveTextContent('Quận 10, TP.HCM');
      expect(alt2).toHaveTextContent('4.8');
      expect(alt2).toHaveTextContent('10');
      expect(quoteCarePackage).toHaveBeenCalledWith(
        'pkg-1',
        expect.objectContaining({
          doctorId: 'doc-2',
          memberCount: 4,
        })
      );
      expect(screen.getByTestId('matching-alt-price-2')).toHaveTextContent('5.075.000đ');
    });
  });

  it('displays Screen 5B with Hotline 1900 8821 when platform is full (PLATFORM_FULL)', async () => {
    vi.mocked(matchingApi.matchDoctors).mockResolvedValue({
      outcome: 'PLATFORM_FULL',
      packageId: 'pkg-1',
      memberCount: 4,
      hotline: '1900 8821',
      message: 'Hiện toàn bộ bác sĩ trên hệ thống đều đã kín lịch nhận gia đình.',
    });

    render(<DoctorMatchingWizard />);

    await waitFor(() => {
      expect(screen.getByText('Gói Đồng Hành')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Khám định kỳ cả nhà' }));
    fireEvent.click(
      screen.getByRole('button', { name: /Tìm bác sĩ phù hợp ngay/i })
    );

    await waitFor(() => {
      const banner = screen.getByTestId('matching-platform-full-banner');
      expect(banner).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /Gọi Hotline: 1900 8821/i })
      ).toHaveAttribute('href', 'tel:19008821');
      expect(
        screen.getByRole('link', { name: /Xem danh sách bác sĩ/i })
      ).toHaveAttribute('href', '/doctors');
    });
  });

  it('hiển thị FamilyMatchingQueuePanel trên /doctors/matching khi gia đình có yêu cầu trong hàng chờ', async () => {
    window.localStorage.setItem('famidoc_token', 'test-family-token');
    window.localStorage.setItem('famidoc_role', 'FAMILY_REP');
    vi.mocked(matchingApi.getMyQueueRequests).mockResolvedValue({
      total: 1,
      items: [
        {
          id: 'queue-99',
          familyUnitId: 'fam-1',
          packageId: 'pkg-1',
          memberCount: 3,
          districtArea: 'Quận 1',
          preferredCareCategories: ['Khám định kỳ cả nhà'],
          status: 'ASSIGNED',
          assignedDoctor: {
            id: 'doc-1',
            doctorName: 'BS. Nguyễn Văn An',
            specialty: 'Y học gia đình',
          },
          assignedFacility: {
            id: 'fac-1',
            facilityName: 'Phòng khám FamiDoc',
          },
          slaExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        } as any,
      ],
    });

    render(<DoctorMatchingWizard />);

    await waitFor(() => {
      expect(screen.getByTestId('family-matching-queue-panel')).toBeInTheDocument();
    });
    expect(screen.getByText(/BS\. Nguyễn Văn An/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Xem bác sĩ & Xác nhận hợp đồng/i })
    ).toHaveAttribute('href', '/booking?queueId=queue-99');
  });

  it('không tick sẵn mặc định nhóm tuổi và nhu cầu khi chưa có hồ sơ gia đình', async () => {
    render(<DoctorMatchingWizard />);

    await waitFor(() => {
      expect(screen.getByText('Gói Đồng Hành')).toBeInTheDocument();
    });

    expect(
      screen.getByRole('button', { name: 'Người cao tuổi (≥60 tuổi)' })
    ).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.getByRole('button', { name: 'Khám định kỳ cả nhà' })
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('tự điền nhóm tuổi, nhu cầu và bật useFamilyHealthProfile khi có hồ sơ gia đình', async () => {
    vi.mocked(matchingApi.getFamilyContext).mockResolvedValueOnce({
      hasFamilyProfile: true,
      memberCount: 4,
      ageGroups: ['Người cao tuổi (≥60 tuổi)'],
      suggestedCareCategories: ['Tim mạch · Huyết áp'],
      chronicConditionLabels: ['Tăng huyết áp'],
      districtArea: null,
    });
    vi.mocked(matchingApi.matchDoctors).mockResolvedValueOnce({
      outcome: 'PLATFORM_FULL',
      packageId: 'pkg-1',
      memberCount: 4,
      hotline: '1900 8821',
      message: 'Full',
    });

    render(<DoctorMatchingWizard />);

    await waitFor(() => {
      expect(screen.getByTestId('family-context-banner')).toBeInTheDocument();
    });
    expect(screen.getByTestId('family-context-banner')).toHaveTextContent('Tăng huyết áp');
    expect(
      screen.getByRole('button', { name: 'Người cao tuổi (≥60 tuổi)' })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'Tim mạch · Huyết áp' })
    ).toHaveAttribute('aria-pressed', 'true');

    const familyProfileCheckbox = screen.getByLabelText(/Sử dụng hồ sơ sức khỏe gia đình/i) as HTMLInputElement;
    expect(familyProfileCheckbox.checked).toBe(true);

    const nearbyCheckbox = screen.getByLabelText(/quận\/phường lân cận/i) as HTMLInputElement;
    expect(nearbyCheckbox.checked).toBe(true);
    fireEvent.click(nearbyCheckbox);
    expect(nearbyCheckbox.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Tìm bác sĩ phù hợp ngay/i }));

    await waitFor(() => {
      expect(matchingApi.matchDoctors).toHaveBeenCalledWith(
        expect.objectContaining({
          useFamilyHealthProfile: true,
          includeNearbyAreas: false,
        })
      );
    });
  });

  it('respects matchingPolicy flags from getMatchingOptions (disables nearby default and skips getFamilyContext)', async () => {
    vi.mocked(matchingApi.getMatchingOptions).mockResolvedValueOnce({
      areas: [
        { city: 'TP. Hồ Chí Minh', districts: ['Quận 1', 'Quận 3'] },
      ],
      ageGroups: [{ id: 'adults', label: 'Người lớn (12–59 tuổi)' }],
      careCategories: [
        { id: 'routine_family', label: 'Khám định kỳ cả nhà', specialtyKeywords: [] },
      ],
      academicTitles: [],
      matchingPolicy: {
        defaultIncludeNearbyAreas: false,
        allowFamilyProfilePrefill: false,
      },
    } as any);

    render(<DoctorMatchingWizard />);

    await waitFor(() => {
      expect(screen.getByText('Gói Đồng Hành')).toBeInTheDocument();
    });

    const nearbyCheckbox = screen.getByLabelText(
      /quận\/phường lân cận/i
    ) as HTMLInputElement;
    await waitFor(() => {
      expect(nearbyCheckbox.checked).toBe(false);
    });
    expect(matchingApi.getFamilyContext).not.toHaveBeenCalled();
  });
});
