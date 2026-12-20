import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FacilityTiersCrudTab } from '../facility-tiers-crud-tab';
import { DoctorTiersCrudTab } from '../doctor-tiers-crud-tab';
import { tierCatalogsApi } from '@/lib/api';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    tierCatalogsApi: {
      facilityPricingTiers: {
        list: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
      },
      doctorPricingGroups: {
        list: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
      },
      facilityTiers: {
        list: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
      },
      doctorDegrees: {
        list: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
      },
      doctorAcademicTitles: {
        list: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
      },
      doctorClinicalTiers: {
        list: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
      },
    },
  };
});

describe('Admin Tier CRUD Tabs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tierCatalogsApi.facilityPricingTiers.list).mockResolvedValue([
      {
        id: 'ft-1',
        code: 'STANDARD_CLINIC',
        nameVi: 'Phòng khám thông thường',
        description: null,
        isBase: true,
        sortOrder: 1,
        isActive: true,
      },
      {
        id: 'ft-2',
        code: 'CENTRAL',
        nameVi: 'CSYT tuyến trung ương',
        description: null,
        isBase: false,
        sortOrder: 4,
        isActive: true,
      },
    ]);
    vi.mocked(tierCatalogsApi.facilityTiers.list).mockResolvedValue([
      {
        id: 'cat-1',
        code: 'SPECIAL',
        nameVi: 'Bệnh viện Hạng Đặc biệt',
        hospitalGrade: 'SPECIAL',
        technicalLevel: 'SPECIALIZED',
        facilityCategory: 'HOSPITAL',
        ownershipType: 'PUBLIC',
        pricingTier: 'CENTRAL',
        sortOrder: 1,
        isActive: true,
        description: null,
      },
    ]);
    vi.mocked(tierCatalogsApi.doctorPricingGroups.list).mockResolvedValue([
      {
        id: 'dg-1',
        code: 'BASIC',
        nameVi: 'Bác sĩ đa khoa (BS)',
        description: null,
        rankOrder: 1,
        isBase: true,
        sortOrder: 1,
        isActive: true,
      },
    ]);
    vi.mocked(tierCatalogsApi.doctorDegrees.list).mockResolvedValue([
      {
        id: 'deg-1',
        code: 'BS',
        nameVi: 'Bác sĩ Đa khoa',
        shortName: 'BS',
        priceGroup: 'BASIC',
        sortOrder: 1,
        isActive: true,
        description: null,
      },
    ]);
    vi.mocked(tierCatalogsApi.doctorAcademicTitles.list).mockResolvedValue([]);
    vi.mocked(tierCatalogsApi.doctorClinicalTiers.list).mockResolvedValue([]);
  });

  it('hiển thị bảng bậc giá CSYT, khóa xóa bậc cơ bản và tạo mới bậc CSYT', async () => {
    vi.mocked(tierCatalogsApi.facilityPricingTiers.create).mockResolvedValue({
      id: 'ft-3',
      code: 'INTL',
      nameVi: 'Bệnh viện Quốc tế',
      description: null,
      isBase: false,
      sortOrder: 5,
      isActive: true,
    });
    const onMutated = vi.fn();
    render(<FacilityTiersCrudTab onMutated={onMutated} />);

    expect(await screen.findByText('Phòng khám thông thường')).toBeInTheDocument();
    expect(screen.queryByLabelText('Xóa Phòng khám thông thường')).toBeNull();
    expect(screen.getByLabelText('Xóa CSYT tuyến trung ương')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Thêm bậc CSYT/i }));
    fireEvent.change(screen.getByLabelText(/Mã bậc giá/i), {
      target: { value: 'INTL' },
    });
    fireEvent.change(screen.getByLabelText(/Tên hiển thị/i), {
      target: { value: 'Bệnh viện Quốc tế' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo mới' }));

    await waitFor(() => {
      expect(tierCatalogsApi.facilityPricingTiers.create).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'INTL', nameVi: 'Bệnh viện Quốc tế' }),
      );
      expect(onMutated).toHaveBeenCalled();
    });
  });

  it('hiển thị nhóm giá BS và các sub-tab danh mục bác sĩ', async () => {
    render(<DoctorTiersCrudTab />);
    expect((await screen.findAllByText('Bác sĩ đa khoa (BS)')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Bậc 1')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Học vị/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Học hàm/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Hạng lâm sàng/i })).toBeInTheDocument();
  });
});
