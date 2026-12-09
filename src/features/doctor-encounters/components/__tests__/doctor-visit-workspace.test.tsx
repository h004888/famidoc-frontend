import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DoctorVisitWorkspace } from '../doctor-visit-workspace';
import { encountersApi } from '@/lib/api/encounters.api';
import { medicalBooksApi } from '@/lib/api/medical-books.api';
import { icd10Api } from '@/lib/api/icd10.api';

vi.mock('@/lib/api/icd10.api', () => ({
  icd10Api: {
    search: vi.fn(),
  },
}));

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    getEncounterDetail: vi.fn(),
    completeEncounter: vi.fn(),
    updateParticipantAttendance: vi.fn(),
  },
}));

vi.mock('@/lib/api/medical-books.api', () => ({
  medicalBooksApi: {
    visit: vi.fn(),
    saveDraft: vi.fn(),
    confirm: vi.fn(),
  },
}));

vi.mock('@/lib/api/patients.api', () => ({
  patientsApi: {
    addMemberVitalSign: vi.fn(),
    updateMedicalHistory: vi.fn(),
  },
}));

const baseEncounter = {
  id: 'enc-ws-1',
  contractId: 'con-1',
  doctorId: 'doc-1',
  encounterType: 'HOME_VISIT',
  category: 'PERIODIC_ROUTINE',
  scheduledDate: '2099-12-31',
  scheduledTime: '08:30:00',
  slotWindow: 'MORNING',
  encounterStatus: 'IN_PROGRESS',
  familyConfirmedArrivalAt: '2026-11-25T01:35:00.000Z',
  doctorCompletedAt: null,
  recordOverdueAt: null,
  participants: [{ id: 'part-1', patientId: 'pat-1', attendanceStatus: 'PLANNED' }],
  clinicalEmrs: [],
  contract: {
    id: 'con-1',
    familyRepresentativeName: 'Nguyễn Văn An',
    familyRepresentativePhone: '0901234567',
    familyUnit: {
      id: 'fam-1',
      familyName: 'Gia đình Nguyễn Văn An',
      homeAddress: '123 Nguyễn Trãi, Q.1',
      representativeUser: { id: 'rep-1', fullName: 'Nguyễn Văn An' },
    },
    members: [
      {
        id: 'cm-1',
        patientId: 'pat-1',
        patient: {
          id: 'pat-1',
          fullName: 'Nguyễn Văn An',
          allergies: ['Penicillin'],
          chronicDiseases: ['Tăng huyết áp'],
        },
      },
    ],
  },
};

