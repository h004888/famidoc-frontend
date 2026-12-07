import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  facilityOversightApi,
  type ClinicalRecord,
  type DoctorActivity,
  type OversightEncounter,
  type OversightEncounterDetail,
} from '@/lib/api/facility-oversight.api';
import { EncounterOversightSheet } from '../encounter-oversight-sheet';
import { DoctorActivityPanel } from '../doctor-activity-panel';

vi.mock('@/lib/api/facility-oversight.api', () => ({
  facilityOversightApi: {
    filters: vi.fn(),
    encounters: vi.fn(),
    encounter: vi.fn(),
    doctorActivity: vi.fn(),
    openClinicalRecord: vi.fn(),
  },
}));

const encounter: OversightEncounter = {
  id: 'ENC-1',
  encounterType: 'TELEHEALTH',
  category: 'ROUTINE',
  encounterStatus: 'COMPLETED',
  scheduledDate: '2026-11-06',
  scheduledTime: '11:00',
  slotWindow: null,
  doctor: { id: 'DOC-1', doctorName: 'Nguyễn Văn An', academicTitle: 'BS' },
  contract: { id: 'CT-1', contractNumber: 'HD-001' },
  familyRepresentative: 'Gia đình Trần',
  patients: [{ id: 'P-1', fullName: 'Trần Bình' }],
  doctorCompletedAt: '2026-11-06T05:00:00.000Z',
  recordState: 'ON_TIME',
  lateCompletionReason: null,
  cancelReason: null,
  prescriptionCount: 1,
  medicalRecordCount: 1,
  consultNoteCount: 0,
  ratingStars: 4,
  complaints: [],
  hasOpenComplaint: false,
};

function detail(overrides: Partial<OversightEncounterDetail['clinicalAccess']> = {}): OversightEncounterDetail {
  return {
    ...encounter,
    clinicalAccess: { requiresReason: true, minReasonLength: 20, history: [], ...overrides },
  };
}

const clinicalRecord: ClinicalRecord = {
  encounter,
  basis: 'QUALITY_AUDIT',
  medicalRecords: [
    {
      id: 'EMR-1',
      patient: { id: 'P-1', fullName: 'Trần Bình' },
      chiefComplaint: 'Ho kéo dài',
      clinicalFindings: 'Phổi thô',
      primaryDiagnosis: { icd10Code: 'J20.9', name: 'Viêm phế quản cấp' },
      diagnoses: [{ icd10Code: 'J20.9', name: 'Viêm phế quản cấp', isPrimary: true }],
      treatmentPlan: 'Điều trị triệu chứng',
      selfCareNotes: null,
      followUpDate: null,
      isFinalized: true,
      finalizedAt: '2026-11-06T05:00:00.000Z',
      vitalSigns: [],
      prescriptions: [
        {
          id: 'RX-1',
          prescriptionCode: 'DT-001',
          prescribedDate: '2026-11-06',
          status: 'ACTIVE',
          instructions: null,
          items: [
            {
              medicationName: 'Paracetamol',
              activeIngredient: null,
              strength: '500mg',
              administrationRoute: 'Uống',
              dosage: '1 viên',
              quantity: 10,
              unit: 'Viên',
              frequency: '2 lần/ngày',
              durationDays: 5,
            },
          ],
        },
      ],
    },
  ],
  consultNotes: [],
};

