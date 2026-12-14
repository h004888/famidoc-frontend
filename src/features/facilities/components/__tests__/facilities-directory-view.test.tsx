import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { FacilitiesDirectoryView } from '../facilities-directory-view';
import { publicApi } from '@/lib/api';
import { matchingApi } from '@/lib/api/matching.api';

if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/facilities',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/api', () => ({
  publicApi: {
    getFacilitiesPage: vi.fn(),
  },
}));

vi.mock('@/lib/api/matching.api', () => ({
  matchingApi: {
    getMatchingOptions: vi.fn(),
  },
}));

vi.mock('@/features/landing', () => ({
  LandingHeader: () => <div data-testid="landing-header" />,
  LandingFooter: () => <div data-testid="landing-footer" />,
}));

const MOCK_PAGE_1_ITEMS = [
  {
    id: 'fac-hmu',
    facilityName: 'Phòng khám Đa khoa Đại học Y Hà Nội - HMU Clinic',
    licenseNumber: '00456/BYT-GPHĐ',
    address: 'Số 1 Tôn Thất Tùng, Phường Kim Liên, Quận Đống Đa, Hà Nội',
    hotline: '+842438523798',
    facilityTier: 'CENTRAL' as const,
    technicalLevel: 'SPECIALIZED' as const,
    facilityTierName: 'Bệnh viện Tuyến Trung ương',
    totalActiveDoctors: 4,
    specialties: ['Nội tổng quát', 'Tim mạch', 'Nhi khoa', 'Da liễu'],
  },
  {
    id: 'fac-umc',
    facilityName: 'Bệnh viện Đại học Y Dược TP.HCM',
    licenseNumber: 'GPHĐ-001829/BYT-GPHĐ',
    address: '215 Hồng Bàng, Phường 11, Quận 5, TP. Hồ Chí Minh',
    hotline: '1900 7178',
    facilityTier: 'PROVINCIAL' as const,
    technicalLevel: 'BASIC' as const,
    facilityTierName: 'Bệnh viện Tuyến tỉnh',
    totalActiveDoctors: 0,
    specialties: [],
  },
];

