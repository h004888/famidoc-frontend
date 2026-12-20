import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SubscriptionContractDetailView } from '../subscription-contract-detail-view';
import { contractsApi } from '@/lib/api';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/api', () => ({
  contractsApi: {
    getMedicalContractDetail: vi.fn(),
    cancelDraftContract: vi.fn(),
    cancelFamilyContract: vi.fn(),
    downloadSignedPdf: vi.fn(),
  },
}));

vi.mock('../contract-renewal-dialog', () => ({
  ContractRenewalDialog: () => null,
}));

vi.mock('../family-doctor-replacement-card', () => ({
  FamilyDoctorReplacementCard: () => null,
}));

const baseContractDetail = {
  id: 'ctr-active-1',
  contractNumber: 'MC-001',
  contractStatus: 'ACTIVE',
  startDate: '2026-01-01T00:00:00.000Z',
  endDate: '2027-01-01T00:00:00.000Z',
  totalAmount: 12000000,
  remainingHomeVisits: 2,
  remainingTelehealth: 5,
  servicePackage: {
    packageName: 'Gói Chăm Sóc Toàn Diện',
    periodicVisitsQuota: 4,
    telehealthQuota: 10,
    videoQuotaPolicy: 'FIXED',
    quotaPeriod: 'PER_TERM',
  },
  doctor: { id: 'doc-1', doctorName: 'BS. Nguyễn Văn A' },
  facility: { id: 'fac-1', facilityName: 'Phòng khám Gia Đình' },
  members: [],
  memberCount: 2,
  billingSnapshot: null,
};

describe('SubscriptionContractDetailView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hiển thị link Xem lịch khám tại nhà kỳ mới khi activeChildRenewal ở trạng thái PENDING_ACTIVATION', async () => {
    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValueOnce({
      ...baseContractDetail,
      activeChildRenewal: {
        id: 'ctr-renewal-1',
        contractNumber: 'MC-002',
        contractStatus: 'PENDING_ACTIVATION',
        startDate: '2027-01-02T00:00:00.000Z',
        endDate: '2028-01-02T00:00:00.000Z',
        holdExpiresAt: null,
      },
    } as any);

    render(<SubscriptionContractDetailView contractId="ctr-active-1" />);

    const card = await screen.findByTestId('active-child-renewal-card');
    expect(card).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Xem lịch khám tại nhà kỳ mới' });
    expect(link).toHaveAttribute('href', '/family/appointments');
  });

  it('không hiển thị link Xem lịch khám tại nhà kỳ mới khi activeChildRenewal ở trạng thái PENDING_PAYMENT', async () => {
    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValueOnce({
      ...baseContractDetail,
      activeChildRenewal: {
        id: 'ctr-renewal-1',
        contractNumber: 'MC-002',
        contractStatus: 'PENDING_PAYMENT',
        startDate: '2027-01-02T00:00:00.000Z',
        endDate: '2028-01-02T00:00:00.000Z',
        holdExpiresAt: '2026-12-30T00:00:00.000Z',
      },
    } as any);

    render(<SubscriptionContractDetailView contractId="ctr-active-1" />);

    await screen.findByTestId('active-child-renewal-card');
    expect(
      screen.queryByRole('link', { name: 'Xem lịch khám tại nhà kỳ mới' }),
    ).not.toBeInTheDocument();
  });
});
