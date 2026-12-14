import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminDoctorDetailView } from '../admin-doctor-detail-view';
import { doctorsApi } from '@/lib/api/doctors.api';
import { reviewsApi } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/components/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/shared')>();
  return {
    ...actual,
    DashboardPageShell: ({ children }: { children: React.ReactNode }) => (
      <div>{children}</div>
    ),
    DoctorCredentialsList: () => <div data-testid="credentials-list" />,
  };
});

vi.mock('@/lib/api/doctors.api', () => ({
  doctorsApi: {
    getDoctorById: vi.fn(),
    platformApproveCredentials: vi.fn(),
    updateDoctorPanelCapacity: vi.fn(),
  },
}));

vi.mock('@/lib/api', () => ({
  extractErrorMessage: (err: unknown, fallback: string) =>
    err instanceof Error ? err.message : fallback,
  reviewsApi: {
    listDoctorReviewsDetail: vi.fn(),
  },
}));

describe('AdminDoctorDetailView (Page IA + Validation)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reviewsApi.listDoctorReviewsDetail).mockResolvedValue({
      items: [],
      meta: { total: 0, page: 1, limit: 5, totalPages: 1 },
    });
  });

  it('shows Tier 1 pending when onboardingStatus is PENDING_FACILITY_REVIEW and hides CUT-01..03 items', async () => {
    vi.mocked(doctorsApi.getDoctorById).mockResolvedValue({
      id: 'doc-uuid-secret',
      doctorName: 'BS. Nguyễn Văn An',
      specialty: 'Y học gia đình',
      experienceYears: 5,
      onboardingStatus: 'PENDING_FACILITY_REVIEW',
      facilityId: 'fac-uuid-secret',
      facilityName: 'Bệnh viện An Sinh',
      facility: {
        id: 'fac-uuid-secret',
        facilityName: 'Bệnh viện An Sinh',
        address: '100 Trần Hưng Đạo, Hà Nội',
        hotline: '1900 8888',
      },
      credentials: [],
    });

    render(<AdminDoctorDetailView doctorId="doc-uuid-secret" />);

    expect(await screen.findByText('BS. Nguyễn Văn An')).toBeInTheDocument();
    expect(
      screen.getByText(/Bác sĩ đã nộp đủ 3 chứng chỉ, đang chờ Cơ sở Y tế thẩm định Cấp 1\./i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Mở sau khi Cơ sở Y tế hoàn tất duyệt Cấp 1\./i),
    ).toBeInTheDocument();
    expect(screen.getByText('100 Trần Hưng Đạo, Hà Nội')).toBeInTheDocument();
    expect(screen.getByText('Hotline: 1900 8888')).toBeInTheDocument();

    // CUT-01..03 must NOT be rendered
    expect(screen.queryByText('doc-uuid-secret')).not.toBeInTheDocument();
    expect(screen.queryByText('fac-uuid-secret')).not.toBeInTheDocument();
    expect(screen.queryByText(/Flow 2\.1/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Phê duyệt/i }),
    ).not.toBeInTheDocument();
  });

  it('requires 3/3 credentials and national DB check consent before approving Tier 2 (DEC-02)', async () => {
    const fullCredentials = [
      {
        id: 'c-1',
        credentialType: 'PRACTICE_LICENSE_CCHN' as const,
        certificateNumber: '004821/BYT',
        issueDate: '2020-01-01',
        issuingAuthority: 'Bộ Y tế',
        fileUrl: 'https://cdn.famidoc.vn/cchn.pdf',
      },
      {
        id: 'c-2',
        credentialType: 'DEGREE' as const,
        certificateNumber: 'BYK-01',
        issueDate: '2015-01-01',
        issuingAuthority: 'ĐH Y',
        fileUrl: 'https://cdn.famidoc.vn/deg.pdf',
      },
      {
        id: 'c-3',
        credentialType: 'FAMILY_MEDICINE_CERT' as const,
        certificateNumber: 'YHGD-01',
        issueDate: '2018-01-01',
        issuingAuthority: 'ĐH Y',
        fileUrl: 'https://cdn.famidoc.vn/fm.pdf',
      },
    ];

    vi.mocked(doctorsApi.getDoctorById).mockResolvedValue({
      id: 'doc-2',
      doctorName: 'BS. Trần Thị Bình',
      specialty: 'Nội Tổng quát',
      experienceYears: 8,
      onboardingStatus: 'FACILITY_VERIFIED',
      facilityId: 'fac-1',
      facilityName: 'Bệnh viện An Sinh',
      credentials: fullCredentials,
    });
    vi.mocked(doctorsApi.platformApproveCredentials).mockResolvedValue({
      id: 'doc-2',
      doctorName: 'BS. Trần Thị Bình',
      specialty: 'Nội Tổng quát',
      experienceYears: 8,
      onboardingStatus: 'ACTIVE',
      facilityId: 'fac-1',
      facilityName: 'Bệnh viện An Sinh',
      credentials: fullCredentials,
    });

    render(<AdminDoctorDetailView doctorId="doc-2" />);

    expect(await screen.findByText('BS. Trần Thị Bình')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Đại diện CSYT đã đối chiếu văn bằng gốc, xác nhận bác sĩ trực thuộc và đề xuất kích hoạt lên FamiDoc\./i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Đang chờ Admin phê duyệt để cấp quyền mở lịch tư vấn và tiếp nhận bệnh nhân\./i,
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Phê duyệt & Kích hoạt/i }));

    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận kích hoạt' });
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Tôi xác nhận đã kiểm tra đủ 3 bản scan chứng chỉ hợp lệ/i,
      }),
    );
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(doctorsApi.platformApproveCredentials).toHaveBeenCalledWith('doc-2', {
        approved: true,
        backgroundCheckConsent: true,
      });
    });
  });

  it('blocks approval when doctor is missing credentials (1/3) without reject button inside modal', async () => {
    vi.mocked(doctorsApi.getDoctorById).mockResolvedValue({
      id: 'doc-incomplete',
      doctorName: 'Tạ Hiện',
      specialty: 'Lão khoa',
      experienceYears: 12,
      onboardingStatus: 'FACILITY_VERIFIED',
      facilityId: 'fac-1',
      facilityName: 'Bệnh viện Nhi Trung ương',
      credentials: [
        {
          id: 'c-1',
          credentialType: 'PRACTICE_LICENSE_CCHN',
          certificateNumber: 'CCHN-001234/BYT',
          issueDate: '2020-01-01',
          issuingAuthority: 'Bộ Y tế',
          fileUrl: 'https://cdn.famidoc.vn/cchn.pdf',
        },
      ],
    });

    render(<AdminDoctorDetailView doctorId="doc-incomplete" />);
    expect(await screen.findByText('Tạ Hiện')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Phê duyệt & Kích hoạt/i }));

    expect(screen.getByText('Chưa đủ điều kiện phê duyệt kích hoạt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xác nhận kích hoạt' })).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: /Từ chối & Yêu cầu bổ sung/i }),
    ).not.toBeInTheDocument();
  });

  it('validates rejection reason (>= 5 chars) and panel capacity (1-10)', async () => {
    vi.mocked(doctorsApi.getDoctorById).mockResolvedValue({
      id: 'doc-3',
      doctorName: 'BS. Lê Văn C',
      specialty: 'Y học gia đình',
      experienceYears: 6,
      onboardingStatus: 'FACILITY_VERIFIED',
      maxPanelCapacity: 5,
      activePanelCount: 1,
      facilityId: 'fac-1',
      facilityName: 'Bệnh viện An Sinh',
      credentials: [],
    });

    render(<AdminDoctorDetailView doctorId="doc-3" />);
    expect(await screen.findByText('BS. Lê Văn C')).toBeInTheDocument();

    // Reject modal validation
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    const rejectConfirmBtn = screen.getByRole('button', { name: 'Xác nhận từ chối' });
    expect(rejectConfirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Lý do từ chối/i), {
      target: { value: 'abc' },
    });
    expect(rejectConfirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Lý do từ chối/i), {
      target: { value: 'Số CCHN không khớp' },
    });
    expect(rejectConfirmBtn).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));

    // Quota modal validation (1-10)
    fireEvent.click(screen.getByRole('button', { name: /Điều chỉnh hạn mức \(1 - 10 hộ\)/i }));
    fireEvent.change(screen.getByLabelText(/Hạn mức tối đa mới/i), {
      target: { value: '12' },
    });
    fireEvent.change(screen.getByLabelText(/Lý do điều chỉnh/i), {
      target: { value: 'Lý do hợp lệ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hạn mức' }));

    expect(
      screen.getByText('Hạn mức hộ gia đình phải là số nguyên từ 1 đến 10.'),
    ).toBeInTheDocument();
    expect(doctorsApi.updateDoctorPanelCapacity).not.toHaveBeenCalled();
  });

  it('displays rating summary and family reviews for an ACTIVE doctor', async () => {
    vi.mocked(doctorsApi.getDoctorById).mockResolvedValue({
      id: 'doc-active',
      doctorName: 'BS. Phạm Quốc Huy',
      specialty: 'Y học Gia đình',
      experienceYears: 10,
      onboardingStatus: 'ACTIVE',
      facilityId: 'fac-1',
      facilityName: 'Bệnh viện An Sinh',
      ratingAvg: 4.5,
      totalReviews: 2,
      credentials: [],
    });

    vi.mocked(reviewsApi.listDoctorReviewsDetail).mockResolvedValue({
      items: [
        {
          id: 'rev-a1',
          encounterId: 'enc-1',
          familyRepresentativeName: 'Lê Thị Hoa',
          careGroupName: 'Gia đình Hoa',
          contractNumber: 'HD-001',
          packageName: 'Gói Gia Đình',
          ratingStars: 5,
          comment: 'Bác sĩ khám rất chu đáo và theo sát đơn thuốc.',
          createdAt: '2026-11-15T10:00:00.000Z',
        },
      ],
      meta: { total: 2, page: 1, limit: 5, totalPages: 1 },
    });

    render(<AdminDoctorDetailView doctorId="doc-active" />);

    expect(await screen.findByText('BS. Phạm Quốc Huy')).toBeInTheDocument();
    expect(screen.getByText('4.5 / 5.0')).toBeInTheDocument();
    expect(screen.getByText('Đánh giá từ hộ gia đình')).toBeInTheDocument();
    // Admin xem họ tên đầy đủ của gia đình, không bị ẩn danh.
    expect(await screen.findByText('Lê Thị Hoa')).toBeInTheDocument();
    expect(
      screen.getByText(/Bác sĩ khám rất chu đáo và theo sát đơn thuốc\./i),
    ).toBeInTheDocument();
  });
});
