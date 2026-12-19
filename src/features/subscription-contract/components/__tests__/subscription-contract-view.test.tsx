import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SubscriptionContractView } from '../subscription-contract-view';

const mockPush = vi.fn();
const mockGetMedicalContracts = vi.fn();
const mockGetFamilyGateStatus = vi.fn();
const mockListIncidents = vi.fn();
const mockGetIncidentDetail = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    contractsApi: {
      ...actual.contractsApi,
      getMedicalContracts: (...args: unknown[]) =>
        mockGetMedicalContracts(...args),
      getFamilyGateStatus: (...args: unknown[]) =>
        mockGetFamilyGateStatus(...args),
    },
    doctorContinuityApi: {
      ...actual.doctorContinuityApi,
      listIncidents: (...args: unknown[]) => mockListIncidents(...args),
      getIncidentDetail: (...args: unknown[]) => mockGetIncidentDetail(...args),
    },
  };
});

describe('SubscriptionContractView (/family/subscription) — FamilyDoctorReplacementCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetFamilyGateStatus.mockResolvedValue(null);
  });

  it('hiển thị banner sự cố và card đồng thuận bác sĩ thay thế ngay đầu trang cho hợp đồng ACTIVE', async () => {
    mockGetMedicalContracts.mockResolvedValue([
      {
        id: 'contract-active-1',
        contractNumber: 'HD-ACTIVE-001',
        status: 'ACTIVE',
        contractStatus: 'ACTIVE',
        packageName: 'Gói Chăm Sóc Toàn Diện',
        packagePrice: 6000000,
        doctorName: 'BS Nguyễn Cũ',
        facilityName: 'Phòng khám Đa khoa A',
        membersCount: 4,
      },
    ]);
    mockListIncidents.mockResolvedValue({
      items: [{ id: 'inc-1' }],
      total: 1,
      page: 1,
      limit: 5,
      totalPages: 1,
    });
    mockGetIncidentDetail.mockResolvedValue({
      id: 'inc-1',
      incidentCode: 'INC-20261205-001',
      contractId: 'contract-active-1',
      facilityId: 'fac-1',
      originalDoctorId: 'doc-old',
      proposedDoctorId: 'doc-new',
      reasonCategory: 'ILLNESS',
      reasonDetail: 'Bác sĩ điều trị nội trú',
      status: 'PENDING_FAMILY_CONSENT',
      familyTermsHash: 'a'.repeat(64),
      slaDeadlineAt: '2026-12-07T00:00:00Z',
      isOverdue: false,
      proposalHistory: [],
      facility: { id: 'fac-1', userId: 'u-fac', facilityName: 'Phòng khám Đa khoa A' },
      originalDoctor: { doctorName: 'BS Nguyễn Cũ' },
      proposedDoctor: {
        id: 'doc-new',
        userId: 'u-doc-new',
        doctorName: 'BS Trần Mới',
        specialty: 'Y học gia đình',
        experienceYears: 10,
        clinicalTier: 'SENIOR',
        ratingAvg: 4.9,
      },
      upcomingEncounters: [],
    });

    render(<SubscriptionContractView />);

    expect(
      await screen.findByTestId('family-incident-warning-banner'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('family-replacement-consent-card'),
    ).toBeInTheDocument();
    expect(screen.getByText(/BS Trần Mới/i)).toBeInTheDocument();
    expect(screen.queryByText(/Mã hợp đồng/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/#HD-ACTIVE-001/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('open-contracts-quota-badge')).toHaveTextContent('1 gói đang mở');
    expect(screen.getByTestId('add-care-group-contract-btn')).toHaveAttribute('href', '/doctors');
  });

  it('hiển thị tên nhóm chăm sóc, chỉ báo 3 gói đang mở và vẫn mở nút đăng ký thêm gói không giới hạn', async () => {
    mockGetMedicalContracts.mockResolvedValue([
      {
        id: 'ctr-1',
        contractNumber: 'HD-001',
        careGroupName: 'Gia đình nhỏ Q.7',
        status: 'ACTIVE',
        contractStatus: 'ACTIVE',
        packageName: 'Gói Đồng hành',
        packagePrice: 3000000,
        doctorName: 'BS A',
        facilityName: 'PK A',
        membersCount: 2,
      },
      {
        id: 'ctr-2',
        contractNumber: 'HD-002',
        careGroupName: 'Bố mẹ Q.3',
        isProxyRegistration: true,
        homeVisitAddress: '20 Võ Văn Tần, Q.3',
        onSiteContactName: 'Ông Hùng',
        onSiteContactPhone: '0909888777',
        status: 'ACTIVE',
        contractStatus: 'ACTIVE',
        packageName: 'Gói Cao tuổi',
        packagePrice: 4000000,
        doctorName: 'BS B',
        facilityName: 'PK B',
        membersCount: 2,
      },
      {
        id: 'ctr-3',
        contractNumber: 'HD-003',
        careGroupName: 'Ông bà ngoại',
        status: 'PENDING_DOCTOR_REVIEW',
        contractStatus: 'PENDING_DOCTOR_REVIEW',
        packageName: 'Gói Cơ bản',
        packagePrice: 2000000,
        doctorName: 'BS C',
        facilityName: 'PK C',
        membersCount: 2,
      },
    ]);
    mockListIncidents.mockResolvedValue({ items: [], total: 0, page: 1, limit: 5, totalPages: 1 });

    render(<SubscriptionContractView />);

    expect(await screen.findByText('Bố mẹ Q.3')).toBeInTheDocument();
    expect(screen.getByText(/Điểm khám: 20 Võ Văn Tần, Q\.3/i)).toBeInTheDocument();
    expect(screen.getByText(/Người liên hệ: Ông Hùng · 0909888777/i)).toBeInTheDocument();
    expect(screen.getByTestId('open-contracts-quota-badge')).toHaveTextContent('3 gói đang mở');
    expect(screen.getByTestId('add-care-group-contract-btn')).toHaveAttribute('href', '/doctors');
  });

  it('tách card gói đang hoạt động với quyền lợi/nút thao tác và gom gói đã hủy vào lịch sử thu gọn được', async () => {
    mockGetMedicalContracts.mockResolvedValue([
      {
        id: 'ctr-cancelled-renewal',
        contractNumber: 'MC9B4C0',
        upgradedFromId: 'ctr-active-main',
        status: 'CANCELLED',
        contractStatus: 'CANCELLED',
        packageName: 'Gói thử',
        packagePrice: 540000,
        doctorName: 'BS. Nguyễn Minh Tuấn',
        facilityName: 'Bệnh viện Đa khoa Trung ương FamiDoc Special',
        membersCount: 1,
      },
      {
        id: 'ctr-active-main',
        contractNumber: 'MC8F2A1',
        status: 'ACTIVE',
        contractStatus: 'ACTIVE',
        packageName: 'Gói thử',
        packagePrice: 540000,
        doctorName: 'BS. Nguyễn Minh Tuấn',
        facilityName: 'Bệnh viện Đa khoa Trung ương FamiDoc Special',
        homeVisitAddress: 'Số 212 , Nếnh , Bắc Ninh',
        membersCount: 1,
        remainingHomeVisits: 2,
        totalHomeVisits: 2,
        remainingTelehealth: 3,
        totalTelehealth: 3,
      },
    ]);
    mockListIncidents.mockResolvedValue({ items: [], total: 0, page: 1, limit: 5, totalPages: 1 });

    render(<SubscriptionContractView />);

    const activeSection = await screen.findByTestId('active-contracts-section');
    const historySection = screen.getByTestId('history-contracts-section');

    expect(activeSection).toHaveTextContent('Gói đang hoạt động (1)');
    expect(activeSection).not.toHaveTextContent('MC8F2A1');
    expect(activeSection).toHaveTextContent('Còn 2 / 2 lượt');
    expect(activeSection).toHaveTextContent('Còn 3 / 3 lượt');
    expect(activeSection).toHaveTextContent('Điểm khám: Số 212, Nếnh, Bắc Ninh');
    expect(activeSection).toHaveTextContent('Xem chi tiết & PDF');
    expect(activeSection).toHaveTextContent('Gia hạn hợp đồng');
    expect(activeSection).toHaveTextContent('Hủy gói dịch vụ');

    expect(historySection).toHaveTextContent('Lịch sử gói & hợp đồng đã kết thúc (1)');
    expect(historySection).toHaveTextContent('Kỳ gia hạn');
    expect(historySection).toHaveTextContent('Đã hủy');

    fireEvent.click(screen.getByTestId('toggle-history-contracts-btn'));
    expect(screen.queryByText('MC9B4C0 · 540.000 đ · 1 thành viên')).not.toBeInTheDocument();
  });
});
