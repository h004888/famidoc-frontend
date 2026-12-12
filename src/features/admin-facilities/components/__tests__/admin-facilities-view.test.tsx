import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { AdminFacilitiesView } from '../admin-facilities-view';
import { FacilityActionModals } from '../facility-action-modals';
import {
  facilitiesApi,
  type AdminFacilityItem,
  type AdminFacilitiesPagedResponse,
} from '@/lib/api/facilities.api';
import { matchingApi } from '@/lib/api/matching.api';

const mockReplace = vi.fn();
let mockSearchParamsString = '';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/admin/facilities',
  useSearchParams: () => new URLSearchParams(mockSearchParamsString),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/api/facilities.api', () => ({
  facilitiesApi: {
    getAdminFacilitiesPaged: vi.fn(),
    getFacilityTiers: vi.fn(),
    createFacilityByAdmin: vi.fn(),
    resendFacilityCredentials: vi.fn(),
    verifyLegal: vi.fn(),
    deleteFacility: vi.fn(),
  },
}));

vi.mock('@/lib/api/matching.api', () => ({
  matchingApi: {
    getMatchingOptions: vi.fn(),
  },
}));

const MOCK_TIER_CATALOG = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    code: 'GRADE_2',
    nameVi: 'Bệnh viện Hạng II',
    hospitalGrade: 'GRADE_2' as const,
    technicalLevel: 'BASIC' as const,
    facilityCategory: 'HOSPITAL' as const,
    ownershipType: 'ANY' as const,
    pricingTier: 'PROVINCIAL' as const,
    sortOrder: 3,
  },
  {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    code: 'CLINIC_STANDARD',
    nameVi: 'Phòng khám đa khoa / chuyên khoa tiêu chuẩn',
    hospitalGrade: 'UNRANKED' as const,
    technicalLevel: 'INITIAL' as const,
    facilityCategory: 'POLYCLINIC' as const,
    ownershipType: 'ANY' as const,
    pricingTier: 'STANDARD_CLINIC' as const,
    sortOrder: 7,
  },
];

function makeFacility(
  overrides: Partial<AdminFacilityItem> = {},
): AdminFacilityItem {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    facilityName: 'Bệnh viện ĐK An Sinh',
    representativeName: 'BS. Nguyễn Văn Tuấn',
    email: 'contact@ansinh.vn',
    phone: '0987654321',
    address: '123 Giải Phóng, Hà Nội',
    onboardingStatus: 'LEGAL_SUBMITTED',
    status: 'PENDING',
    createdAt: '2026-12-01T07:00:00.000Z',
    legalSubmittedAt: '2026-12-05T03:00:00.000Z',
    legalRejectionReason: null,
    ...overrides,
  };
}

function makePagedResponse(
  data: AdminFacilityItem[],
  overrides: Partial<AdminFacilitiesPagedResponse> = {},
): AdminFacilitiesPagedResponse {
  return {
    data,
    total: data.length,
    pagination: {
      page: 1,
      limit: 10,
      total: data.length,
      totalPages: Math.max(1, Math.ceil(data.length / 10)),
    },
    summaryCounts: {
      all: data.length,
      legalSubmitted: data.filter((f) => f.onboardingStatus === 'LEGAL_SUBMITTED').length,
      pendingLegal: data.filter((f) => f.onboardingStatus === 'PENDING_LEGAL').length,
      active: data.filter((f) => f.onboardingStatus === 'ACTIVE').length,
      rejected: data.filter((f) => f.onboardingStatus === 'REJECTED').length,
      suspended: data.filter((f) => f.onboardingStatus === 'SUSPENDED').length,
    },
    fetchedAt: '2026-12-08T03:45:00.000Z',
    ...overrides,
  };
}