describe('DoctorVisitWorkspace + MemberExamWizard (4-step auto-save DB)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValue(structuredClone(baseEncounter) as any);
    vi.mocked(medicalBooksApi.visit).mockResolvedValue({
      id: 'enc-ws-1',
      encounterType: 'HOME_VISIT',
      scheduledDate: '2026-11-25',
      scheduledTime: '08:30:00',
      doctorName: 'BS. Minh',
      isFinalized: false,
      finalizedAt: null,
      patient: {
        id: 'pat-1',
        fullName: 'Nguyễn Văn An',
        dateOfBirth: '1990-01-01',
        relationshipToHead: 'SELF',
        familyId: 'fam-1',
      },
      exam: null,
      vitals: null,
      recipient: { id: 'rep-1', name: 'Chủ hộ' },
      prescription: null,
    });
    vi.mocked(medicalBooksApi.saveDraft).mockResolvedValue({
      encounterId: 'enc-ws-1',
      emrId: 'emr-draft-1',
      isFinalized: false,
      savedAt: '2026-11-25T09:00:00Z',
    });
    vi.mocked(medicalBooksApi.confirm).mockResolvedValue({
      encounterId: 'enc-ws-1',
      finalizedAt: '2026-11-25T09:05:00Z',
    });
    vi.mocked(encountersApi.completeEncounter).mockResolvedValue({
      ...baseEncounter,
      encounterStatus: 'COMPLETED',
      doctorCompletedAt: '2026-11-25T09:10:00Z',
    } as any);
  });

  it('mặc định hiển thị HouseholdVisitOverview (kể cả hộ 1 người), đi qua MS 15/BV1 lưu nháp DB, chốt hồ sơ rồi hoàn tất ca khám sang VisitCompletionSummary', async () => {
    vi.mocked(icd10Api.search).mockResolvedValue([
      {
        code: 'I10',
        nameVi: 'Tăng huyết áp vô căn',
        nameEn: 'Essential hypertension',
        chapter: 'IX',
        daggerAsterisk: null,
        allowedAsPrimary: true,
        longTermEligible: true,
      },
    ]);

    vi.mocked(encountersApi.updateParticipantAttendance).mockResolvedValue({
      encounterId: 'enc-ws-1',
      patientId: 'pat-1',
      attendanceStatus: 'PRESENT',
      absenceReason: null,
    });

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);

    // 1. Mặc định hiển thị HouseholdVisitOverview; chưa điểm danh thì nút Khám bị khóa
    expect(await screen.findByText(/Danh sách thành viên hộ gia đình \(1\)/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Khám$/i })[0]).toBeDisabled();

    // Điểm danh Có mặt rồi mới mở nút Khám
    fireEvent.click(screen.getAllByRole('button', { name: /^Có mặt$/i })[0]);
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /^Khám$/i })[0]).not.toBeDisabled();
    });

    // 2. Bấm Khám -> vào phiếu khám MS 15/BV1 (không còn tab Sổ cũ / tablist)
    fireEvent.click(screen.getAllByRole('button', { name: /^Khám$/i })[0]);
    expect(await screen.findByText(/I\. Hỏi bệnh/i)).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Sổ cũ/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: /Hồ sơ thành viên/i })).not.toBeInTheDocument();

    // Chưa nhập thông tin bắt buộc -> báo lỗi khi bấm Xác nhận trang khám (bệnh chính ICD-10 không bắt buộc)
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(screen.getByText(/Vui lòng nhập lý do khám/i)).toBeInTheDocument();
    expect(screen.queryByText(/Vui lòng chọn bệnh chính từ danh mục ICD-10/i)).not.toBeInTheDocument();

    // 3. Nhập đủ thông tin và chọn ICD-10 I10 -> Lưu nháp
    fireEvent.change(screen.getByLabelText(/Lý do khám/i), {
      target: { value: 'Đau đầu, chóng mặt nhẹ' },
    });
    fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), {
      target: { value: 'Huyết áp 145/90 mmHg, tim đều' },
    });
    fireEvent.change(screen.getByLabelText(/Kế hoạch điều trị/i), {
      target: { value: 'Theo dõi huyết áp tại nhà' },
    });
    fireEvent.change(screen.getByLabelText(/Bệnh chính \(ICD-10\)/i), {
      target: { value: 'I10' },
    });
    fireEvent.click(await screen.findByRole('option', { name: /I10/i }));
    fireEvent.change(screen.getByLabelText(/Huyết áp tâm thu/i), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText(/Huyết áp tâm trương/i), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText(/Nhịp tim/i), { target: { value: '75' } });
    fireEvent.change(screen.getByLabelText(/Nhiệt độ/i), { target: { value: '36.8' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));
    await waitFor(() => {
      expect(medicalBooksApi.saveDraft).toHaveBeenCalledWith(
        'enc-ws-1',
        expect.objectContaining({
          patientId: 'pat-1',
          exam: expect.objectContaining({
            chiefComplaint: 'Đau đầu, chóng mặt nhẹ',
            icd10Code: 'I10',
          }),
        }),
      );
    });

    // Cập nhật mock getEncounterDetail sau khi chốt hồ sơ
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValue({
      ...baseEncounter,
      participants: [{ id: 'part-1', patientId: 'pat-1', attendanceStatus: 'EXAMINED' }],
      clinicalEmrs: [{ id: 'emr-1', patientId: 'pat-1', isFinalized: true }],
    } as any);

    // 4. Bấm Xác nhận trang khám -> gọi medicalBooksApi.confirm và quay về Hub
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

    await waitFor(() => {
      expect(medicalBooksApi.confirm).toHaveBeenCalledWith(
        'enc-ws-1',
        expect.objectContaining({
          patientId: 'pat-1',
          confirmed: true,
          exam: expect.objectContaining({ icd10Code: 'I10' }),
        }),
      );
    });

    expect(await screen.findByText(/Danh sách thành viên hộ gia đình \(1\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/✓ Đã chốt hồ sơ/i).length).toBeGreaterThanOrEqual(1);

    // 5. Bấm Hoàn tất ca khám -> xác nhận modal -> gọi completeEncounter -> VisitCompletionSummary
    fireEvent.click(screen.getByRole('button', { name: /✓ Hoàn tất ca khám cho cả gia đình/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận hoàn tất/i }));

    await waitFor(() => {
      expect(encountersApi.completeEncounter).toHaveBeenCalledWith('enc-ws-1', {
        lateCompletionReason: undefined,
      });
    });

    expect(
      await screen.findByText(/Tổng hợp kết quả khám từng thành viên/i),
    ).toBeInTheDocument();
    const backLinks = screen.getAllByRole('link', { name: /Quay về Lịch trực & Ca khám/i });
    expect(backLinks[0]).toHaveAttribute('href', '/doctor/timetable');
  });

  it('Task 11: hiển thị wizard-skeleton khi visit đang tải và mount wizard với dữ liệu sau khi resolve', async () => {
    let resolveVisit!: (val: any) => void;
    vi.mocked(medicalBooksApi.visit).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveVisit = resolve;
        }),
    );

    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      participants: [{ id: 'part-1', patientId: 'pat-1', attendanceStatus: 'PRESENT' }],
    } as any);

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    expect(await screen.findByText(/Danh sách thành viên hộ gia đình/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /^Khám$/i })[0]);
    expect(screen.getByTestId('wizard-skeleton')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    resolveVisit({
      id: 'enc-ws-1',
      encounterType: 'HOME_VISIT',
      scheduledDate: '2026-11-25',
      scheduledTime: '08:30:00',
      doctorName: 'BS. Minh',
      isFinalized: false,
      finalizedAt: null,
      patient: {
        id: 'pat-1',
        fullName: 'Nguyễn Văn An',
        dateOfBirth: '1990-01-01',
        relationshipToHead: 'SELF',
        familyId: 'fam-1',
      },
      exam: {
        chiefComplaint: 'Ho 3 ngày',
        clinicalFindings: '',
        icd10Code: '',
        icd10Diagnosis: '',
        treatmentPlan: '',
      },
      vitals: null,
      recipient: { id: 'rep-1', name: 'Chủ hộ' },
      prescription: null,
    });

    await waitFor(() => {
      expect((screen.getByLabelText(/Lý do khám/i) as HTMLTextAreaElement).value).toBe('Ho 3 ngày');
    });
  });

  it('Task 12: mở MemberVisitRecordView chỉ đọc khi isFinalized=true và khóa toàn bộ khi DISPUTED', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      clinicalEmrs: [{ id: 'emr-1', patientId: 'pat-1', isFinalized: true }],
    } as any);
    vi.mocked(medicalBooksApi.visit).mockResolvedValueOnce({
      id: 'enc-ws-1',
      encounterType: 'HOME_VISIT',
      scheduledDate: '2026-11-25',
      scheduledTime: '08:30:00',
      doctorName: 'BS. Minh',
      isFinalized: true,
      finalizedAt: '2026-11-25T09:00:00.000Z',
      patient: {
        id: 'pat-1',
        fullName: 'Nguyễn Văn An',
        dateOfBirth: '1990-01-01',
        relationshipToHead: 'SELF',
        familyId: 'fam-1',
      },
      exam: {
        chiefComplaint: 'Ho',
        clinicalFindings: 'Phổi trong',
        icd10Code: 'J06.9',
        icd10Diagnosis: 'Viêm họng cấp',
        treatmentPlan: 'Nghỉ ngơi',
      },
      vitals: null,
      recipient: null,
      prescription: null,
    });

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    const viewBtn = await screen.findAllByRole('button', { name: /Xem hồ sơ/i });
    fireEvent.click(viewBtn[0]);

    expect(await screen.findByText(/J06\.9/)).toBeInTheDocument();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('Task 12(b): encounter DISPUTED hiển thị banner khóa và ẩn nút Hoàn tất ca khám', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      encounterStatus: 'DISPUTED',
    } as any);

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    expect(
      (await screen.findAllByRole('button', { name: /Xem hồ sơ/i })).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: /^Khám$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hoàn tất ca khám/i })).not.toBeInTheDocument();
  });

  it('Task 17: mở khóa nút Khám trong ngày hẹn bất kể giờ; chỉ khóa khi ngày khám ở tương lai', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-11-26T06:00:00Z')); // 13:00 VN ngày 26/11
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-11-26',
      scheduledTime: '14:00:00',
      participants: [{ id: 'part-1', patientId: 'pat-1', attendanceStatus: 'PRESENT' }],
    } as any);

    const { unmount } = render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /^Khám$/i })[0]).not.toBeDisabled();
    });
    expect(screen.queryByText(/Chưa đến giờ khám/i)).not.toBeInTheDocument();
    unmount();

    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-11-27',
      scheduledTime: '08:00:00',
    } as any);

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    expect(await screen.findByText(/Chưa đến ngày khám 27\/11\/2026/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Khám$/i })[0]).toBeDisabled();
    expect(screen.getAllByRole('button', { name: /Có mặt/i })[0]).toBeDisabled();
    expect(screen.getAllByRole('button', { name: /Đánh dấu vắng/i })[0]).toBeDisabled();

    vi.useRealTimers();
  });

  it('Task 18(e): đổi điểm danh cập nhật cục bộ, không hiển thị Đang tải toàn trang', async () => {
    vi.mocked(encountersApi.updateParticipantAttendance).mockResolvedValueOnce({
      encounterId: 'enc-ws-1',
      patientId: 'pat-1',
      attendanceStatus: 'ABSENT',
      absenceReason: 'Đi công tác',
    });

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    expect(await screen.findByText(/Danh sách thành viên hộ gia đình/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Đánh dấu vắng/i })[0]);
    const input = await screen.findByLabelText(/Lý do vắng/i);
    fireEvent.change(input, { target: { value: 'Đi công tác' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận vắng/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Vắng — Đi công tác/i).length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryByText(/Đang tải không gian làm việc/i)).not.toBeInTheDocument();
  });

  it('Task 21: format ngày dd/MM/yyyy và chỉ có 1 badge/tiêu đề tên gia đình ở header', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      scheduledDate: '2026-11-26T00:00:00.000Z',
    } as any);

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    expect(await screen.findByText(/26\/11\/2026/)).toBeInTheDocument();
    expect(screen.queryByText(/2026-11-26/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Gia đình Nguyễn Văn An/i)).toHaveLength(1);
  });

  it('Task 10(f): không còn chữ Kê đơn chung cho cả nhà và tab thành viên hiển thị icon trạng thái (pending/finalized/absent/examining)', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      participants: [
        { id: 'part-1', patientId: 'pat-1', attendanceStatus: 'PLANNED' },
        { id: 'part-2', patientId: 'pat-2', attendanceStatus: 'EXAMINED' },
        { id: 'part-3', patientId: 'pat-3', attendanceStatus: 'ABSENT', absenceReason: 'Đi học' },
      ],
      clinicalEmrs: [{ id: 'emr-2', patientId: 'pat-2', isFinalized: true }],
      contract: {
        ...baseEncounter.contract,
        members: [
          { id: 'cm-1', patientId: 'pat-1', patient: { id: 'pat-1', fullName: 'Nguyễn Văn An' } },
          { id: 'cm-2', patientId: 'pat-2', patient: { id: 'pat-2', fullName: 'Trần Thị Bình' } },
          { id: 'cm-3', patientId: 'pat-3', patient: { id: 'pat-3', fullName: 'Nguyễn Minh Châu' } },
        ],
      },
    } as any);

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    expect(await screen.findByText(/Danh sách thành viên hộ gia đình \(3\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Kê đơn chung cho cả nhà/i)).not.toBeInTheDocument();

    vi.mocked(encountersApi.updateParticipantAttendance).mockResolvedValueOnce({
      encounterId: 'enc-ws-1',
      patientId: 'pat-1',
      attendanceStatus: 'PRESENT',
      absenceReason: null,
    });

    const sidebar = screen.getByRole('navigation', { name: /Danh sách thành viên/i });
    expect(sidebar.querySelector('[data-status="pending"] svg')).toBeInTheDocument();
    expect(sidebar.querySelector('[data-status="finalized"] svg')).toBeInTheDocument();
    expect(sidebar.querySelector('[data-status="absent"] svg')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /^Có mặt$/i })[0]);
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /^Khám$/i })[0]).not.toBeDisabled();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /^Khám$/i })[0]);
    await waitFor(() => {
      const updatedSidebar = screen.getByRole('navigation', { name: /Danh sách thành viên/i });
      expect(updatedSidebar.querySelector('[data-status="examining"] svg')).toBeInTheDocument();
    });
  });

  it('R7: khóa Sổ khám (sidebar, điểm danh, nút Khám, ẩn Hoàn tất ca khám) khi HOME_VISIT trong ngày hẹn có familyConfirmedArrivalAt = null', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-11-26T02:00:00Z')); // 09:00 VN ngày 26/11
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      encounterType: 'HOME_VISIT',
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-11-26',
      scheduledTime: '08:30:00',
      familyConfirmedArrivalAt: null,
    } as any);

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);

    expect(
      await screen.findByText(
        /Sổ khám đang khóa: Vui lòng yêu cầu gia đình xác nhận bác sĩ đã đến thăm khám để mở khóa Sổ khám\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Khám$/i })[0]).toBeDisabled();
    expect(screen.getAllByRole('button', { name: /Có mặt/i })[0]).toBeDisabled();
    expect(screen.getAllByRole('button', { name: /Đánh dấu vắng/i })[0]).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Hoàn tất ca khám/i })).not.toBeInTheDocument();

    const sidebar = screen.getByRole('navigation', { name: /Danh sách thành viên/i });
    const memberBtn = sidebar.querySelector('button');
    expect(memberBtn).toBeDisabled();

    vi.useRealTimers();
  });

  it('unions partial contract.members with participants so household head is displayed first', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      participants: [
        {
          id: 'part-head',
          patientId: 'pat-head',
          attendanceStatus: 'PLANNED',
          patient: {
            id: 'pat-head',
            fullName: 'Nguyễn Hoài Nam',
            relationshipToHead: 'SELF',
          },
        },
        {
          id: 'part-child',
          patientId: 'pat-child',
          attendanceStatus: 'EXAMINED',
          patient: {
            id: 'pat-child',
            fullName: 'Nguyễn Minh Hiếu',
            relationshipToHead: 'CHILD',
          },
        },
      ],
      contract: {
        ...baseEncounter.contract,
        members: [
          {
            id: 'cm-child',
            patientId: 'pat-child',
            relationship: 'CHILD',
            patient: {
              id: 'pat-child',
              fullName: 'Nguyễn Minh Hiếu',
              relationshipToHead: 'CHILD',
            },
          },
        ],
      },
    } as any);

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);

    expect(await screen.findByText(/Danh sách thành viên hộ gia đình \(2\)/i)).toBeInTheDocument();
    const sidebar = screen.getByRole('navigation', { name: /Danh sách thành viên/i });
    const buttons = Array.from(sidebar.querySelectorAll('button'));
    expect(buttons).toHaveLength(2);
    expect(buttons[0].textContent).toContain('Nguyễn Hoài Nam');
    expect(buttons[1].textContent).toContain('Nguyễn Minh Hiếu');
  });

  it('handleChangeAttendance upserts participant locally when patientId is not yet in encounter.participants', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      participants: [],
    } as any);
    vi.mocked(encountersApi.updateParticipantAttendance).mockResolvedValueOnce({
      encounterId: 'enc-ws-1',
      patientId: 'pat-1',
      attendanceStatus: 'ABSENT',
      absenceReason: 'Về quê',
    });

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    expect(await screen.findByText(/Danh sách thành viên hộ gia đình \(1\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Đánh dấu vắng/i })[0]);
    const input = await screen.findByLabelText(/Lý do vắng/i);
    fireEvent.change(input, { target: { value: 'Về quê' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận vắng/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Vắng — Về quê/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('báo rõ giờ bắt đầu ca khi chưa đến khung giờ ca khám dù cùng ngày hẹn và giữ fallback TELEHEALTH CONFIRMED chỉ vào phòng Video', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-09T02:00:00Z')); // 09:00 VN
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-12-09',
      scheduledTime: '14:00:00',
      slotWindow: 'AFTERNOON',
      familyConfirmedArrivalAt: null,
      sessionDeadlines: {
        sessionStartAt: '2026-12-09T06:30:00.000Z', // 13:30 VN
      },
    } as any);

    const { unmount } = render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    expect(
      await screen.findByText(/Chưa đến khung giờ ca khám \(bắt đầu lúc 13:30\)/i),
    ).toBeInTheDocument();
    unmount();
    vi.useRealTimers();

    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...baseEncounter,
      encounterType: 'TELEHEALTH',
      encounterStatus: 'CONFIRMED',
    } as any);

    render(<DoctorVisitWorkspace encounterId="enc-ws-1" />);
    expect(await screen.findByRole('link', { name: /Vào phòng Tư vấn Video/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Hoàn tất & ghi lời dặn/i })).not.toBeInTheDocument();
  });
});
