import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { FamilyDoctorReplacementCard } from '../family-doctor-replacement-card';

const mockListIncidents = vi.fn();
const mockGetIncidentDetail = vi.fn();
const mockDecideFamilyReplacement = vi.fn();

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    doctorContinuityApi: {
      ...actual.doctorContinuityApi,
      listIncidents: (...args: unknown[]) => mockListIncidents(...args),
      getIncidentDetail: (...args: unknown[]) => mockGetIncidentDetail(...args),
      decideFamilyReplacement: (...args: unknown[]) =>
        mockDecideFamilyReplacement(...args),
    },
  };
});

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

describe('FamilyDoctorReplacementCard (Task 4.4)', () => {
  const hash = 'a'.repeat(64);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hiển thị banner bảo toàn bệnh án, hồ sơ BS thay thế, lịch hẹn ảnh hưởng và gọi API APPROVE kèm termsHash', async () => {
    const incidentDetail = {
      id: 'inc-fam-1',
      incidentCode: 'INC-FAM-001',
      contractId: 'contract-1',
      facilityId: 'fac-1',
      originalDoctorId: 'doc-old',
      proposedDoctorId: 'doc-new',
      reasonCategory: 'ILLNESS',
      reasonDetail: 'Bác sĩ phải nhập viện',
      status: 'PENDING_FAMILY_CONSENT',
      familyTermsHash: hash,
      slaDeadlineAt: '2026-12-07T00:00:00Z',
      isOverdue: false,
      proposalHistory: [],
      facility: { facilityName: 'Phòng khám Gia Đình A' },
      originalDoctor: { doctorName: 'BS Cũ' },
      proposedDoctor: {
        id: 'doc-new',
        doctorName: 'BS Mới Tương Đương',
        academicTitle: 'ThS.BS',
        specialty: 'Y học gia đình',
        experienceYears: 9,
        clinicalTier: 'SENIOR',
        ratingAvg: 4.9,
      },
      upcomingEncounters: [
        {
          id: 'enc-1',
          encounterType: 'HOME_VISIT',
          scheduledDate: '2026-12-15',
          slotWindow: 'MORNING',
          encounterStatus: 'CONFIRMED',
          needsReschedule: false,
          willConflictWithProposedDoctor: false,
        },
        {
          id: 'enc-2',
          encounterType: 'TELEHEALTH',
          scheduledDate: '2026-12-20',
          slotWindow: 'AFTERNOON',
          encounterStatus: 'CONFIRMED',
          needsReschedule: false,
          willConflictWithProposedDoctor: true,
        },
      ],
    };

    mockListIncidents.mockResolvedValue({
      items: [incidentDetail],
      total: 1,
      page: 1,
      limit: 5,
      totalPages: 1,
    });
    mockGetIncidentDetail.mockResolvedValue(incidentDetail);
    mockDecideFamilyReplacement.mockResolvedValue({
      ...incidentDetail,
      status: 'RESOLVED_REPLACED',
      replacementDoctor: { doctorName: 'BS Mới Tương Đương' },
    });

    const onReplaced = vi.fn();
    render(
      <FamilyDoctorReplacementCard
        contractId="contract-1"
        onReplaced={onReplaced}
      />,
    );

    expect(
      await screen.findByTestId('family-incident-warning-banner'),
    ).toBeInTheDocument();
    expect(screen.getByText(/BS Mới Tương Đương/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Trùng lịch BS mới — sẽ được ưu tiên dời lịch/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-family-approve-replacement'));

    await waitFor(() => {
      expect(mockDecideFamilyReplacement).toHaveBeenCalledWith('inc-fam-1', {
        decision: 'APPROVE',
        termsHash: hash,
      });
      expect(onReplaced).toHaveBeenCalled();
    });
  });

  it('hiển thị thẻ xác nhận đã thay đổi bác sĩ thân thiện sau khi RESOLVED_REPLACED (không lộ mã phụ lục / raw enum)', async () => {
    const resolvedDetail = {
      id: 'inc-fam-2',
      incidentCode: 'INC-FAM-002',
      contractId: 'contract-1',
      status: 'RESOLVED_REPLACED',
      reasonCategory: 'ILLNESS',
      reasonDetail: 'Ốm',
      slaDeadlineAt: '2026-12-07T00:00:00Z',
      isOverdue: false,
      proposalHistory: [],
      originalDoctor: { doctorName: 'BS Cũ' },
      replacementDoctor: { doctorName: 'BS Mới' },
      addendum: {
        id: 'add-1',
        addendumNumber: 'PL-BS-888888',
        addendumType: 'DOCTOR_REPLACEMENT',
        status: 'ACTIVE',
        termsHash: hash,
      },
      scheduleSyncSummary: {
        totalFutureEncounters: 2,
        transferredCount: 1,
        conflictCount: 1,
        transferredEncounterIds: ['e1'],
        conflictEncounterIds: ['e2'],
      },
    };
    mockListIncidents.mockResolvedValue({
      items: [resolvedDetail],
      total: 1,
      page: 1,
      limit: 5,
      totalPages: 1,
    });
    mockGetIncidentDetail.mockResolvedValue(resolvedDetail);

    render(<FamilyDoctorReplacementCard contractId="contract-1" />);

    expect(
      await screen.findByTestId('family-replacement-addendum-card'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Đã thay đổi bác sĩ phụ trách/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Không phát sinh chi phí/i)).toBeInTheDocument();
    expect(screen.queryByText(/DOCTOR_REPLACEMENT/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/PL-BS-888888/i)).not.toBeInTheDocument();
  });

  it('ẩn thẻ xác nhận RESOLVED_REPLACED khi showResolvedCard={false}', async () => {
    const resolvedDetail = {
      id: 'inc-fam-3',
      incidentCode: 'INC-FAM-003',
      contractId: 'contract-1',
      status: 'RESOLVED_REPLACED',
      reasonCategory: 'ILLNESS',
      reasonDetail: 'Ốm',
      slaDeadlineAt: '2026-12-07T00:00:00Z',
      isOverdue: false,
      proposalHistory: [],
      originalDoctor: { doctorName: 'BS Cũ' },
      replacementDoctor: { doctorName: 'BS Mới' },
      addendum: {
        id: 'add-2',
        addendumNumber: 'PL-BS-999999',
        addendumType: 'DOCTOR_REPLACEMENT',
        status: 'ACTIVE',
        termsHash: hash,
      },
    };
    mockListIncidents.mockResolvedValue({
      items: [resolvedDetail],
      total: 1,
      page: 1,
      limit: 5,
      totalPages: 1,
    });
    mockGetIncidentDetail.mockResolvedValue(resolvedDetail);

    render(
      <FamilyDoctorReplacementCard
        contractId="contract-1"
        showResolvedCard={false}
      />,
    );

    await waitFor(() => {
      expect(mockGetIncidentDetail).toHaveBeenCalledWith('inc-fam-3');
    });
    expect(
      screen.queryByTestId('family-replacement-addendum-card'),
    ).not.toBeInTheDocument();
  });

  const pendingConsent = {
    id: 'inc-fam-4',
    contractId: 'contract-1',
    status: 'PENDING_FAMILY_CONSENT',
    reasonCategory: 'ILLNESS',
    reasonDetail: 'Ốm',
    familyTermsHash: hash,
    proposalHistory: [],
    originalDoctor: { doctorName: 'BS Cũ' },
    proposedDoctor: { id: 'doc-new', doctorName: 'BS Mới' },
  };

  const openRejectDialog = async (onReplaced = vi.fn()) => {
    mockListIncidents.mockResolvedValue({ items: [pendingConsent] });
    mockGetIncidentDetail.mockResolvedValue(pendingConsent);
    mockDecideFamilyReplacement.mockResolvedValue(pendingConsent);
    render(
      <FamilyDoctorReplacementCard
        contractId="contract-1"
        onReplaced={onReplaced}
      />,
    );
    fireEvent.click(
      await screen.findByTestId('btn-family-reject-replacement'),
    );
    return onReplaced;
  };

  it('từ chối và chờ bác sĩ khác: gửi rejectAction WAIT_ANOTHER, lý do không bắt buộc', async () => {
    await openRejectDialog();
    fireEvent.click(screen.getByTestId('btn-family-confirm-reject'));

    await waitFor(() => {
      expect(mockDecideFamilyReplacement).toHaveBeenCalledWith('inc-fam-4', {
        decision: 'REJECT',
        rejectAction: 'WAIT_ANOTHER',
      });
    });
  });

  it('chấm dứt hợp đồng: bắt buộc lý do và xác nhận hệ quả, không nhắc hoàn tiền', async () => {
    const onReplaced = await openRejectDialog();
    fireEvent.click(screen.getByRole('radio', { name: 'Chấm dứt hợp đồng' }));
    expect(screen.queryByText(/hoàn tiền/i)).not.toBeInTheDocument();

    const submit = screen.getByTestId('btn-family-confirm-reject');
    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent('tối thiểu 10 ký tự');

    fireEvent.change(screen.getByLabelText(/Lý do chấm dứt/), {
      target: { value: 'Gia đình không muốn đổi bác sĩ' },
    });
    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent('xác nhận đã hiểu');
    expect(mockDecideFamilyReplacement).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(submit);
    await waitFor(() => {
      expect(mockDecideFamilyReplacement).toHaveBeenCalledWith('inc-fam-4', {
        decision: 'REJECT',
        rejectAction: 'TERMINATE',
        reason: 'Gia đình không muốn đổi bác sĩ',
      });
      expect(onReplaced).toHaveBeenCalled();
    });
  });
});
