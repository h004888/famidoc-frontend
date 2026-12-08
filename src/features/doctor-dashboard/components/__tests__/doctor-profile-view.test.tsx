import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DoctorProfileView } from '../doctor-profile-view';
import { doctorsApi, publicApi } from '@/lib/api';

vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({
    user: { id: 'user-doc-1', fullName: 'BS. Nguyễn Minh Khoa', role: 'DOCTOR' },
  }),
}));

vi.mock('@/lib/api', () => ({
  extractErrorMessage: (err: unknown, fallback: string) =>
    err instanceof Error ? err.message : fallback,
  doctorsApi: {
    getDoctorMe: vi.fn(),
    getCredentialSignedUrl: vi.fn(),
  },
  publicApi: {
    getDoctorReviews: vi.fn(),
  },
}));

describe('DoctorProfileView Reviews Section', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays doctor rating summary and anonymized family reviews on /doctor/profile', async () => {
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      id: 'doc-profile-1',
      doctorName: 'BS. Nguyễn Minh Khoa',
      academicTitle: 'ThS. BS',
      specialty: 'Y học Gia đình',
      experienceYears: 9,
      onboardingStatus: 'ACTIVE',
      facilityId: 'fac-1',
      activePanelCount: 12,
      maxPanelCapacity: 30,
      ratingAvg: 4.8,
      totalReviews: 15,
      facility: {
        id: 'fac-1',
        facilityName: 'Phòng khám Đa khoa FamiCare',
        address: '123 Hai Bà Trưng, Quận 1',
      },
      credentials: [],
    });

    vi.mocked(publicApi.getDoctorReviews).mockResolvedValue({
      items: [
        {
          id: 'rev-d1',
          patientDisplayName: 'Phạm V. B.',
          ratingStars: 4,
          comment: 'Bác sĩ giải thích dễ hiểu và rất kiên nhẫn với người lớn tuổi.',
          packageName: 'Gói Chăm Sóc Toàn Diện',
          district: 'Quận 3',
          reviewedAt: '2026-11-18T14:20:00.000Z',
        },
      ],
      pagination: { page: 1, pageSize: 5, totalRecords: 15, totalPages: 3 },
    });

    render(<DoctorProfileView />);

    expect(await screen.findByText('BS. Nguyễn Minh Khoa')).toBeInTheDocument();
    expect(screen.getByText('4.8 / 5.0 (15)')).toBeInTheDocument();
    expect(screen.getByText('Đánh giá từ hộ gia đình')).toBeInTheDocument();
    expect(await screen.findByText('Phạm V. B.')).toBeInTheDocument();
    expect(
      screen.getByText(/Bác sĩ giải thích dễ hiểu và rất kiên nhẫn với người lớn tuổi\./i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Trang 1 \/ 3/i)).toBeInTheDocument();
  });
});
