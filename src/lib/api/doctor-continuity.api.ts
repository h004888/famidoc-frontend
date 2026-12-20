import { httpClient } from './http-client';
import { unwrapApiEnvelope } from './envelope';
import type { SlotWindow } from '@/lib/slot-windows';

export type DoctorIncidentReason =
  | 'ILLNESS'
  | 'ACCIDENT'
  | 'LONG_LEAVE'
  | 'SUSPENSION'
  | 'OTHER_FORCE_MAJEURE';

export type DoctorContinuityIncidentStatus =
  | 'AWAITING_FAMILY_CHOICE'
  | 'OPEN'
  | 'PENDING_DOCTOR_ACCEPT'
  | 'PENDING_FAMILY_CONSENT'
  | 'RESOLVED_REPLACED'
  | 'ESCALATED_NO_REPLACEMENT'
  | 'CANCELLED';

export const OPEN_INCIDENT_STATUSES = [
  'AWAITING_FAMILY_CHOICE',
  'OPEN',
  'PENDING_DOCTOR_ACCEPT',
  'PENDING_FAMILY_CONSENT',
  'ESCALATED_NO_REPLACEMENT',
] as const;

export const DOCTOR_INCIDENT_REASON_LABELS: Record<DoctorIncidentReason, string> = {
  ILLNESS: 'Ốm đau / điều trị y tế',
  ACCIDENT: 'Tai nạn bất khả kháng',
  LONG_LEAVE: 'Nghỉ dài hạn / thai sản',
  SUSPENSION: 'Tạm đình chỉ hành nghề',
  OTHER_FORCE_MAJEURE: 'Lý do bất khả kháng khác',
};

export const DOCTOR_INCIDENT_STATUS_LABELS: Record<
  DoctorContinuityIncidentStatus,
  string
> = {
  AWAITING_FAMILY_CHOICE: 'Chờ Gia đình chọn hướng xử lý',
  OPEN: 'Chờ CSYT bố trí BS thay thế',
  PENDING_DOCTOR_ACCEPT: 'Chờ BS thay thế xác nhận',
  PENDING_FAMILY_CONSENT: 'Chờ Gia đình đồng thuận',
  RESOLVED_REPLACED: 'Đã thay thế bác sĩ',
  ESCALATED_NO_REPLACEMENT: 'Chưa có BS thay thế (chờ xử lý tiếp)',
  CANCELLED: 'Đã hủy',
};

export interface IncidentDoctorSummary {
  id: string;
  userId: string;
  doctorName: string;
  academicTitle?: string | null;
  specialty: string;
  experienceYears: number;
  clinicalTier: string;
  ratingAvg?: number;
  totalReviews?: number;
  bio?: string | null;
  acceptingNewContracts?: boolean;
  user?: { avatarUrl?: string | null } | null;
}

export interface IncidentUpcomingEncounter {
  id: string;
  encounterType: string;
  scheduledDate: string;
  slotWindow: SlotWindow;
  encounterStatus: string;
  needsReschedule: boolean;
  rescheduleNotice?: string | null;
  willConflictWithProposedDoctor: boolean;
}

export interface IncidentConflictEncounter {
  id: string;
  scheduledDate: string;
  slotWindow: SlotWindow;
  encounterType: string;
  encounterStatus: string;
}

