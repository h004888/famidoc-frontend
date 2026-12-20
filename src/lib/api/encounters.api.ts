import { httpClient } from './http-client';
import { unwrapApiEnvelope } from './envelope';
import type { SlotWindow } from '@/lib/slot-windows';

export type EncounterType = 'HOME_VISIT' | 'TELEHEALTH' | 'TELEMEDICINE';
export type EncounterCategory = 'PERIODIC_ROUTINE' | 'AD_HOC_ON_DEMAND';
export type EncounterStatus =
  | 'REQUESTED'
  | 'PROPOSED'
  | 'CONFIRMED'
  | 'ON_THE_WAY'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'WRAP_UP'
  | 'PENDING_RECORD'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'DISPUTED'
  | 'RESCHEDULE_REQUESTED';

export type EncounterScheduleStage =
  | 'CADENCE_DRAFT'
  | 'AWAITING_FAMILY_CONFIRM'
  | 'AWAITING_DOCTOR_REVIEW'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export type RescheduleDecision = 'PENDING' | 'APPROVED' | 'REJECTED';
export type RescheduleRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface EncounterRescheduleRequestItem {
  id: string;
  encounterId: string;
  requestedByRole: 'FAMILY_REP' | 'DOCTOR' | string;
  requestedByUserId: string;
  proposedDate: string;
  proposedTime: string;
  reason: string;
  familyDecision: RescheduleDecision;
  doctorDecision: RescheduleDecision;
  facilityDecision: RescheduleDecision;
  status: RescheduleRequestStatus;
  createdAt?: string;
  resolvedAt?: string | null;
  encounter?: {
    id: string;
    contractId?: string;
    encounterType?: EncounterType | string;
    category?: EncounterCategory | string;
    visitScope?: EncounterVisitScope;
    scheduledDate?: string;
    scheduledTime?: string;
    encounterStatus?: EncounterStatus | string;
    doctor?: { id: string; doctorName: string };
    participants?: EncounterParticipant[];
    contract?: {
      id: string;
      contractNumber?: string;
      careGroupName?: string | null;
      isProxyRegistration?: boolean;
      homeVisitAddress?: string | null;
      onSiteContactName?: string | null;
      onSiteContactPhone?: string | null;
      onSiteContactRelation?: string | null;
      familyUnit?: {
        id: string;
        homeAddress?: string;
        representativeUser?: {
          id?: string;
          fullName?: string;
          name?: string;
          phone?: string;
        };
      };
    };
  };
}

export interface EncounterPatient {
  id: string;
  fullName: string;
  dateOfBirth?: string | null;
  gender?: string | null;
  relationshipToHead?: string | null;
  phone?: string;
  address?: string;
  allergies?: (string | { allergen: string })[];
  chronicDiseases?: string | string[] | null;
}

export interface EncounterContract {
  id: string;
  contractNumber?: string;
  contractStatus?: string;
  startDate?: string | null;
  endDate?: string | null;
  careGroupName?: string | null;
  isProxyRegistration?: boolean;
  homeVisitAddress?: string | null;
  onSiteContactName?: string | null;
  onSiteContactPhone?: string | null;
  onSiteContactRelation?: string | null;
  familyRepresentativeName?: string;
  familyRepresentativePhone?: string;
  familyUnit?: {
    id: string;
    familyName?: string;
    address?: string;
    homeAddress?: string;
    emergencyPhone?: string;
    representativeUser?: {
      id?: string;
      fullName?: string;
      name?: string;
      phone?: string;
      email?: string;
    };
  };
  members?: Array<{
    id?: string;
    patientId?: string;
    relationship?: string;
    patient?: EncounterPatient;
  }>;
  servicePackage?: {
    id: string;
    packageName: string;
  };
}

export type EncounterVisitScope = 'FAMILY' | 'INDIVIDUAL';

export type ParticipantAttendanceStatus = 'PLANNED' | 'PRESENT' | 'EXAMINED' | 'ABSENT';

export interface EncounterParticipant {
  id: string;
  patientId: string;
  attendanceStatus?: ParticipantAttendanceStatus;
  absenceReason?: string | null;
  patient?: EncounterPatient;
}

export interface EncounterRescheduleUsage {
  familyUsed: number;
  familyLimit: number;
  doctorUsed: number;
  doctorLimit: number;
}

