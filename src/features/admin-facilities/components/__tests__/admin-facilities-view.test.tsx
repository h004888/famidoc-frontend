import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { AdminFacilitiesView } from '../admin-facilities-view';
import {
  facilitiesApi,
  type AdminFacilityItem,
  type AdminFacilitiesPagedResponse,
} from '@/lib/api/facilities.api';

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
    createFacilityByAdmin: vi.fn(),
  },
}));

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

  it('mặc định lọc LEGAL_SUBMITTED + WAIT_LONGEST, không còn tab Bác sĩ hay KPI lặp', async () => {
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
        onboardingStatus: 'LEGAL_SUBMITTED',
        sort: 'WAIT_LONGEST',
        page: 1,
        limit: 10,
      });
    });

    expect(
      screen.getByRole('heading', { level: 1 }),
    ).toHaveTextContent('Quản trị & Thẩm định Cơ sở Y tế');
    expect(screen.queryByText(/Duyệt CCHN Bác Sĩ/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Cập nhật lúc \d{2}:\d{2}/)).toBeInTheDocument();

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

  it('mở Popover P2 hiển thị UUID đầy đủ và sao chép', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const fac = makeFacility();
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValue(
      makePagedResponse([fac]),
    );

    render(<AdminFacilitiesView />);
    await screen.findAllByText('Bệnh viện ĐK An Sinh');

    const techBtns = screen.getAllByRole('button', {
      name: 'Thông tin kỹ thuật & mã tham chiếu',
    });
    fireEvent.click(techBtns[0]);

    expect(await screen.findByText(fac.id)).toBeInTheDocument();
    const copyBtn = screen.getByRole('button', {
      name: 'Sao chép mã định danh hệ thống',
    });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(fac.id);
    });
    expect(await screen.findByText('Đã sao chép')).toBeInTheDocument();
  });

  it('hiển thị 3 trạng thái rỗng: Inbox Zero, 0 kết quả lọc và chưa có cơ sở nào', async () => {
    // 1. Inbox Zero (mặc định LEGAL_SUBMITTED, all > 0)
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

  it('tạo CSYT: validate client-side, lỗi 409 gắn inline giữ nguyên dữ liệu và cảnh báo khi email FAILED', async () => {
    vi.mocked(facilitiesApi.getAdminFacilitiesPaged).mockResolvedValue(
      makePagedResponse([]),
    );

    render(<AdminFacilitiesView />);
    await screen.findByText('Chưa có Cơ sở Y tế nào trên hệ thống');

    fireEvent.click(screen.getByRole('button', { name: /Tạo CSYT/i }));

    const nameInput = screen.getByLabelText(/Tên Cơ sở Y tế/i);
    const repInput = screen.getByLabelText(/Người đại diện/i);
    const emailInput = screen.getByLabelText(/Email liên hệ/i);
    const phoneInput = screen.getByLabelText(/Số điện thoại/i);

    // Sai định dạng người đại diện chứa số
    fireEvent.change(nameInput, { target: { value: 'Bệnh viện Test' } });
    fireEvent.change(repInput, { target: { value: 'Nguyễn Văn 123' } });
    fireEvent.change(emailInput, { target: { value: 'test@hospital.vn' } });
    fireEvent.change(phoneInput, { target: { value: '+84 912-345-678' } });
    fireEvent.blur(phoneInput);

    fireEvent.click(
      screen.getByRole('button', { name: 'Khởi tạo & Gửi Email' }),
    );
    expect(
      await screen.findByText(/Tên người đại diện chỉ gồm chữ cái/i),
    ).toBeInTheDocument();
    expect(facilitiesApi.createFacilityByAdmin).not.toHaveBeenCalled();

    // Sửa lại hợp lệ nhưng server trả 409 trùng email -> giữ nguyên dữ liệu nhập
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

    // Gửi lại thành công nhưng emailDeliveryStatus === FAILED -> toast.warning
    vi.mocked(facilitiesApi.createFacilityByAdmin).mockResolvedValueOnce(
      makeFacility({
        facilityName: 'Bệnh viện Test',
        email: 'test@hospital.vn',
        emailDeliveryStatus: 'FAILED',
      }),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Khởi tạo & Gửi Email' }),
    );

    await waitFor(() => {
      expect(toast.warning).toHaveBeenCalledWith(
        expect.stringContaining('chưa gửi được email mật khẩu'),
      );
    });
  });
});
