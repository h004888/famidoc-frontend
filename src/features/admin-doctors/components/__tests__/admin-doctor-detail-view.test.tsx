import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AdminDoctorDetailView } from '../admin-doctor-detail-view';
import { doctorsApi } from '@/lib/api/doctors.api';
import { publicApi } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/lib/api/doctors.api', () => ({
  doctorsApi: {
    getDoctorById: vi.fn(),
    platformApproveCredentials: vi.fn(),
  },
}));

vi.mock('@/lib/api', () => ({
  extractErrorMessage: (err: unknown, fallback: string) =>
    err instanceof Error ? err.message : fallback,
  publicApi: {
    getDoctorReviews: vi.fn(),
  },
}));

describe('AdminDoctorDetailView Dual-Tier Timeline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(publicApi.getDoctorReviews).mockResolvedValue({
      items: [],
      pagination: { page: 1, pageSize: 5, totalRecords: 0, totalPages: 1 },
    });
  });

  it('shows Tier 1 pending when onboardingStatus is PENDING_FACILITY_REVIEW', async () => {
    vi.mocked(doctorsApi.getDoctorById).mockResolvedValue({
      id: 'doc-1',
      doctorName: 'BS. Nguyễn Văn An',
      specialty: 'Y học gia đình',
      experienceYears: 5,
      onboardingStatus: 'PENDING_FACILITY_REVIEW',
      facilityId: 'fac-1',
      facilityName: 'Bệnh viện An Sinh',
      credentials: [],
    });

    render(<AdminDoctorDetailView doctorId="doc-1" />);

    expect(await screen.findByText('BS. Nguyễn Văn An')).toBeInTheDocument();
    expect(
      screen.getByText(/Bác sĩ đã nộp đủ 3 chứng chỉ, đang chờ Cơ sở Y tế thẩm định Cấp 1\./i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Mở sau khi Cơ sở Y tế hoàn tất duyệt Cấp 1\./i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Phê duyệt Cấp 2/i }),
    ).not.toBeInTheDocument();
  });

  it('marks Tier 1 completed and Tier 2 waiting when onboardingStatus is FACILITY_VERIFIED', async () => {
    vi.mocked(doctorsApi.getDoctorById).mockResolvedValue({
      id: 'doc-2',
      doctorName: 'BS. Trần Thị Bình',
      specialty: 'Nội Tổng quát',
      experienceYears: 8,
      onboardingStatus: 'FACILITY_VERIFIED',
      facilityId: 'fac-1',
      facilityName: 'Bệnh viện An Sinh',
      credentials: [],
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
    expect(
      screen.getByRole('button', { name: /Duyệt Cấp 2|Phê duyệt/i }),
    ).toBeInTheDocument();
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

    vi.mocked(publicApi.getDoctorReviews).mockResolvedValue({
      items: [
        {
          id: 'rev-a1',
          patientDisplayName: 'Lê T. H.',
          ratingStars: 5,
          comment: 'Bác sĩ khám rất chu đáo và theo sát đơn thuốc.',
          packageName: 'Gói Gia Đình',
          district: 'Quận 1',
          reviewedAt: '2026-11-15T10:00:00.000Z',
        },
      ],
      pagination: { page: 1, pageSize: 5, totalRecords: 2, totalPages: 1 },
    });

    render(<AdminDoctorDetailView doctorId="doc-active" />);

    expect(await screen.findByText('BS. Phạm Quốc Huy')).toBeInTheDocument();
    expect(screen.getByText('4.5 / 5.0')).toBeInTheDocument();
    expect(screen.getByText('Đánh giá từ hộ gia đình')).toBeInTheDocument();
    expect(await screen.findByText('Lê T. H.')).toBeInTheDocument();
    expect(
      screen.getByText(/Bác sĩ khám rất chu đáo và theo sát đơn thuốc\./i),
    ).toBeInTheDocument();
  });
});