export interface EncounterItem {
  id: string;
  contractId: string;
  contractStatus?: string;
  contractStartDate?: string | null;
  patientId?: string;
  doctorId: string;
  visitScope?: EncounterVisitScope;
  scheduledDate: string;
  scheduledTime: string;
  proposedDate?: string | null;
  proposedTime?: string | null;
  proposedBy?: string | null;
  rescheduleReason?: string | null;
  rescheduleCount?: number;
  rescheduleUsage?: EncounterRescheduleUsage;
  conflictAlert?: boolean;
  conflictDetails?: string | null;
  needsReschedule?: boolean;
  rescheduleNotice?: string | null;
  encounterType: EncounterType | string;
  category: EncounterCategory | string;
  encounterStatus: EncounterStatus | string;
  onTheWayAt?: string | null;
  arrivedAt?: string | null;
  familyConfirmedArrivalAt?: string | null;
  slotWindow?: string | null;
  doctorCompletedAt?: string | null;
  recordOverdueAt?: string | null;
  lateCompletionReason?: string | null;
  sessionDeadlines?: {
    sessionWindow: SlotWindow;
    sessionStartAt?: string;
    sessionEndAt: string;
    reminder21hAt: string;
    recordDeadlineAt: string;
    escalationAt: string;
    autoCloseAt?: string;
  };
  scheduleStage?: EncounterScheduleStage;
  milestoneIndex?: number | null;
  totalMilestones?: number | null;
  displayNotes?: string | null;
  subjectiveNote?: string | null;
  cancelReason?: string | null;
  objectiveExam?: string | null;
  assessment?: string | null;
  plan?: string | null;
  prescription?: any;
  icd10Code?: string | null;
  digitalSignature?: string | null;
  createdAt?: string;
  updatedAt?: string;
  patient?: EncounterPatient;
  participants?: EncounterParticipant[];
  rescheduleRequests?: EncounterRescheduleRequestItem[];
  clinicalEmrs?: Array<{
    id: string;
    patientId: string;
    isFinalized: boolean;
    prescriptions?: Array<{ id: string }>;
  }>;
  /** Chỉ có ở API phía gia đình: các lời dặn đã chia sẻ. */
  consultNotes?: Array<{ patientId: string; sharedAt: string | null }>;
  telehealthSession?: {
    id: string;
    encounterId: string;
    roomSid: string;
    doctorJoinedAt?: string | null;
    familyJoinedAt?: string | null;
    startedAt?: string | null;
    endedAt?: string | null;
    durationSeconds: number;
    networkQualityScore?: string | null;
    isFallbackChat: boolean;
  } | null;
  doctorReview?: {
    id: string;
    ratingStars: number;
    reviewComment?: string | null;
    createdAt?: string;
  } | null;
  contract?: EncounterContract;
  doctor?: {
    id: string;
    doctorName?: string;
    user?: {
      name?: string;
      phone?: string;
    };
    facility?: {
      id: string;
      facilityName?: string;
    };
  };
}

