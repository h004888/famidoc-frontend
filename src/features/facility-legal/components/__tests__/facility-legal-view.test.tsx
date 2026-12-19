import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { FacilityLegalView } from '../facility-legal-view';
import { AdminFacilitiesView } from '@/features/admin-facilities/components/admin-facilities-view';
import { facilitiesApi } from '@/lib/api/facilities.api';
import { FACILITY_GATE_REFRESH_EVENT } from '@/components/layout/facility-verification-gate';

const mockRouterReplace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockRouterReplace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/admin/facilities',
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
      {
        id: 4,
        name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam',
        code: 'BIDV',
        bin: '970418',
        shortName: 'BIDV',
        logo: 'https://api.vietqr.io/img/BIDV.png',
        transferSupported: 1,
        lookupSupported: 1,
      },
      {
        id: 99,
        name: 'Ngân hàng Hạn chế VietQR',
        code: 'LIM',
        bin: '970499',
        shortName: 'LimitBank',
        logo: '',
        transferSupported: 0,
        lookupSupported: 0,
      },
    ]),
  },
}));

vi.mock('@/lib/api/doctors.api', () => ({
  doctorsApi: {
    getAdminDoctors: vi.fn().mockResolvedValue([]),
    platformApproveCredentials: vi.fn(),
  },
}));

vi.mock('@/lib/api/facilities.api', () => ({
  facilitiesApi: {
    getMyFacilityProfile: vi.fn(),
    updateLegalProfile: vi.fn(),
    getAdminFacilities: vi.fn(),
    getAdminFacilitiesPaged: vi.fn(),
    getFacilityTiers: vi.fn().mockResolvedValue([]),
    createFacilityByAdmin: vi.fn(),
    verifyLegal: vi.fn(),
    fetchLegalDocumentBlobUrl: vi.fn().mockResolvedValue('blob:legal-doc'),
    getMyLegalDocuments: vi.fn().mockResolvedValue({ operating: [], business: [] }),
    fetchLegalDocumentBlobUrlFromPath: vi.fn().mockResolvedValue('blob:legal-doc'),
    deleteMyLegalDocument: vi.fn().mockResolvedValue({ id: 'doc', deleted: true }),
  },
}));

async function confirmFacilityModal() {
  const dialog = await vi.waitFor(() => screen.getByRole('alertdialog'));
  const confirmBtn = screen.getByRole('button', { name: 'Xác nhận gửi hồ sơ' });
  expect(confirmBtn).toBeDisabled();
  const checkbox = dialog.querySelector('input[type="checkbox"]') as HTMLInputElement;
  expect(checkbox).toBeTruthy();
  fireEvent.click(checkbox);
  expect(confirmBtn).toBeEnabled();
  fireEvent.click(confirmBtn);
}

