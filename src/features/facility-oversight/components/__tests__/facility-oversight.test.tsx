import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  facilityOversightApi,
  type DoctorActivity,
  type OversightEncounter,
  type OversightEncounterDetail,
} from '@/lib/api/facility-oversight.api';
import { FacilityEncounterDetailView } from '../facility-encounter-detail-view';
import { FacilityEncountersView } from '../facility-encounters-view';
import { DoctorActivityPanel } from '../doctor-activity-panel';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));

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

function detail(overrides: Partial<OversightEncounterDetail> = {}): OversightEncounterDetail {
  return {
    ...encounter,
    rescheduleCount: 1,
    quickTags: ['Theo dõi ho'],
    patients: [{ id: 'P-1', fullName: 'Trần Bình', attendanceStatus: 'ATTENDED', absenceReason: null }],
    timeline: {
      confirmedAt: '2026-11-05T08:00:00.000Z',
      onTheWayAt: null,
      arrivedAt: null,
      familyConfirmedArrivalAt: null,
      doctorCompletedAt: '2026-11-06T05:00:00.000Z',
    },
    telehealthSession: {
      startedAt: '2026-11-06T04:00:00.000Z',
      endedAt: '2026-11-06T04:25:00.000Z',
      durationSeconds: 1500,
      networkQualityScore: 'GOOD',
      isFallbackChat: false,
      doctorJoinedAt: '2026-11-06T03:59:00.000Z',
      familyJoinedAt: '2026-11-06T04:00:00.000Z',
    },
    review: {
      ratingStars: 4,
      reviewComment: 'Bác sĩ tư vấn kỹ càng',
      createdAt: '2026-11-06T06:00:00.000Z',
    },
    medicalRecords: [
      {
        id: 'EMR-1',
        patient: { id: 'P-1', fullName: 'Trần Bình' },
        chiefComplaint: 'Ho kéo dài',
        anamnesis: 'Ho khan 5 ngày, không sốt',
        informantName: 'Trần Văn Nam',
        informantRelation: 'Con trai',
        generalExam: 'Tỉnh táo, da niêm hồng',
        clinicalFindings: 'Phổi thô',
        primaryDiagnosis: { icd10Code: 'J20.9', name: 'Viêm phế quản cấp' },
        diagnoses: [{ icd10Code: 'J20.9', name: 'Viêm phế quản cấp', isPrimary: true }],
        treatmentPlan: 'Điều trị triệu chứng',
        selfCareNotes: 'Uống nhiều nước ấm',
        progression: 'IMPROVED',
        patientAdherenceStatus: 'GOOD',
        patientAdherenceNote: 'Tuân thủ tốt',
        followUpDate: null,
        isFinalized: true,
        finalizedAt: '2026-11-06T05:00:00.000Z',
        vitalSigns: [
          {
            systolicBp: 120,
            diastolicBp: 80,
            heartRate: 76,
            temperature: 36.8,
            spo2: 98,
            respiratoryRate: 18,
            weightKg: 62,
            heightCm: 168,
            bloodGlucose: null,
            glucoseContext: null,
            isAbnormalAlert: false,
            recordedAt: '2026-11-06T04:10:00.000Z',
          },
        ],
        homeMedications: [
          {
            id: 'HM-1',
            medicationName: 'Siro ho thảo dược',
            source: 'SELF_BOUGHT',
            assessment: 'CONTINUE',
            notes: 'Dùng thêm 3 ngày',
          },
        ],
        referralOrder: null,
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
    clinicalAccess: {
      requiresReason: false,
      minReasonLength: 20,
      history: [{ accessedAt: '2026-11-06T07:00:00.000Z', basis: 'AUTO_FACILITY_OVERSIGHT', reason: null }],
    },
    ...overrides,
  };
}

describe('FacilityEncounterDetailView (CSYT – trang chi tiết đầy đủ)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('hiển thị đầy đủ diễn biến buổi khám, đánh giá, bệnh án SOAP và đơn thuốc ngay khi mở', async () => {
    vi.mocked(facilityOversightApi.encounter).mockResolvedValue(detail());
    render(<FacilityEncounterDetailView encounterId="ENC-1" />);

    expect(await screen.findByText('Gia đình Trần')).toBeInTheDocument();
    expect(screen.queryByText(/HD-001/i)).not.toBeInTheDocument();
    expect(screen.getByText('“Bác sĩ tư vấn kỹ càng”')).toBeInTheDocument();
    expect(screen.getByText('25 phút')).toBeInTheDocument();
    expect(screen.getByText('Ho khan 5 ngày, không sốt')).toBeInTheDocument();
    expect(screen.getByText('Tỉnh táo, da niêm hồng')).toBeInTheDocument();
    expect(screen.getByText('Siro ho thảo dược')).toBeInTheDocument();
    expect(screen.getByText(/Paracetamol/)).toBeInTheDocument();
    expect(screen.getAllByText(/Viêm phế quản cấp/).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('Lý do kiểm tra chất lượng')).not.toBeInTheDocument();
  });

  it('báo lỗi khi không tải được chi tiết ca khám', async () => {
    vi.mocked(facilityOversightApi.encounter).mockRejectedValue(new Error('Không có quyền'));
    render(<FacilityEncounterDetailView encounterId="ENC-1" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Không có quyền');
  });
});

describe('FacilityEncountersView', () => {
  beforeEach(() => vi.clearAllMocks());

  it('nút Xem chi tiết điều hướng sang trang chi tiết toàn màn hình', async () => {
    vi.mocked(facilityOversightApi.filters).mockResolvedValue({ doctors: [encounter.doctor] });
    vi.mocked(facilityOversightApi.encounters).mockResolvedValue({
      items: [encounter],
      total: 1,
      page: 1,
      limit: 20,
    });
    render(<FacilityEncountersView />);

    const link = await screen.findByRole('link', { name: 'Xem chi tiết' });
    expect(link).toHaveAttribute('href', '/facility/encounters/ENC-1');
    expect(screen.queryByText(/HD-001/i)).not.toBeInTheDocument();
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
      '/facility/encounters/ENC-1?doctorId=DOC-1',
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
