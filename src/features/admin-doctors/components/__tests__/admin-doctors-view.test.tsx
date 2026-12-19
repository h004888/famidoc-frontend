import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminDoctorsView } from '../admin-doctors-view';
import { doctorsApi } from '@/lib/api/doctors.api';
import { facilitiesApi } from '@/lib/api/facilities.api';
import { doctorContinuityApi } from '@/lib/api';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    doctorContinuityApi: {
      ...actual.doctorContinuityApi,
      listIncidents: vi.fn().mockResolvedValue({ items: [] }),
      updateDoctorAvailability: vi.fn().mockResolvedValue({
        id: 'doc-paused',
        acceptingNewContracts: true,
      }),
    },
  };
});

vi.mock('@/components/shared', () => ({
  DashboardPageShell: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

vi.mock('@/lib/api/doctors.api', () => ({
  doctorsApi: {
    getAdminDoctorsPaged: vi.fn(),
    getAdminQuotaProposals: vi.fn(),
    updateDoctorPanelCapacity: vi.fn(),
  },
}));

vi.mock('@/lib/api/facilities.api', () => ({
  facilitiesApi: {
    getAdminFacilities: vi.fn(),
  },
}));

const sampleStatusCounts = {
  ALL: 42,
  FACILITY_VERIFIED: 6,
  PENDING_FACILITY_REVIEW: 8,
  ACTIVE: 24,
  PENDING_SUBMISSION: 3,
  SUSPENDED: 1,
};

const pendingDoctor = {
  id: 'doc-uuid-1',
  userId: 'user-1',
  facilityId: 'fac-1',
  doctorName: 'Nguyễn Minh Quân',
  academicTitle: 'BS.CKII',
  specialty: 'Y học gia đình',
  clinicalTier: 'SENIOR' as const,
  experienceYears: 12,
  onboardingStatus: 'FACILITY_VERIFIED',
  credentialsSubmittedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  rejectionReason: 'Ảnh chụp CCHN bị mờ số hiệu',
  activePanelCount: 0,
  maxPanelCapacity: 15,
  facility: { id: 'fac-1', facilityName: 'PKĐK Gia Đình Quận 3' },
  credentials: [
    {
      id: 'cred-1',
      credentialType: 'PRACTICE_LICENSE_CCHN' as const,
      certificateNumber: '004821/BYT-CCHN',
      issueDate: '2020-05-15',
      issuingAuthority: 'Bộ Y tế Việt Nam',
      fileUrl: 'https://example.com/cchn.pdf',
    },
    {
      id: 'cred-2',
      credentialType: 'DEGREE' as const,
      certificateNumber: 'DEG-01',
      issueDate: '2015-05-15',
      issuingAuthority: 'ĐH Y Dược',
      fileUrl: 'https://example.com/deg.pdf',
    },
    {
      id: 'cred-3',
      credentialType: 'FAMILY_MEDICINE_CERT' as const,
      certificateNumber: 'FM-01',
      issueDate: '2018-05-15',
      issuingAuthority: 'ĐH Y Dược',
      fileUrl: 'https://example.com/fm.pdf',
    },
  ],
};

const activeDoctor = {
  ...pendingDoctor,
  id: 'doc-uuid-2',
  doctorName: 'Lê Hoàng Nam',
  academicTitle: 'BS.CKI',
  clinicalTier: 'ADVANCED' as const,
  onboardingStatus: 'ACTIVE',
  rejectionReason: null,
  activePanelCount: 12,
  maxPanelCapacity: 15,
  remainingSlots: 3,
  facility: { id: 'fac-2', facilityName: 'Phòng khám FamiCare Cầu Giấy' },
  credentials: [
    {
      ...pendingDoctor.credentials[0],
      certificateNumber: '008112/HN-CCHN',
    },
    pendingDoctor.credentials[1],
    pendingDoctor.credentials[2],
  ],
};

describe('AdminDoctorsView (Page IA + ASCII Mockup)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(facilitiesApi.getAdminFacilities).mockResolvedValue({
      data: [
        { id: 'fac-1', facilityName: 'PKĐK Gia Đình Quận 3' } as any,
        { id: 'fac-2', facilityName: 'Phòng khám FamiCare Cầu Giấy' } as any,
      ],
      total: 2,
    });
    vi.mocked(doctorsApi.getAdminQuotaProposals).mockResolvedValue({
      items: [],
      total: 3,
    });
    vi.mocked(doctorsApi.getAdminDoctorsPaged).mockResolvedValue({
      items: [pendingDoctor as any],
      total: 1,
      page: 1,
      limit: 10,
      statusCounts: sampleStatusCounts,
    });
  });

  it('renders P0 filters, STAGED link, 5 core attributes, and excludes CUT-01..05 items', async () => {
    render(<AdminDoctorsView />);

    await waitFor(() => {
      expect(screen.getAllByText(/BS\.CKII Nguyễn Minh Quân/).length).toBeGreaterThan(0);
    });

    // Header (no breadcrumb, no quota link)
    expect(screen.getByText('Thẩm định Hồ sơ Bác sĩ')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Đường dẫn trang' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /đề xuất hạn mức/i })).not.toBeInTheDocument();

    // All 5 statuses + ALL filter chips
    expect(screen.getByRole('button', { name: /Tất cả/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chờ Admin duyệt/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chờ CSYT duyệt/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đang hoạt động/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chưa nộp hồ sơ/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tạm đình chỉ/i })).toBeInTheDocument();

    // Adaptive CTA (IA-04)
    expect(screen.getAllByRole('link', { name: /Hậu kiểm & Duyệt/i }).length).toBeGreaterThan(0);

    // CUT-01..05 must NOT be rendered
    expect(screen.queryByText(/doc-uuid-1/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bộ Y tế Việt Nam/)).not.toBeInTheDocument();
    expect(screen.queryByText(/12 năm kinh nghiệm/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Track B Fallback/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('admin-quota-proposals-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('admin-matching-queue-panel')).not.toBeInTheDocument();
  });

  it('supports server-side facility filter, search, and displays ACTIVE panel capacity (IA-02, IA-06)', async () => {
    vi.mocked(doctorsApi.getAdminDoctorsPaged)
      .mockResolvedValueOnce({
        items: [pendingDoctor as any],
        total: 1,
        page: 1,
        limit: 10,
        statusCounts: sampleStatusCounts,
      })
      .mockResolvedValue({
        items: [activeDoctor as any],
        total: 12,
        page: 1,
        limit: 10,
        statusCounts: sampleStatusCounts,
      });

    render(<AdminDoctorsView />);

    await waitFor(() => {
      expect(screen.getAllByText(/BS\.CKII Nguyễn Minh Quân/).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: /Đang hoạt động/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Suất hộ: 12\/15/).length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Đang xem 1-10 trên tổng số 12 bác sĩ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('combobox', { name: 'Lọc theo Cơ sở Y tế' }));
    const facilitySearchInput = screen.getByLabelText('Tìm nhanh Cơ sở Y tế');
    fireEvent.change(facilitySearchInput, { target: { value: 'FamiCare' } });
    fireEvent.click(screen.getByRole('option', { name: 'Phòng khám FamiCare Cầu Giấy' }));

    await waitFor(() => {
      expect(doctorsApi.getAdminDoctorsPaged).toHaveBeenLastCalledWith(
        expect.objectContaining({
          facilityId: 'fac-2',
          onboardingStatus: 'ACTIVE',
          page: 1,
          limit: 10,
        }),
      );
    });
  });

  it('opens P2 dialogs for quota adjustment (IA-08) and rejection reason quick view (IA-09)', async () => {
    render(<AdminDoctorsView />);

    await waitFor(() => {
      expect(screen.getAllByText(/BS\.CKII Nguyễn Minh Quân/).length).toBeGreaterThan(0);
    });

    // IA-09 Rejection reason dialog
    fireEvent.click(screen.getAllByRole('button', { name: 'Xem lý do trả lại' })[0]);
    expect(screen.getByText('Lý do từ chối gần nhất')).toBeInTheDocument();
    expect(screen.getByText('Ảnh chụp CCHN bị mờ số hiệu')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));

    // IA-08 Quota adjustment dialog
    vi.mocked(doctorsApi.updateDoctorPanelCapacity).mockResolvedValue({
      id: 'doc-uuid-1',
      doctorName: 'Nguyễn Minh Quân',
      maxPanelCapacity: 8,
      activePanelCount: 0,
    });
    fireEvent.click(screen.getByRole('button', { name: /Thao tác khác cho Nguyễn Minh Quân/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Điều chỉnh hạn mức hộ gia đình' }));

    fireEvent.change(screen.getByLabelText(/Hạn mức tối đa mới/i), {
      target: { value: '8' },
    });
    fireEvent.change(screen.getByLabelText(/Lý do điều chỉnh/i), {
      target: { value: 'Mở rộng suất theo đề xuất CSYT' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hạn mức' }));

    await waitFor(() => {
      expect(doctorsApi.updateDoctorPanelCapacity).toHaveBeenCalledWith('doc-uuid-1', {
        maxPanelCapacity: 8,
        reason: 'Mở rộng suất theo đề xuất CSYT',
      });
    });
  });

  it('renders clean pending queue, empty filter, and error retry states (IA-05)', async () => {
    // 1. Clean pending queue when switching to Chờ Admin duyệt
    vi.mocked(doctorsApi.getAdminDoctorsPaged).mockResolvedValueOnce({
      items: [pendingDoctor as any],
      total: 1,
      page: 1,
      limit: 10,
      statusCounts: sampleStatusCounts,
    }).mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      limit: 10,
      statusCounts: { ...sampleStatusCounts, FACILITY_VERIFIED: 0 },
    });

    render(<AdminDoctorsView />);

    await waitFor(() => {
      expect(screen.getAllByText(/BS\.CKII Nguyễn Minh Quân/).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: /Chờ Admin duyệt/i }));

    await waitFor(() => {
      expect(screen.getByText('Đã xử lý hết hồ sơ chờ duyệt')).toBeInTheDocument();
    });

    // 2. Error state with retry
    vi.mocked(doctorsApi.getAdminDoctorsPaged).mockRejectedValueOnce(
      new Error('Mất kết nối máy chủ'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả bác sĩ' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('Không thể tải danh sách bác sĩ')).toBeInTheDocument();
    });
  });

  it('hiển thị badge Tạm ngưng nhận HĐ, cho phép mở lại khi không có sự cố mở và khóa nút khi có sự cố mở', async () => {
    vi.mocked(doctorsApi.getAdminDoctorsPaged).mockResolvedValueOnce({
      items: [
        {
          ...pendingDoctor,
          id: 'doc-paused-free',
          doctorName: 'BS Không Sự Cố',
          onboardingStatus: 'ACTIVE',
          acceptingNewContracts: false,
          unavailableReason: 'Nghỉ phép',
          rejectionReason: null,
        },
        {
          ...pendingDoctor,
          id: 'doc-paused-busy',
          doctorName: 'BS Có Sự Cố Mở',
          onboardingStatus: 'ACTIVE',
          acceptingNewContracts: false,
          unavailableReason: 'Ốm nặng',
          rejectionReason: null,
        },
      ],
      total: 2,
      page: 1,
      limit: 10,
      statusCounts: sampleStatusCounts,
    });
    vi.mocked(doctorContinuityApi.listIncidents).mockResolvedValueOnce({
      items: [
        {
          id: 'inc-open-1',
          originalDoctorId: 'doc-paused-busy',
          status: 'OPEN',
        } as any,
      ],
      total: 1,
      page: 1,
      limit: 50,
      totalPages: 1,
    });

    render(<AdminDoctorsView />);

    expect((await screen.findAllByText('Tạm ngưng nhận HĐ')).length).toBeGreaterThanOrEqual(2);
    const freeDesktopBtn = await screen.findByTestId('btn-admin-reopen-availability-doc-paused-free');
    const freeMobileBtn = screen.getByTestId('btn-admin-reopen-availability-mobile-doc-paused-free');
    const busyDesktopBtn = screen.getByTestId('btn-admin-reopen-availability-doc-paused-busy');
    const busyMobileBtn = screen.getByTestId('btn-admin-reopen-availability-mobile-doc-paused-busy');

    expect(freeDesktopBtn).not.toBeDisabled();
    expect(freeMobileBtn).not.toBeDisabled();
    expect(busyDesktopBtn).toBeDisabled();
    expect(busyMobileBtn).toBeDisabled();

    fireEvent.click(freeDesktopBtn);
    await waitFor(() => {
      expect(doctorContinuityApi.updateDoctorAvailability).toHaveBeenCalledWith(
        'doc-paused-free',
        expect.objectContaining({ acceptingNewContracts: true }),
      );
    });
  });
});