describe('AdminFacilitiesView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParamsString = '';
    vi.stubGlobal('crypto', {
      randomUUID: () => 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mặc định lọc ALL + NEWEST, không còn nút Xem nhanh, dropdown Sắp xếp hay Breadcrumb lặp', async () => {
    const overdueDate = new Date(Date.now() - 80 * 3600 * 1000).toISOString();
    const fac = makeFacility({ legalSubmittedAt: overdueDate });
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValue(
      makePagedResponse([fac], {
        summaryCounts: {
          all: 10,
          legalSubmitted: 2,
          pendingLegal: 3,
          active: 3,
          rejected: 1,
          suspended: 1,
        },
      }),
    );

    render(<AdminFacilitiesView />);

    await waitFor(() => {
      expect(facilitiesApi.getAdminFacilitiesPaged).toHaveBeenCalledWith({
        onboardingStatus: 'ALL',
        sort: 'NEWEST',
        page: 1,
        limit: 10,
      });
    });

    expect(
      screen.getByRole('heading', { level: 1 }),
    ).toHaveTextContent('Quản trị & Thẩm định Cơ sở Y tế');
    expect(screen.queryByRole('navigation', { name: 'Đường dẫn trang' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Sắp xếp/i })).not.toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Lọc theo trạng thái cơ sở y tế' }),
    ).toHaveTextContent('Tất cả (10)');
    expect(screen.queryByRole('button', { name: /Xem nhanh/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Đang lọc:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cập nhật lúc \d{2}:\d{2}/)).not.toBeInTheDocument();

    // Cảnh báo chờ duyệt >= 72h (!)
    expect(screen.getAllByText(/\(!\)/).length).toBeGreaterThan(0);

    // Nút hành động "Thẩm định" cho LEGAL_SUBMITTED
    const links = screen.getAllByRole('link', { name: /Thẩm định/i });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute('href', `/admin/facilities/${fac.id}`);
  });

  it('tách riêng SUSPENDED và REJECTED, hiện lý do từ chối và nút Xem hồ sơ', async () => {
    mockSearchParamsString = 'onboardingStatus=ALL&sort=NEWEST';
    const rejected = makeFacility({
      id: '22222222-2222-4222-8222-222222222222',
      facilityName: 'Phòng khám Gia đình Việt',
      onboardingStatus: 'REJECTED',
      legalRejectionReason: 'Thiếu bản scan GPKD dấu đỏ',
    });
    const suspended = makeFacility({
      id: '33333333-3333-4333-8333-333333333333',
      facilityName: 'Phòng khám ĐK Hòa Bình',
      onboardingStatus: 'SUSPENDED',
    });
    const active = makeFacility({
      id: '44444444-4444-4444-8444-444444444444',
      facilityName: 'Bệnh viện QT FamiDoc',
      onboardingStatus: 'ACTIVE',
    });

    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValue(
      makePagedResponse([rejected, suspended, active]),
    );

    render(<AdminFacilitiesView />);

    await screen.findAllByText('Phòng khám Gia đình Việt');

    expect(
      screen.getAllByText(/Thiếu bản scan GPKD dấu đỏ/).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('Từ chối / Cần bổ sung').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Tạm khóa / Đình chỉ').length).toBeGreaterThan(0);
    // Nhãn tiếng Việt thuần cho ACTIVE (không chứa chữ "ACTIVE")
    expect(screen.queryByText(/\(ACTIVE\)/)).not.toBeInTheDocument();

    const viewLinks = screen.getAllByRole('link', { name: 'Xem hồ sơ' });
    expect(viewLinks.length).toBeGreaterThanOrEqual(3);
  });

  it('hiển thị nhãn tình trạng hợp đồng B2B cho cơ sở ACTIVE (GAP-06)', async () => {
    const activeWithContract = makeFacility({
      id: '22222222-2222-4222-8222-222222222222',
      facilityName: 'Phòng khám Có HĐ B2B',
      onboardingStatus: 'ACTIVE',
      status: 'ACTIVE',
      hasActiveStaffingContract: true,
    });
    const activeNoContract = makeFacility({
      id: '33333333-3333-4333-8333-333333333333',
      facilityName: 'Phòng khám Chưa Có HĐ B2B',
      onboardingStatus: 'ACTIVE',
      status: 'ACTIVE',
      hasActiveStaffingContract: false,
      hasHistoricalStaffingContract: false,
    });

    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValue(
      makePagedResponse([activeWithContract, activeNoContract]),
    );

    render(<AdminFacilitiesView />);
    await screen.findAllByText('Phòng khám Có HĐ B2B');

    expect(screen.getAllByText('Đang có HĐ B2B hiệu lực').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Chưa có HĐ B2B').length).toBeGreaterThanOrEqual(1);
  });

  it('hiển thị 3 trạng thái rỗng: Inbox Zero, 0 kết quả lọc và chưa có cơ sở nào', async () => {
    // 1. Inbox Zero (khi đang lọc LEGAL_SUBMITTED, all > 0)
    mockSearchParamsString = 'onboardingStatus=LEGAL_SUBMITTED&sort=WAIT_LONGEST';
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValueOnce(
      makePagedResponse([], {
        summaryCounts: {
          all: 5,
          legalSubmitted: 0,
          pendingLegal: 2,
          active: 3,
          rejected: 0,
          suspended: 0,
        },
      }),
    );

    const { unmount } = render(<AdminFacilitiesView />);
    expect(
      await screen.findByText('Đã xử lý hết hồ sơ chờ thẩm định'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Xem tất cả cơ sở' }),
    ).toBeInTheDocument();
    unmount();

    // 2. 0 kết quả lọc khi có search
    mockSearchParamsString = 'onboardingStatus=ALL&search=ankhang';
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValueOnce(
      makePagedResponse([], {
        summaryCounts: {
          all: 5,
          legalSubmitted: 1,
          pendingLegal: 1,
          active: 3,
          rejected: 0,
          suspended: 0,
        },
      }),
    );

    const view2 = render(<AdminFacilitiesView />);
    expect(
      await screen.findByText(
        'Không tìm thấy Cơ sở Y tế phù hợp với "ankhang"',
      ),
    ).toBeInTheDocument();
    view2.unmount();

    // 3. Hệ thống chưa có cơ sở nào
    mockSearchParamsString = '';
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValueOnce(
      makePagedResponse([], {
        summaryCounts: {
          all: 0,
          legalSubmitted: 0,
          pendingLegal: 0,
          active: 0,
          rejected: 0,
          suspended: 0,
        },
      }),
    );

    render(<AdminFacilitiesView />);
    expect(
      await screen.findByText('Chưa có Cơ sở Y tế nào trên hệ thống'),
    ).toBeInTheDocument();
  });

  it('tạo CSYT: validate client-side, lỗi 409 gắn inline giữ nguyên dữ liệu, dirty confirm và gửi lại email khi FAILED', async () => {
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValue(
      makePagedResponse([]),
    );
    vi.mocked(facilitiesApi.getFacilityTiers).mockResolvedValue(
      MOCK_TIER_CATALOG,
    );
    vi.mocked(matchingApi.getMatchingOptions).mockResolvedValue({
      areas: [
        {
          city: 'Thành phố Hà Nội',
          districts: ['Phường Bạch Mai'],
        },
      ],
      ageGroups: [],
      careCategories: [],
      academicTitles: [],
    });

    render(<AdminFacilitiesView />);
    await screen.findByText('Chưa có Cơ sở Y tế nào trên hệ thống');

    fireEvent.click(screen.getByRole('button', { name: /Tạo CSYT/i }));
    await waitFor(() => {
      expect(facilitiesApi.getFacilityTiers).toHaveBeenCalled();
    });

    const nameInput = screen.getByLabelText(/Tên Cơ sở Y tế/i);
    const provinceSelect = await screen.findByLabelText(/Tỉnh \/ Thành phố/i);
    const wardSelect = screen.getByLabelText(/Phường \/ Xã/i);
    const addressInput = screen.getByLabelText(/Địa chỉ cụ thể/i);
    const repInput = screen.getByLabelText(/^Người đại diện/i);
    const emailInput = screen.getByLabelText(/Email liên hệ/i);
    const phoneInput = screen.getByLabelText(/Số di động người đại diện/i);

    // Kiểm tra ngưỡng tối thiểu 5 ký tự (DEC-03), chặn bắt đầu bằng số/toàn số và sai định dạng người đại diện
    fireEvent.change(nameInput, { target: { value: '108 Bệnh viện' } });
    fireEvent.change(addressInput, { target: { value: '123456' } });
    fireEvent.change(repInput, { target: { value: 'Nguyễn Văn 123' } });
    fireEvent.change(emailInput, { target: { value: 'test@hospital.vn' } });
    fireEvent.change(phoneInput, { target: { value: '+84 912-345-678' } });
    fireEvent.blur(phoneInput);

    // Dirty state: bấm Hủy hiện hộp xác nhận (DEC-04)
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(
      await screen.findByText(/Bạn có dữ liệu chưa lưu/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập' }));

    fireEvent.click(
      screen.getByRole('button', { name: 'Khởi tạo & Gửi Email' }),
    );
    expect(
      await screen.findByText(
        'Tên cơ sở y tế không được bắt đầu bằng số và phải chứa chữ cái',
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        'Địa chỉ trụ sở không được chỉ gồm chữ số (phải có tên đường/khu vực)',
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Tên người đại diện chỉ gồm chữ cái/i),
    ).toBeInTheDocument();
    expect(facilitiesApi.createFacilityByAdmin).not.toHaveBeenCalled();

    // Sửa lại hợp lệ nhưng server trả 409 trùng email -> giữ nguyên dữ liệu nhập
    fireEvent.change(nameInput, { target: { value: 'Bệnh viện Test' } });
    fireEvent.change(provinceSelect, { target: { value: 'Thành phố Hà Nội' } });
    fireEvent.change(wardSelect, { target: { value: 'Phường Bạch Mai' } });
    fireEvent.change(addressInput, {
      target: { value: 'Số 10 Phố Huế' },
    });
    fireEvent.change(repInput, { target: { value: 'TS.BS Nguyễn Văn A' } });
    vi.mocked(facilitiesApi.createFacilityByAdmin).mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          error: {
            errorCode: 'EMAIL_ALREADY_EXISTS',
            detail: 'Email này đã được sử dụng cho tài khoản khác',
            invalidParams: [
              {
                field: 'email',
                message: 'Email này đã được sử dụng cho tài khoản khác',
              },
            ],
          },
        },
      },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Khởi tạo & Gửi Email' }),
    );

    expect(
      await screen.findByText('Email này đã được sử dụng cho tài khoản khác'),
    ).toBeInTheDocument();
    expect((nameInput as HTMLInputElement).value).toBe('Bệnh viện Test');
    expect((phoneInput as HTMLInputElement).value).toBe('0912345678');

    // Gửi lại thành công nhưng emailDeliveryStatus === FAILED -> chuyển màn cảnh báo & cho bấm Gửi lại email
    vi.mocked(facilitiesApi.createFacilityByAdmin).mockResolvedValueOnce(
      makeFacility({
        id: '99999999-9999-4999-8999-999999999999',
        facilityName: 'Bệnh viện Test',
        email: 'test@hospital.vn',
        emailDeliveryStatus: 'FAILED',
        facilityTierCatalog: MOCK_TIER_CATALOG[1],
      }),
    );
    vi.mocked(facilitiesApi.resendFacilityCredentials).mockResolvedValueOnce({
      emailDeliveryStatus: 'SENT',
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Khởi tạo & Gửi Email' }),
    );

    expect(
      await screen.findByText(
        'Đã tạo tài khoản nhưng chưa gửi được email đăng nhập',
      ),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Gửi lại email đăng nhập' }),
    );

    await waitFor(() => {
      expect(facilitiesApi.resendFacilityCredentials).toHaveBeenCalledWith(
        '99999999-9999-4999-8999-999999999999',
      );
      expect(toast.success).toHaveBeenCalledWith(
        expect.stringContaining('Đã gửi lại thông tin đăng nhập'),
      );
    });
  });

  it('CreateFacilityDialog: bắt buộc chọn Tỉnh/Thành, Phường/Xã từ API, reset Xã khi đổi Tỉnh và hiển thị preview', async () => {
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValue(
      makePagedResponse([]),
    );
    vi.mocked(facilitiesApi.getFacilityTiers).mockResolvedValue(
      MOCK_TIER_CATALOG,
    );
    vi.mocked(matchingApi.getMatchingOptions).mockResolvedValue({
      areas: [
        {
          city: 'Thành phố Hà Nội',
          districts: ['Phường Ba Đình', 'Phường Bạch Mai'],
        },
        {
          city: 'Tỉnh Bắc Ninh',
          districts: ['Phường Kinh Bắc'],
        },
      ],
      ageGroups: [],
      careCategories: [],
      academicTitles: [],
    });
    vi.mocked(facilitiesApi.createFacilityByAdmin).mockResolvedValueOnce(
      makeFacility({
        id: '99999999-9999-4999-8999-999999999998',
        facilityName: 'Phòng khám Bạch Mai',
      }),
    );

    render(<AdminFacilitiesView />);
    await screen.findByText('Chưa có Cơ sở Y tế nào trên hệ thống');
    fireEvent.click(screen.getByRole('button', { name: /Tạo CSYT/i }));

    const provinceSelect = await screen.findByLabelText(/Tỉnh \/ Thành phố/i);
    const wardSelect = screen.getByLabelText(/Phường \/ Xã/i);
    expect(wardSelect).toBeDisabled();

    fireEvent.change(provinceSelect, { target: { value: 'Thành phố Hà Nội' } });
    expect(wardSelect).not.toBeDisabled();
    fireEvent.change(wardSelect, { target: { value: 'Phường Bạch Mai' } });

    // Đổi tỉnh phải reset Phường/Xã
    fireEvent.change(provinceSelect, { target: { value: 'Tỉnh Bắc Ninh' } });
    expect((wardSelect as HTMLSelectElement).value).toBe('');

    fireEvent.change(provinceSelect, { target: { value: 'Thành phố Hà Nội' } });
    fireEvent.change(wardSelect, { target: { value: 'Phường Bạch Mai' } });
    fireEvent.change(screen.getByLabelText(/Tên Cơ sở Y tế/i), {
      target: { value: 'Phòng khám Bạch Mai' },
    });
    fireEvent.change(screen.getByLabelText(/Địa chỉ cụ thể/i), {
      target: { value: '123 Giải Phóng' },
    });
    fireEvent.change(screen.getByLabelText(/^Người đại diện/i), {
      target: { value: 'Nguyễn Văn An' },
    });
    fireEvent.change(screen.getByLabelText(/Email liên hệ/i), {
      target: { value: 'pkbachmai@hospital.vn' },
    });
    fireEvent.change(screen.getByLabelText(/Số di động người đại diện/i), {
      target: { value: '0912345678' },
    });

    expect(
      screen.getByText(/123 Giải Phóng, Phường Bạch Mai, Thành phố Hà Nội/i),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Khởi tạo & Gửi Email' }),
    );

    await waitFor(() => {
      expect(facilitiesApi.createFacilityByAdmin).toHaveBeenCalledWith(
        expect.objectContaining({
          provinceName: 'Thành phố Hà Nội',
          wardName: 'Phường Bạch Mai',
          address: '123 Giải Phóng',
        }),
        expect.any(Object),
      );
    });
  });

  it('FacilityActionModals: kiểm tra lý do >= 10 ký tự mới mở khóa nút Hủy vĩnh viễn', async () => {
    const onConfirm = vi.fn();
    const targetFacility = makeFacility({
      id: 'del-1',
      facilityName: 'PK Chuyên khoa Mắt',
      onboardingStatus: 'PENDING_LEGAL',
    });

    render(
      <FacilityActionModals
        actionState={{ mode: 'DELETE', facility: targetFacility }}
        isSubmitting={false}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    const confirmBtn = screen.getByRole('button', {
      name: 'Xác nhận hủy vĩnh viễn',
    });
    expect(confirmBtn).toBeDisabled();
    expect(
      screen.queryByLabelText(/Nhập lại chính xác tên/i),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Lý do hủy/i), {
      target: { value: 'Tạo nhầm thông tin cơ sở đối tác.' },
    });
    expect(confirmBtn).toBeEnabled();

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith({
        mode: 'DELETE',
        facility: targetFacility,
        reason: 'Tạo nhầm thông tin cơ sở đối tác.',
      });
    });
  });

  it('hiển thị "Đã duyệt pháp lý — Chờ hợp đồng" khi ACTIVE chưa có HĐ B2B và "Đang hoạt động chính thức" khi đã có HĐ B2B', async () => {
    const awaitingB2b = makeFacility({
      id: 'aaaa1111-1111-4111-8111-111111111111',
      facilityName: 'PK Chờ Ký B2B',
      onboardingStatus: 'ACTIVE',
      hasActiveStaffingContract: false,
    });
    const fullyActive = makeFacility({
      id: 'bbbb2222-2222-4222-8222-222222222222',
      facilityName: 'BV Đã Hoạt Động',
      onboardingStatus: 'ACTIVE',
      hasActiveStaffingContract: true,
    });
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValue(
      makePagedResponse([awaitingB2b, fullyActive]),
    );

    render(<AdminFacilitiesView />);

    await waitFor(() => {
      expect(screen.getAllByText('Đã duyệt pháp lý — Chờ hợp đồng').length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText('Đang hoạt động chính thức').length).toBeGreaterThan(0);
  });
});