export interface DoctorContinuityIncidentDto {
  id: string;
  incidentCode: string;
  contractId: string;
  facilityId: string;
  originalDoctorId: string;
  proposedDoctorId?: string | null;
  replacementDoctorId?: string | null;
  reportedByUserId: string;
  reportedByRole: string;
  reasonCategory: DoctorIncidentReason;
  reasonDetail: string;
  evidenceNote?: string | null;
  status: DoctorContinuityIncidentStatus;
  familyChoiceDeadlineAt?: string | null;
  familyChoiceRemindedAt?: string | null;
  familyChosenAt?: string | null;
  familyChoice?: string | null;
  familyRejectCount?: number;
  slaDeadlineAt: string;
  isOverdue: boolean;
  proposedAt?: string | null;
  doctorAcceptedAt?: string | null;
  doctorAcceptNote?: string | null;
  familyTermsHash?: string | null;
  familyDecidedAt?: string | null;
  familyDecisionNote?: string | null;
  addendumId?: string | null;
  proposalHistory: Array<Record<string, unknown>>;
  scheduleSyncSummary?: {
    totalFutureEncounters: number;
    transferredCount: number;
    conflictCount: number;
    transferredEncounterIds: string[];
    conflictEncounterIds: string[];
    expiredCancelledCount?: number;
    refundedHomeVisits?: number;
    refundedTelehealth?: number;
  } | null;
  conflictEncounters?: IncidentConflictEncounter[];
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  contract?: {
    id: string;
    contractNumber: string;
    contractStatus: string;
    careGroupName?: string | null;
    isProxyRegistration?: boolean;
    homeVisitAddress?: string | null;
    onSiteContactName?: string | null;
    onSiteContactPhone?: string | null;
    onSiteContactRelation?: string | null;
    startDate: string;
    endDate: string;
    memberCount: number;
    servicePackage?: { id: string; packageName: string; packageCode: string } | null;
    familyUnit?: {
      id: string;
      representativeUserId: string;
      homeAddress?: string;
      representativeUser?: {
        id: string;
        fullName: string;
        phone?: string;
        email?: string;
      } | null;
    } | null;
  };
  facility?: {
    id: string;
    userId: string;
    facilityName: string;
    hotline?: string;
    address?: string;
  };
  originalDoctor?: IncidentDoctorSummary;
  proposedDoctor?: IncidentDoctorSummary | null;
  replacementDoctor?: IncidentDoctorSummary | null;
  reportedByUser?: { id: string; fullName: string; role: string } | null;
  addendum?: {
    id: string;
    addendumNumber: string;
    addendumType: string;
    status: string;
    activatedAt?: string | null;
    termsHash: string;
    termsSnapshot?: Record<string, unknown>;
  } | null;
  upcomingEncounters?: IncidentUpcomingEncounter[];
}

export interface ReplacementCandidateDoctorDto {
  id: string;
  doctorName: string;
  academicTitle?: string | null;
  specialty: string;
  experienceYears: number;
  clinicalTier: string;
  ratingAvg: number;
  totalReviews: number;
  avatarUrl?: string | null;
  activePanelCount: number;
  maxPanelCapacity: number;
  remainingSlots: number;
  isTierEquivalentOrHigher: boolean;
  conflictCount: number;
  conflictDates: string[];
  conflictEncounters?: IncidentConflictEncounter[];
  totalFutureEncounters: number;
}

export interface ReportDoctorIncidentPayload {
  doctorId?: string;
  contractIds?: string[];
  reasonCategory: DoctorIncidentReason;
  reasonDetail: string;
  evidenceNote?: string;
  slaHours?: number;
}

export interface ReportDoctorIncidentResponse {
  doctorId: string;
  doctorName: string;
  acceptingNewContracts: boolean;
  createdCount: number;
  pendingContractCount?: number;
  createdIncidents: DoctorContinuityIncidentDto[];
  skippedContractIds: string[];
  ongoingEncounterWarnings: Array<{
    id: string;
    contractId: string;
    encounterStatus: string;
    scheduledDate: string;
  }>;
}

export interface ListDoctorIncidentsParams {
  status?: DoctorContinuityIncidentStatus;
  contractId?: string;
  overdueOnly?: boolean;
  page?: number;
  limit?: number;
}

