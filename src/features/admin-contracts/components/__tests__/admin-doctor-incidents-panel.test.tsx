import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { AdminDoctorIncidentsPanel } from '../admin-doctor-incidents-panel';

const mockListIncidents = vi.fn();
const mockReportIncident = vi.fn();
const mockUpdateDoctorAvailability = vi.fn();
const mockGetAdminDoctors = vi.fn();

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    doctorContinuityApi: {
      ...actual.doctorContinuityApi,
      listIncidents: (...args: unknown[]) => mockListIncidents(...args),
      reportIncident: (...args: unknown[]) => mockReportIncident(...args),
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
});
