import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { AdminDoctorIncidentsPanel } from '../admin-doctor-incidents-panel';

const mockListIncidents = vi.fn();
const mockReportIncident = vi.fn();
const mockUpdateDoctorAvailability = vi.fn();
const mockGetAdminDoctors = vi.fn();
const mockTerminateContract = vi.fn();
const mockCloseDoctorResumed = vi.fn();

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    doctorContinuityApi: {
      ...actual.doctorContinuityApi,
      listIncidents: (...args: unknown[]) => mockListIncidents(...args),
      reportIncident: (...args: unknown[]) => mockReportIncident(...args),
      terminateContract: (...args: unknown[]) => mockTerminateContract(...args),
      closeDoctorResumed: (...args: unknown[]) => mockCloseDoctorResumed(...args),
      updateDoctorAvailability: (...args: unknown[]) =>
        mockUpdateDoctorAvailability(...args),
    },
    doctorsApi: {
      ...actual.doctorsApi,
      getAdminDoctors: (...args: unknown[]) => mockGetAdminDoctors(...args),
    },
  };
});

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

describe('AdminDoctorIncidentsPanel (Task 4.5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAdminDoctors.mockResolvedValue([
      {
        id: 'doc-1',
        doctorName: 'BS Nguyễn Văn A',
        specialty: 'Y học gia đình',
        facilityName: 'PK Gia Đình A',
      },
    ]);
    mockListIncidents.mockResolvedValue({
      items: [
        {
          id: 'inc-adm-1',
          incidentCode: 'INC-ADM-001',
          contractId: 'contract-1',
          facilityId: 'fac-1',
          originalDoctorId: 'doc-1',
          reasonCategory: 'ILLNESS',
          reasonDetail: 'Ốm nặng nhập viện',
          status: 'ESCALATED_NO_REPLACEMENT',
          slaDeadlineAt: '2026-12-01T00:00:00Z',
          isOverdue: true,
          proposalHistory: [],
          contract: { contractNumber: 'HD-ADM-001' },
          facility: { facilityName: 'PK Gia Đình A' },
          originalDoctor: {
            doctorName: 'BS Nguyễn Văn A',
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

  it('hiển thị danh sách sự cố kèm cảnh báo quá hạn SLA và cho phép lọc theo trạng thái', async () => {
    render(<AdminDoctorIncidentsPanel />);

    expect(await screen.findByText('INC-ADM-001')).toBeInTheDocument();
    expect(screen.getAllByText(/Quá hạn SLA/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByTestId('admin-incident-filter-OVERDUE'));

    await waitFor(() => {
      expect(mockListIncidents).toHaveBeenCalledWith(
        expect.objectContaining({ overdueOnly: true }),
      );
    });
  });

  it('cho phép Admin báo sự cố khẩn cấp thay bác sĩ', async () => {
    mockReportIncident.mockResolvedValue({
      doctorId: 'doc-1',
      doctorName: 'BS Nguyễn Văn A',
      acceptingNewContracts: false,
      createdCount: 1,
      createdIncidents: [],
      skippedContractIds: [],
      ongoingEncounterWarnings: [],
    });

    render(<AdminDoctorIncidentsPanel />);
    await screen.findByText('INC-ADM-001');

    fireEvent.click(screen.getByTestId('btn-admin-emergency-report'));

    const select = await screen.findByLabelText(/Chọn bác sĩ/i);
    fireEvent.change(select, { target: { value: 'doc-1' } });

    const detail = screen.getByLabelText(/Mô tả chi tiết/i);
    fireEvent.change(detail, {
      target: { value: 'Bác sĩ bị đình chỉ hành nghề khẩn cấp theo yêu cầu sở y tế' },
    });

    fireEvent.click(screen.getByTestId('btn-admin-submit-emergency-report'));

    await waitFor(() => {
      expect(mockReportIncident).toHaveBeenCalledWith(
        expect.objectContaining({
          doctorId: 'doc-1',
          reasonCategory: 'SUSPENSION',
        }),
      );
    });
  });

  const incidentWith = (status: string, isOverdue = false) => ({
    items: [
      {
        id: 'inc-act',
        incidentCode: 'INC-ACT-001',
        contractId: 'contract-1',
        originalDoctorId: 'doc-1',
        reasonCategory: 'ILLNESS',
        reasonDetail: 'Ốm',
        status,
        slaDeadlineAt: '2026-01-01T00:00:00Z',
        isOverdue,
        proposalHistory: [],
      },
    ],
  });

  it('hồ sơ ESCALATED: chấm dứt hợp đồng và đóng hồ sơ gọi đúng API', async () => {
    mockListIncidents.mockResolvedValue(incidentWith('ESCALATED_NO_REPLACEMENT'));
    mockTerminateContract.mockResolvedValue({});
    mockCloseDoctorResumed.mockResolvedValue({});
    render(<AdminDoctorIncidentsPanel />);

    fireEvent.click(await screen.findByTestId('btn-terminate-contract-inc-act'));
    fireEvent.click(screen.getByTestId('btn-incident-action-confirm'));
    expect(screen.getByRole('alert')).toHaveTextContent('tối thiểu 10 ký tự');
    fireEvent.change(screen.getByLabelText(/Lý do chấm dứt/), {
      target: { value: 'Không còn bác sĩ phù hợp' },
    });
    fireEvent.click(screen.getByTestId('btn-incident-action-confirm'));
    await waitFor(() => {
      expect(mockTerminateContract).toHaveBeenCalledWith('inc-act', {
        reason: 'Không còn bác sĩ phù hợp',
      });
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

  it('PENDING_FAMILY_CONSENT quá hạn: không có badge quá hạn và không có nút thao tác', async () => {
    mockListIncidents.mockResolvedValue(incidentWith('PENDING_FAMILY_CONSENT'));
    render(<AdminDoctorIncidentsPanel />);

    await screen.findByText('INC-ACT-001');
    // Chỉ còn nút bộ lọc "Quá hạn SLA", không có badge trên dòng hồ sơ.
    expect(screen.getAllByText(/Quá hạn SLA/i)).toHaveLength(1);
    expect(screen.queryByTestId('btn-terminate-contract-inc-act')).toBeNull();
    expect(screen.queryByTestId('btn-close-resumed-inc-act')).toBeNull();
  });

  it('hiển thị bác sĩ ACTIVE đang tạm ngưng không có sự cố mở, loại trừ SUSPENDED và cho phép mở lại', async () => {
    mockListIncidents.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 50,
      totalPages: 1,
    });
    mockGetAdminDoctors.mockResolvedValue([
      {
        id: 'doc-paused',
        doctorName: 'BS Trần Thị B',
        specialty: 'Nhi khoa',
        facilityName: 'PK Tâm An',
        onboardingStatus: 'ACTIVE',
        acceptingNewContracts: false,
        unavailableReason: 'Nghỉ ốm đột xuất',
        unavailableSince: '2026-12-19T07:20:00Z',
        activePanelCount: 0,
      },
      {
        id: 'doc-suspended',
        doctorName: 'BS Hoàng Văn F',
        specialty: 'Nội khoa',
        facilityName: 'PK Tâm An',
        onboardingStatus: 'SUSPENDED',
        acceptingNewContracts: false,
        unavailableReason: 'Đình chỉ công tác',
        activePanelCount: 0,
      },
    ]);
    mockUpdateDoctorAvailability.mockResolvedValue({
      id: 'doc-paused',
      acceptingNewContracts: true,
    });

    render(<AdminDoctorIncidentsPanel />);

    expect(await screen.findByTestId('admin-paused-doctors-section')).toBeInTheDocument();
    expect(screen.getByText('BS Trần Thị B')).toBeInTheDocument();
    expect(screen.getByText('Nghỉ ốm đột xuất')).toBeInTheDocument();
    expect(screen.queryByText('BS Hoàng Văn F')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-reopen-paused-doctor-doc-paused'));
    await waitFor(() => {
      expect(mockUpdateDoctorAvailability).toHaveBeenCalledWith(
        'doc-paused',
        expect.objectContaining({ acceptingNewContracts: true }),
      );
    });
  });

  it('chặn gửi báo cáo trùng lặp khi bác sĩ 0 HĐ hiệu lực đã tạm ngưng', async () => {
    mockListIncidents.mockResolvedValue({ items: [], total: 0, page: 1, limit: 50, totalPages: 1 });
    mockGetAdminDoctors.mockResolvedValue([
      {
        id: 'doc-paused',
        doctorName: 'BS Trần Thị B',
        specialty: 'Nhi khoa',
        facilityName: 'PK Tâm An',
        onboardingStatus: 'ACTIVE',
        acceptingNewContracts: false,
        activePanelCount: 0,
      },
    ]);

    render(<AdminDoctorIncidentsPanel />);
    await screen.findByTestId('admin-paused-doctors-section');
    fireEvent.click(screen.getByTestId('btn-admin-emergency-report'));
    fireEvent.change(await screen.findByLabelText(/Chọn bác sĩ/i), {
      target: { value: 'doc-paused' },
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/đã ở trạng thái tạm ngưng/i);
    expect(screen.getByTestId('btn-admin-submit-emergency-report')).toBeDisabled();
  });

  it('hiển thị cảnh báo trước khi gửi nếu bác sĩ đang có hợp đồng chờ ký/thanh toán/kích hoạt', async () => {
    mockListIncidents.mockResolvedValue({ items: [], total: 0, page: 1, limit: 50, totalPages: 1 });
    mockGetAdminDoctors.mockResolvedValue([
      {
        id: 'doc-pending',
        doctorName: 'BS Có HĐ Chờ',
        specialty: 'Nhi khoa',
        facilityName: 'PK Tâm An',
        onboardingStatus: 'ACTIVE',
        acceptingNewContracts: true,
        activePanelCount: 0,
        pendingContractCount: 2,
      },
    ]);

    render(<AdminDoctorIncidentsPanel />);
    fireEvent.click(await screen.findByTestId('btn-admin-emergency-report'));
    fireEvent.change(await screen.findByLabelText(/Chọn bác sĩ/i), {
      target: { value: 'doc-pending' },
    });

    expect(screen.getByTestId('admin-report-pending-warning')).toHaveTextContent(
      /2 hợp đồng chờ ký\/thanh toán\/kích hoạt/i,
    );
  });
});
