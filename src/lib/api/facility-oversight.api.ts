import { unwrapApiEnvelope } from './envelope';
import { httpClient } from './http-client';

export type OversightEncounterType = 'HOME_VISIT' | 'TELEHEALTH';
export type OversightEncounterStatus =
  | 'REQUESTED'
  | 'CONFIRMED'
  | 'ON_THE_WAY'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'PENDING_RECORD'
  | 'WRAP_UP'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'DISPUTED';
export type RecordState = 'ON_TIME' | 'LATE' | 'OVERDUE' | null;
export type ClinicalAccessBasis = 'OPEN_COMPLAINT' | 'QUALITY_AUDIT';

export interface OversightDoctor {
  id: string;
  doctorName: string;
  academicTitle: string | null;
}

/** Tầng A – vận hành: không có nội dung lâm sàng. */
export interface OversightEncounter {
  id: string;
  encounterType: OversightEncounterType;
  category: string;
  encounterStatus: OversightEncounterStatus;
  scheduledDate: string;
  scheduledTime: string;
  slotWindow: string | null;
  doctor: OversightDoctor;
  contract: { id: string; contractNumber: string };
  familyRepresentative: string;
  patients: Array<{ id: string; fullName: string }>;
  doctorCompletedAt: string | null;
  recordState: RecordState;
  lateCompletionReason: string | null;
  cancelReason: string | null;
  prescriptionCount: number;
  medicalRecordCount: number;
  consultNoteCount: number;
  ratingStars: number | null;
  complaints: Array<{ id: string; complaintCode: string; status: string }>;
  hasOpenComplaint: boolean;
}

export interface OversightEncounterDetail extends OversightEncounter {
  clinicalAccess: {
    requiresReason: boolean;
    minReasonLength: number;
    history: Array<{ accessedAt: string; basis: ClinicalAccessBasis | null; reason: string | null }>;
  };
}

export interface OversightPage<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface OversightEncounterQuery {
  page: number;
  limit?: number;
  doctorId?: string;
  type?: OversightEncounterType;
  status?: OversightEncounterStatus;
  from?: string;
  to?: string;
}

export interface DoctorActivity {
  doctor: OversightDoctor;
  summary: {
    total: number;
    completed: number;
    completedHomeVisit: number;
    completedTelehealth: number;
    upcoming: number;
    cancelled: number;
    noShow: number;
    lateRecords: number;
    overdueRecords: number;
    onTimeRecordRate: number | null;
    ratingAverage: number | null;
    ratingCount: number;
    complaintsTotal: number;
    complaintsOpen: number;
    prescriptions: number;
  };
  recent: OversightEncounter[];
}

/** Tầng B – hồ sơ chuyên môn (chỉ có sau khi mở có kiểm soát). */
export interface ClinicalRecord {
  encounter: OversightEncounter;
  basis: ClinicalAccessBasis;
  medicalRecords: Array<{
    id: string;
    patient: { id: string; fullName: string };
    chiefComplaint: string;
    clinicalFindings: string;
    primaryDiagnosis: { icd10Code: string; name: string };
    diagnoses: Array<{ icd10Code: string; name: string; isPrimary: boolean }>;
    treatmentPlan: string;
    selfCareNotes: string | null;
    followUpDate: string | null;
    isFinalized: boolean;
    finalizedAt: string | null;
    vitalSigns: Array<{
      systolicBp: number | null;
      diastolicBp: number | null;
      heartRate: number | null;
      temperature: number | null;
      spo2: number | null;
      respiratoryRate: number | null;
      bloodGlucose: number | null;
      isAbnormalAlert: boolean;
      recordedAt: string;
    }>;
    prescriptions: Array<{
      id: string;
      prescriptionCode: string;
      prescribedDate: string;
      status: string;
      instructions: string | null;
      items: Array<{
        medicationName: string;
        activeIngredient: string | null;
        strength: string | null;
        administrationRoute: string | null;
        dosage: string;
        quantity: number;
        unit: string;
        frequency: string;
        durationDays: number;
      }>;
    }>;
  }>;
  consultNotes: Array<{
    patient: { id: string; fullName: string };
    conditionSummary: string;
    medicationAdvice: string | null;
    dietAdvice: string | null;
    exerciseAdvice: string | null;
    warningSigns: string | null;
    followUpAdvice: string | null;
    sharedAt: string | null;
  }>;
}

const base = '/api/v1/facilities/me';

async function get<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
  return unwrapApiEnvelope(await httpClient.get(path, params, { cache: 'no-store' }));
}

export const facilityOversightApi = {
  filters: () => get<{ doctors: OversightDoctor[] }>(`${base}/encounters/filters`),
  encounters: (query: OversightEncounterQuery) =>
    get<OversightPage<OversightEncounter>>(`${base}/encounters`, { ...query }),
  encounter: (id: string) =>
    get<OversightEncounterDetail>(`${base}/encounters/${encodeURIComponent(id)}`),
  doctorActivity: (doctorId: string, params: { from?: string; to?: string } = {}) =>
    get<DoctorActivity>(`${base}/doctors/${encodeURIComponent(doctorId)}/activity`, params),
  openClinicalRecord: async (id: string, reason?: string): Promise<ClinicalRecord> =>
    unwrapApiEnvelope(
      await httpClient.post(`${base}/encounters/${encodeURIComponent(id)}/clinical-access`, {
        ...(reason ? { reason } : {}),
      }),
    ),
};