export interface PaginatedDoctorIncidents {
  items: DoctorContinuityIncidentDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const doctorContinuityApi = {
  async reportIncident(
    payload: ReportDoctorIncidentPayload
  ): Promise<ReportDoctorIncidentResponse> {
    const raw = await httpClient.post<unknown>(
      '/api/v1/contracts/doctor-incidents',
      payload
    );
    return unwrapApiEnvelope<ReportDoctorIncidentResponse>(raw);
  },

  async updateDoctorAvailability(
    doctorId: string,
    payload: { acceptingNewContracts: boolean; reason?: string }
  ): Promise<{
    id: string;
    doctorName: string;
    onboardingStatus: string;
    acceptingNewContracts: boolean;
    unavailableReason?: string | null;
    unavailableSince?: string | null;
  }> {
    const raw = await httpClient.patch<unknown>(
      `/api/v1/contracts/doctors/${doctorId}/availability`,
      payload
    );
    return unwrapApiEnvelope(raw);
  },

  async listIncidents(
    params: ListDoctorIncidentsParams = {}
  ): Promise<PaginatedDoctorIncidents> {
    const search = new URLSearchParams();
    if (params.status) search.set('status', params.status);
    if (params.contractId) search.set('contractId', params.contractId);
    if (params.overdueOnly !== undefined) {
      search.set('overdueOnly', String(params.overdueOnly));
    }
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    const qs = search.toString();
    const raw = await httpClient.get<unknown>(
      `/api/v1/contracts/doctor-incidents${qs ? `?${qs}` : ''}`
    );
    return unwrapApiEnvelope<PaginatedDoctorIncidents>(raw);
  },

  async getIncidentDetail(
    incidentId: string
  ): Promise<DoctorContinuityIncidentDto> {
    const raw = await httpClient.get<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}`
    );
    return unwrapApiEnvelope<DoctorContinuityIncidentDto>(raw);
  },

  async listCandidates(incidentId: string): Promise<{
    incidentId: string;
    contractId: string;
    originalDoctorTier: string;
    totalFutureEncounters: number;
    candidates: ReplacementCandidateDoctorDto[];
  }> {
    const raw = await httpClient.get<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}/candidates`
    );
    return unwrapApiEnvelope(raw);
  },

  async proposeReplacement(
    incidentId: string,
    payload: { doctorId: string; note?: string }
  ): Promise<DoctorContinuityIncidentDto> {
    const raw = await httpClient.post<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}/propose-replacement`,
      payload
    );
    return unwrapApiEnvelope<DoctorContinuityIncidentDto>(raw);
  },

  async decideDoctorHandover(
    incidentId: string,
    payload: { decision: 'ACCEPT' | 'REJECT'; note?: string }
  ): Promise<DoctorContinuityIncidentDto> {
    const raw = await httpClient.post<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}/doctor-decision`,
      payload
    );
    return unwrapApiEnvelope<DoctorContinuityIncidentDto>(raw);
  },

  async submitFamilyChoice(
    incidentId: string,
    payload: {
      choice: 'WAIT_FACILITY' | 'TERMINATE';
      reason?: string;
    }
  ): Promise<DoctorContinuityIncidentDto> {
    const raw = await httpClient.post<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}/family-choice`,
      payload
    );
    return unwrapApiEnvelope<DoctorContinuityIncidentDto>(raw);
  },

  async decideFamilyReplacement(
    incidentId: string,
    payload: {
      decision: 'APPROVE' | 'REJECT';
      termsHash?: string;
      reason?: string;
      rejectAction?: 'WAIT_ANOTHER' | 'TERMINATE';
    }
  ): Promise<DoctorContinuityIncidentDto> {
    const raw = await httpClient.post<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}/family-decision`,
      payload
    );
    return unwrapApiEnvelope<DoctorContinuityIncidentDto>(raw);
  },

  async terminateContract(
    incidentId: string,
    payload: { reason: string }
  ): Promise<DoctorContinuityIncidentDto> {
    const raw = await httpClient.post<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}/terminate-contract`,
      payload
    );
    return unwrapApiEnvelope<DoctorContinuityIncidentDto>(raw);
  },

  async withdrawProposal(
    incidentId: string,
    payload: { note?: string } = {}
  ): Promise<DoctorContinuityIncidentDto> {
    const raw = await httpClient.post<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}/withdraw-proposal`,
      payload
    );
    return unwrapApiEnvelope<DoctorContinuityIncidentDto>(raw);
  },

  async closeDoctorResumed(
    incidentId: string,
    payload: { note: string }
  ): Promise<DoctorContinuityIncidentDto> {
    const raw = await httpClient.post<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}/close-doctor-resumed`,
      payload
    );
    return unwrapApiEnvelope<DoctorContinuityIncidentDto>(raw);
  },

  async escalateNoReplacement(
    incidentId: string,
    payload: { reason: string }
  ): Promise<DoctorContinuityIncidentDto> {
    const raw = await httpClient.post<unknown>(
      `/api/v1/contracts/doctor-incidents/${incidentId}/escalate`,
      payload
    );
    return unwrapApiEnvelope<DoctorContinuityIncidentDto>(raw);
  },
};
