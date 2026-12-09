import { unwrapApiEnvelope } from './envelope';
import { httpClient } from './http-client';
import type { ParticipantAttendanceStatus } from './encounters.api';
import type { PatientDocumentType, PatientGender } from './patients.api';
import type {
  FamilyPrescriptionDetail,
  PrescriptionExam,
  PrescriptionContext,
  PrescriptionLine,
  PrescriptionPage,
} from './prescriptions.api';

export interface BookMember {
  id: string;
  fullName: string;
  dateOfBirth: string | null;
  relationshipToHead: string;
}

export interface BookFamilyContract {
  id: string;
  contractNumber: string;
  packageName: string;
  contractStatus: string;
  startDate: string;
  endDate: string;
  remainingHomeVisits: number;
  remainingTelehealth: number;
  totalHomeVisits: number;
  totalTelehealth: number;
}

export interface BookFamily {
  id: string;
  contractId?: string;
  careGroupName?: string | null;
  representativeName: string;
  homeAddress?: string | null;
  members: BookMember[];
  contract?: BookFamilyContract | null;
}

export interface BookVisit {
  id: string;
  encounterType: string;
  scheduledDate: string;
  scheduledTime: string;
  doctorName: string;
  isFinalized: boolean;
  diagnosis: string | null;
}

export interface VisitVitals {
  systolicBp?: number;
  diastolicBp?: number;
  heartRate?: number;
  temperature?: number;
  spo2?: number;
  respiratoryRate?: number;
  weightKg?: number;
  heightCm?: number;
}

export interface VisitDiagnosis {
  id?: string;
  icd10Code: string;
  nameSnapshot?: string;
  isPrimary: boolean;
  longTermEligible?: boolean;
}

export type HomeMedicationSource =
  | 'FAMIDOC_PRESCRIPTION'
  | 'OTHER_FACILITY'
  | 'SELF_PURCHASED'
  | 'SUPPLEMENT';

export type HomeMedicationAssessment = 'CONTINUE' | 'ADJUST' | 'STOP' | 'CHECK';

export interface HomeMedication {
  id?: string;
  lineNumber?: number;
  medicationName: string;
  source: HomeMedicationSource;
  assessment: HomeMedicationAssessment;
  notes?: string | null;
}

export interface HomeEnvironmentParticipant {
  patientId: string;
  attendanceStatus: ParticipantAttendanceStatus;
  absenceReason?: string | null;
}

export interface HomeEnvironment {
  id?: string;
  encounterId?: string;
  visitAddress?: string | null;
  primaryInformantName?: string | null;
  housingNotes?: string | null;
  fallRisk?: boolean | null;
  waterSource?: string | null;
  smokingInHouse?: boolean | null;
  pets?: string | null;
  notes?: string | null;
  participants?: HomeEnvironmentParticipant[];
}

export interface HomeEnvironmentEnvelope {
  encounterId?: string;
  homeEnvironment: HomeEnvironment | null;
  participants?: HomeEnvironmentParticipant[];
}

export interface SaveHomeEnvironmentBody {
  visitAddress?: string;
  primaryInformantName?: string;
  housingNotes?: string;
  fallRisk?: boolean;
  waterSource?: string;
  smokingInHouse?: boolean;
  pets?: string;
  notes?: string;
  participants: Array<{
    patientId: string;
    attendanceStatus: Exclude<ParticipantAttendanceStatus, 'EXAMINED'>;
    absenceReason?: string;
  }>;
  copyFromPreviousVisit?: boolean;
}

export interface BookConsultNote {
  id: string;
  patientId: string;
  conditionSummary: string;
  medicationAdvice?: string | null;
  dietAdvice?: string | null;
  exerciseAdvice?: string | null;
  warningSigns?: string | null;
  followUpAdvice?: string | null;
  sharedAt?: string | null;
  updatedAt?: string;
}

