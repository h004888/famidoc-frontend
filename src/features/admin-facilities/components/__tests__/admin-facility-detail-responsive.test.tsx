import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AdminFacilityDetailView } from '../admin-facility-detail-view';
import { facilitiesApi } from '@/lib/api/facilities.api';
import { contractsApi } from '@/lib/api/contracts.api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));

vi.mock('@/lib/api/admin.api', () => ({
  adminApi: {
    revenueConfig: vi.fn().mockResolvedValue({
      facilityRevenueRate: 85,
      platformCommissionRate: 15,
    }),
    changeUserStatus: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('@/features/pricing-tiers', () => ({
  FacilityTierAdminCard: ({
    facilityTierName,
  }: {
    facilityTierName?: string | null;
    technicalLevel?: string | null;
  }) => (
    <div data-testid="facility-tier-admin-card">
      Hạng đối tác ({facilityTierName ?? 'Chưa phân hạng'})
    </div>
  ),
}));

vi.mock('@/lib/api/facilities.api', () => ({
  facilitiesApi: {
    getAdminFacilityDetail: vi.fn(),
    getFacilityTiers: vi.fn().mockResolvedValue([]),
    setFacilityTier: vi.fn().mockResolvedValue({}),
    fetchLegalDocumentBlobUrl: vi.fn().mockResolvedValue('blob:mock-doc'),
    fetchLegalDocumentBlobUrlFromPath: vi.fn().mockResolvedValue('blob:mock-doc'),
    getAdminLegalDocuments: vi.fn().mockResolvedValue({ operating: [], business: [] }),
    verifyLegal: vi.fn(),
  },
}));

vi.mock('@/lib/api/public.api', () => ({
  publicApi: {
    getBanks: vi.fn().mockResolvedValue([
      {
        id: 43,
        name: 'Ngân hàng TMCP Ngoại thương Việt Nam',
        code: 'VCB',
        bin: '970436',
        shortName: 'Vietcombank',
        logo: 'https://api.vietqr.io/img/VCB.png',
        transferSupported: 1,
        lookupSupported: 1,
      },
    ]),
  },
}));

vi.mock('@/lib/api/contracts.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/contracts.api')>();
  return {
    ...actual,
    contractsApi: {
      ...actual.contractsApi,
      getStaffingContracts: vi.fn(),
      createStaffingContract: vi.fn(),
    },
  };
});

const baseActiveFacility = {
  id: '0fec16c3-f4e8-4dee-bac1-5537d408d39e',
  userId: 'USER-1',
  facilityName: 'Bệnh viện Kiểm Thử',
  representativeName: 'Nguyễn Văn A',
  email: 'fac@test.vn',
  phone: '0901234567',
  address: 'Hà Nội',
  operatingLicense: '01293/BYT-GPHĐ',
  taxCode: '0102030405',
  hasLegalDocument: true,
  hasOperatingLicense: true,
  hasBusinessLicense: true,
  onboardingStatus: 'ACTIVE' as const,
  status: 'ACTIVE' as const,
  createdAt: '2026-11-10T08:00:00.000Z',
  updatedAt: '2026-12-08T10:00:00.000Z',
  legalSubmittedAt: '2026-11-11T09:00:00.000Z',
};

describe('AdminFacilityDetailView Responsive Contracts Table', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(facilitiesApi.getAdminFacilityDetail).mockResolvedValue(baseActiveFacility);
    vi.mocked(contractsApi.getStaffingContracts).mockResolvedValue({
      data: [
        {
          id: 'CTR-1',
          contractNumber: 'STAFF-2026-001',
          facilityId: 'FAC-1',
          facilityName: 'Bệnh viện Kiểm Thử',
          platformSharePercent: 15,
          facilitySharePercent: 85,
          validFrom: '2026-11-01',
          validTo: '2027-11-01',
          status: 'ACTIVE',
          rawStatus: 'ACTIVE',
          adminSigned: true,
          facilitySigned: true,
        },
      ],
      total: 1,
    });
  });

  it('renders without nested <main>, hides UUID in header, and shows mobile contract cards in CONTRACTS tab', async () => {
    const { container } = render(
      <AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />,
    );

    await screen.findAllByText('Bệnh viện Kiểm Thử');
    expect(container.querySelector('main')).toBeNull();
    expect(container.querySelector('nav[aria-label="Vị trí trang"]')).toBeNull();
    expect(screen.queryByText(/CHỜ NỘP HỒ SƠ PHÁP LÝ/i)).not.toBeInTheDocument();
    expect(screen.queryByText('0fec16c3-f4e8-4dee-bac1-5537d408d39e')).not.toBeInTheDocument();

    const contractsTab = screen.getByRole('button', { name: /3\. Thương mại & Hợp đồng B2B/i });
    fireEvent.click(contractsTab);

    expect(screen.queryByTestId('facility-tier-admin-card')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Quản lý HĐ B2B/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('facility-active-signed-contract')).toBeInTheDocument();
    expect(screen.queryByText('STAFF-2026-001')).not.toBeInTheDocument();
    expect(screen.queryByText(/Tỷ lệ: CSYT/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tạo Dự Thảo Hợp Đồng B2B/i })).not.toBeInTheDocument();
  });

  it('displays separate preview buttons for Operating License and Business License on default LEGAL_CONTACT tab', async () => {
    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');

    expect(screen.getByRole('button', { name: /Xem \/ Tải GPHĐ KBCB/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem \/ Tải Giấy phép kinh doanh/i })).toBeInTheDocument();
    expect(screen.getByText(/2\. Giấy phép kinh doanh/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Bản scan Giấy phép kinh doanh \(hoặc Quyết định thành lập nếu là cơ sở công lập\) có Mã số thuế/i,
      ),
    ).toBeInTheDocument();
  });

  it('hides Re-activate button when REJECTED and shows legal activation notice in CONTRACTS tab when facility is not ACTIVE', async () => {
    vi.mocked(facilitiesApi.getAdminFacilityDetail).mockResolvedValue({
      ...baseActiveFacility,
      onboardingStatus: 'REJECTED',
      status: 'PENDING',
      legalRejectionReason: 'Thiếu dấu đỏ GPHĐ',
    });

    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');

    expect(screen.queryByRole('button', { name: /Kích hoạt lại/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /3\. Thương mại & Hợp đồng B2B/i }));
    expect(screen.queryByRole('button', { name: /Tạo Dự Thảo Hợp Đồng B2B/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('facility-active-signed-contract')).toBeInTheDocument();
  });

  it('disables Approve Legal & Activate when legal documents or metadata are incomplete', async () => {
    vi.mocked(facilitiesApi.getAdminFacilityDetail).mockResolvedValue({
      ...baseActiveFacility,
      onboardingStatus: 'LEGAL_SUBMITTED',
      status: 'PENDING',
      hasOperatingLicense: true,
      hasLegalDocument: true,
      hasBusinessLicense: false,
    });

    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');

    expect(screen.getByText(/THIẾU ĐIỀU KIỆN DUYỆT HỒ SƠ/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Duyệt Pháp Lý & Kích Hoạt/i }),
    ).toBeDisabled();
  });

  it('displays SUSPENDED Vietnamese label, suspensionReason, and allows restoring facility', async () => {
    vi.mocked(facilitiesApi.getAdminFacilityDetail).mockResolvedValue({
      ...baseActiveFacility,
      onboardingStatus: 'SUSPENDED',
      status: 'SUSPENDED',
      suspensionReason: 'Rà soát lại giấy phép chuyên khoa ngoại',
      suspendedAt: '2026-12-08T15:10:00.000Z',
    });

    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');

    expect(screen.getByText('Đang tạm ngưng hoạt động')).toBeInTheDocument();
    expect(screen.getByText(/Rà soát lại giấy phép chuyên khoa ngoại/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mở lại hoạt động/i })).toBeInTheDocument();
  });

  it('displays 4-step continuous timeline and hides technical UUID block in TIMELINE tab', async () => {
    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');

    expect(screen.queryByText(/Nộp hồ sơ:/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Cập nhật gần nhất:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /4\. Tiến trình xử lý/i }));

    expect(screen.getByText(/Bước 1:/i)).toBeInTheDocument();
    expect(screen.getByText(/Bước 2:/i)).toBeInTheDocument();
    expect(screen.getByText(/Bước 3:/i)).toBeInTheDocument();
    expect(screen.getByText(/Bước 4:/i)).toBeInTheDocument();
    expect(screen.queryByText(/Thông tin kỹ thuật hệ thống/i)).not.toBeInTheDocument();
    expect(screen.queryByText('0fec16c3-f4e8-4dee-bac1-5537d408d39e')).not.toBeInTheDocument();
  });

  it('displays bankBin, bankCode, and VietQR preview on BANK tab', async () => {
    vi.mocked(facilitiesApi.getAdminFacilityDetail).mockResolvedValue({
      ...baseActiveFacility,
      bankName: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam',
      bankBin: '970436',
      bankCode: 'VCB',
      bankAccount: '0011002233445',
      bankAccountHolder: 'BV KIEM THU',
    });

    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');

    fireEvent.click(screen.getByRole('button', { name: /2\. Tài khoản ngân hàng/i }));

    expect(screen.getAllByText(/VCB · 970436/i).length).toBeGreaterThan(0);
    const qrImg = screen.getByAltText(/Mã VietQR VCB/i);
    expect(qrImg.getAttribute('src')).toBe(
      'https://img.vietqr.io/image/970436-0011002233445-compact2.svg?accountName=BV+KIEM+THU',
    );
  });

  it('shows a single clean empty state on BANK tab when facility has no bank info', async () => {
    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');

    fireEvent.click(screen.getByRole('button', { name: /2\. Tài khoản ngân hàng/i }));

    expect(
      screen.getByText('Cơ sở y tế chưa khai báo tài khoản ngân hàng thụ hưởng.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Chưa cập nhật')).not.toBeInTheDocument();
    expect(screen.queryByText(/IBAN/i)).not.toBeInTheDocument();
  });

  it('shows "Đã duyệt pháp lý — Chờ hợp đồng" when ACTIVE facility has no active B2B contract, and "Đang hoạt động chính thức" when it does', async () => {
    vi.mocked(facilitiesApi.getAdminFacilityDetail).mockResolvedValueOnce({
      ...baseActiveFacility,
      onboardingStatus: 'ACTIVE',
      hasActiveStaffingContract: false,
    });

    const firstRender = render(
      <AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />,
    );
    await screen.findAllByText('Bệnh viện Kiểm Thử');
    expect(screen.getByText('Đã duyệt pháp lý — Chờ hợp đồng')).toBeInTheDocument();
    expect(screen.queryByText('Đang hoạt động chính thức')).not.toBeInTheDocument();
    firstRender.unmount();

    vi.mocked(facilitiesApi.getAdminFacilityDetail).mockResolvedValueOnce({
      ...baseActiveFacility,
      onboardingStatus: 'ACTIVE',
      hasActiveStaffingContract: true,
    });

    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');
    expect(screen.getByText('Đang hoạt động chính thức')).toBeInTheDocument();
  });

  it('shows confirmation prompt without B2B summary in approval dialog, pauses on Documenso failure, and transitions to "Đã duyệt pháp lý — Chờ hợp đồng" on retry success', async () => {
    vi.mocked(facilitiesApi.getAdminFacilityDetail).mockResolvedValueOnce({
      ...baseActiveFacility,
      onboardingStatus: 'LEGAL_SUBMITTED',
      status: 'PENDING',
      hasActiveStaffingContract: false,
    });
    vi.mocked(facilitiesApi.verifyLegal)
      .mockRejectedValueOnce(
        new Error('Không thể khởi tạo/gửi hợp đồng B2B qua Documenso. Quá trình duyệt pháp lý đã được tạm dừng để bạn thử lại sau.'),
      )
      .mockResolvedValueOnce({
        id: baseActiveFacility.id,
        onboardingStatus: 'ACTIVE',
        autoB2bContractSent: true,
      });

    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');

    fireEvent.click(screen.getByRole('button', { name: /Duyệt Pháp Lý & Kích hoạt/i }));

    // Dialog asks admin to confirm facility info without showing B2B summary
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(/Bạn đã kiểm tra kỹ thông tin pháp lý/i);
    expect(screen.queryByText(/Tóm tắt Hợp đồng B2B/i)).not.toBeInTheDocument();

    // First attempt fails (Documenso unavailable) -> paused, error shown, stays LEGAL_SUBMITTED
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận duyệt và gửi hợp đồng/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Tạm dừng duyệt pháp lý do lỗi khởi tạo hợp đồng B2B/i,
    );
    expect(screen.queryByText('Đã duyệt pháp lý — Chờ hợp đồng')).not.toBeInTheDocument();

    // Retry succeeds -> transitions to "Đã duyệt pháp lý — Chờ hợp đồng"
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận duyệt và gửi hợp đồng/i }));
    await waitFor(() => {
      expect(facilitiesApi.verifyLegal).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Đã duyệt pháp lý — Chờ hợp đồng')).toBeInTheDocument();
    expect(screen.queryByText('Đang hoạt động chính thức')).not.toBeInTheDocument();
  });

  it('hides contractNumber and revenue share on pendingContracts cards and displays expanded Vietnamese copy in Timeline Step 3', async () => {
    vi.mocked(contractsApi.getStaffingContracts).mockResolvedValueOnce({
      data: [
        {
          id: 'CTR-PENDING-1',
          contractNumber: 'STF-2026-1CD5CD8D',
          facilityId: 'FAC-1',
          facilityName: 'Bệnh viện Kiểm Thử',
          platformSharePercent: 15,
          facilitySharePercent: 85,
          validFrom: '2026-12-18',
          validTo: '2028-12-18',
          status: 'PENDING_SIGNATURE' as any,
          rawStatus: 'PENDING_FACILITY_SIGNATURE',
          adminSigned: false,
          facilitySigned: false,
        },
      ],
      total: 1,
    });

    render(<AdminFacilityDetailView facilityId="0fec16c3-f4e8-4dee-bac1-5537d408d39e" />);
    await screen.findAllByText('Bệnh viện Kiểm Thử');

    fireEvent.click(screen.getByRole('button', { name: /3\. Thương mại & Hợp đồng B2B/i }));
    const pendingSection = screen.getByTestId('facility-pending-contracts');
    expect(pendingSection).toBeInTheDocument();
    expect(pendingSection).toHaveTextContent('Hợp đồng hợp tác cung ứng nhân lực');
    expect(pendingSection).toHaveTextContent('Chờ CSYT ký (Bước 1)');
    expect(screen.queryByText('STF-2026-1CD5CD8D')).not.toBeInTheDocument();
    expect(screen.queryByText(/Tỷ lệ: CSYT/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /4\. Tiến trình xử lý/i }));
    expect(screen.getByText('Tạo tài khoản Cổng thông tin Cơ sở Y tế')).toBeInTheDocument();
    expect(
      screen.getByText('Xác thực Giấy phép hoạt động trên Cơ sở dữ liệu Quốc gia và mở quyền tiếp nhận bác sĩ.'),
    ).toBeInTheDocument();
  });
});