describe('Flow 2.1 - Nộp hồ sơ pháp lý CSYT (Cấp 2) và Admin Portal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(facilitiesApi.getMyLegalDocuments).mockResolvedValue({
      operating: [
        {
          id: 'legacy-operating',
          fileName: 'giay-phep-hoat-dong.pdf',
          mimeType: 'application/pdf',
          size: 0,
          uploadedAt: '2026-01-01T00:00:00.000Z',
          fileUrl:
            '/api/v1/facilities/me/legal-document?type=operating',
        },
      ],
      business: [
        {
          id: 'legacy-business',
          fileName: 'giay-phep-kinh-doanh.pdf',
          mimeType: 'application/pdf',
          size: 0,
          uploadedAt: '2026-01-01T00:00:00.000Z',
          fileUrl: '/api/v1/facilities/me/legal-document?type=business',
        },
      ],
    });
  });

  it('Cho phép CSYT nhập GPHĐ, MST, Ngân hàng và nộp hồ sơ thành công lên Backend API', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue({
      id: 'fac-123',
      facilityName: 'Bệnh viện Đa khoa An Sinh',
      representativeName: 'TS. Nguyễn Văn A',
      email: 'ansinh@famidoc.vn',
      phone: '0903456789',
      address: '10 Trần Huy Liệu, TP.HCM',
      provinceName: 'Thành phố Hồ Chí Minh',
      wardName: 'Phường Phú Nhuận',
      avatarUrl: 'https://media.example/facility.webp',
      onboardingStatus: 'PENDING_LEGAL',
      status: 'PENDING',
      createdAt: '2026-11-13T10:00:00.000Z',
    });
    vi.mocked(facilitiesApi.updateLegalProfile).mockResolvedValue({ statusCode: 200 });

    render(<FacilityLegalView />);

    await screen.findByText(/Hồ Sơ Pháp Lý & Giấy Phép Hoạt Động/i);

    // Điền form với đúng placeholder
    const licenseInput = screen.getByPlaceholderText(/08921\/BYT-GPHĐ/i);
    const issuerInput = screen.getByPlaceholderText(/Cục Quản lý Khám chữa bệnh/i);
    const dateInput = screen.getByPlaceholderText('dd/mm/yyyy') as HTMLInputElement;
    const addressInput = screen.getByPlaceholderText(/Số nhà, tên đường/i);
    const taxInput = screen.getByPlaceholderText(/0102030405/i);
    const bankAccountInput = screen.getByPlaceholderText(/0071000889922/i);
    const bankHolderInput = screen.getByPlaceholderText(/CTCP BENH VIEN QUOC TE FAMICARE/i);

    fireEvent.change(licenseInput, { target: { value: '09988/BYT-GPHĐ' } });
    fireEvent.change(issuerInput, { target: { value: 'Bộ Y tế' } });
    if (dateInput) {
      fireEvent.change(dateInput, { target: { value: '15/05/2024' } });
    }
    fireEvent.change(addressInput, { target: { value: '10 Trần Huy Liệu, Quận Phú Nhuận, TP.HCM' } });
    fireEvent.change(taxInput, { target: { value: '0315999888' } });

    // Chọn ngân hàng từ danh sách VietQR Combobox
    const bankTrigger = screen.getByTestId('bank-selector-trigger');
    fireEvent.click(bankTrigger);
    const bankSearchInput = await screen.findByLabelText(/Tìm kiếm ngân hàng/i);
    fireEvent.change(bankSearchInput, { target: { value: 'Vietcombank' } });
    const vcbOption = await screen.findByRole('option', { name: /Vietcombank/i });
    fireEvent.click(vcbOption.querySelector('button')!);

    fireEvent.change(bankAccountInput, { target: { value: '9988776655' } });
    fireEvent.change(bankHolderInput, { target: { value: 'CONG TY CP Y TE AN SINH' } });

    // Chờ debounce 500ms để render ảnh VietQR preview chuẩn Quick Link SVG
    const qrImg = await screen.findByAltText(/Mã VietQR VCB/i, {}, { timeout: 2000 });
    expect(qrImg.getAttribute('src')).toBe(
      'https://img.vietqr.io/image/970436-9988776655-compact2.svg?accountName=CONG+TY+CP+Y+TE+AN+SINH'
    );

    // Attach both separate files
    const operatingFile = new File(['dummy-gphd'], 'gphd.pdf', { type: 'application/pdf' });
    const businessFile = new File(['dummy-dkkd'], 'dkkd.pdf', { type: 'application/pdf' });
    const operatingInput = screen.getByTestId('operating-license-input') as HTMLInputElement;
    const businessInput = screen.getByTestId('business-license-input') as HTMLInputElement;
    fireEvent.change(operatingInput, { target: { files: [operatingFile] } });
    fireEvent.change(businessInput, { target: { files: [businessFile] } });

    const submitBtn = screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i });
    fireEvent.click(submitBtn);
    await confirmFacilityModal();

    await waitFor(() => {
      expect(facilitiesApi.updateLegalProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          licenseNumber: '09988/BYT-GPHĐ',
          licenseIssuer: 'Bộ Y tế',
          licenseDate: '2024-05-15',
          address: '10 Trần Huy Liệu, Quận Phú Nhuận, TP.HCM',
          taxCode: '0315999888',
          bankName: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam',
          bankBin: '970436',
          bankCode: 'VCB',
          bankAccountNumber: '9988776655',
          bankAccountHolder: 'CONG TY CP Y TE AN SINH',
          operatingLicenseFiles: [operatingFile],
          businessLicenseFiles: [businessFile],
        })
      );
    });
  });

  it('Hiển thị lý do từ chối pháp lý (legalRejectionReason) khi Admin yêu cầu CSYT bổ sung', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue({
      id: 'fac-123',
      facilityName: 'Bệnh viện Đa khoa An Sinh',
      representativeName: 'TS. Nguyễn Văn A',
      email: 'ansinh@famidoc.vn',
      phone: '0903456789',
      address: '10 Trần Huy Liệu, TP.HCM',
      avatarUrl: 'https://media.example/facility.webp',
      onboardingStatus: 'REJECTED',
      status: 'PENDING',
      legalRejectionReason: 'Ảnh chụp GPHĐ bị mờ góc phải, vui lòng upload lại bản rõ nét.',
      createdAt: '2026-11-13T10:00:00.000Z',
    });

    render(<FacilityLegalView />);
    expect(
      (
        await screen.findAllByText(
          /Ảnh chụp GPHĐ bị mờ góc phải, vui lòng upload lại bản rõ nét./i,
        )
      ).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('Khi Admin mở màn hình quản trị, hồ sơ CSYT nộp xuất hiện ở Tab "Chờ duyệt hồ sơ" kèm liên kết vào trang chi tiết & thẩm định', async () => {
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValue({
      data: [
        {
          id: 'FAC-2026-004',
          facilityName: 'Trung tâm Y tế Kỹ thuật cao An Sinh Hub',
          representativeName: 'Vũ Mạnh Cường',
          email: 'ansinh.hub@ansinh.vn',
          phone: '0903456789',
          address: '10 Trần Huy Liệu, Phường 11, Quận Phú Nhuận, TP.HCM',
          avatarUrl: 'https://media.example/facility.webp',
          onboardingStatus: 'LEGAL_SUBMITTED',
          status: 'PENDING',
          operatingLicense: '09988/BYT-GPHĐ',
          taxCode: '0315999888',
          bankName: 'Vietcombank',
          bankAccount: '9988776655',
          bankAccountHolder: 'CONG TY CP Y TE AN SINH',
          hasOperatingLicense: true,
          hasBusinessLicense: true,
          licenseFiles: ['Giay_Phep_Hoat_Dong_KCB_2026.pdf'],
          createdAt: '2026-11-13T10:00:00.000Z',
        },
      ],
      summaryCounts: {
        all: 1,
        legalSubmitted: 1,
        pendingLegal: 0,
        active: 0,
        rejected: 0,
        suspended: 0,
      },
      pagination: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      },
      total: 1,
      fetchedAt: '2026-11-13T10:00:00.000Z',
    });

    render(<AdminFacilitiesView />);

    // Kiểm tra badge/tab "Chờ duyệt hồ sơ" hiển thị cho CSYT
    const submittedBadges = await screen.findAllByText(/Chờ duyệt hồ sơ/i);
    expect(submittedBadges.length).toBeGreaterThan(0);

    // Nút "Thẩm định" dẫn thẳng sang trang hồ sơ chi tiết để duyệt
    const detailLinks = screen.getAllByRole('link', { name: /Thẩm định/i });
    expect(detailLinks.length).toBeGreaterThan(0);
    expect(detailLinks[0]).toHaveAttribute('href', '/admin/facilities/FAC-2026-004');
  });

  it('Hiển thị lỗi validation và không render ảnh VietQR preview khi số tài khoản chỉ gồm số 0', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue({
      id: 'fac-123',
      facilityName: 'Bệnh viện Đa khoa An Sinh',
      representativeName: 'TS. Nguyễn Văn A',
      email: 'ansinh@famidoc.vn',
      phone: '0903456789',
      address: '10 Trần Huy Liệu, TP.HCM',
      avatarUrl: 'https://media.example/facility.webp',
      onboardingStatus: 'PENDING_LEGAL',
      status: 'PENDING',
      createdAt: '2026-11-13T10:00:00.000Z',
    });

    render(<FacilityLegalView />);
    await screen.findByText(/Hồ Sơ Pháp Lý & Giấy Phép Hoạt Động/i);

    fireEvent.click(screen.getByTestId('bank-selector-trigger'));
    const vcbOption = await screen.findByRole('option', { name: /Vietcombank/i });
    fireEvent.click(vcbOption.querySelector('button')!);

    const bankAccountInput = screen.getByPlaceholderText(/0071000889922/i);
    fireEvent.change(bankAccountInput, { target: { value: '000000' } });

    await new Promise((resolve) => setTimeout(resolve, 550));
    expect(screen.queryByAltText(/Mã VietQR/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }));

    expect(
      await screen.findByText(/Số tài khoản ngân hàng chỉ gồm chữ số \(6–19 số\) và không chỉ gồm số 0/i)
    ).toBeInTheDocument();
    expect(facilitiesApi.updateLegalProfile).not.toHaveBeenCalled();
  });

  it('Không cắt cụt STK khi dán chuỗi > 19 ký tự có khoảng trắng, cảnh báo ngân hàng hạn chế VietQR, chuẩn hóa tên chủ TK và validate độ dài DTO', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue({
      id: 'fac-123',
      facilityName: 'Bệnh viện Đa khoa An Sinh',
      representativeName: 'TS. Nguyễn Văn A',
      email: 'ansinh@famidoc.vn',
      phone: '0903456789',
      address: '10 Trần Huy Liệu, TP.HCM',
      avatarUrl: 'https://media.example/facility.webp',
      onboardingStatus: 'PENDING_LEGAL',
      status: 'PENDING',
      createdAt: '2026-11-13T10:00:00.000Z',
    });

    render(<FacilityLegalView />);
    await screen.findByText(/Hồ Sơ Pháp Lý & Giấy Phép Hoạt Động/i);

    const bankAccountInput = screen.getByPlaceholderText(/0071000889922/i) as HTMLInputElement;
    expect(bankAccountInput).not.toHaveAttribute('maxLength');
    fireEvent.change(bankAccountInput, { target: { value: '0011 0022 3344 5566 77' } });
    expect(bankAccountInput.value).toBe('001100223344556677');

    // Chọn ngân hàng hạn chế VietQR
    fireEvent.click(screen.getByTestId('bank-selector-trigger'));
    const limitOption = await screen.findByRole('option', { name: /LimitBank/i });
    fireEvent.click(limitOption.querySelector('button')!);
    expect(
      await screen.findByText(/hiện hạn chế tính năng chuyển khoản nhanh hoặc tra cứu qua VietQR/i)
    ).toBeInTheDocument();

    // Kiểm tra validate độ dài khớp DTO
    fireEvent.change(screen.getByPlaceholderText(/08921\/BYT-GPHĐ/i), {
      target: { value: 'AB' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0102030405/i), {
      target: { value: '1'.repeat(21) },
    });
    fireEvent.change(screen.getByPlaceholderText(/1900 8821/i), {
      target: { value: '0'.repeat(16) },
    });
    fireEvent.change(screen.getByPlaceholderText(/CTCP BENH VIEN QUOC TE FAMICARE/i), {
      target: { value: 'A'.repeat(101) },
    });

    fireEvent.click(screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }));

    expect(await screen.findByText(/Số giấy phép hoạt động phải từ 3 đến 50 ký tự/i)).toBeInTheDocument();
    expect(screen.getByText(/Mã số thuế phải gồm đúng 10 chữ số hoặc 13 chữ số/i)).toBeInTheDocument();
    expect(screen.getByText(/Hotline phải là số di động \(10 số\), số cố định \(11 số, đầu 02\) hoặc tổng đài 1800\/1900 hợp lệ/i)).toBeInTheDocument();
    expect(screen.getByText(/Tên chủ tài khoản tối đa 100 ký tự/i)).toBeInTheDocument();
  });

  it('Chấp nhận ngày cấp là hôm nay theo múi giờ Việt Nam (00:00–06:59 UTC+7) và revoke Blob URL khi xem lại tài liệu', async () => {
    vi.useFakeTimers();
    const revokeSpy = vi.fn();
    const originalRevoke = URL.revokeObjectURL;
    URL.revokeObjectURL = revokeSpy;

    try {
      // 2026-11-17T18:30:00.000Z === 2026-11-18 01:30:00 UTC+7
      vi.setSystemTime(new Date('2026-11-17T18:30:00.000Z'));

      vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue({
        id: 'fac-123',
        facilityName: 'Bệnh viện Đa khoa An Sinh',
        representativeName: 'TS. Nguyễn Văn A',
        email: 'ansinh@famidoc.vn',
        phone: '0903456789',
        address: '10 Trần Huy Liệu, TP.HCM',
        avatarUrl: 'https://media.example/facility.webp',
        onboardingStatus: 'REJECTED',
        legalRejectionReason: 'Cần cập nhật lại ngày cấp',
        status: 'PENDING',
        hasOperatingLicense: true,
        hasBusinessLicense: true,
        operatingLicense: '09988/BYT-GPHĐ',
        licenseIssuer: 'Bộ Y tế',
        licenseDate: '2026-11-18',
        taxCode: '0315999888',
        bankName: 'Vietcombank',
        bankAccount: '9988776655',
        bankAccountHolder: 'CONG TY AN SINH',
        createdAt: '2026-11-13T10:00:00.000Z',
      });
      vi.mocked(facilitiesApi.updateLegalProfile).mockResolvedValueOnce({
        id: 'fac-123',
        facilityName: 'Bệnh viện Đa khoa An Sinh',
        representativeName: 'TS. Nguyễn Văn A',
        email: 'ansinh@famidoc.vn',
        phone: '0903456789',
        address: '10 Trần Huy Liệu, TP.HCM',
        avatarUrl: 'https://media.example/facility.webp',
        onboardingStatus: 'REJECTED',
        legalRejectionReason: 'Cần cập nhật lại ngày cấp',
        status: 'PENDING',
        hasOperatingLicense: true,
        hasBusinessLicense: true,
        createdAt: '2026-11-13T10:00:00.000Z',
      });

      render(<FacilityLegalView />);
      await vi.waitFor(() => {
        expect(screen.getByText(/Hồ Sơ Pháp Lý & Giấy Phép Hoạt Động/i)).toBeInTheDocument();
      });

      // Preview tài liệu -> mở modal xem trước và revokeObjectURL khi đóng modal
      const viewButtons = screen.getAllByRole('button', { name: /^Xem$/i });
      fireEvent.click(viewButtons[0]);
      await vi.waitFor(() => {
        expect(
          screen.getByRole('dialog', { name: /Xem lại Giấy phép hoạt động KBCB/i })
        ).toBeInTheDocument();
      });
      fireEvent.click(screen.getByRole('button', { name: /Đóng xem trước/i }));
      expect(revokeSpy).toHaveBeenCalledWith('blob:legal-doc');

      // Cập nhật hotline rồi submit với ngày cấp là hôm nay theo giờ VN (2026-11-18)
      fireEvent.change(screen.getByDisplayValue('0903456789'), {
        target: { value: '0903456788' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }));
      await confirmFacilityModal();
      await vi.waitFor(() => {
        expect(facilitiesApi.updateLegalProfile).toHaveBeenCalledWith(
          expect.objectContaining({ licenseDate: '2026-11-18' })
        );
      });
    } finally {
      vi.useRealTimers();
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('omits redundant ACTIVE banner and uses "Giấy phép kinh doanh" wording everywhere', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue({
      id: 'fac-123',
      facilityName: 'Bệnh viện Đa khoa An Sinh',
      representativeName: 'TS. Nguyễn Văn A',
      email: 'ansinh@famidoc.vn',
      phone: '0903456789',
      address: '10 Trần Huy Liệu, TP.HCM',
      onboardingStatus: 'ACTIVE',
      status: 'ACTIVE',
      hasOperatingLicense: true,
      hasBusinessLicense: true,
      createdAt: '2026-11-13T10:00:00.000Z',
    });

    const { container } = render(<FacilityLegalView />);
    await screen.findByText(/Hồ Sơ Pháp Lý & Giấy Phép Hoạt Động/i);

    expect(
      screen.queryByText(/Cơ sở y tế đã hoàn tất hậu kiểm pháp lý và được kích hoạt đối tác ACTIVE!/i),
    ).not.toBeInTheDocument();

    expect(screen.getByText(/2\. Giấy phép kinh doanh/i)).toBeInTheDocument();
    expect(screen.getByText(/Bất biến theo hợp đồng/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i })).not.toBeInTheDocument();
    expect(
      screen.getAllByText(
        /Tối đa 5 tệp \(PDF, PNG, JPG\/JPEG\), mỗi tệp ≤ 10MB/i,
      ).length,
    ).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/ĐKKD|Đăng ký doanh nghiệp|đăng ký kinh doanh/i);
  });

  it('dispatches FACILITY_GATE_REFRESH_EVENT and redirects to /facility after successful submit, and locks form when LEGAL_SUBMITTED', async () => {
    mockRouterReplace.mockClear();
    const refreshListener = vi.fn();
    window.addEventListener(FACILITY_GATE_REFRESH_EVENT, refreshListener);

    try {
      vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValueOnce({
        id: 'fac-123',
        facilityName: 'Bệnh viện Đa khoa An Sinh',
        representativeName: 'TS. Nguyễn Văn A',
        email: 'ansinh@famidoc.vn',
        phone: '0903456789',
        address: '10 Trần Huy Liệu, TP.HCM',
        avatarUrl: 'https://media.example/facility.webp',
        onboardingStatus: 'PENDING_LEGAL',
        status: 'PENDING',
        hasOperatingLicense: true,
        hasBusinessLicense: true,
        operatingLicense: '09988/BYT-GPHĐ',
        licenseIssuer: 'Bộ Y tế',
        licenseDate: '2024-01-15',
        taxCode: '0315999888',
        bankName: 'Vietcombank',
        bankAccount: '9988776655',
        bankAccountHolder: 'CONG TY AN SINH',
        createdAt: '2026-11-13T10:00:00.000Z',
      });
      vi.mocked(facilitiesApi.updateLegalProfile).mockResolvedValueOnce({
        id: 'fac-123',
        facilityName: 'Bệnh viện Đa khoa An Sinh',
        representativeName: 'TS. Nguyễn Văn A',
        email: 'ansinh@famidoc.vn',
        phone: '0903456789',
        address: '10 Trần Huy Liệu, TP.HCM',
        avatarUrl: 'https://media.example/facility.webp',
        onboardingStatus: 'LEGAL_SUBMITTED',
        status: 'PENDING',
        hasOperatingLicense: true,
        hasBusinessLicense: true,
        createdAt: '2026-11-13T10:00:00.000Z',
      });

      const firstRender = render(<FacilityLegalView />);
      const submitBtn = await screen.findByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i });
      fireEvent.click(submitBtn);
      await confirmFacilityModal();

      await waitFor(() => {
        expect(facilitiesApi.updateLegalProfile).toHaveBeenCalled();
        expect(refreshListener).toHaveBeenCalled();
        expect(mockRouterReplace).toHaveBeenCalledWith('/facility');
      });
      firstRender.unmount();

      vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValueOnce({
        id: 'fac-123',
        facilityName: 'Bệnh viện Đa khoa An Sinh',
        representativeName: 'TS. Nguyễn Văn A',
        email: 'ansinh@famidoc.vn',
        phone: '0903456789',
        address: '10 Trần Huy Liệu, TP.HCM',
        avatarUrl: 'https://media.example/facility.webp',
        onboardingStatus: 'LEGAL_SUBMITTED',
        status: 'PENDING',
        hasOperatingLicense: true,
        hasBusinessLicense: true,
        operatingLicense: '09988/BYT-GPHĐ',
        createdAt: '2026-11-13T10:00:00.000Z',
      });

      render(<FacilityLegalView />);
      const gphdInput = await screen.findByPlaceholderText(/08921\/BYT-GPHĐ/i);
      expect(gphdInput).toBeDisabled();
      expect(
        screen.queryByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }),
      ).not.toBeInTheDocument();
    } finally {
      window.removeEventListener(FACILITY_GATE_REFRESH_EVENT, refreshListener);
    }
  });

  it('enforces strict FE validation for taxCode, hotline, licenseNumber, licenseIssuer, and dd/mm/yyyy licenseDate, locks Admin-provisioned fields, and normalizes hotline on submit', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValueOnce({
      id: 'fac-123',
      facilityName: 'Bệnh viện Đa khoa An Sinh',
      representativeName: 'TS. Nguyễn Văn A',
      email: 'ansinh@famidoc.vn',
      phone: '0903456789',
      address: '10 Trần Huy Liệu, TP.HCM',
      avatarUrl: 'https://media.example/facility.webp',
      onboardingStatus: 'PENDING_LEGAL',
      status: 'PENDING',
      hasOperatingLicense: true,
      hasBusinessLicense: true,
      operatingLicense: '09988/BYT-GPHĐ',
      licenseIssuer: 'Bộ Y tế',
      licenseDate: '2024-01-15',
      taxCode: '0315999888',
      bankName: 'Vietcombank',
      bankBin: '970436',
      bankCode: 'VCB',
      bankAccount: '9988776655',
      bankAccountHolder: 'CONG TY AN SINH',
      createdAt: '2026-11-13T10:00:00.000Z',
    });
    vi.mocked(facilitiesApi.updateLegalProfile).mockResolvedValueOnce({
      id: 'fac-123',
      avatarUrl: 'https://media.example/facility.webp',
      onboardingStatus: 'LEGAL_SUBMITTED',
      status: 'PENDING',
    } as any);

    render(<FacilityLegalView />);
    const gphdInput = await screen.findByPlaceholderText(/08921\/BYT-GPHĐ/i);
    const facilityNameInput = screen.getByDisplayValue('Bệnh viện Đa khoa An Sinh');
    const addressInput = screen.getByDisplayValue('10 Trần Huy Liệu, TP.HCM');
    const issuerInput = screen.getByPlaceholderText(/Bộ Y tế - Cục Quản lý Khám chữa bệnh/i);
    const dateInput = screen.getByPlaceholderText('dd/mm/yyyy');
    const taxInput = screen.getByPlaceholderText(/0102030405/i);
    const hotlineInput = screen.getByDisplayValue('0903456789');

    // CSYT được phép chỉnh sửa thông tin do Admin khởi tạo
    expect(facilityNameInput).not.toBeDisabled();
    expect(addressInput).not.toBeDisabled();
    // Server ISO date is formatted as dd/mm/yyyy
    expect(dateInput).toHaveValue('15/01/2024');

    // Fill invalid values across editable fields
    fireEvent.change(gphdInput, { target: { value: 'BYT-GPHD' } });
    fireEvent.change(issuerInput, { target: { value: 'A' } });
    fireEvent.change(dateInput, { target: { value: '31/02/2024' } });
    fireEvent.change(taxInput, { target: { value: '03159998881' } });
    fireEvent.change(hotlineInput, { target: { value: 'abc-hotline' } });
    expect(hotlineInput).toHaveValue('-');
    fireEvent.change(hotlineInput, { target: { value: '0123' } });

    fireEvent.click(screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }));

    expect(
      await screen.findByText(/Số giấy phép hoạt động phải chứa ít nhất 1 chữ số/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Cơ quan cấp giấy phép tối thiểu 5 ký tự/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Ngày cấp giấy phép không hợp lệ \(dd\/mm\/yyyy\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Mã số thuế phải gồm đúng 10 chữ số hoặc 13 chữ số/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Hotline phải là số di động \(10 số\), số cố định \(11 số, đầu 02\) hoặc tổng đài 1800\/1900 hợp lệ/i),
    ).toBeInTheDocument();
    expect(facilitiesApi.updateLegalProfile).not.toHaveBeenCalled();

    // Fix fields and verify inline errors clear on change & hotline/date normalize on submit
    fireEvent.change(gphdInput, { target: { value: 'GPHĐ-000831/SYT-GPHĐ' } });
    expect(
      screen.queryByText(/Số giấy phép hoạt động phải chứa ít nhất 1 chữ số/i),
    ).not.toBeInTheDocument();

    fireEvent.change(issuerInput, { target: { value: 'Sở Y tế TP.HCM' } });
    // Pick a valid date from the calendar popup
    fireEvent.click(screen.getByRole('button', { name: /Chọn ngày cấp trên lịch/i }));
    fireEvent.change(screen.getByLabelText('Chọn tháng'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Chọn năm'), { target: { value: '2024' } });
    fireEvent.click(screen.getByRole('button', { name: '15' }));
    expect(dateInput).toHaveValue('15/05/2024');
    fireEvent.change(taxInput, { target: { value: '0303819283-001' } });
    fireEvent.change(hotlineInput, { target: { value: '028 3927-1119' } });

    fireEvent.click(screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }));
    await confirmFacilityModal();
    await vi.waitFor(() => {
      expect(facilitiesApi.updateLegalProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          facilityName: 'Bệnh viện Đa khoa An Sinh',
          address: '10 Trần Huy Liệu, TP.HCM',
          licenseDate: '2024-05-15',
          taxCode: '0303819283-001',
          hotline: '02839271119',
        }),
      );
    });
  });

  const rejectedProfile = {
    id: 'fac-123',
    facilityName: 'Bệnh viện Đa khoa An Sinh',
    representativeName: 'Nguyễn Văn An',
    email: 'ansinh@famidoc.vn',
    phone: '0903456789',
    address: '10 Trần Huy Liệu, TP.HCM',
    avatarUrl: 'https://media.example/facility.webp',
    onboardingStatus: 'REJECTED' as const,
    status: 'PENDING' as const,
    legalRejectionReason: 'Sai MST',
    operatingLicense: '09988/BYT-GPHĐ',
    licenseIssuer: 'Bộ Y tế',
    licenseDate: '2024-01-15',
    taxCode: '0315999888',
    bankName: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam',
    bankBin: '970436',
    bankCode: 'VCB',
    bankAccount: '9988776655',
    bankAccountHolder: 'CONG TY AN SINH',
    createdAt: '2026-11-13T10:00:00.000Z',
  };

  it('hỏi xác nhận trước khi xoá tệp scan đã nộp và chỉ xoá khi bấm "Xoá tệp"', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue(rejectedProfile);
    render(<FacilityLegalView />);
    await screen.findByText('giay-phep-hoat-dong.pdf');

    fireEvent.click(screen.getByTitle('Xoá tệp GPHĐ'));
    expect(await screen.findByText('Xoá tệp scan đã nộp?')).toBeInTheDocument();
    expect(facilitiesApi.deleteMyLegalDocument).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Giữ lại' }));
    await waitFor(() =>
      expect(screen.queryByText('Xoá tệp scan đã nộp?')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('giay-phep-hoat-dong.pdf')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Xoá tệp GPHĐ'));
    fireEvent.click(await screen.findByRole('button', { name: 'Xoá tệp' }));
    await waitFor(() =>
      expect(facilitiesApi.deleteMyLegalDocument).toHaveBeenCalledWith('legacy-operating'),
    );
    await waitFor(() =>
      expect(screen.queryByText('giay-phep-hoat-dong.pdf')).not.toBeInTheDocument(),
    );
  });

  it('gắn lỗi 409 trùng MST từ server vào đúng ô và focus ô lỗi', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue(rejectedProfile);
    vi.mocked(facilitiesApi.updateLegalProfile).mockRejectedValueOnce({
      status: 409,
      details: {
        error: {
          errorCode: 'FACILITY_TAX_CODE_ALREADY_EXISTS',
          detail: 'Mã số thuế doanh nghiệp đã được đăng ký bởi cơ sở y tế khác',
          invalidParams: [
            {
              field: 'taxCode',
              message: 'Mã số thuế doanh nghiệp đã được đăng ký bởi cơ sở y tế khác',
            },
          ],
        },
      },
    });
    render(<FacilityLegalView />);
    const taxInput = await screen.findByDisplayValue('0315999888');
    fireEvent.change(taxInput, { target: { value: '0315999889' } });

    fireEvent.click(screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }));
    await confirmFacilityModal();

    expect(
      await screen.findByText('Mã số thuế doanh nghiệp đã được đăng ký bởi cơ sở y tế khác', {
        selector: 'p',
      }),
    ).toBeInTheDocument();
    expect(taxInput).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(document.activeElement).toBe(taxInput));
  });

  it('chặn dữ liệu rác và focus vào ô lỗi đầu tiên khi bấm gửi', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue(rejectedProfile);
    render(<FacilityLegalView />);
    const nameInput = await screen.findByDisplayValue('Bệnh viện Đa khoa An Sinh');

    fireEvent.change(nameInput, { target: { value: '@@@@@' } });
    fireEvent.change(screen.getByDisplayValue('0315999888'), { target: { value: '0000000000' } });
    fireEvent.change(screen.getByDisplayValue('10 Trần Huy Liệu, TP.HCM'), {
      target: { value: '12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }));

    expect(
      await screen.findByText('Tên cơ sở y tế chứa ký tự không được phép'),
    ).toBeInTheDocument();
    expect(screen.getByText(/không được gồm 10 chữ số giống nhau/i)).toBeInTheDocument();
    expect(screen.getByText(/Địa chỉ trụ sở phải có tên đường\/khu vực/i)).toBeInTheDocument();
    expect(facilitiesApi.updateLegalProfile).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(nameInput));
  });

  it('hiện lỗi ngay khi rời khỏi ô (blur) và tự ẩn khi sửa đúng', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue(rejectedProfile);
    render(<FacilityLegalView />);
    const taxInput = await screen.findByDisplayValue('0315999888');

    // Chưa blur thì chưa báo lỗi
    fireEvent.change(taxInput, { target: { value: '0000000000' } });
    expect(screen.queryByText(/không được gồm 10 chữ số giống nhau/i)).not.toBeInTheDocument();

    fireEvent.blur(taxInput);
    expect(await screen.findByText(/không được gồm 10 chữ số giống nhau/i)).toBeInTheDocument();
    expect(taxInput).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(taxInput, { target: { value: '0315999888' } });
    fireEvent.blur(taxInput);
    expect(screen.queryByText(/không được gồm 10 chữ số giống nhau/i)).not.toBeInTheDocument();

    // Ô trống bắt buộc
    const hotlineInput = screen.getByDisplayValue('0903456789');
    fireEvent.change(hotlineInput, { target: { value: '' } });
    fireEvent.blur(hotlineInput);
    expect(
      await screen.findByText('Vui lòng nhập số đường dây nóng cấp cứu / tiếp nhận y tế'),
    ).toBeInTheDocument();

    // Các ô khác không bị báo lỗi lan theo
    expect(screen.queryByText(/Tên cơ sở y tế/i, { selector: 'p' })).not.toBeInTheDocument();
    expect(facilitiesApi.updateLegalProfile).not.toHaveBeenCalled();
  });

  it('không báo lỗi ngày cấp khi rời ô ngày để bấm nút mở lịch', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue(rejectedProfile);
    render(<FacilityLegalView />);
    const dateInput = await screen.findByPlaceholderText('dd/mm/yyyy');
    const calendarButton = screen.getByRole('button', { name: /Chọn ngày cấp trên lịch/i });

    fireEvent.change(dateInput, { target: { value: '' } });
    fireEvent.blur(dateInput, { relatedTarget: calendarButton });
    expect(screen.queryByText(/Vui lòng nhập Ngày cấp/i)).not.toBeInTheDocument();

    fireEvent.blur(dateInput);
    expect(await screen.findByText(/Vui lòng nhập Ngày cấp/i)).toBeInTheDocument();
  });

  it('mở modal xác nhận với tóm tắt hồ sơ và giữ nguyên dữ liệu khi hủy', async () => {
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue(rejectedProfile);
    render(<FacilityLegalView />);
    const nameInput = await screen.findByDisplayValue('Bệnh viện Đa khoa An Sinh');
    fireEvent.change(nameInput, { target: { value: 'Phòng khám Đa khoa Bình An' } });

    fireEvent.click(screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Phòng khám Đa khoa Bình An');
    expect(dialog).toHaveTextContent('0315999888');
    expect(screen.getByRole('button', { name: 'Xác nhận gửi hồ sơ' })).toBeDisabled();
    expect(facilitiesApi.updateLegalProfile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(facilitiesApi.updateLegalProfile).not.toHaveBeenCalled();
    expect(nameInput).toHaveValue('Phòng khám Đa khoa Bình An');
  });
});


