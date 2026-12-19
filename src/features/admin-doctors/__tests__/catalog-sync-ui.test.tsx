import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CLINICAL_TIER_LABELS as ADMIN_DOCTORS_TIER_LABELS } from '../components/admin-doctors-view';
import { CLINICAL_TIER_LABELS as ADMIN_DETAIL_TIER_LABELS } from '../components/admin-doctor-detail-view';
import { catalogsApi } from '@/lib/api/catalogs.api';
import { DoctorVerificationView } from '@/features/doctor-verification/components/doctor-verification-view';
import { doctorsApi } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    extractErrorMessage: (_err: unknown, fallback = 'Error') => fallback,
    doctorsApi: {
      ...actual.doctorsApi,
      getDoctorMe: vi.fn(),
      submitMyCredentials: vi.fn(),
      fetchCredentialFileBlobUrl: vi.fn(),
    },
  };
});

describe('Task 5: Catalog Sync UI (Admin Doctors & Doctor Verification)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('CLINICAL_TIER_LABELS only contains JUNIOR, STANDARD, SENIOR (no ADVANCED or EXPERT)', () => {
    expect(Object.keys(ADMIN_DOCTORS_TIER_LABELS).sort()).toEqual(['JUNIOR', 'SENIOR', 'STANDARD']);
    expect(ADMIN_DOCTORS_TIER_LABELS).not.toHaveProperty('ADVANCED');
    expect(ADMIN_DOCTORS_TIER_LABELS).not.toHaveProperty('EXPERT');

    expect(Object.keys(ADMIN_DETAIL_TIER_LABELS).sort()).toEqual(['JUNIOR', 'SENIOR', 'STANDARD']);
    expect(ADMIN_DETAIL_TIER_LABELS).not.toHaveProperty('ADVANCED');
    expect(ADMIN_DETAIL_TIER_LABELS).not.toHaveProperty('EXPERT');
  });

  it('DoctorVerificationView loads degrees, academic titles, and specialties from catalogsApi and submits degreeId, academicTitleId, specialtyIds', async () => {
    const getCatalogsSpy = vi.spyOn(catalogsApi, 'getCatalogs').mockResolvedValue({
      facilityTiers: [],
      doctorClinicalTiers: [
        { id: 'ct-1', code: 'JUNIOR', nameVi: 'Cơ bản', sortOrder: 1 },
        { id: 'ct-2', code: 'STANDARD', nameVi: 'Tiêu chuẩn', sortOrder: 2 },
        { id: 'ct-3', code: 'SENIOR', nameVi: 'Chuyên gia', sortOrder: 3 },
      ],
      doctorDegrees: [
        { id: 'd0000000-0000-4000-8000-0000000000c1', code: 'CKI', nameVi: 'Bác sĩ Chuyên khoa I', shortName: 'BS.CKI', sortOrder: 1 },
        { id: 'd0000000-0000-4000-8000-0000000000f5', code: 'TS', nameVi: 'Tiến sĩ Y học', shortName: 'TS.BS', sortOrder: 2 },
      ],
      doctorAcademicTitles: [
        { id: 'a0000000-0000-4000-8000-00000000009a', code: 'PGS', nameVi: 'Phó Giáo sư', shortName: 'PGS', sortOrder: 1 },
      ],
      medicalSpecialties: [
        { id: '11111111-1111-4111-8111-111111111111', code: 'FAMILY_MEDICINE', nameVi: 'Y học gia đình', sortOrder: 1 },
        { id: '22222222-2222-4222-8222-222222222222', code: 'CARDIOLOGY', nameVi: 'Tim mạch', sortOrder: 2 },
      ],
    });

    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      id: 'doc-1',
      doctorName: 'BS. Nguyễn Văn A',
      specialty: 'Y học gia đình',
      experienceYears: 5,
      avatarUrl: 'https://media.example/avatar.webp',
      onboardingStatus: 'PENDING_SUBMISSION',
      facilityId: 'fac-1',
      facilityName: 'BV Đa khoa',
      credentials: [
        {
          id: 'c1',
          credentialType: 'PRACTICE_LICENSE_CCHN',
          certificateNumber: '001/CCHN',
          issueDate: '2020-01-01',
          issuingAuthority: 'BYT',
          fileUrl: 'https://example.com/cchn.pdf',
        },
        {
          id: 'c2',
          credentialType: 'DEGREE',
          certificateNumber: '002/DEG',
          issueDate: '2018-01-01',
          issuingAuthority: 'ĐH Y',
          fileUrl: 'https://example.com/deg.pdf',
        },
        {
          id: 'c3',
          credentialType: 'FAMILY_MEDICINE_CERT',
          certificateNumber: '003/FM',
          issueDate: '2021-01-01',
          issuingAuthority: 'ĐH Y',
          fileUrl: 'https://example.com/fm.pdf',
        },
      ],
    });

    vi.mocked(doctorsApi.submitMyCredentials).mockResolvedValue({
      id: 'doc-1',
      doctorName: 'BS. Nguyễn Văn A',
      specialty: 'Tim mạch',
      onboardingStatus: 'PENDING_FACILITY_REVIEW',
      facilityId: 'fac-1',
      credentials: [],
    });

    render(<DoctorVerificationView />);

    await waitFor(() => {
      expect(getCatalogsSpy).toHaveBeenCalled();
    });

    // Một ô "Học hàm / Học vị" chuẩn → hệ thống tự suy ra mã học vị (TS) + học hàm (PGS) từ danh mục.
    const titleSelect = await screen.findByLabelText(/Học hàm \/ Học vị/i);
    fireEvent.change(titleSelect, { target: { value: 'PGS.TS.BS' } });

    const cardioCheckbox = await screen.findByLabelText(/Tim mạch/i);
    fireEvent.click(cardioCheckbox);

    const submitBtn = screen.getByRole('button', { name: /Gửi Thẩm Định/i });
    fireEvent.click(submitBtn);

    const dialog = await screen.findByRole('alertdialog');
    const confirmCheck = dialog.querySelector('input[type="checkbox"]');
    if (confirmCheck) {
      fireEvent.click(confirmCheck);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi hồ sơ' }));

    await waitFor(() => {
      expect(doctorsApi.submitMyCredentials).toHaveBeenCalledWith(
        expect.objectContaining({
          academicTitle: 'PGS.TS.BS',
          degreeId: 'd0000000-0000-4000-8000-0000000000f5',
          academicTitleId: 'a0000000-0000-4000-8000-00000000009a',
          specialty: 'Y học gia đình',
          specialtyIds: [
            '11111111-1111-4111-8111-111111111111',
            '22222222-2222-4222-8222-222222222222',
          ],
        }),
      );
    });
  });
});
