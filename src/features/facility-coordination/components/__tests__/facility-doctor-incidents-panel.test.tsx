import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { FacilityDoctorIncidentsPanel } from '../facility-doctor-incidents-panel';

const mockListIncidents = vi.fn();
const mockListCandidates = vi.fn();
const mockProposeReplacement = vi.fn();
const mockEscalateNoReplacement = vi.fn();
const mockUpdateDoctorAvailability = vi.fn();
const mockGetFacilityDoctors = vi.fn();
const mockWithdrawProposal = vi.fn();
const mockCloseDoctorResumed = vi.fn();

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    doctorContinuityApi: {
      ...actual.doctorContinuityApi,
      listIncidents: (...args: unknown[]) => mockListIncidents(...args),
      listCandidates: (...args: unknown[]) => mockListCandidates(...args),
      withdrawProposal: (...args: unknown[]) => mockWithdrawProposal(...args),
      closeDoctorResumed: (...args: unknown[]) => mockCloseDoctorResumed(...args),
      proposeReplacement: (...args: unknown[]) =>
        mockProposeReplacement(...args),
      escalateNoReplacement: (...args: unknown[]) =>
        mockEscalateNoReplacement(...args),
      updateDoctorAvailability: (...args: unknown[]) =>
        mockUpdateDoctorAvailability(...args),
    },
    doctorsApi: {
      ...actual.doctorsApi,
      getFacilityDoctors: (...args: unknown[]) =>
        mockGetFacilityDoctors(...args),
    },
  };
});

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

