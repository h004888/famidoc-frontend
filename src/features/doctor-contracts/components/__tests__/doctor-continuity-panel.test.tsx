import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { DoctorContinuityPanel } from '../doctor-continuity-panel';

const mockListIncidents = vi.fn();
const mockReportIncident = vi.fn();
const mockDecideDoctorHandover = vi.fn();
const mockGetCareNeedsSummary = vi.fn();
const mockGetDoctorMe = vi.fn();

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    doctorContinuityApi: {
      ...actual.doctorContinuityApi,
      listIncidents: (...args: unknown[]) => mockListIncidents(...args),
      reportIncident: (...args: unknown[]) => mockReportIncident(...args),
      decideDoctorHandover: (...args: unknown[]) =>
        mockDecideDoctorHandover(...args),
    },
    contractsApi: {
      ...actual.contractsApi,
      getCareSummary: (...args: unknown[]) =>
        mockGetCareNeedsSummary(...args),
    },
    doctorsApi: {
      ...actual.doctorsApi,
      getDoctorMe: (...args: unknown[]) => mockGetDoctorMe(...args),
    },
  };
});

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  },
}));

describe('DoctorContinuityPanel (Task 4.2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDoctorMe.mockResolvedValue({
      id: 'doc-me',
      doctorName: 'BS Tôi',
      specialty: 'Y học gia đình',
      acceptingNewContracts: true,
    });
    mockListIncidents.mockResolvedValue({
      items: [
        {
          id: 'inc-1',
          incidentCode: 'INC-20261205-001',
          contractId: 'contract-1',
          facilityId: 'fac-1',
          originalDoctorId: 'doc-old',
          proposedDoctorId: 'doc-me',
          reasonCategory: 'ILLNESS',
          reasonDetail: 'Bác sĩ cũ bị ốm dài ngày',
          status: 'PENDING_DOCTOR_ACCEPT',
          slaDeadlineAt: '2026-12-07T00:00:00Z',
          isOverdue: false,
          proposalHistory: [],
          contract: {
            id: 'contract-1',
            contractNumber: 'HD-2026-001',
            contractStatus: 'ACTIVE',
            familyUnit: {
              representativeUser: { fullName: 'Anh Nguyễn Văn A' },
            },
          },
          originalDoctor: { doctorName: 'BS Trần Cũ' },
        },
      ],
      total: 1,
      page: 1,
      limit: 50,
      totalPages: 1,
    });
  });

  it('hiển thị yêu cầu nhận bàn giao và gọi API ACCEPT khi bác sĩ đồng ý tiếp nhận', async () => {
    mockDecideDoctorHandover.mockResolvedValue({
      id: 'inc-1',
      status: 'PENDING_FAMILY_CONSENT',
    });

    render(<DoctorContinuityPanel currentDoctorId="doc-me" />);

    expect(
      await screen.findByText(/Yêu cầu nhận bàn giao hợp đồng \(1\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Hộ gia đình Anh Nguyễn Văn A/i)).toBeInTheDocument();
    expect(screen.queryByText(/Hợp đồng #HD-2026-001/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/INC-20261205-001/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-accept-handover-inc-1'));

    await waitFor(() => {
      expect(mockDecideDoctorHandover).toHaveBeenCalledWith(
        'inc-1',
        expect.objectContaining({ decision: 'ACCEPT' }),
      );
    });
  });

  it('cho phép bác sĩ mở modal và gửi báo cáo sự cố bất khả kháng', async () => {
    mockReportIncident.mockResolvedValue({
      doctorId: 'doc-me',
      doctorName: 'BS Tôi',
      acceptingNewContracts: false,
      createdCount: 2,
      createdIncidents: [],
      skippedContractIds: [],
      ongoingEncounterWarnings: [],
    });

    render(<DoctorContinuityPanel currentDoctorId="doc-me" />);

    fireEvent.click(screen.getByTestId('btn-open-report-incident'));

    const textarea = await screen.findByLabelText(/Mô tả chi tiết tình trạng/i);
    fireEvent.change(textarea, {
      target: {
        value: 'Phải nhập viện điều trị nội trú trong 2 tuần tới',
      },
    });
    fireEvent.click(screen.getByTestId('btn-submit-report-incident'));

    await waitFor(() => {
      expect(mockReportIncident).toHaveBeenCalledWith(
        expect.objectContaining({
          reasonCategory: 'ILLNESS',
          reasonDetail: 'Phải nhập viện điều trị nội trú trong 2 tuần tới',
        }),
      );
    });
  });

  it('không hiển thị sự cố PENDING_DOCTOR_ACCEPT vào mục Yêu cầu nhận bàn giao nếu là BS gặp sự cố hoặc chưa xác định danh tính', async () => {
    render(<DoctorContinuityPanel currentDoctorId="doc-old" />);

    expect(
      await screen.findByText(/Hồ sơ điều phối thay thế của bạn \(1 hợp đồng\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Hộ gia đình Anh Nguyễn Văn A/i)).toBeInTheDocument();
    expect(screen.queryByText(/INC-20261205-001/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hợp đồng #HD-2026-001/i)).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('doctor-incoming-handovers'),
    ).not.toBeInTheDocument();
  });

  it('hiển thị danh sách hợp đồng ACTIVE sẽ bị ảnh hưởng trong modal Báo sự cố bất khả kháng', async () => {
    mockListIncidents.mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      limit: 50,
      totalPages: 1,
    });

    render(
      <DoctorContinuityPanel
        currentDoctorId="doc-me"
        activeContracts={[
          {
            id: 'c-1',
            contractNumber: 'MC-001',
            familyRepresentativeName: 'Nguyễn Minh Hiếu',
            packageName: 'Gói Chăm Sóc Cơ Bản',
          },
          {
            id: 'c-2',
            contractNumber: 'MC-002',
            familyRepresentativeName: 'Phạm Hiếu',
            packageName: 'Gói Chăm Sóc Nâng Cao',
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId('btn-open-report-incident'));

    expect(
      await screen.findByText(
        /Sẽ tạo 2 hồ sơ điều phối cho 2 hợp đồng đang hiệu lực bị ảnh hưởng/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Hộ Nguyễn Minh Hiếu/i)).toBeInTheDocument();
    expect(screen.getByText(/Hộ Phạm Hiếu/i)).toBeInTheDocument();
  });

  it('hiển thị bệnh mạn tính có cấu trúc (chronicConditions) trong modal Xem hồ sơ gia đình', async () => {
    mockGetCareNeedsSummary.mockResolvedValue({
      contractId: 'contract-1',
      contractNumber: 'HD-2026-001',
      packageName: 'Gói Chăm Sóc Toàn Diện',
      familyAddress: '123 Lê Lợi',
      members: [
        {
          patientId: 'pat-1',
          fullName: 'Ông Nguyễn Văn Phúc',
          age: 68,
          gender: 'MALE',
          relationshipToHead: 'Chủ hộ',
          chronicDiseases: null,
          chronicConditions: [
            {
              id: 'cc-1',
              conditionName: 'Tăng huyết áp',
              icd10Code: 'I10',
              clinicalStatus: 'ACTIVE',
            },
          ],
          allergies: [{ allergenName: 'Penicillin', severity: 'MODERATE' }],
          documents: [],
        },
      ],
    });

    render(<DoctorContinuityPanel currentDoctorId="doc-me" />);
    const inspectBtn = await screen.findByRole('button', {
      name: /Xem hồ sơ gia đình/i,
    });
    fireEvent.click(inspectBtn);

    expect(await screen.findByText(/Tăng huyết áp/i)).toBeInTheDocument();
    expect(screen.getByText(/I10/i)).toBeInTheDocument();
    expect(screen.getByText(/Penicillin/i)).toBeInTheDocument();
  });

  it('chặn gửi báo cáo sự cố dưới 10 ký tự và chặn từ chối bàn giao dưới 5 ký tự bằng lỗi inline', async () => {
    render(<DoctorContinuityPanel currentDoctorId="doc-me" />);

    await screen.findByText(/Yêu cầu nhận bàn giao hợp đồng \(1\)/i);

    // Kiểm tra modal báo sự cố: nhập < 10 ký tự -> chặn inline
    fireEvent.click(screen.getByTestId('btn-open-report-incident'));
    const reportTextarea = await screen.findByLabelText(/Mô tả chi tiết tình trạng/i);
    fireEvent.change(reportTextarea, { target: { value: 'Quá ngắn' } });
    fireEvent.click(screen.getByTestId('btn-submit-report-incident'));
    expect(screen.getByRole('alert')).toHaveTextContent(/tối thiểu 10 ký tự/i);
    expect(mockReportIncident).not.toHaveBeenCalled();

    // Đóng modal báo sự cố
    fireEvent.click(screen.getByRole('button', { name: /^Đóng$|^Hủy$/i }));

    // Kiểm tra modal từ chối bàn giao: nhập < 5 ký tự -> chặn inline
    fireEvent.click(screen.getByTestId('btn-reject-handover-inc-1'));
    const rejectTextarea = await screen.findByLabelText(/Lý do từ chối/i);
    fireEvent.change(rejectTextarea, { target: { value: 'Bận' } });
    fireEvent.click(screen.getByTestId('btn-confirm-reject-handover'));
    expect(screen.getByRole('alert')).toHaveTextContent(/tối thiểu 5 ký tự/i);
    expect(mockDecideDoctorHandover).not.toHaveBeenCalled();
  });

  it('hiển thị banner tạm ngưng nhận gia đình và vô hiệu hóa nút báo sự cố khi 0 HĐ hiệu lực và đã tạm ngưng', async () => {
    mockGetDoctorMe.mockResolvedValue({
      id: 'doc-me',
      doctorName: 'BS Tôi',
      specialty: 'Y học gia đình',
      acceptingNewContracts: false,
      unavailableReason: 'Nghỉ ốm đột xuất',
      unavailableSince: '2026-12-19T07:20:00Z',
    });
    mockListIncidents.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 50,
      totalPages: 1,
    });

    render(<DoctorContinuityPanel activeContracts={[]} />);

    const banner = await screen.findByTestId('doctor-paused-banner');
    expect(banner).toHaveTextContent('Tài khoản đang tạm ngưng nhận gia đình mới');
    expect(banner).toHaveTextContent('Nghỉ ốm đột xuất');
    expect(screen.getByTestId('btn-open-report-incident')).toBeDisabled();
  });

  it('giữ modal mở và hiển thị lỗi kèm nút Thử lại khi getCareSummary thất bại', async () => {
    mockGetCareNeedsSummary.mockRejectedValueOnce(
      new Error('Không có quyền truy cập hồ sơ gia đình.'),
    );

    render(<DoctorContinuityPanel currentDoctorId="doc-me" />);
    const inspectBtn = await screen.findByRole('button', {
      name: /Xem hồ sơ gia đình/i,
    });
    fireEvent.click(inspectBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Không có quyền truy cập hồ sơ gia đình.');
    expect(screen.getByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
  });
});
