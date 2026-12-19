import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { FacilityDetailView } from '../facility-detail-view';
import { publicApi, type PublicFacilityDto } from '@/lib/api';
import { mapPublicFacilityToCardItem } from '../../utils/facility-mapping';

vi.mock('@/lib/api', () => ({
  publicApi: {
    getFacilityDetail: vi.fn(),
    getFacilities: vi.fn(),
    getDoctors: vi.fn(),
  },
}));

vi.mock('@/features/landing', () => ({
  LandingHeader: () => <div data-testid="landing-header" />,
  LandingFooter: () => <div data-testid="landing-footer" />,
}));

const SAMPLE_FACILITY_DTO: PublicFacilityDto = {
  id: '386586b0-34a0-43f0-9c87-528983872698',
  facilityName: 'Bệnh viện Đại học Y Dược TP.HCM',
  facilityTier: 'CENTRAL',
  facilityTierName: 'Bệnh viện Tuyến Trung ương',
  totalActiveDoctors: 1,
  status: 'ACTIVE',
  licenseNumber: 'GPHĐ-001829/BYT-GPHĐ',
  taxCode: '0302839101',
  address: '215 Hồng Bàng, Phường 11, Quận 5, TP. Hồ Chí Minh',
  city: 'TP. Hồ Chí Minh',
  hotline: '1900 7178',
  phone: '028 3855 4269',
  contactEmail: 'bvdhyd@umc.edu.vn',
  websiteUrl: 'https://bvdaihoc.com.vn',
  imageUrl: '/images/medsev/home-one/4.jpg',
  specialties: [
    'Tim Mạch Can Thiệp',
    'Tiêu Hóa - Gan Mật',
    'Lão Khoa & Quản Trị Bệnh Mạn Tính',
    'Nhi Khoa',
    'Nội Tổng Quát',
    'Hồi Sức Cấp Cứu (ICU)',
  ],
  privileges: [
    'Lối đi tiếp đón ưu tiên FamiDoc Fast-Track',
    'Bảo lãnh viện phí trực tiếp và liên thông BHYT',
    'Đồng bộ dữ liệu xét nghiệm vào Bệnh án điện tử EMR FamiDoc',
  ],
  featuredDoctors: [
    {
      id: 'doc-01',
      doctorName: 'Nguyễn Văn Hoài',
      academicTitle: 'PGS. TS. Bác sĩ',
      specialty: 'Nội Tổng Quát & Y học Gia đình',
      avatarUrl: '/images/medsev/home-one/doctor/1.jpg',
    },
  ],
};

describe('FacilityDetailView Component with Full DTO', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders detailed fields (tier, status, specialties, hotline, featured doctors) without license/tax code or fake privileges', async () => {
    vi.mocked(publicApi.getFacilityDetail).mockResolvedValue(SAMPLE_FACILITY_DTO);

    render(<FacilityDetailView id="386586b0-34a0-43f0-9c87-528983872698" />);

    await waitFor(() => {
      // 1. Facility Name & Tier
      expect(screen.getByRole('heading', { level: 1, name: 'Bệnh viện Đại học Y Dược TP.HCM' })).toBeInTheDocument();
      expect(screen.getAllByText('Bệnh viện Tuyến Trung ương').length).toBeGreaterThan(0);

      // 2. Status
      expect(screen.getByText('Đối tác bảo trợ chính thức')).toBeInTheDocument();

      // 3. Specialties
      expect(screen.getByText('Tim Mạch Can Thiệp')).toBeInTheDocument();
      expect(screen.getByText('Tiêu Hóa - Gan Mật')).toBeInTheDocument();
      expect(screen.getByText('Hồi Sức Cấp Cứu (ICU)')).toBeInTheDocument();

      // 4. Contact & Hotline Action
      expect(screen.getByText('Hotline: 1900 7178')).toBeInTheDocument();
      expect(screen.getByText('028 3855 4269')).toBeInTheDocument();
      expect(screen.getByText('bvdhyd@umc.edu.vn')).toBeInTheDocument();

      // 5. Featured Doctors
      expect(screen.getByText('Nguyễn Văn Hoài')).toBeInTheDocument();
      expect(screen.getByText('PGS. TS. Bác sĩ')).toBeInTheDocument();
    });

    expect(screen.queryByText(/Giấy phép KCB/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Mã số thuế/i)).not.toBeInTheDocument();
    expect(screen.queryByText('GPHĐ-001829/BYT-GPHĐ')).not.toBeInTheDocument();
    expect(screen.queryByText('0302839101')).not.toBeInTheDocument();

    expect(screen.queryByText(/500\+ giường/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Đặc quyền hội viên FamiDoc/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Lối đi tiếp đón ưu tiên FamiDoc Fast-Track/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bảo lãnh viện phí trực tiếp/i)).not.toBeInTheDocument();
  });

  it('displays honest empty state without fake doctors, fake specialties, or nonexistent placeholder images when facility has zero active doctors', async () => {
    vi.mocked(publicApi.getFacilityDetail).mockResolvedValue({
      ...SAMPLE_FACILITY_DTO,
      specialties: [],
      totalActiveDoctors: 0,
      featuredDoctors: [],
    });
    vi.mocked(publicApi.getDoctors).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 10,
    } as any);

    const { container } = render(<FacilityDetailView id="386586b0-34a0-43f0-9c87-528983872698" />);

    expect(
      await screen.findByText('Cơ sở y tế hiện chưa có bác sĩ nào đang hoạt động trên hệ thống.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Danh sách chuyên khoa đang được cập nhật theo đội ngũ bác sĩ trực thuộc.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Tim Mạch Can Thiệp')).not.toBeInTheDocument();
    expect(screen.queryByText('Lão Khoa')).not.toBeInTheDocument();
    expect(screen.queryByText('Phạm Minh Đức')).not.toBeInTheDocument();
    expect(screen.queryByText('4.95 ★')).not.toBeInTheDocument();

    const imgs = Array.from(container.querySelectorAll('img'));
    for (const img of imgs) {
      expect(img.getAttribute('src')).not.toContain('facility-placeholder.jpg');
      expect(img.getAttribute('src')).not.toContain('doctor-placeholder.jpg');
    }
  });
});

describe('Ảnh đại diện cơ sở y tế', () => {
  it('dùng ảnh thật từ imageUrl, thiếu thì trả rỗng để hiển thị biểu tượng thay ảnh mẫu', () => {
    const url = 'https://media.example/facility.webp';
    expect(
      mapPublicFacilityToCardItem({ ...SAMPLE_FACILITY_DTO, imageUrl: url }).imageUrl,
    ).toBe(url);
    expect(
      mapPublicFacilityToCardItem({ ...SAMPLE_FACILITY_DTO, imageUrl: undefined }).imageUrl,
    ).toBe('');
  });
});