export interface BookVisitDetail extends Omit<BookVisit, 'diagnosis'> {
  contractId?: string;
  careGroupName?: string | null;
  homeVisitAddress?: string | null;
  onSiteContactName?: string | null;
  onSiteContactPhone?: string | null;
  onSiteContactRelation?: string | null;
  visitScope?: 'FAMILY' | 'INDIVIDUAL';
  participants?: Array<{ id: string; fullName: string }>;
  patient: BookMember & { familyId: string; gender?: string };
  facility?: { facilityName: string; address: string | null; phone?: string };
  exam: PrescriptionExam | null;
  consultNote?: BookConsultNote | null;
  diagnoses?: VisitDiagnosis[];
  homeMedications?: HomeMedication[];
  homeEnvironment?: HomeEnvironment | null;
  progression?: 'STABLE' | 'IMPROVED' | 'WORSENED' | null;
  vitals?: (VisitVitals & { recordedAt: string; source: 'DRAFT' | 'PREVIOUS' }) | null;
  finalizedAt: string | null;
  recipient: { id: string; name: string } | null;
  prescription: Pick<
    FamilyPrescriptionDetail,
    | 'id'
    | 'prescriptionCode'
    | 'status'
    | 'instructions'
    | 'details'
    | 'clinicalContext'
    | 'prescribedDate'
    | 'validUntil'
    | 'recordSnapshot'
    | 'replaces'
    | 'replacedBy'
    | 'replacementReason'
    | 'discontinuedMedications'
  > | null;
  prescriptionHistory?: NonNullable<BookVisitDetail['prescription']>[];
  /** Đơn ISSUED gần nhất của người bệnh ở lần khám trước, chưa bị đơn nào thay. */
  activePrescription?: Pick<
    FamilyPrescriptionDetail,
    'id' | 'prescriptionCode' | 'status' | 'prescribedDate' | 'validUntil' | 'details'
  > | null;
  patientAdherenceStatus?: PatientAdherenceStatus | null;
  patientAdherenceNote?: string | null;
  patientAdherenceUpdatedAt?: string | null;
  referralOrder?: ReferralOrderSummary | null;
  previousVisitContext?: PreviousVisitContext | null;
}

export type ReferralOrderStatus = 'ISSUED' | 'RESULT_SUBMITTED' | 'REVIEWED';
export type ReferralPatientProgress = 'PENDING' | 'COMPLETED' | 'UNABLE_TO_ATTEND';
export type PatientAdherenceStatus = 'FULL' | 'PARTIAL' | 'NOT_FOLLOWED' | 'SIDE_EFFECTS';

export interface ReferralOrderSummary {
  id: string;
  referralCode: string;
  targetFacilityName: string;
  reasonForReferral: string;
  clinicalSummary: string;
  transportationMethod?: string | null;
  status: ReferralOrderStatus;
  patientProgress: ReferralPatientProgress;
  patientNote?: string | null;
  issuedAt: string;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  encounterId?: string;
  scheduledDate?: string | null;
  documents: BookDocument[];
}

export interface PreviousVisitContext {
  previousVisit: {
    encounterId: string;
    scheduledDate: string;
    doctorName: string;
    icd10Code: string;
    icd10Diagnosis: string;
    treatmentPlan: string;
    patientAdherenceStatus?: PatientAdherenceStatus | null;
    patientAdherenceNote?: string | null;
    patientAdherenceUpdatedAt?: string | null;
    prescription?: {
      id: string;
      prescriptionCode: string;
      instructions?: string | null;
      details: Array<{
        medicineName: string;
        dosage: string;
        frequency: string;
        durationDays: number;
      }>;
    } | null;
  } | null;
  pendingReferrals: ReferralOrderSummary[];
}

export interface BookDocument {
  id: string;
  documentName: string;
  documentType: string;
  fileUrl: string | null;
  downloadAvailable: boolean;
  recordedDate: string;
}

export interface TimelineEvent {
  id: string;
  type: 'VISIT' | 'PRESCRIPTION' | 'REFERRAL' | 'DOCUMENT';
  occurredAt: string;
  title: string;
  summary: string | null;
  actorName: string | null;
  source: 'CLINICAL' | 'FAMILY_UPLOAD';
  link: { encounterId?: string; documentId?: string };
  canOpenDetail: boolean;
  attachments: {
    id: string;
    name: string;
    downloadAvailable: boolean;
    isImage: boolean;
  }[];
}

export interface TimelinePage {
  items: TimelineEvent[];
  nextCursor: string | null;
}

export interface VisitExamInput
  extends Omit<PrescriptionExam, 'icd10Code' | 'icd10Diagnosis'> {
  icd10Code?: string;
  icd10Diagnosis?: string;
  diagnoses?: Array<{ icd10Code: string; isPrimary: boolean }>;
  homeMedications?: HomeMedication[];
}

export interface ConfirmBookVisit {
  patientId: string;
  confirmed: true;
  exam?: VisitExamInput;
  vitals?: VisitVitals;
  prescription?: {
    clinicalContext?: PrescriptionContext;
    details: PrescriptionLine[];
    instructions: string;
    recipientUserId: string;
    recipientAuthorized: true;
    replacesPrescriptionId?: string;
    discontinuedMedications?: Array<{ medicationName: string; reason: string }>;
  };
}