describe('FacilitiesDirectoryView Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(matchingApi.getMatchingOptions).mockResolvedValue({
      areas: [
        { city: 'Hà Nội', wards: [] },
        { city: 'TP. Hồ Chí Minh', wards: [] },
      ],
    } as never);
  });

  it('renders facilities with real tier, doctor count, and clean Hero/card content without fake data', async () => {
    vi.mocked(publicApi.getFacilitiesPage).mockResolvedValue({
      items: MOCK_PAGE_1_ITEMS,
      pagination: { page: 1, pageSize: 6, totalRecords: 2, totalPages: 1 },
    });

    render(<FacilitiesDirectoryView />);

    await waitFor(() => {
      expect(screen.getByText('Phòng khám Đa khoa Đại học Y Hà Nội - HMU Clinic')).toBeInTheDocument();
      expect(screen.getByText('Bệnh viện Đại học Y Dược TP.HCM')).toBeInTheDocument();
    });

    expect(screen.getByText('Bệnh viện Tuyến Trung ương')).toBeInTheDocument();
    expect(screen.getByText('Cấp chuyên sâu')).toBeInTheDocument();
    expect(screen.getByText('4 bác sĩ')).toBeInTheDocument();
    expect(screen.getByText('Nội tổng quát')).toBeInTheDocument();
    expect(screen.getByText('+1 chuyên khoa')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Xem 4 bác sĩ/i })).not.toBeInTheDocument();
    expect(screen.getAllByText('+842438523798')).toHaveLength(1);

    expect(screen.getByText('Bệnh viện Tuyến tỉnh')).toBeInTheDocument();
    expect(screen.getByText('Cấp cơ bản')).toBeInTheDocument();
    expect(screen.getByText('Chưa có bác sĩ')).toBeInTheDocument();
    expect(
      screen.getByText('Chưa có chuyên khoa cập nhật (chưa có bác sĩ).')
    ).toBeInTheDocument();
    expect(screen.getAllByText('1900 7178')).toHaveLength(1);

    expect(screen.queryByText(/Bên C/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/24\/7 \(Cấp cứu & Ngoại trú\)/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Cơ sở đối tác')).not.toBeInTheDocument();
    expect(screen.queryByText(/Đặc quyền hội viên FamiDoc/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/FamiDoc Fast-Track/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bảo lãnh viện phí/i)).not.toBeInTheDocument();
  });

  it('triggers server-side filtering for city, facilityTier, and onlyWithDoctors', async () => {
    vi.mocked(publicApi.getFacilitiesPage).mockResolvedValue({
      items: MOCK_PAGE_1_ITEMS,
      pagination: { page: 1, pageSize: 6, totalRecords: 2, totalPages: 1 },
    });

    render(<FacilitiesDirectoryView />);

    await waitFor(() => {
      expect(publicApi.getFacilitiesPage).toHaveBeenCalledWith({
        search: undefined,
        city: undefined,
        facilityTier: undefined,
        onlyWithDoctors: undefined,
        page: 1,
        limit: 6,
      });
    });

    const cityTrigger = screen.getByLabelText('Lọc theo tỉnh thành');
    fireEvent.click(cityTrigger);
    fireEvent.click(await screen.findByRole('option', { name: 'Hà Nội' }));

    await waitFor(() => {
      expect(publicApi.getFacilitiesPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ city: 'Hà Nội', page: 1, limit: 6 })
      );
    });

    const tierTrigger = screen.getByLabelText('Lọc theo hạng cơ sở y tế');
    fireEvent.click(tierTrigger);
    fireEvent.click(await screen.findByRole('option', { name: /CSYT tuyến trung ương/i }));

    await waitFor(() => {
      expect(publicApi.getFacilitiesPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ city: 'Hà Nội', facilityTier: 'CENTRAL', page: 1, limit: 6 })
      );
    });

    const onlyDoctorsCheckbox = screen.getByLabelText('Chỉ hiện cơ sở có bác sĩ gia đình');
    fireEvent.click(onlyDoctorsCheckbox);

    await waitFor(() => {
      expect(publicApi.getFacilitiesPage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          city: 'Hà Nội',
          facilityTier: 'CENTRAL',
          onlyWithDoctors: true,
          page: 1,
          limit: 6,
        })
      );
    });
  });

  it('supports server-side pagination across pages beyond 10 items', async () => {
    const page1Items = Array.from({ length: 6 }, (_, i) => ({
      id: `fac-${i + 1}`,
      facilityName: `Bệnh viện Cơ sở ${i + 1}`,
      licenseNumber: `GPHĐ-00${i + 1}/BYT`,
      address: `Địa chỉ số ${i + 1}, Hà Nội`,
      hotline: `090000000${i}`,
      facilityTier: 'PROVINCIAL' as const,
      totalActiveDoctors: 2,
    }));

    const page2Items = [
      {
        id: 'fac-7',
        facilityName: 'Bệnh viện Cơ sở 7',
        licenseNumber: 'GPHĐ-007/BYT',
        address: 'Địa chỉ số 7, Hà Nội',
        hotline: '0900000007',
        facilityTier: 'PROVINCIAL' as const,
        totalActiveDoctors: 1,
      },
    ];

    vi.mocked(publicApi.getFacilitiesPage)
      .mockResolvedValueOnce({
        items: page1Items,
        pagination: { page: 1, pageSize: 6, totalRecords: 35, totalPages: 6 },
      })
      .mockResolvedValueOnce({
        items: page2Items,
        pagination: { page: 2, pageSize: 6, totalRecords: 35, totalPages: 6 },
      });

    render(<FacilitiesDirectoryView />);

    await waitFor(() => {
      expect(screen.getByText('Bệnh viện Cơ sở 1')).toBeInTheDocument();
      expect(screen.getByText('Hiển thị 6 trong tổng 35 cơ sở y tế')).toBeInTheDocument();
      expect(screen.getByText('Trang 1 / 6')).toBeInTheDocument();
    });

    const page2Button = screen.getByRole('button', { name: 'Chuyển đến trang 2' });
    fireEvent.click(page2Button);

    await waitFor(() => {
      expect(publicApi.getFacilitiesPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2, limit: 6 })
      );
      expect(screen.getByText('Bệnh viện Cơ sở 7')).toBeInTheDocument();
      expect(screen.getByText('Trang 2 / 6')).toBeInTheDocument();
    });
  });

  it('displays error state with retry button when API request fails', async () => {
    vi.mocked(publicApi.getFacilitiesPage)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        items: MOCK_PAGE_1_ITEMS,
        pagination: { page: 1, pageSize: 6, totalRecords: 2, totalPages: 1 },
      });

    render(<FacilitiesDirectoryView />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/Không thể tải danh sách cơ sở y tế/i)).toBeInTheDocument();
    });

    const retryButton = screen.getByRole('button', { name: 'Thử lại' });
    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(screen.getByText('Phòng khám Đa khoa Đại học Y Hà Nội - HMU Clinic')).toBeInTheDocument();
    });
  });

  it('validates facility name search input and prevents invalid queries from calling API', async () => {
    vi.mocked(publicApi.getFacilitiesPage).mockResolvedValue({
      items: MOCK_PAGE_1_ITEMS,
      pagination: { page: 1, pageSize: 6, totalRecords: 2, totalPages: 1 },
    });

    render(<FacilitiesDirectoryView />);

    await waitFor(() => {
      expect(publicApi.getFacilitiesPage).toHaveBeenCalledTimes(1);
    });

    const searchInput = screen.getByPlaceholderText('Tìm theo tên cơ sở y tế...');

    // Invalid special characters
    fireEvent.change(searchInput, { target: { value: 'Bệnh viện <script>' } });
    expect(searchInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Từ khóa chỉ được chứa chữ cái, số và các ký tự hợp lệ'
    );

    // Wait past debounce to confirm invalid query does not call API
    await new Promise((r) => setTimeout(r, 350));
    expect(publicApi.getFacilitiesPage).toHaveBeenCalledTimes(1);

    // Valid Vietnamese facility name with extra spaces
    fireEvent.change(searchInput, { target: { value: '  Đại học   Y Hà Nội  ' } });
    expect(searchInput).toHaveAttribute('aria-invalid', 'false');

    await waitFor(() => {
      expect(publicApi.getFacilitiesPage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'Đại học Y Hà Nội',
          page: 1,
          limit: 6,
        })
      );
    });
  });
});
