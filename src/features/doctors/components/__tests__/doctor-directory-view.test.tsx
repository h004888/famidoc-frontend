import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { DoctorDirectoryView } from '../doctor-directory-view';
import { publicApi } from '@/lib/api';
import { matchingApi } from '@/lib/api/matching.api';

vi.mock('@/lib/api', () => ({
  publicApi: {
    getDoctors: vi.fn(),
    getFacilities: vi.fn(),
    getPackageDetail: vi.fn(),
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

describe('DoctorDirectoryView Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/doctors');
    }
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn();
    }
    vi.mocked(publicApi.getFacilities).mockResolvedValue([]);
    vi.mocked(matchingApi.getMatchingOptions).mockResolvedValue({
      areas: [
        { city: 'Hà Nội', districts: [] },
        { city: 'TP. Hồ Chí Minh', districts: [] },
      ],
      ageGroups: [],
      careCategories: [],
      academicTitles: [],
    });
  });

  it('renders doctors from API and does not depend on cchnNumber', async () => {
    vi.mocked(publicApi.getDoctors).mockResolvedValue({
      items: [
        {
          id: 'doc-real-1',
          doctorName: 'BS. Lê Thị Bích',
          academicTitle: 'ThS.BS',
          specialty: 'Y học Gia đình & Nội Tổng Quát',
          ratingAvg: 4.88,
          totalReviews: 88,
          isAvailable: true,
          avatarUrl: 'https://images.unsplash.com/doctor-real-1',
          facility: {
            id: 'fac-1',
            facilityName: 'Bệnh viện Bạch Mai',
            address: 'Hà Nội',
          },
        },
      ],
      pagination: {
        page: 1,
        pageSize: 9,
        totalRecords: 1,
        totalPages: 1,
      },
    });

    render(<DoctorDirectoryView />);

    await waitFor(() => {
      expect(screen.getByText('BS. Lê Thị Bích')).toBeInTheDocument();
      expect(screen.getByText('Bệnh viện Bạch Mai')).toBeInTheDocument();
      expect(screen.getByText('ThS.BS')).toBeInTheDocument();
    });

    expect(screen.queryByText(/CCHN/i)).not.toBeInTheDocument();
  });

  it('triggers publicApi.getDoctors with city when city filter changes', async () => {
    vi.mocked(publicApi.getDoctors).mockResolvedValue({
      items: [],
      pagination: { page: 1, pageSize: 9, totalRecords: 0, totalPages: 1 },
    });

    render(<DoctorDirectoryView />);

    const citySelect = await screen.findByLabelText(/Khu vực, tỉnh thành/i);
    fireEvent.click(citySelect);
    const hanoiOption = await screen.findByRole('option', { name: 'Hà Nội' });
    fireEvent.click(hanoiOption);

    await waitFor(() => {
      expect(publicApi.getDoctors).toHaveBeenCalledWith(
        expect.objectContaining({ city: 'Hà Nội' })
      );
    });
  });

  it('renders skeleton cards while loading and does not render mock doctors initially', async () => {
    let resolvePromise!: (value: unknown) => void;
    const pendingPromise = new Promise((resolve) => {
      resolvePromise = resolve;
    });

    vi.mocked(publicApi.getDoctors).mockReturnValue(pendingPromise as never);

    render(<DoctorDirectoryView />);

    // 1. Should render skeleton container and cards
    expect(screen.getByTestId('doctors-skeleton-grid')).toBeInTheDocument();
    const skeletons = screen.getAllByTestId('doctor-skeleton');
    expect(skeletons.length).toBeGreaterThanOrEqual(6);

    // 2. Should NOT render any mock doctor names
    expect(screen.queryByText('Nguyễn Văn Hoài')).not.toBeInTheDocument();
    expect(screen.queryByText('Trần Thị Thu Trang')).not.toBeInTheDocument();

    // 3. When API resolves, skeleton disappears and real doctor appears
    resolvePromise({
      items: [
        {
          id: 'doc-real-99',
          doctorName: 'BS. Triệu Tuấn Anh',
          academicTitle: 'BS.CKII',
          specialty: 'Tim Mạch',
          ratingAvg: 4.95,
          totalReviews: 120,
          isAvailable: true,
          avatarUrl: 'https://images.unsplash.com/doc-real-99',
          facility: {
            id: 'fac-99',
            facilityName: 'Bệnh viện Chợ Rẫy',
          },
        },
      ],
      pagination: { page: 1, pageSize: 9, totalRecords: 1, totalPages: 1 },
    });

    await waitFor(() => {
      expect(screen.queryByTestId('doctors-skeleton-grid')).not.toBeInTheDocument();
      expect(screen.getByText('BS. Triệu Tuấn Anh')).toBeInTheDocument();
    });
  });

  it('does NOT render the removed top tabs and matching wizard link (Design Feedback Items 1, 2, 3)', async () => {
    vi.mocked(publicApi.getDoctors).mockResolvedValue({
      items: [],
      pagination: { page: 1, pageSize: 9, totalRecords: 0, totalPages: 1 },
    });

    render(<DoctorDirectoryView />);

    await waitFor(() => {
      // Item 1: Button "Đội ngũ Bác sĩ" should not be rendered
      const doctorTabBtn = screen.queryByRole('button', { name: /Đội ngũ Bác sĩ/i });
      expect(doctorTabBtn).toBeNull();

      // Item 2: Link "Mạng lưới Cơ sở Y tế" should not be rendered
      const facilitiesLink = screen.queryByRole('link', { name: /Mạng lưới Cơ sở Y tế/i });
      expect(facilitiesLink).toBeNull();

      // Item 3: Link "Gợi ý Bác sĩ Phù hợp" should not be rendered
      const matchingWizardLink = screen.queryByRole('link', { name: /Gợi ý Bác sĩ Phù hợp/i });
      expect(matchingWizardLink).toBeNull();

      // Verify 4 search/filter fields are present and integrated into form
      expect(screen.getByPlaceholderText(/Nhập tên bác sĩ hoặc cơ sở y tế/i)).toBeInTheDocument();
      expect(screen.getAllByRole('combobox').length).toBe(3);
      expect(screen.getAllByText('Tất cả học hàm, học vị').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Tất cả chuyên khoa').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Tất cả tỉnh thành').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('displays rating, experienceYears, slot status badge and local fallback avatar', async () => {
    vi.mocked(publicApi.getDoctors).mockResolvedValue({
      items: [
        {
          id: 'doc-1',
          doctorName: 'BS. Nguyễn An',
          academicTitle: 'ThS.BS',
          specialty: 'Y học gia đình',
          experienceYears: 12,
          ratingAvg: 4.9,
          totalReviews: 25,
          remainingSlots: 3,
          maxPanelCapacity: 5,
          isQuotaFull: false,
          avatarUrl: null,
          facility: { id: 'f1', facilityName: 'PK A', address: 'Hà Nội' },
        },
        {
          id: 'doc-2',
          doctorName: 'BS. Trần Bình',
          academicTitle: 'BS.CKII',
          specialty: 'Nội khoa',
          experienceYears: 18,
          ratingAvg: 5.0,
          totalReviews: 40,
          remainingSlots: 0,
          maxPanelCapacity: 5,
          isQuotaFull: true,
          avatarUrl: null,
          facility: { id: 'f2', facilityName: 'PK B', address: 'Đà Nẵng' },
        },
      ],
      pagination: { page: 1, pageSize: 6, totalRecords: 2, totalPages: 1 },
    });

    render(<DoctorDirectoryView />);

    await waitFor(() => {
      expect(screen.getByText('BS. Nguyễn An')).toBeInTheDocument();
      expect(screen.getByText('4.9')).toBeInTheDocument();
      expect(screen.getByText('(25)')).toBeInTheDocument();
      expect(screen.getByText('12 năm KN')).toBeInTheDocument();
      expect(screen.getByTestId('doctor-slot-status-doc-1')).toHaveTextContent('Còn 3/5 suất gia đình');
      expect(screen.getByTestId('doctor-slot-status-doc-2')).toHaveTextContent('Đã kín lịch');
    });

    const fallbackAvatar = screen.getByLabelText('BS. Nguyễn An');
    expect(fallbackAvatar).toHaveTextContent('NA');
    expect(document.querySelector('img[src*="/images/medsev/"]')).toBeNull();
  });

  it('toggles onlyAvailable filter and calls publicApi.getDoctors with onlyAvailable=true', async () => {
    vi.mocked(publicApi.getDoctors).mockResolvedValue({
      items: [],
      pagination: { page: 1, pageSize: 6, totalRecords: 0, totalPages: 1 },
    });

    render(<DoctorDirectoryView />);

    const toggleBtn = screen.getByRole('button', { name: /Còn nhận hộ gia đình/i });
    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(publicApi.getDoctors).toHaveBeenCalledWith(
        expect.objectContaining({ onlyAvailable: true, page: 1 })
      );
    });
  });

  it('shows error alert with retry button when API fails instead of fake mock IDs', async () => {
    vi.mocked(publicApi.getDoctors).mockRejectedValueOnce(new Error('Network error'));

    render(<DoctorDirectoryView />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Không thể tải danh sách bác sĩ');
      expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    });

    expect(screen.queryByText('Nguyễn Văn Hoài')).not.toBeInTheDocument();
  });

  it('loads and displays packageName in selected-package-banner when packageId is provided', async () => {
    vi.mocked(publicApi.getDoctors).mockResolvedValue({
      items: [],
      pagination: { page: 1, pageSize: 6, totalRecords: 0, totalPages: 1 },
    });
    vi.mocked(publicApi.getPackageDetail).mockResolvedValue({
      id: 'pkg-uuid-1',
      packageCode: 'GOLD',
      packageName: 'Gói Gia Đình Vàng',
      durationMonths: 12,
      basePrice: 5000000,
      periodicVisitsQuota: 6,
      telehealthQuota: 12,
      maxMembers: 6,
      includedMembers: 4,
      additionalMemberMonthlyPrice: 100000,
      quotaPeriod: 'YEARLY',
    });

    render(<DoctorDirectoryView packageId="pkg-uuid-1" />);

    await waitFor(() => {
      expect(screen.getByTestId('selected-package-banner')).toHaveTextContent('Gói Gia Đình Vàng');
    });
  });

  it('không tự sinh câu giới thiệu khi bác sĩ chưa có bio', async () => {
    vi.mocked(publicApi.getDoctors).mockResolvedValue({
      items: [
        { id: 'doc-no-bio', doctorName: 'Lê Không Bio', specialty: 'Y học gia đình' },
      ],
      total: 1,
    } as never);

    render(<DoctorDirectoryView />);

    expect((await screen.findAllByText(/Lê Không Bio/)).length).toBeGreaterThan(0);
    expect(
      screen.queryByText(/chăm sóc sức khỏe ban đầu\./),
    ).not.toBeInTheDocument();
  });

  it('hiển thị link /doctors/matching khi danh sách trống hoặc bác sĩ đã kín lịch', async () => {
    vi.mocked(publicApi.getDoctors).mockResolvedValueOnce({
      items: [],
      pagination: { page: 1, pageSize: 6, totalRecords: 0, totalPages: 1 },
    });

    const { unmount } = render(<DoctorDirectoryView packageId="GOLD" initialMembers={4} />);

    const emptyMatchingLink = await screen.findByRole('link', {
      name: /Ghép đôi bác sĩ tự động/i,
    });
    expect(emptyMatchingLink).toHaveAttribute('href', '/doctors/matching?packageId=GOLD&members=4');

    unmount();

    vi.mocked(publicApi.getDoctors).mockResolvedValueOnce({
      items: [
        {
          id: 'doc-full',
          doctorName: 'BS. Kín Lịch',
          specialty: 'Nội tổng quát',
          isQuotaFull: true,
          remainingSlots: 0,
          maxPanelCapacity: 5,
        },
      ],
      pagination: { page: 1, pageSize: 6, totalRecords: 1, totalPages: 1 },
    });

    render(<DoctorDirectoryView packageId="GOLD" initialMembers={4} />);

    const quotaMatchingLink = await screen.findByRole('link', {
      name: /Hoặc ghép đôi tự động ngay/i,
    });
    expect(quotaMatchingLink).toHaveAttribute('href', '/doctors/matching?packageId=GOLD&members=4');
  });
});