describe('FacilityDoctorIncidentsPanel (Task 4.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetFacilityDoctors.mockResolvedValue([
      { id: 'doc-old', doctorName: 'BS Cũ', specialty: 'Y học gia đình' },
    ]);
    mockListIncidents.mockResolvedValue({
      items: [
        {
          id: 'inc-fac-1',
          incidentCode: 'INC-FAC-001',
          contractId: 'contract-1',
          facilityId: 'fac-1',
          originalDoctorId: 'doc-old',
          reasonCategory: 'ILLNESS',
          reasonDetail: 'Bác sĩ ốm dài ngày',
          status: 'OPEN',
          slaDeadlineAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
          isOverdue: false,
          proposalHistory: [],
          contract: {
            id: 'contract-1',
            contractNumber: 'HD-FAC-001',
            contractStatus: 'ACTIVE',
            familyUnit: { representativeUser: { fullName: 'Chị Lan' } },
          },
          originalDoctor: {
            id: 'doc-old',
            doctorName: 'BS Cũ',
            acceptingNewContracts: false,
          },
        },
      ],
      total: 1,
      page: 1,
      limit: 50,
      totalPages: 1,
    });
  });

  it('tải ứng viên cùng CSYT kèm cảnh báo trùng lịch và gửi đề xuất thay thế', async () => {
    mockListCandidates.mockResolvedValue({
      incidentId: 'inc-fac-1',
      contractId: 'contract-1',
      originalDoctorTier: 'STANDARD',
      totalFutureEncounters: 2,
      candidates: [
        {
          id: 'doc-new',
          doctorName: 'BS Mới',
          academicTitle: 'ThS.BS',
          specialty: 'Y học gia đình',
          experienceYears: 10,
          clinicalTier: 'SENIOR',
          ratingAvg: 4.9,
          totalReviews: 12,
          activePanelCount: 2,
          maxPanelCapacity: 10,
          remainingSlots: 8,
          isTierEquivalentOrHigher: true,
          conflictCount: 1,
          conflictDates: ['2026-12-20'],
          totalFutureEncounters: 2,
        },
      ],
    });
    mockProposeReplacement.mockResolvedValue({
      id: 'inc-fac-1',
      status: 'PENDING_DOCTOR_ACCEPT',
    });

    render(<FacilityDoctorIncidentsPanel />);

    expect(await screen.findByText(/Hộ gia đình Chị Lan/i)).toBeInTheDocument();
    expect(screen.queryByText(/#HD-FAC-001/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/INC-FAC-001/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('btn-open-propose-inc-fac-1'));

    expect(
      await screen.findByText(/dự kiến trùng 1 lịch hẹn \(2026-12-20\)/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-submit-propose-doctor'));

    await waitFor(() => {
      expect(mockProposeReplacement).toHaveBeenCalledWith(
        'inc-fac-1',
        expect.objectContaining({ doctorId: 'doc-new' }),
      );
    });
  });

  it('cho phép CSYT khôi phục trạng thái nhận hợp đồng mới của bác sĩ', async () => {
    mockUpdateDoctorAvailability.mockResolvedValue({
      id: 'doc-old',
      acceptingNewContracts: true,
    });

    render(<FacilityDoctorIncidentsPanel />);
    const restoreBtn = await screen.findByTestId('btn-restore-doctor-doc-old');
    fireEvent.click(restoreBtn);

    await waitFor(() => {
      expect(mockUpdateDoctorAvailability).toHaveBeenCalledWith(
        'doc-old',
        expect.objectContaining({ acceptingNewContracts: true }),
      );
    });
  });

  it('tự chọn và khóa đúng bác sĩ phụ trách khi truyền assignedDoctorId trong trang chi tiết hợp đồng', async () => {
    render(
      <FacilityDoctorIncidentsPanel
        contractId="contract-1"
        assignedDoctorId="doc-old"
      />,
    );
    await screen.findByText(/Hộ gia đình Chị Lan/i);

    fireEvent.click(screen.getByTestId('btn-facility-report-incident'));
    const doctorSelect = (await screen.findByLabelText(
      /Chọn bác sĩ gặp sự cố/i,
    )) as HTMLSelectElement;
    expect(doctorSelect.value).toBe('doc-old');
    expect(doctorSelect).toBeDisabled();
  });

  it('không hiển thị mã phụ lục khi sự cố đã bàn giao cho bác sĩ thay thế', async () => {
    mockListIncidents.mockResolvedValueOnce({
      items: [
        {
          id: 'inc-fac-2',
          incidentCode: 'INC-FAC-002',
          contractId: 'contract-2',
          facilityId: 'fac-1',
          originalDoctorId: 'doc-old',
          replacementDoctorId: 'doc-new',
          reasonCategory: 'ILLNESS',
          reasonDetail: 'Phải nằm viện',
          status: 'RESOLVED_REPLACED',
          slaDeadlineAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
          isOverdue: false,
          proposalHistory: [],
          contract: {
            id: 'contract-2',
            contractNumber: 'MC3712C3A3EA6846568893F81EB8C5C20F',
            contractStatus: 'ACTIVE',
            familyUnit: {
              representativeUser: { fullName: 'Nguyễn Minh Hiếu' },
            },
          },
          originalDoctor: { id: 'doc-old', doctorName: 'Vũ Thị Trang' },
          replacementDoctor: { id: 'doc-new', doctorName: 'Phan Văn Cường' },
          addendum: { addendumNumber: 'PL-BS-41769840' },
        },
      ],
      total: 1,
      page: 1,
      limit: 50,
      totalPages: 1,
    });

    render(<FacilityDoctorIncidentsPanel />);

    expect(
      await screen.findByText(/Hộ gia đình Nguyễn Minh Hiếu/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Phan Văn Cường/i)).toBeInTheDocument();
    expect(screen.queryByText(/Phụ lục/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/PL-BS-41769840/i)).not.toBeInTheDocument();
  });

  it('hiển thị đúng formatSlaCountdown (còn giờ/phút, quá hạn SLA, và dấu gạch khi thiếu hạn) và chặn báo cáo sự cố < 10 ký tự', async () => {
    mockListIncidents.mockResolvedValueOnce({
      items: [
        {
          id: 'inc-sla-future',
          incidentCode: 'INC-SLA-1',
          contractId: 'contract-1',
          facilityId: 'fac-1',
          originalDoctorId: 'doc-old',
          reasonCategory: 'ILLNESS',
          reasonDetail: 'Nghỉ ốm',
          status: 'OPEN',
          slaDeadlineAt: new Date(Date.now() + 5 * 3600_000 + 25 * 60_000).toISOString(),
          isOverdue: false,
          proposalHistory: [],
          contract: {
            id: 'contract-1',
            contractNumber: 'HD-1',
            contractStatus: 'ACTIVE',
            familyUnit: { representativeUser: { fullName: 'Hộ Còn Hạn' } },
          },
          originalDoctor: { id: 'doc-old', doctorName: 'BS Cũ' },
        },
        {
          id: 'inc-sla-past',
          incidentCode: 'INC-SLA-2',
          contractId: 'contract-2',
          facilityId: 'fac-1',
          originalDoctorId: 'doc-old',
          reasonCategory: 'ACCIDENT',
          reasonDetail: 'Tai nạn',
          status: 'OPEN',
          slaDeadlineAt: new Date(Date.now() - 3600_000).toISOString(),
          isOverdue: true,
          proposalHistory: [],
          contract: {
            id: 'contract-2',
            contractNumber: 'HD-2',
            contractStatus: 'ACTIVE',
            familyUnit: { representativeUser: { fullName: 'Hộ Quá Hạn' } },
          },
          originalDoctor: { id: 'doc-old', doctorName: 'BS Cũ' },
        },
      ],
      total: 2,
      page: 1,
      limit: 50,
      totalPages: 1,
    });

    render(
      <FacilityDoctorIncidentsPanel
        contractId="contract-1"
        assignedDoctorId="doc-old"
      />,
    );

    expect(await screen.findByText(/Hộ gia đình Hộ Còn Hạn/i)).toBeInTheDocument();
    expect(screen.getByText(/Còn 5h 2[345]p/i)).toBeInTheDocument();
    expect(screen.getByText(/Đã quá hạn SLA/i)).toBeInTheDocument();

    // Kiểm tra validation modal báo sự cố: < 10 ký tự -> chặn inline
    fireEvent.click(screen.getByTestId('btn-facility-report-incident'));
    const detailTextarea = await screen.findByLabelText(/Mô tả chi tiết/i);
    fireEvent.change(detailTextarea, { target: { value: 'Quá ngắn' } });
    fireEvent.click(screen.getByTestId('btn-submit-facility-report'));
    expect(screen.getByRole('alert')).toHaveTextContent(/tối thiểu 10 ký tự/i);
  });

  const incidentWith = (status: string) => ({
    items: [
      {
        id: 'inc-act',
        contractId: 'contract-1',
        originalDoctorId: 'doc-old',
        reasonCategory: 'ILLNESS',
        reasonDetail: 'Ốm',
        status,
        slaDeadlineAt: '2026-01-01T00:00:00Z',
        isOverdue: false,
        proposalHistory: [],
      },
    ],
  });

  it('PENDING_DOCTOR_ACCEPT: rút đề xuất và đóng hồ sơ gọi đúng API', async () => {
    mockListIncidents.mockResolvedValue(incidentWith('PENDING_DOCTOR_ACCEPT'));
    mockWithdrawProposal.mockResolvedValue({});
    mockCloseDoctorResumed.mockResolvedValue({});
    render(<FacilityDoctorIncidentsPanel />);

    fireEvent.click(await screen.findByTestId('btn-withdraw-proposal-inc-act'));
    fireEvent.click(screen.getByTestId('btn-incident-action-confirm'));
    await waitFor(() => {
      expect(mockWithdrawProposal).toHaveBeenCalledWith('inc-act', {});
    });

    fireEvent.click(await screen.findByTestId('btn-close-resumed-inc-act'));
    fireEvent.change(screen.getByLabelText(/Ghi chú đóng hồ sơ/), {
      target: { value: 'Bác sĩ đã hồi phục' },
    });
    fireEvent.click(screen.getByTestId('btn-incident-action-confirm'));
    await waitFor(() => {
      expect(mockCloseDoctorResumed).toHaveBeenCalledWith('inc-act', {
        note: 'Bác sĩ đã hồi phục',
      });
    });
  });

  it('PENDING_FAMILY_CONSENT quá hạn: không hiển thị nhãn quá hạn và không có nút rút/đóng', async () => {
    mockListIncidents.mockResolvedValue(incidentWith('PENDING_FAMILY_CONSENT'));
    render(<FacilityDoctorIncidentsPanel />);

    await screen.findByTestId('facility-incident-card-inc-act');
    expect(screen.queryByText(/quá hạn/i)).toBeNull();
    expect(screen.queryByTestId('btn-withdraw-proposal-inc-act')).toBeNull();
    expect(screen.queryByTestId('btn-close-resumed-inc-act')).toBeNull();
  });

  it('hiển thị bác sĩ thuộc cơ sở đang tạm ngưng không có sự cố mở và cho phép khôi phục nhận HĐ', async () => {
    mockListIncidents.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 50,
      totalPages: 1,
    });
    mockGetFacilityDoctors.mockResolvedValue([
      {
        id: 'doc-paused',
        doctorName: 'BS Trần Thị B',
        specialty: 'Nhi khoa',
        onboardingStatus: 'ACTIVE',
        acceptingNewContracts: false,
        unavailableReason: 'Nghỉ ốm đột xuất',
        unavailableSince: '2026-12-19T07:20:00Z',
        activePanelCount: 0,
      },
      {
        id: 'doc-suspended',
        doctorName: 'BS Đình Chỉ',
        specialty: 'Nội khoa',
        onboardingStatus: 'SUSPENDED',
        acceptingNewContracts: false,
        activePanelCount: 0,
      },
    ]);
    mockUpdateDoctorAvailability.mockResolvedValue({
      id: 'doc-paused',
      acceptingNewContracts: true,
    });

    render(<FacilityDoctorIncidentsPanel />);

    expect(await screen.findByTestId('facility-paused-doctors-section')).toBeInTheDocument();
    expect(screen.getByText(/BS Trần Thị B/)).toBeInTheDocument();
    expect(screen.queryByText(/BS Đình Chỉ/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-restore-paused-doctor-doc-paused'));
    await waitFor(() => {
      expect(mockUpdateDoctorAvailability).toHaveBeenCalledWith(
        'doc-paused',
        expect.objectContaining({ acceptingNewContracts: true }),
      );
    });
  });
});
