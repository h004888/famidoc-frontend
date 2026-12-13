import { unwrapApiEnvelope } from './envelope';
import { httpClient } from './http-client';

export interface AdminPage<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export type AdminUserRole = 'ADMIN' | 'HEALTHCARE_FACILITY' | 'DOCTOR' | 'FAMILY_REP';
export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: AdminUserRole;
  status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'LOCKED';
  canRestore?: boolean;
}

export interface AdminAuditLog {
  id: string;
  timestamp: string;
  action: string;
  resourceName: string;
  resourceId: string;
  clientIp: string;
  details?: { reason?: string; previousStatus?: string; status?: string } | null;
  actorUser: Pick<AdminUser, 'fullName' | 'role'> | null;
}

export type ComplaintStatus = 'SUBMITTED' | 'INVESTIGATING' | 'RESOLVED' | 'CLOSED';
export type ComplaintSenderRole = 'FAMILY_REP' | 'DOCTOR' | 'HEALTHCARE_FACILITY';
export type ComplaintOutcome = 'NO_VIOLATION' | 'WARNING' | 'SERVICE_CORRECTION' | 'REFERRED_TO_FACILITY' | 'ACCEPTED_REASON';

export interface ComplaintMessageItem {
  id: string;
  complaintId: string;
  senderUserId: string;
  senderRole: string;
  body: string;
  attachmentKeys?: string[] | null;
  createdAt: string;
  senderUser?: {
    id: string;
    fullName: string;
    role: string;
  };
}

export interface AdminComplaint {
  id: string;
  complaintCode: string;
  complaintCategory: string;
  description: string;
  status: ComplaintStatus;
  createdAt: string;
  contractId?: string | null;
  b2bContractId?: string | null;
  /** Ca khám liên quan (nếu phản ánh gắn với một ca cụ thể). */
  encounterId?: string | null;
  evidenceAttachments?: string[] | null;
  doctorResponse?: string | null;
  doctorEvidenceAttachments?: string[] | null;
  doctorRespondedAt?: string | null;
  familyResponse?: string | null;
  familyEvidenceAttachments?: string[] | null;
  familyRespondedAt?: string | null;
  facilityReviewedAt?: string | null;
  complainantUser?: { fullName: string; role?: string };
  _count?: { messages: number };
  contract?: {
    id?: string;
    contractNumber: string;
    careGroupName?: string | null;
    homeVisitAddress?: string | null;
    facility?: { facilityName: string };
    doctor?: { doctorName: string } | null;
    familyUnit?: {
      representativeUser?: { id?: string; fullName?: string | null } | null;
    } | null;
  } | null;
  b2bContract?: {
    id: string;
    contractCode: string;
    status: string;
    platformCommissionRate?: number | string | null;
    facilityRevenueRate?: number | string | null;
    startDate?: string | null;
    endDate?: string | null;
    revisionReason?: string | null;
    facility?: {
      id?: string;
      facilityName: string;
      facilityTier?: string | null;
      hospitalGrade?: string | null;
    };
  } | null;
}

export interface AdminComplaintDetail extends AdminComplaint {
  doctorResponse?: string | null;
  doctorEvidenceAttachments?: string[] | null;
  doctorRespondedAt?: string | null;
  familyResponse?: string | null;
  familyEvidenceAttachments?: string[] | null;
  familyRespondedAt?: string | null;
  facilityResponse?: string | null;
  /** Thời điểm Admin xác nhận và hạn 24 giờ để CSYT gửi biên bản xác minh (chỉ khi đang INVESTIGATING). */
  investigatedAt?: string | null;
  facilityReviewDueAt?: string | null;
  resolutionOutcome?: ComplaintOutcome | null;
  resolutionNotes?: string | null;
  evidenceAttachments?: string[] | null;
  messages?: ComplaintMessageItem[];
  encounter?: {
    id: string;
    encounterType: string;
    encounterStatus: string;
    scheduledDate: string;
    scheduledTime: string;
    slotWindow?: string | null;
    telehealthSession?: {
      startedAt?: string | null;
      endedAt?: string | null;
      durationSeconds?: number;
      doctorJoinedAt?: string | null;
      familyJoinedAt?: string | null;
    } | null;
  } | null;
}

export type AdminPeriod = 'weekly' | 'monthly' | 'yearly';
export interface AdminOverview {
  gmvVnd: number;
  activeContracts: number;
  doctors: number;
  facilities: number;
  openComplaints: number;
  counts: { total: number; completed: number; pending: number; cancelled: number };
  queue: AdminComplaint[];
  series: Array<{ label: string; HOME_VISIT: number; TELEHEALTH: number; FACILITY_VISIT: number }>;
}

export interface AdminFinanceReport {
  year: number;
  environment: 'LIVE' | 'TEST';
  totals: { purchasingFamilies?: number; receivedVnd: number; paidVnd: number; netVnd: number };
  months: { month: number; receivedVnd: number; paidVnd: number }[];
}

