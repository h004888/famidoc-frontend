import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SubscriptionContractView } from '../subscription-contract-view';

const mockPush = vi.fn();
const mockGetMedicalContracts = vi.fn();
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
  });
});