export type FamilyPrescriptionEntry = NonNullable<
  ConfirmBookVisit['prescription']
> & {
  encounterId: string;
  patientId: string;
};

const path = '/api/v1/medical-books';
const patientPath = (familyId: string, patientId: string) =>
  `${path}/families/${encodeURIComponent(familyId)}/patients/${encodeURIComponent(patientId)}`;

export const medicalBooksApi = {
  async updateVisitPatientProfile(
    id: string,
    body: { patientId: string; dateOfBirth?: string; gender?: PatientGender },
  ) {
    return unwrapApiEnvelope<{
      id: string;
      dateOfBirth: string | null;
      gender: PatientGender | null;
      profileCompleteness: {
        isComplete: boolean;
        missing: Array<'dateOfBirth' | 'gender'>;
      };
    }>(
      await httpClient.patch(
        `${path}/visits/${encodeURIComponent(id)}/patient-profile`,
        body,
      ),
    );
  },
  async familyPrescriptionVisits(
    familyId: string,
    date: string,
    signal: AbortSignal,
  ) {
    return unwrapApiEnvelope<{ items: BookVisitDetail[] }>(
      await httpClient.get(
        `${path}/families/${encodeURIComponent(familyId)}/prescription-visits`,
        { date },
        { signal, cache: 'no-store' },
      ),
    );
  },
  async prescribeFamily(
    familyId: string,
    prescriptions: FamilyPrescriptionEntry[],
  ) {
    return unwrapApiEnvelope<{
      familyId: string;
      items: {
        id: string;
        prescriptionCode: string;
        patientId: string;
        encounterId: string;
      }[];
    }>(
      await httpClient.post(
        `${path}/families/${encodeURIComponent(familyId)}/prescriptions`,
        { prescriptions },
      ),
    );
  },
  async families(page: number, signal: AbortSignal) {
    return unwrapApiEnvelope<PrescriptionPage<BookFamily>>(
      await httpClient.get(
        `${path}/families`,
        { page },
        { signal, cache: 'no-store' },
      ),
    );
  },
  async visits(
    familyId: string,
    patientId: string,
    page: number,
    signal: AbortSignal,
  ) {
    return unwrapApiEnvelope<PrescriptionPage<BookVisit>>(
      await httpClient.get(
        `${patientPath(familyId, patientId)}/visits`,
        { page },
        { signal, cache: 'no-store' },
      ),
    );
  },
  async documents(familyId: string, patientId: string, signal: AbortSignal) {
    return unwrapApiEnvelope<BookDocument[]>(
      await httpClient.get(
        `${patientPath(familyId, patientId)}/documents`,
        undefined,
        { signal, cache: 'no-store' },
      ),
    );
  },
  async timeline(
    familyId: string,
    patientId: string,
    cursor: string | null,
    signal: AbortSignal,
  ) {
    const params = cursor ? { cursor, limit: 20 } : { limit: 20 };
    return unwrapApiEnvelope<TimelinePage>(
      await httpClient.get(
        `${patientPath(familyId, patientId)}/timeline`,
        params,
        { signal, cache: 'no-store' },
      ),
    );
  },
  async uploadDocument(
    familyId: string,
    patientId: string,
    input: {
      documentName: string;
      documentType: PatientDocumentType;
      recordedDate: string;
      file: File;
    },
  ) {
    const form = new FormData();
    form.set('documentName', input.documentName);
    form.set('documentType', input.documentType);
    form.set('recordedDate', input.recordedDate);
    form.set('file', input.file);
    return unwrapApiEnvelope<BookDocument>(
      await httpClient.upload(
        `${patientPath(familyId, patientId)}/documents`,
        form,
      ),
    );
  },
  downloadDocument(familyId: string, patientId: string, id: string) {
    return httpClient.getBlob(
      `${patientPath(familyId, patientId)}/documents/${encodeURIComponent(id)}/file`,
      { cache: 'no-store' },
    );
  },
  async visit(id: string, signal: AbortSignal, patientId?: string) {
    return unwrapApiEnvelope<BookVisitDetail>(
      await httpClient.get(
        `${path}/visits/${encodeURIComponent(id)}`,
        patientId ? { patientId } : undefined,
        { signal, cache: 'no-store' },
      ),
    );
  },
  async saveDraft(
    id: string,
    body: {
      patientId: string;
      exam?: Partial<VisitExamInput>;
      vitals?: VisitVitals;
    },
  ) {
    return unwrapApiEnvelope<{
      encounterId: string;
      emrId: string;
      isFinalized: boolean;
      savedAt: string;
    }>(
      await httpClient.put(
        `${path}/visits/${encodeURIComponent(id)}/draft`,
        body,
      ),
    );
  },
  async confirm(id: string, body: ConfirmBookVisit) {
    return unwrapApiEnvelope<{ encounterId: string; finalizedAt: string }>(
      await httpClient.post(
        `${path}/visits/${encodeURIComponent(id)}/confirm`,
        body,
      ),
    );
  },
  async homeEnvironment(encounterId: string, signal?: AbortSignal) {
    const raw = unwrapApiEnvelope<HomeEnvironment | HomeEnvironmentEnvelope | null>(
      await httpClient.get(
        `${path}/visits/${encodeURIComponent(encounterId)}/home-environment`,
        undefined,
        { signal, cache: 'no-store' },
      ),
    );
    return normalizeHomeEnvironmentResponse(raw);
  },
  async previousHomeEnvironment(encounterId: string, signal?: AbortSignal) {
    return unwrapApiEnvelope<{
      sourceEncounterId: string;
      sourceDate: string;
      housingNotes?: string | null;
      waterSource?: string | null;
      pets?: string | null;
      fallRisk?: boolean | null;
      smokingInHouse?: boolean | null;
      notes?: string | null;
    } | null>(
      await httpClient.get(
        `${path}/visits/${encodeURIComponent(encounterId)}/home-environment/previous`,
        undefined,
        { signal, cache: 'no-store' },
      ),
    );
  },
  async saveHomeEnvironment(encounterId: string, body: SaveHomeEnvironmentBody) {
    const raw = unwrapApiEnvelope<HomeEnvironment | HomeEnvironmentEnvelope>(
      await httpClient.put(
        `${path}/visits/${encodeURIComponent(encounterId)}/home-environment`,
        body,
      ),
    );
    return normalizeHomeEnvironmentResponse(raw) ?? {};
  },
  async upsertReferralOrder(
    encounterId: string,
    patientId: string,
    body: {
      targetFacilityName: string;
      reasonForReferral: string;
      clinicalSummary: string;
      transportationMethod?: string;
    },
  ) {
    return unwrapApiEnvelope<ReferralOrderSummary>(
      await httpClient.post(
        `${path}/encounters/${encodeURIComponent(encounterId)}/patients/${encodeURIComponent(patientId)}/referral`,
        body,
      ),
    );
  },
  async submitReferralResult(referralId: string, body: FormData) {
    return unwrapApiEnvelope<{
      referral: ReferralOrderSummary;
      document: BookDocument | null;
    }>(
      await httpClient.upload(
        `${path}/referrals/${encodeURIComponent(referralId)}/results`,
        body,
      ),
    );
  },
  async reviewReferralOrder(referralId: string) {
    return unwrapApiEnvelope<ReferralOrderSummary>(
      await httpClient.patch(
        `${path}/referrals/${encodeURIComponent(referralId)}/review`,
        {},
      ),
    );
  },
  async updatePatientAdherence(
    encounterId: string,
    patientId: string,
    body: {
      patientAdherenceStatus: PatientAdherenceStatus;
      patientAdherenceNote?: string;
    },
  ) {
    return unwrapApiEnvelope<{
      id: string;
      patientAdherenceStatus: PatientAdherenceStatus;
      patientAdherenceNote: string | null;
      patientAdherenceUpdatedAt: string;
    }>(
      await httpClient.patch(
        `${path}/encounters/${encodeURIComponent(encounterId)}/patients/${encodeURIComponent(patientId)}/adherence`,
        body,
      ),
    );
  },
};

export function normalizeHomeEnvironmentResponse(
  raw: HomeEnvironment | HomeEnvironmentEnvelope | null | undefined,
): HomeEnvironment | null {
  if (!raw) return null;
  if ('homeEnvironment' in raw) {
    const nested = raw.homeEnvironment;
    const participants = raw.participants ?? nested?.participants;
    if (!nested && (!participants || participants.length === 0)) {
      return null;
    }
    return {
      ...(nested ?? {}),
      ...(raw.encounterId ? { encounterId: raw.encounterId } : {}),
      ...(participants ? { participants } : {}),
    };
  }
  return raw;
}
