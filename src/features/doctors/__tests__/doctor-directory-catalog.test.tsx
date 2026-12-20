import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DoctorDirectoryView } from '../components/doctor-directory-view';
import { catalogsApi } from '@/lib/api/catalogs.api';
import { matchingApi } from '@/lib/api/matching.api';
import { publicApi } from '@/lib/api';
import { formatDoctorSpecialties } from '@/lib/utils/doctor-display';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/doctors',
  useSearchParams: () => new URLSearchParams(),
}));

describe('Task 6: DoctorDirectoryView & formatDoctorSpecialties Catalog Sync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn();
    }
  });

  it('formatDoctorSpecialties safely formats specialties[] array, legacy string, and null/undefined', () => {
    expect(
      formatDoctorSpecialties({
        specialty: null,
        specialties: [
          { id: 's1', code: 'RHEUMATOLOGY', nameVi: 'Cơ xương khớp', isPrimary: true },
          { id: 's2', code: 'REHABILITATION', nameVi: 'Phục hồi chức năng', isPrimary: false },
        ],
      }),
    ).toBe('Cơ xương khớp & Phục hồi chức năng');

    expect(formatDoctorSpecialties({ specialty: 'Tim mạch' })).toBe('Tim mạch');
    expect(formatDoctorSpecialties({ specialty: null, specialties: [] })).toBe('Y học Gia đình');
  });

  it('DoctorDirectoryView does not crash .toLowerCase() when specialty is null and specialties[] is provided, and renders dynamic catalog specialties', async () => {
    const getCatalogsSpy = vi.spyOn(catalogsApi, 'getCatalogs').mockResolvedValue({
      facilityTiers: [],
      doctorClinicalTiers: [],
      doctorDegrees: [],
      doctorAcademicTitles: [],
      medicalSpecialties: [
        { id: 'spec-1', code: 'FAMILY_MEDICINE', nameVi: 'Y học gia đình', sortOrder: 1 },
        { id: 'spec-2', code: 'ONCOLOGY', nameVi: 'Ung bướu', sortOrder: 2 },
      ],
    });

    vi.spyOn(publicApi, 'getDoctors').mockResolvedValue({
      items: [
        {
          id: 'doc-1',
          doctorName: 'BS. Lê Minh',
          specialty: null as unknown as string,
          specialties: [{ id: 'spec-2', code: 'ONCOLOGY', nameVi: 'Ung bướu', isPrimary: true }],
          experienceYears: 10,
          facility: { id: 'f1', facilityName: 'BV Ung Bướu', address: 'TP. Hồ Chí Minh' },
        },
      ],
    });

    render(<DoctorDirectoryView />);

    await waitFor(() => {
      expect(getCatalogsSpy).toHaveBeenCalled();
    });

    expect(await screen.findByText('BS. Lê Minh')).toBeInTheDocument();
    expect(screen.getAllByText('Ung bướu').length).toBeGreaterThanOrEqual(1);

    // Trigger search filter (.toLowerCase() path) — must not crash
    const searchInput = screen.getByPlaceholderText(/Nhập tên bác sĩ/i);
    fireEvent.change(searchInput, { target: { value: 'ung bướu' } });
    expect(screen.getByText('BS. Lê Minh')).toBeInTheDocument();
  });

  it('loads Academic Titles/Degrees and Vietnam Provinces from real APIs instead of hardcoded lists', async () => {
    vi.spyOn(catalogsApi, 'getCatalogs').mockResolvedValue({
      facilityTiers: [],
      doctorClinicalTiers: [],
      doctorAcademicTitles: [
        { id: 'at-1', code: 'GS', nameVi: 'Giáo sư', sortOrder: 1 },
        { id: 'at-2', code: 'PGS', nameVi: 'Phó Giáo sư', sortOrder: 2 },
      ],
      doctorDegrees: [
        { id: 'dg-1', code: 'TS', nameVi: 'Tiến sĩ Y khoa', sortOrder: 1 },
        { id: 'dg-2', code: 'CKII', nameVi: 'Bác sĩ Chuyên khoa II', sortOrder: 2 },
      ],
      medicalSpecialties: [
        { id: 'spec-1', code: 'FAMILY_MEDICINE', nameVi: 'Y học gia đình', sortOrder: 1 },
      ],
    });

    vi.spyOn(matchingApi, 'getMatchingOptions').mockResolvedValue({
      areas: [
        { city: 'Thành phố Hà Nội', districts: ['Phường Bạch Mai'] },
        { city: 'Tỉnh Bắc Ninh', districts: ['Phường Kinh Bắc'] },
      ],
      ageGroups: [],
      careCategories: [],
      academicTitles: [],
    });

    const getDoctorsSpy = vi.spyOn(publicApi, 'getDoctors').mockResolvedValue({
      items: [],
    });

    render(<DoctorDirectoryView />);

    const titleSelect = await screen.findByLabelText(/Học hàm, học vị/i);
    const citySelect = await screen.findByLabelText(/Khu vực, tỉnh thành/i);

    fireEvent.click(titleSelect);
    const gsOption = await screen.findByRole('option', { name: 'Giáo sư' });
    fireEvent.click(gsOption);

    fireEvent.click(citySelect);
    const bacNinhOption = await screen.findByRole('option', { name: 'Tỉnh Bắc Ninh' });
    fireEvent.click(bacNinhOption);

    await waitFor(() => {
      expect(getDoctorsSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          academicTitle: 'GS',
          city: 'Tỉnh Bắc Ninh',
        }),
      );
    });
  });
});