export interface DoctorTimetableResponse {
  data: EncounterItem[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface ListEncountersQueryDto {
  contractId?: string;
  includeChildRenewals?: boolean;
  status?: EncounterStatus | string;
  category?: EncounterCategory | string;
  encounterType?: EncounterType | string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

export interface CreatePeriodicEncounterDto {
  contractId: string;
  patientId?: string;
  patientIds?: string[];
  visitScope?: EncounterVisitScope;
  scheduledDate: string;
  scheduledTime: string;
  encounterType: EncounterType;
  clinicalNotes?: string;
}

export interface CreateAdHocEncounterDto {
  contractId: string;
  patientId?: string;
  patientIds?: string[];
  visitScope?: EncounterVisitScope;
  encounterType: EncounterType;
  desiredDate: string;
  desiredTime: string;
  reason: string;
}

export interface RequestRescheduleDto {
  proposedDate: string;
  proposedTime: string;
  rescheduleReason: string;
}

export interface DecideRescheduleRequestDto {
  decision: 'APPROVE' | 'REJECT';
  note?: string;
}

export interface FinalizeEncounterDto {
  scheduledDate?: string;
  scheduledTime?: string;
  encounterType?: EncounterType;
  subjectiveNote?: string;
  objectiveExam?: string;
  assessment?: string;
  plan?: string;
  prescription?: any;
  icd10Code?: string;
  digitalSignature?: string;
  notes?: string;
}

export interface AdjustCadenceMilestoneDto {
  scheduledDate?: string;
  scheduledTime?: string;
  encounterType?: EncounterType;
}

export interface DoctorRescheduleReviewDto {
  action?: 'ACCEPT' | 'COUNTER_PROPOSE' | 'REJECT';
  accept?: boolean;
  counterDate?: string;
  counterTime?: string;
  doctorNotes?: string;
  notes?: string;
}

export type SlotReasonCode =
  | 'AVAILABLE'
  | 'TAKEN'
  | 'OWN_VISIT'
  | 'FAMILY_SAME_DAY'
  | 'DAY_OFF'
  | 'PAST'
  | 'OUT_OF_CONTRACT';

export interface MonthlySlotStatus {
  available: boolean;
  reasonCode?: SlotReasonCode;
  reason?: string | null;
  label?: string | null;
}

export interface MonthlyAvailabilityDay {
  date: string;
  isDayOff: boolean;
  dayOffReason?: string | null;
  isOutOfContract?: boolean;
  outOfContractReason?: string | null;
  familyHasVisit: boolean;
  morning: MonthlySlotStatus;
  afternoon: MonthlySlotStatus;
  /** Chỉ có ở lịch Tư vấn Video (khung Tối). */
  evening?: MonthlySlotStatus;
}

export interface DoctorMonthlyAvailabilityResponse {
  month: string;
  doctorId: string;
  contractStartDate?: string | null;
  contractEndDate?: string | null;
  days: MonthlyAvailabilityDay[];
}

export const encountersApi = {
  getDoctorTimetable: async (query?: ListEncountersQueryDto): Promise<DoctorTimetableResponse> => {
    const raw = await httpClient.get<DoctorTimetableResponse | { data: EncounterItem[]; pagination: any }>(
      '/api/v1/encounters/timetable/doctor',
      query as Record<string, string | number | boolean | undefined>
    );
    const unwrapped = unwrapApiEnvelope(raw) as any;
    if (unwrapped && Array.isArray(unwrapped.data)) {
      return unwrapped as DoctorTimetableResponse;
    }
    if (Array.isArray(unwrapped)) {
      return {
        data: unwrapped,
        pagination: { page: 1, pageSize: unwrapped.length, totalItems: unwrapped.length, totalPages: 1 },
      };
    }
    return {
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    };
  },

  getFamilyTimetable: async (query?: ListEncountersQueryDto): Promise<DoctorTimetableResponse> => {
    const raw = await httpClient.get<DoctorTimetableResponse>(
      '/api/v1/encounters/timetable/family',
      query as Record<string, string | number | boolean | undefined>
    );
    const unwrapped = unwrapApiEnvelope(raw) as any;
    if (unwrapped && Array.isArray(unwrapped.data)) {
      return unwrapped as DoctorTimetableResponse;
    }
    return {
      data: Array.isArray(unwrapped) ? unwrapped : [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    };
  },

  getEncounterDetail: async (id: string): Promise<EncounterItem> => {
    const raw = await httpClient.get<EncounterItem>(`/api/v1/encounters/${id}`);
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  createPeriodicEncounter: async (payload: CreatePeriodicEncounterDto): Promise<EncounterItem> => {
    const raw = await httpClient.post<EncounterItem>('/api/v1/encounters/periodic', payload);
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  createAdHocEncounter: async (payload: CreateAdHocEncounterDto): Promise<EncounterItem> => {
    const raw = await httpClient.post<EncounterItem>('/api/v1/encounters/ad-hoc', payload);
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  confirmEncounter: async (
    id: string,
    payload: { confirmed?: boolean; confirmedTime?: string; reason?: string } | boolean = true,
    confirmedTime?: string,
  ): Promise<any> => {
    const body: { confirmed: boolean; confirmedTime?: string; reason?: string } =
      typeof payload === 'boolean'
        ? { confirmed: payload }
        : { confirmed: payload.confirmed ?? true };
    // Giờ gọi bác sĩ chốt (HH:mm) phải được gửi lên, nếu không backend giữ 08:00/13:30.
    const time = typeof payload === 'boolean' ? confirmedTime : (payload.confirmedTime ?? confirmedTime);
    if (body.confirmed && time) body.confirmedTime = time;
    if (!body.confirmed && typeof payload === 'object' && payload.reason?.trim()) {
      body.reason = payload.reason.trim();
    }
    const raw = await httpClient.patch(`/api/v1/encounters/${id}/confirm`, body);
    return unwrapApiEnvelope(raw);
  },

  confirmArrival: async (id: string): Promise<EncounterItem> => {
    const raw = await httpClient.patch<EncounterItem>(`/api/v1/encounters/${id}/confirm-arrival`, {});
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  completeEncounter: async (
    id: string,
    payload: { lateCompletionReason?: string } = {},
  ): Promise<EncounterItem> => {
    const raw = await httpClient.patch<EncounterItem>(`/api/v1/encounters/${id}/complete`, payload);
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  updateParticipantAttendance: async (
    id: string,
    patientId: string,
    attendanceStatus: Exclude<ParticipantAttendanceStatus, 'EXAMINED'>,
    absenceReason?: string,
  ): Promise<{
    encounterId: string;
    patientId: string;
    attendanceStatus: string;
    absenceReason?: string | null;
  }> => {
    const raw = await httpClient.patch(
      `/api/v1/encounters/${id}/participants/${patientId}/attendance`,
      {
        attendanceStatus,
        ...(absenceReason !== undefined ? { absenceReason } : {}),
      },
    );
    return unwrapApiEnvelope(raw) as {
      encounterId: string;
      patientId: string;
      attendanceStatus: string;
      absenceReason?: string | null;
    };
  },

  requestReschedule: async (id: string, payload: RequestRescheduleDto): Promise<any> => {
    const raw = await httpClient.post(`/api/v1/encounters/${id}/reschedule`, payload);
    return unwrapApiEnvelope(raw);
  },

  decideRescheduleRequest: async (
    encounterId: string,
    requestId: string,
    payload: DecideRescheduleRequestDto
  ): Promise<EncounterRescheduleRequestItem> => {
    const raw = await httpClient.patch<EncounterRescheduleRequestItem>(
      `/api/v1/encounters/${encounterId}/reschedule-requests/${requestId}/decision`,
      payload
    );
    return unwrapApiEnvelope(raw) as EncounterRescheduleRequestItem;
  },

  getPendingRescheduleRequests: async (
    contractId?: string,
    includeChildRenewals?: boolean,
  ): Promise<EncounterRescheduleRequestItem[]> => {
    const query = contractId
      ? {
          contractId,
          ...(includeChildRenewals !== undefined ? { includeChildRenewals } : {}),
        }
      : undefined;
    const raw = await httpClient.get<EncounterRescheduleRequestItem[]>(
      '/api/v1/encounters/reschedule-requests/pending',
      query,
    );
    const unwrapped = unwrapApiEnvelope(raw);
    return Array.isArray(unwrapped) ? unwrapped : [];
  },

  getFacilityScheduleBoard: async (
    fromDate?: string,
    toDate?: string,
    /** Chỉ Admin dùng; bỏ trống để xem toàn bộ nền tảng. CSYT luôn bị giới hạn ở cơ sở của mình. */
    facilityId?: string,
    encounterType?: EncounterType,
  ): Promise<{
    facilityId: string | null;
    encounters: EncounterItem[];
    pendingRescheduleRequests: EncounterRescheduleRequestItem[];
  }> => {
    const raw = await httpClient.get<any>('/api/v1/encounters/facility/schedule-board', {
      fromDate,
      toDate,
      facilityId,
      ...(encounterType ? { encounterType } : {}),
    });
    return unwrapApiEnvelope(raw) as {
      facilityId: string | null;
      encounters: EncounterItem[];
      pendingRescheduleRequests: EncounterRescheduleRequestItem[];
    };
  },

  finalizeEncounter: async (id: string, payload: FinalizeEncounterDto): Promise<EncounterItem> => {
    const raw = await httpClient.patch<EncounterItem>(`/api/v1/encounters/${id}/finalize`, payload);
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  reviewReschedule: async (id: string, payload: DoctorRescheduleReviewDto): Promise<EncounterItem> => {
    const raw = await httpClient.patch<EncounterItem>(`/api/v1/encounters/${id}/reschedule-review`, payload);
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  finalizeCadenceSchedule: async (
    contractId: string
  ): Promise<{ finalizedCount: number; encounters: EncounterItem[] }> => {
    const raw = await httpClient.post<any>(`/api/v1/encounters/cadence/finalize/${contractId}`, {});
    return unwrapApiEnvelope(raw);
  },

  confirmCadenceSchedule: async (
    contractId: string
  ): Promise<{ confirmedCount: number; encounters: EncounterItem[] }> => {
    const raw = await httpClient.post<any>(`/api/v1/encounters/cadence/confirm/${contractId}`, {});
    return unwrapApiEnvelope(raw);
  },

  adjustCadenceMilestone: async (
    id: string,
    payload: AdjustCadenceMilestoneDto
  ): Promise<EncounterItem> => {
    const raw = await httpClient.patch<EncounterItem>(`/api/v1/encounters/cadence/${id}`, payload);
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  backfillCadence: async (
    contractId: string
  ): Promise<{ generatedCount: number; encounters: EncounterItem[] }> => {
    const raw = await httpClient.post<any>(`/api/v1/encounters/cadence/backfill/${contractId}`, {});
    return unwrapApiEnvelope(raw);
  },

  getDoctorMonthlyAvailability: async (
    doctorId: string,
    month: string,
    contractId?: string,
    excludeEncounterId?: string
  ): Promise<DoctorMonthlyAvailabilityResponse> => {
    const raw = await httpClient.get<DoctorMonthlyAvailabilityResponse>(
      `/api/v1/encounters/doctors/${doctorId}/monthly-availability`,
      {
        month,
        ...(contractId ? { contractId } : {}),
        ...(excludeEncounterId ? { excludeEncounterId } : {}),
      }
    );
    return unwrapApiEnvelope(raw) as DoctorMonthlyAvailabilityResponse;
  },

  withdrawRescheduleRequest: async (
    encounterId: string,
    requestId: string
  ): Promise<EncounterRescheduleRequestItem> => {
    const raw = await httpClient.patch<EncounterRescheduleRequestItem>(
      `/api/v1/encounters/${encounterId}/reschedule-requests/${requestId}/withdraw`,
      {}
    );
    return unwrapApiEnvelope(raw) as EncounterRescheduleRequestItem;
  },

  doctorManualSchedule: async (
    encounterId: string,
    payload: { proposedDate: string; slotWindow: SlotWindow }
  ): Promise<EncounterItem> => {
    const raw = await httpClient.patch<EncounterItem>(
      `/api/v1/encounters/${encounterId}/doctor-manual-schedule`,
      payload
    );
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  retryContractAutoSchedule: async (
    contractId: string
  ): Promise<{ scheduledCount: number; encounters: EncounterItem[] }> => {
    const raw = await httpClient.post<{ scheduledCount: number; encounters: EncounterItem[] }>(
      `/api/v1/encounters/contracts/${contractId}/retry-auto-schedule`,
      {}
    );
    return unwrapApiEnvelope(raw);
  },

  getDoctorVideoAvailability: async (
    doctorId: string,
    month: string,
    contractId?: string
  ): Promise<any> => {
    const raw = await httpClient.get<any>(
      `/api/v1/encounters/doctors/${doctorId}/video-availability`,
      {
        month,
        ...(contractId ? { contractId } : {}),
      }
    );
    return unwrapApiEnvelope(raw);
  },

  cancelEncounter: async (encounterId: string, reason?: string): Promise<EncounterItem> => {
    const raw = await httpClient.patch<EncounterItem>(
      `/api/v1/encounters/${encounterId}/cancel`,
      { reason }
    );
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  completeWrapUp: async (
    encounterId: string,
    payload: { patientIds: string[]; notes?: string }
  ): Promise<EncounterItem> => {
    const raw = await httpClient.patch<EncounterItem>(
      `/api/v1/encounters/${encounterId}/finalize`,
      {
        plan: payload.notes || 'Tư vấn theo dõi tại nhà — Không kê đơn',
      }
    );
    return unwrapApiEnvelope(raw) as EncounterItem;
  },

  remindWrapUp: async (encounterId: string): Promise<{ ok: boolean }> => {
    const raw = await httpClient.post<{ ok: boolean }>(
      `/api/v1/encounters/${encounterId}/remind-wrap-up`,
      {}
    );
    return unwrapApiEnvelope(raw);
  },

  recoverVideoEncounter: async (
    encounterId: string,
    payload: {
      mode: 'REFUND_ONLY' | 'RESCHEDULE_MAKEUP';
      reason: string;
      targetDate?: string;
      slotWindow?: SlotWindow;
      scheduledTime?: string;
    }
  ): Promise<{
    mode: 'REFUND_ONLY' | 'RESCHEDULE_MAKEUP';
    recoveredEncounterId: string;
    refunded: boolean;
    makeupEncounter: EncounterItem | null;
  }> => {
    const raw = await httpClient.post<any>(
      `/api/v1/encounters/${encodeURIComponent(encounterId)}/recover`,
      payload
    );
    return unwrapApiEnvelope(raw);
  },
};