describe('EncounterOversightSheet (CSYT – tầng A/B)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('chỉ hiển thị thông tin vận hành, không tải hồ sơ chuyên môn khi chưa mở', async () => {
    vi.mocked(facilityOversightApi.encounter).mockResolvedValue(detail());
    render(<EncounterOversightSheet encounterId="ENC-1" onClose={() => {}} />);

    expect(await screen.findByText('Gia đình Trần')).toBeInTheDocument();
    expect(screen.getByText(/1 bệnh án · 1 đơn thuốc/)).toBeInTheDocument();
    expect(screen.queryByText('Viêm phế quản cấp')).not.toBeInTheDocument();
    expect(facilityOversightApi.openClinicalRecord).not.toHaveBeenCalled();
  });

  it('chặn lý do ngắn hơn 20 ký tự và mở hồ sơ khi lý do hợp lệ', async () => {
    vi.mocked(facilityOversightApi.encounter).mockResolvedValue(detail());
    vi.mocked(facilityOversightApi.openClinicalRecord).mockResolvedValue(clinicalRecord);
    render(<EncounterOversightSheet encounterId="ENC-1" onClose={() => {}} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Xem hồ sơ chuyên môn' }));
    const reason = screen.getByLabelText('Lý do kiểm tra chất lượng');
    const submit = screen.getByRole('button', { name: 'Xác nhận và mở hồ sơ' });

    fireEvent.change(reason, { target: { value: 'Quá ngắn' } });
    expect(submit).toBeDisabled();

    const valid = 'Hậu kiểm chất lượng kê đơn quý 4';
    fireEvent.change(reason, { target: { value: valid } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    await waitFor(() => expect(facilityOversightApi.openClinicalRecord).toHaveBeenCalledWith('ENC-1', valid));
    expect(await screen.findByText('Paracetamol', { exact: false })).toBeInTheDocument();
    expect(screen.getAllByText(/Viêm phế quản cấp/).length).toBeGreaterThan(0);
    expect(screen.getByText(`“${valid}”`)).toBeInTheDocument();
  });

  it('ca có khiếu nại đang mở: mở trực tiếp, không cần lý do', async () => {
    vi.mocked(facilityOversightApi.encounter).mockResolvedValue({
      ...detail({ requiresReason: false }),
      hasOpenComplaint: true,
    });
    vi.mocked(facilityOversightApi.openClinicalRecord).mockResolvedValue({
      ...clinicalRecord,
      basis: 'OPEN_COMPLAINT',
    });
    render(<EncounterOversightSheet encounterId="ENC-1" onClose={() => {}} />);

    expect(await screen.findByText('Có khiếu nại đang mở')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xem hồ sơ chuyên môn' }));
    await waitFor(() => expect(facilityOversightApi.openClinicalRecord).toHaveBeenCalledWith('ENC-1', undefined));
    expect(screen.queryByLabelText('Lý do kiểm tra chất lượng')).not.toBeInTheDocument();
  });

  it('báo lỗi khi máy chủ từ chối mở hồ sơ', async () => {
    vi.mocked(facilityOversightApi.encounter).mockResolvedValue(detail({ requiresReason: false }));
    vi.mocked(facilityOversightApi.openClinicalRecord).mockRejectedValue(new Error('Không có quyền'));
    render(<EncounterOversightSheet encounterId="ENC-1" onClose={() => {}} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Xem hồ sơ chuyên môn' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không có quyền');
  });
});

describe('DoctorActivityPanel', () => {
  const activity: DoctorActivity = {
    doctor: encounter.doctor,
    summary: {
      total: 12,
      completed: 9,
      completedHomeVisit: 4,
      completedTelehealth: 5,
      upcoming: 2,
      cancelled: 1,
      noShow: 0,
      lateRecords: 1,
      overdueRecords: 0,
      onTimeRecordRate: 0.875,
      ratingAverage: 4.5,
      ratingCount: 6,
      complaintsTotal: 1,
      complaintsOpen: 0,
      prescriptions: 7,
    },
    recent: [encounter],
  };

  beforeEach(() => vi.clearAllMocks());

  it('hiển thị chỉ số và liên kết tới ca gần nhất', async () => {
    vi.mocked(facilityOversightApi.doctorActivity).mockResolvedValue(activity);
    render(<DoctorActivityPanel doctorId="DOC-1" />);

    expect(await screen.findByText('88%')).toBeInTheDocument();
    expect(screen.getByText('4 tại nhà · 5 video')).toBeInTheDocument();
    expect(screen.getByText('4.5 ★')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Gia đình Trần/ })).toHaveAttribute(
      'href',
      '/facility/encounters?doctorId=DOC-1&encounterId=ENC-1',
    );
    expect(facilityOversightApi.doctorActivity).toHaveBeenCalledWith(
      'DOC-1',
      expect.objectContaining({ from: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }),
    );
  });

  it('chọn "Toàn bộ" thì không gửi mốc thời gian', async () => {
    vi.mocked(facilityOversightApi.doctorActivity).mockResolvedValue(activity);
    render(<DoctorActivityPanel doctorId="DOC-1" />);
    await screen.findByText('88%');

    fireEvent.click(screen.getByRole('button', { name: 'Toàn bộ' }));
    await waitFor(() => expect(facilityOversightApi.doctorActivity).toHaveBeenLastCalledWith('DOC-1', {}));
  });
});