export const complaintStatusLabel: Record<ComplaintStatus, string> = {
  SUBMITTED: 'Chờ Admin xác nhận', INVESTIGATING: 'Đang xác minh', RESOLVED: 'Đã giải quyết', CLOSED: 'Đã đóng',
};

export type ComplaintSortOption = 'newest' | 'oldest' | 'code_asc' | 'code_desc' | 'status';

export const complaintSortLabel: Record<ComplaintSortOption, string> = {
  newest: 'Mới nhất trước',
  oldest: 'Cũ nhất trước',
  code_asc: 'Theo mã / Gia đình (A → Z)',
  code_desc: 'Theo mã / Gia đình (Z → A)',
  status: 'Ưu tiên chưa xử lý',
};

async function get<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
  return unwrapApiEnvelope(await httpClient.get(path, params, { cache: 'no-store' }));
}

export interface AdminFamilyOption {
  id: string;
  homeAddress: string | null;
  representativeName: string;
  representativePhone: string;
  representativeEmail: string;
  patients: Array<{
    id: string;
    fullName: string;
    relationship: string | null;
  }>;
}

export interface AdminRevenueConfig {
  facilityRevenueRate: number;
  platformCommissionRate: number;
  updatedAt: string | null;
}

export const adminApi = {
  revenueConfig: () => get<AdminRevenueConfig>('/api/v1/admin/revenue-config'),
  updateRevenueConfig: async (payload: { facilityRevenueRate: number; platformCommissionRate: number }): Promise<AdminRevenueConfig> =>
    unwrapApiEnvelope(await httpClient.patch('/api/v1/admin/revenue-config', payload)),
  overview: (period: AdminPeriod, environment: 'LIVE' | 'TEST' = 'LIVE') => get<AdminOverview>('/api/v1/admin/overview', { period, environment }),
  financeReport: (year: number, environment: AdminFinanceReport['environment']) =>
    get<AdminFinanceReport>('/api/v1/admin/finance-report', { year, environment }),
  users: (params: { page: number; limit?: number; role?: AdminUserRole; q?: string }) =>
    get<AdminPage<AdminUser>>('/api/v1/admin/users', params),
  families: (params?: { q?: string }) =>
    get<{ items: AdminFamilyOption[] }>('/api/v1/admin/families', params),
  auditLogs: (params: {
    page: number;
    limit?: number;
    action?: string;
    q?: string;
    resourceName?: string;
    resourceId?: string;
  }) => get<AdminPage<AdminAuditLog>>('/api/v1/admin/audit-logs', params),
  changeUserStatus: async (id: string, status: 'SUSPENDED' | 'ACTIVE', reason: string): Promise<AdminUser> =>
    unwrapApiEnvelope(await httpClient.patch(`/api/v1/admin/users/${id}/status`, { status, reason })),
  complaints: (params: {
    page: number;
    status?: ComplaintStatus;
    complainantRole?: ComplaintSenderRole;
    sort?: ComplaintSortOption;
    q?: string;
  }) =>
    get<AdminPage<AdminComplaint>>('/api/v1/admin/complaints', params),
  facilityComplaints: (params: {
    page: number;
    status?: ComplaintStatus;
    complainantRole?: ComplaintSenderRole;
    sort?: ComplaintSortOption;
    q?: string;
  }) =>
    get<AdminPage<AdminComplaint>>('/api/v1/facilities/me/complaints', params),
  complaint: (id: string) => get<AdminComplaintDetail>(`/api/v1/complaints/${id}`),
  uploadComplaintEvidence: async (file: File): Promise<{ evidenceKey: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    return unwrapApiEnvelope(
      await httpClient.post('/api/v1/complaints/evidence', formData),
    );
  },
  submitB2bComplaint: async (payload: {
    b2bContractId: string;
    category: string;
    description: string;
    evidenceKeys?: string[];
  }): Promise<AdminComplaintDetail> =>
    unwrapApiEnvelope(await httpClient.post('/api/v1/complaints', payload)),
  postComplaintMessage: async (
    id: string,
    payload: { body: string; evidenceKeys?: string[] },
  ): Promise<ComplaintMessageItem> =>
    unwrapApiEnvelope(
      await httpClient.post(`/api/v1/complaints/${id}/messages`, payload),
    ),
  downloadComplaintEvidenceBlob: (complaintId: string, key: string): Promise<Blob> =>
    httpClient.getBlob(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/evidence?key=${encodeURIComponent(key)}`,
    ),
  updateComplaint: async (id: string, payload: { action: 'INVESTIGATE' | 'CLOSE' } | {
    action: 'RESOLVE';
    outcome: ComplaintOutcome;
    notes: string;
    recoveryMode?: 'REFUND_ONLY' | 'RESCHEDULE_MAKEUP';
    skipFacilityReview?: boolean;
    makeupGraceDays?: number;
  } | {
    action: 'FACILITY_RESPONSE'; notes: string;
  }): Promise<AdminComplaintDetail> =>
    unwrapApiEnvelope(await httpClient.patch(`/api/v1/complaints/${id}/resolve`, payload)),
};