describe('FacilityLegalView: ảnh đại diện bắt buộc', () => {
  it('thiếu ảnh thì chặn nộp và báo lỗi tại ô ảnh', async () => {
    vi.clearAllMocks();
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue({
      id: 'fac-1',
      facilityName: 'Bệnh viện An Sinh',
      representativeName: 'Nguyễn Văn Tuấn',
      onboardingStatus: 'PENDING_LEGAL',
      avatarUrl: null,
    } as any);
    vi.mocked(facilitiesApi.getMyLegalDocuments).mockResolvedValue({
      operating: [],
      business: [],
    } as any);
    const { container } = render(<FacilityLegalView />);
    await screen.findByDisplayValue('Bệnh viện An Sinh');

    fireEvent.submit(container.querySelector('form')!);

    expect(
      await screen.findByText(/Vui lòng tải lên ảnh đại diện/, { selector: '#avatar-input-error' }),
    ).toBeInTheDocument();
    expect(facilitiesApi.updateLegalProfile).not.toHaveBeenCalled();
  });
});

describe('FacilityLegalView: chặn nộp lại khi chưa thay đổi sau từ chối', () => {
  const rejectedWithSnapshot = {
    id: 'fac-123',
    facilityName: 'Bệnh viện Đa khoa An Sinh',
    representativeName: 'TS. Nguyễn Văn A',
    email: 'ansinh@famidoc.vn',
    phone: '0903456789',
    address: '10 Trần Huy Liệu, TP.HCM',
    avatarUrl: 'https://media.example/facility.webp',
    onboardingStatus: 'REJECTED' as const,
    legalRejectionReason: 'Ảnh GPHĐ chưa rõ nét',
    status: 'PENDING' as const,
    hasOperatingLicense: true,
    hasBusinessLicense: true,
    operatingLicense: '09988/BYT-GPHĐ',
    licenseIssuer: 'Bộ Y tế',
    licenseDate: '2024-01-15',
    taxCode: '0315999888',
    bankName: 'Vietcombank',
    bankBin: '970436',
    bankCode: 'VCB',
    bankAccount: '9988776655',
    bankAccountHolder: 'CONG TY AN SINH',
    createdAt: '2026-11-13T10:00:00.000Z',
    legalRejectedSnapshot: {
      facilityName: 'Bệnh viện Đa khoa An Sinh',
      representativeName: 'TS. Nguyễn Văn A',
      licenseNumber: '09988/BYT-GPHĐ',
      licenseIssuer: 'Bộ Y tế',
      licenseDate: '2024-01-15',
      taxCode: '0315999888',
      hotline: '0903456789',
      address: '10 Trần Huy Liệu, TP.HCM',
      provinceName: null,
      wardName: null,
      bankName: 'Vietcombank',
      bankBin: '970436',
      bankCode: 'VCB',
      bankAccountNumber: '9988776655',
      bankAccountHolder: 'CONG TY AN SINH',
      avatarKey: 'avatars/fac-123.webp',
      operatingDocs: [{ id: 'legacy-operating', fileKey: 'k1' }],
      businessDocs: [{ id: 'legacy-business', fileKey: 'k2' }],
    },
  };

  it('chặn mở modal xác nhận và hiện banner lỗi khi chưa sửa gì', async () => {
    vi.clearAllMocks();
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue(rejectedWithSnapshot as any);
    vi.mocked(facilitiesApi.getMyLegalDocuments).mockResolvedValue({
      operating: [
        {
          id: 'legacy-operating',
          fileName: 'giay-phep-hoat-dong.pdf',
          mimeType: 'application/pdf',
          size: 1024,
          uploadedAt: '2026-11-13T10:00:00.000Z',
          fileUrl: '/api/v1/facilities/me/legal-document?type=operating',
        },
      ],
      business: [
        {
          id: 'legacy-business',
          fileName: 'giay-phep-kinh-doanh.pdf',
          mimeType: 'application/pdf',
          size: 1024,
          uploadedAt: '2026-11-13T10:00:00.000Z',
          fileUrl: '/api/v1/facilities/me/legal-document?type=business',
        },
      ],
    });

    render(<FacilityLegalView />);
    const submitBtn = await screen.findByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i });
    fireEvent.click(submitBtn);

    expect(await screen.findByTestId('no-change-error-banner')).toHaveTextContent(
      /chưa có thay đổi nào so với lần bị từ chối trước/i,
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(facilitiesApi.updateLegalProfile).not.toHaveBeenCalled();

    // Sửa 1 trường -> xóa banner lỗi và mở modal xác nhận bình thường
    fireEvent.change(screen.getByDisplayValue('0903456789'), {
      target: { value: '0903456780' },
    });
    expect(screen.queryByTestId('no-change-error-banner')).not.toBeInTheDocument();

    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });

  it('cho phép nộp lại khi danh sách tệp thay đổi so với snapshot (dù các ô chữ giữ nguyên)', async () => {
    vi.clearAllMocks();
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue({
      ...rejectedWithSnapshot,
      legalRejectedSnapshot: {
        ...rejectedWithSnapshot.legalRejectedSnapshot,
        operatingDocs: [
          { id: 'op-1', fileKey: 'k1' },
          { id: 'op-2', fileKey: 'k2' },
        ],
      },
    } as any);
    vi.mocked(facilitiesApi.getMyLegalDocuments).mockResolvedValue({
      operating: [
        {
          id: 'op-1',
          fileName: 'gphd-moi.pdf',
          mimeType: 'application/pdf',
          size: 1024,
          uploadedAt: '2026-11-13T10:00:00.000Z',
          fileUrl: '/api/v1/facilities/me/legal-documents/op-1/file',
        },
      ],
      business: [
        {
          id: 'legacy-business',
          fileName: 'giay-phep-kinh-doanh.pdf',
          mimeType: 'application/pdf',
          size: 1024,
          uploadedAt: '2026-11-13T10:00:00.000Z',
          fileUrl: '/api/v1/facilities/me/legal-document?type=business',
        },
      ],
    });

    render(<FacilityLegalView />);
    const submitBtn = await screen.findByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i });
    fireEvent.click(submitBtn);

    expect(screen.queryByTestId('no-change-error-banner')).not.toBeInTheDocument();
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });

  it('hiển thị banner lỗi khi Backend trả về lỗi chưa có thay đổi nào', async () => {
    vi.clearAllMocks();
    vi.mocked(facilitiesApi.getMyFacilityProfile).mockResolvedValue(rejectedWithSnapshot as any);
    vi.mocked(facilitiesApi.getMyLegalDocuments).mockResolvedValue({
      operating: [
        {
          id: 'legacy-operating',
          fileName: 'giay-phep-hoat-dong.pdf',
          mimeType: 'application/pdf',
          size: 1024,
          uploadedAt: '2026-11-13T10:00:00.000Z',
          fileUrl: '/api/v1/facilities/me/legal-document?type=operating',
        },
      ],
      business: [
        {
          id: 'legacy-business',
          fileName: 'giay-phep-kinh-doanh.pdf',
          mimeType: 'application/pdf',
          size: 1024,
          uploadedAt: '2026-11-13T10:00:00.000Z',
          fileUrl: '/api/v1/facilities/me/legal-document?type=business',
        },
      ],
    });
    vi.mocked(facilitiesApi.updateLegalProfile).mockRejectedValueOnce(
      new Error(
        'Hồ sơ pháp lý chưa có thay đổi nào so với lần bị từ chối trước. Vui lòng cập nhật ít nhất một thông tin, tệp đính kèm hoặc ảnh đại diện trước khi nộp lại.',
      ),
    );

    render(<FacilityLegalView />);
    fireEvent.change(await screen.findByDisplayValue('0903456789'), {
      target: { value: '0903456780' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi Hồ Sơ Pháp Lý Thẩm Định/i }));
    await confirmFacilityModal();

    expect(await screen.findByTestId('no-change-error-banner')).toHaveTextContent(
      /Hồ sơ pháp lý chưa có thay đổi nào so với lần bị từ chối trước/i,
    );
  });
});
