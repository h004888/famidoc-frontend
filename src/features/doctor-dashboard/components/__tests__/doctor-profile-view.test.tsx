import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DoctorProfileView } from '../doctor-profile-view';
import { doctorsApi } from '@/lib/api';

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
}));

describe('DoctorProfileView Reviews Section (chỉ xem trung bình)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows only the average rating summary (no review content) on /doctor/profile', async () => {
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


    render(<DoctorProfileView />);

    expect(await screen.findByText('BS. Nguyễn Minh Khoa')).toBeInTheDocument();
    expect(screen.getByText('4.8 / 5.0 (15)')).toBeInTheDocument();
    expect(screen.getByText('Điểm đánh giá trung bình')).toBeInTheDocument();
    // Bác sĩ chỉ xem điểm trung bình, không xem nội dung từng đánh giá.
    expect(screen.queryByText('Phạm V. B.')).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Bác sĩ giải thích dễ hiểu và rất kiên nhẫn/i),
    ).not.toBeInTheDocument();
  });
});
