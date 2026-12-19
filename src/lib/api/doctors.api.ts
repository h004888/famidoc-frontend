import type { DoctorDegree, DoctorPriceGroup, FacilityTier } from './pricing-policy.api';
import { httpClient } from './http-client';
import { fetchPaginatedList } from './paginated-list';
import { unwrapApiEnvelope } from './envelope';
import type { DoctorClinicalTier } from './public.api';

export interface DoctorQuotaProposalDto {
  id: string;
  doctorId: string;
  facilityId: string;
  currentMaxPanel: number;
  requestedMaxPanel: number;
  activeAndHeldCount?: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  doctor?: {
    id: string;
    doctorName: string;
    specialty?: string;
    clinicalTier?: DoctorClinicalTier;
    maxPanelCapacity?: number;
    activePanelCount?: number;
  };
  facility?: {
    id: string;
    facilityName: string;
  };
}

export interface AdminDoctorsStatusCounts {
  ALL: number;
  FACILITY_VERIFIED: number;
  PENDING_FACILITY_REVIEW: number;
  ACTIVE: number;
  PENDING_SUBMISSION: number;
  SUSPENDED: number;
}

export interface AdminDoctorsPagedResult {
  items: DoctorProfileDto[];
  total: number;
  page: number;
  limit: number;
  statusCounts?: AdminDoctorsStatusCounts;
}

export interface DoctorCredentialDto {
  id?: string;
  credentialType: 'PRACTICE_LICENSE_CCHN' | 'FAMILY_MEDICINE_CERT' | 'DEGREE';
  certificateNumber: string;
  issueDate: string;
  issuingAuthority: string;
  fileUrl: string;
  /** Danh sách tệp scan của giấy tờ (tối đa 5) */
  files?: DoctorCredentialFileDto[];
  facilityVerified?: boolean;
  platformApproved?: boolean;
  rejectionReason?: string | null;
}

export interface DoctorCredentialFileDto {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  fileUrl: string;
}

export interface DoctorSpecialtyItemDto {
  id?: string;
  code?: string;
  nameVi: string;
  isPrimary?: boolean;
}

export interface DoctorProfileDto {
  avatarUrl?: string | null;
  id: string;
  userId?: string;
  doctorName: string;
  email?: string;
  phone?: string;
  acceptingNewContracts?: boolean;
  unavailableReason?: string | null;
  unavailableSince?: string | null;
  pendingContractCount?: number;
  specialty: string;
  specialties?: DoctorSpecialtyItemDto[];
  academicTitle?: string | null;
  degreeId?: string | null;
  academicTitleId?: string | null;
  doctorDegree?: DoctorDegree | null;
  /** Nhóm trình độ có hiệu lực tính giá (văn bằng đã được nền tảng duyệt). */
  doctorPriceGroup?: DoctorPriceGroup;
  /** Hạng CSYT có hiệu lực tính giá (đã được Admin xác nhận). */
  facilityTier?: FacilityTier;
  experienceYears: number;
  clinicalTier?: DoctorClinicalTier;
  bio?: string | null;
  activePanelCount?: number;
  maxPanelCapacity?: number;
  activeAndHeldCount?: number;
  remainingSlots?: number;
  isQuotaFull?: boolean;
  ratingAvg?: number;
  totalReviews?: number;
  onboardingStatus:
    | 'PENDING_SUBMISSION'
    | 'PENDING_FACILITY_REVIEW'
    | 'FACILITY_VERIFIED'
    | 'ACTIVE'
    | 'SUSPENDED'
    | string;
  rejectionReason?: string | null;
  credentialsSubmittedAt?: string | null;
  facilityId: string;
  facilityName?: string;
  facility?: {
    id: string;
    facilityName: string;
    address?: string;
    hotline?: string;
  };
  credentials?: DoctorCredentialDto[];
}

export interface SubmitDoctorCredentialItemPayload {
  credentialType: 'PRACTICE_LICENSE_CCHN' | 'DEGREE' | 'FAMILY_MEDICINE_CERT';
  certificateNumber: string;
  issueDate: string;
  issuingAuthority: string;
  /** ID các tệp đã nộp muốn giữ lại */
  keepFileIds?: string[];
}

export interface SubmitCredentialsPayload {
  doctorName?: string;
  academicTitle?: string;
  degreeId?: string;
  academicTitleId?: string;
  specialty?: string;
  specialtyIds?: string[];
  experienceYears?: number;
  bio?: string;
  credentials?: SubmitDoctorCredentialItemPayload[];
  /** Tối đa 5 tệp mới / giấy tờ */
  cchnFiles?: File[];
  degreeFiles?: File[];
  familyMedicineFiles?: File[];
  /** Ảnh đại diện; bắt buộc khi hồ sơ chưa có ảnh */
  avatarFile?: File | null;
  /** @deprecated dùng cchnFiles/degreeFiles/familyMedicineFiles */
  cchnFile?: File | null;
  degreeFile?: File | null;
  familyMedicineFile?: File | null;
}

export interface FacilityApprovePayload {
  approved?: boolean;
  isApproved?: boolean;
  notes?: string;
  verificationNotes?: string;
  rejectionReason?: string;
}

export interface PlatformApprovePayload {
  approved?: boolean;
  isApproved?: boolean;
  notes?: string;
  rejectionReason?: string;
  backgroundCheckConsent?: boolean;
}

export interface CreateFacilityDoctorPayload {
  doctorName?: string;
  fullName?: string;
  email: string;
  phone: string;
  specialty?: string;
  specialtyIds?: string[];
  experienceYears?: number;
  academicTitle?: string;
  degreeId?: string;
  academicTitleId?: string;
  bio?: string;
}

export interface BulkDoctorNormalizedRowDto {
  rowNumber: number;
  doctorName: string;
  email: string;
  phone: string;
  specialty: string;
  academicTitle?: string;
  experienceYears: number;
  bio?: string;
}

export interface BulkDoctorExistingRowDto {
  rowNumber: number;
  doctorName: string;
  email: string;
  phone: string;
  existingDoctorId: string;
  existingDoctorName: string;
  existingOnboardingStatus: string;
  reason: string;
}

export interface BulkDoctorInvalidRowDto {
  rowNumber: number;
  raw: {
    doctorName?: string;
    email?: string;
    phone?: string;
    specialty?: string;
    academicTitle?: string;
    experienceYears?: string | number;
    bio?: string;
  };
  errors: string[];
}

export interface BulkImportDoctorsPreviewResponse {
  summary: {
    totalReadRows: number;
    validCount: number;
    existingSkippedCount: number;
    invalidCount: number;
    maxReadRows: number;
    maxConfirmBatch: number;
  };
  validRows: BulkDoctorNormalizedRowDto[];
  existingRows: BulkDoctorExistingRowDto[];
  invalidRows: BulkDoctorInvalidRowDto[];
}

export interface ConfirmBulkDoctorItemPayload {
  rowNumber?: number;
  doctorName: string;
  email: string;
  phone: string;
  specialty?: string;
  academicTitle?: string;
  experienceYears?: number;
  bio?: string;
}

export interface ConfirmBulkImportDoctorsResponse {
  summary: {
    requestedCount: number;
    createdCount: number;
    failedCount: number;
    mailSentCount: number;
    mailFailedCount: number;
  };
  createdDoctors: Array<{
    rowNumber?: number;
    doctor: DoctorProfileDto;
    mailSent: boolean;
    mailWarning?: string;
  }>;
  failedRows: Array<{
    rowNumber?: number;
    doctorName: string;
    email: string;
    phone: string;
    reason: string;
  }>;
}

export type DoctorFamilyContractStatus =
  | 'PENDING_DOCTOR_REVIEW'
  | 'PENDING_APPROVAL'
  | 'PENDING_PAYMENT'
  | 'PAID_PENDING_APPROVAL'
  | 'PENDING_ACTIVATION'
  | 'APPROVAL_REJECTED'
  | 'APPROVAL_EXPIRED'
  | 'ACTIVE'
  | 'EXPIRED'
  | 'TERMINATED'
  | 'CANCELLED';

export interface DoctorFamilyOnSiteContactDto {
  name: string;
  phone: string;
  relation: string | null;
}

export interface DoctorFamilyItemDto {
  id: string;
  contractId?: string;
  familyId?: string;
  careGroupName?: string | null;
  isProxyRegistration?: boolean;
  representativeName: string;
  representativePhone: string;
  representative?: {
    fullName: string;
    phone: string;
  };
  onSiteContact?: DoctorFamilyOnSiteContactDto | null;
  homeVisitAddress?: string;
  homeAddress: string;
  familyStatus: string;
  memberCount: number;
  contract: {
    id: string;
    contractNumber: string;
    status: DoctorFamilyContractStatus;
    careGroupName?: string | null;
    isProxyRegistration?: boolean;
    homeVisitAddress?: string | null;
    onSiteContactName?: string | null;
    onSiteContactPhone?: string | null;
    onSiteContactRelation?: string | null;
    packageName: string;
    startDate: string;
    endDate: string;
  } | null;
}

export type DoctorFamilyMemberGender = 'MALE' | 'FEMALE' | 'OTHER';
export type DoctorFamilyMemberVerificationStatus =
  | 'UNVERIFIED'
  | 'VERIFIED'
  | 'NEEDS_CORRECTION';

export interface DoctorFamilyMemberAllergyDto {
  id: string;
  allergenType: string;
  allergenName: string;
  severity: string;
  clinicalManifestation?: string | null;
}

export interface DoctorFamilyMemberChronicConditionDto {
  id: string;
  conditionName: string;
  icd10Code?: string | null;
  clinicalStatus: string;
  diagnosedAt?: string | null;
  notes?: string | null;
}

export interface DoctorFamilyMemberDocumentDto {
  id: string;
  documentName: string;
  documentType: string;
  fileUrl: string;
  mimeType?: string | null;
  notes?: string | null;
  downloadPath?: string;
  fileSizeKb?: number;
  recordedDate: string;
}

export interface DoctorFamilyMemberDto {
  id: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: DoctorFamilyMemberGender | null;
  relationshipToHead: string;
  bloodType: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  chronicDiseases: string | null;
  currentMedications?: string | null;
  surgicalAndHospitalHistory?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  allergies?: DoctorFamilyMemberAllergyDto[];
  chronicConditions?: DoctorFamilyMemberChronicConditionDto[];
  documents?: DoctorFamilyMemberDocumentDto[];
  isCoveredByContract?: boolean;
  verificationStatus?: DoctorFamilyMemberVerificationStatus;
  verifiedAt?: string | null;
  verificationNote?: string | null;
  profileCompleteness?: {
    isComplete: boolean;
    missing: Array<'dateOfBirth' | 'gender'>;
  };
}

export interface DoctorFamilyDetailDto
  extends Omit<DoctorFamilyItemDto, 'memberCount'> {
  memberCount?: number;
  emergencyPhone: string;
  members: DoctorFamilyMemberDto[];
}

/** Multipart dùng chung cho nộp hồ sơ lần đầu và bản chỉnh sửa. */
export function buildCredentialsFormData(payload: SubmitCredentialsPayload): FormData {
  const formData = new FormData();
  if (payload.doctorName !== undefined && payload.doctorName.trim()) {
    formData.append('doctorName', payload.doctorName.trim());
  }
  if (payload.academicTitle !== undefined && payload.academicTitle.trim()) {
    formData.append('academicTitle', payload.academicTitle.trim());
  }
  if (payload.degreeId?.trim()) {
    formData.append('degreeId', payload.degreeId.trim());
  }
  if (payload.academicTitleId?.trim()) {
    formData.append('academicTitleId', payload.academicTitleId.trim());
  }
  if (payload.specialty !== undefined && payload.specialty.trim()) {
    formData.append('specialty', payload.specialty.trim());
  }
  if (Array.isArray(payload.specialtyIds) && payload.specialtyIds.length > 0) {
    payload.specialtyIds.forEach((id) => {
      if (id.trim()) formData.append('specialtyIds', id.trim());
    });
  }
  if (payload.experienceYears !== undefined && !Number.isNaN(Number(payload.experienceYears))) {
    formData.append('experienceYears', String(Math.max(0, Number(payload.experienceYears))));
  }
  // Gửi cả chuỗi rỗng để bác sĩ có thể xoá tiểu sử đã nhập trước đó.
  if (payload.bio !== undefined) {
    formData.append('bio', payload.bio.trim());
  }

  const credentialsArray = Array.isArray(payload.credentials) ? payload.credentials : [];
  formData.append('credentials', JSON.stringify(credentialsArray));

  const appendFiles = (field: string, files?: File[], legacy?: File | null) => {
    const list = [...(files ?? []), ...(legacy ? [legacy] : [])];
    list.forEach((file) => formData.append(field, file));
  };
  if (payload.avatarFile) formData.append('avatar', payload.avatarFile);
  appendFiles('cchnFiles', payload.cchnFiles, payload.cchnFile);
  appendFiles('degreeFiles', payload.degreeFiles, payload.degreeFile);
  appendFiles('familyMedicineFiles', payload.familyMedicineFiles, payload.familyMedicineFile);

  return formData;
}

export const doctorsApi = {
  getMyFamilies: async (): Promise<DoctorFamilyItemDto[]> =>
    unwrapApiEnvelope<DoctorFamilyItemDto[]>(
      await httpClient.get<unknown>('/api/v1/doctors/me/families'),
    ),

  getMyFamilyDetail: async (contractId: string): Promise<DoctorFamilyDetailDto> =>
    unwrapApiEnvelope<DoctorFamilyDetailDto>(
      await httpClient.get<unknown>(
        `/api/v1/doctors/me/families/${encodeURIComponent(contractId)}`,
      ),
    ),

  verifyFamilyMember: async (
    familyId: string,
    patientId: string,
    payload: {
      verificationStatus: 'VERIFIED' | 'NEEDS_CORRECTION';
      verificationNote?: string;
    },
  ): Promise<DoctorFamilyMemberDto> =>
    unwrapApiEnvelope<DoctorFamilyMemberDto>(
      await httpClient.patch<unknown>(
        `/api/v1/doctors/me/families/${encodeURIComponent(familyId)}/members/${encodeURIComponent(patientId)}/verify`,
        payload,
      ),
    ),

  getDoctorMe: async (): Promise<DoctorProfileDto> => {
    const res: any = await httpClient.get<any>('/api/v1/doctors/me');
    if (res && typeof res === 'object') {
      if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
        return res.data as DoctorProfileDto;
      }
      return res as DoctorProfileDto;
    }
    return res;
  },

  submitMyCredentials: async (payload: SubmitCredentialsPayload): Promise<any> => {
    const formData = buildCredentialsFormData(payload);

    const res: any = await httpClient.upload('/api/v1/doctors/me/credentials', formData, 'PUT');
    if (res && typeof res === 'object' && res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
      return res.data;
    }
    return res;
  },

  fetchCredentialFileBlobUrl: async (
    doctorId: string | 'me',
    credentialId: string,
    fileId?: string,
  ): Promise<string> => {
    const base =
      doctorId === 'me'
        ? `/api/v1/doctors/me/credentials/${credentialId}`
        : `/api/v1/doctors/${doctorId}/credentials/${credentialId}`;
    const endpoint =
      fileId && fileId !== 'legacy' ? `${base}/files/${encodeURIComponent(fileId)}` : `${base}/file`;
    const blob = await httpClient.getBlob(endpoint);
    return URL.createObjectURL(blob);
  },

  facilityApproveCredentials: async (
    doctorId: string,
    payload: FacilityApprovePayload
  ): Promise<any> => {
    const approved = payload.approved !== undefined ? Boolean(payload.approved) : Boolean(payload.isApproved);
    const notes = payload.verificationNotes || payload.notes;
    const body: Record<string, unknown> = { approved };
    if (notes?.trim()) {
      body.verificationNotes = notes.trim();
    } else if (approved) {
      body.verificationNotes = 'Cơ sở y tế đã thẩm định hồ sơ chuyên môn.';
    }
    if (payload.rejectionReason?.trim()) {
      body.rejectionReason = payload.rejectionReason.trim();
    }
    const res: any = await httpClient.patch(`/api/v1/doctors/${doctorId}/credentials/facility-approve`, body);
    if (res && typeof res === 'object' && res.data && typeof res.data === 'object') return res.data;
    return res;
  },

  platformApproveCredentials: async (
    doctorId: string,
    payload: PlatformApprovePayload
  ): Promise<DoctorProfileDto> => {
    const approved = payload.approved !== undefined ? Boolean(payload.approved) : Boolean(payload.isApproved);
    const res: any = await httpClient.patch(`/api/v1/doctors/${doctorId}/credentials/platform-approve`, {
      approved,
      ...(payload.backgroundCheckConsent === undefined ? {} : { backgroundCheckConsent: payload.backgroundCheckConsent }),
      ...(payload.rejectionReason?.trim() ? { rejectionReason: payload.rejectionReason.trim() } : {}),
    });
    if (res && typeof res === 'object' && res.data && typeof res.data === 'object') return res.data;
    return res;
  },

  createFacilityDoctor: (facilityIdOrPayload: string | CreateFacilityDoctorPayload, maybePayload?: CreateFacilityDoctorPayload): Promise<any> => {
    let targetPayload: CreateFacilityDoctorPayload;
    let targetFacilityId: string | undefined;

    if (typeof facilityIdOrPayload === 'string') {
      targetFacilityId = facilityIdOrPayload;
      targetPayload = maybePayload || ({} as any);
    } else {
      targetPayload = facilityIdOrPayload;
      targetFacilityId = undefined;
    }

    const cleanPayload: Record<string, unknown> = {
      doctorName: targetPayload.doctorName || targetPayload.fullName || 'Bác sĩ',
      email: targetPayload.email,
      phone: targetPayload.phone,
      specialty: targetPayload.specialty || 'Y học gia đình',
    };
    if (targetPayload.academicTitle?.trim()) {
      cleanPayload.academicTitle = targetPayload.academicTitle.trim();
    }
    if (targetPayload.degreeId?.trim()) {
      cleanPayload.degreeId = targetPayload.degreeId.trim();
    }
    if (targetPayload.academicTitleId?.trim()) {
      cleanPayload.academicTitleId = targetPayload.academicTitleId.trim();
    }
    if (Array.isArray(targetPayload.specialtyIds) && targetPayload.specialtyIds.length > 0) {
      cleanPayload.specialtyIds = targetPayload.specialtyIds;
    }
    if (targetPayload.experienceYears !== undefined && !Number.isNaN(Number(targetPayload.experienceYears))) {
      cleanPayload.experienceYears = Math.max(0, Number(targetPayload.experienceYears));
    }
    if (targetPayload.bio?.trim()) {
      cleanPayload.bio = targetPayload.bio.trim();
    }

    const isUUID = targetFacilityId && /^[0-9a-fA-F-]{36}$/.test(targetFacilityId);
    const endpoint = isUUID ? `/api/v1/facilities/${targetFacilityId}/doctors` : '/api/v1/facilities/doctors';

    return httpClient.post(endpoint, cleanPayload);
  },

  downloadDoctorImportTemplate: async (): Promise<Blob> => {
    return httpClient.getBlob('/api/v1/facilities/doctors/import/template');
  },

  previewDoctorsExcelImport: async (
    file: File
  ): Promise<BulkImportDoctorsPreviewResponse> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await httpClient.upload<unknown>(
      '/api/v1/facilities/doctors/import/preview',
      formData,
      'POST'
    );
    return unwrapApiEnvelope<BulkImportDoctorsPreviewResponse>(res);
  },

  confirmDoctorsBulkImport: async (
    doctors: ConfirmBulkDoctorItemPayload[]
  ): Promise<ConfirmBulkImportDoctorsResponse> => {
    const res = await httpClient.post<unknown>(
      '/api/v1/facilities/doctors/import/confirm',
      { doctors }
    );
    return unwrapApiEnvelope<ConfirmBulkImportDoctorsResponse>(res);
  },

  getFacilityDoctors: async (facilityId?: string, params?: any): Promise<any[]> => {
    const isUUID = facilityId && /^[0-9a-fA-F-]{36}$/.test(facilityId);
    const endpoint = isUUID ? `/api/v1/facilities/${facilityId}/doctors` : '/api/v1/facilities/doctors';
    try {
      return (await fetchPaginatedList<DoctorProfileDto>(endpoint, params)).data;
    } catch (err) {
      console.error('Lỗi khi tải danh sách Bác sĩ trực thuộc từ Backend:', err);
      throw err;
    }
  },

  getAdminDoctors: async (params?: any): Promise<any[]> => {
    return (await fetchPaginatedList<DoctorProfileDto>('/api/v1/doctors', params)).data;
  },

  getAdminDoctorsPaged: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    facilityId?: string;
    onboardingStatus?: string;
    acceptingNewContracts?: boolean;
  }): Promise<AdminDoctorsPagedResult> => {
    const cleanParams: Record<string, string | number> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.limit) cleanParams.limit = params.limit;
    if (params?.search?.trim()) cleanParams.search = params.search.trim();
    if (params?.facilityId) cleanParams.facilityId = params.facilityId;
    if (params?.onboardingStatus && params.onboardingStatus !== 'ALL') {
      cleanParams.onboardingStatus = params.onboardingStatus;
    }
    if (typeof params?.acceptingNewContracts === 'boolean') {
      cleanParams.acceptingNewContracts = String(params.acceptingNewContracts);
    }

    const res = await httpClient.get<any>('/api/v1/doctors', cleanParams, {
      cache: 'no-store',
    });
    const payload = res?.data && !Array.isArray(res.data) ? res.data : res;
    const items: DoctorProfileDto[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.items)
        ? payload.items
        : [];
    const total: number =
      typeof payload?.total === 'number'
        ? payload.total
        : typeof res?.meta?.pagination?.totalRecords === 'number'
          ? res.meta.pagination.totalRecords
          : items.length;
    return {
      items,
      total,
      page: typeof payload?.page === 'number' ? payload.page : (params?.page ?? 1),
      limit: typeof payload?.limit === 'number' ? payload.limit : (params?.limit ?? 10),
      statusCounts: payload?.statusCounts,
    };
  },

  getDoctorById: async (id: string): Promise<DoctorProfileDto | null> => {
    try {
      const res: any = await httpClient.get<any>(`/api/v1/doctors/${id}`);
      if (res && typeof res === 'object') {
        if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
          return res.data as DoctorProfileDto;
        }
        return res as DoctorProfileDto;
      }
    } catch {
      // Fallback
    }
    return null;
  },

  createQuotaProposal: async (
    doctorId: string,
    payload: { requestedMaxPanel: number; reason: string }
  ): Promise<DoctorQuotaProposalDto> => {
    const res = await httpClient.post<unknown>(
      `/api/v1/facilities/doctors/${encodeURIComponent(doctorId)}/quota-proposals`,
      payload
    );
    return unwrapApiEnvelope<DoctorQuotaProposalDto>(res);
  },

  getDoctorQuotaProposals: async (
    doctorId: string
  ): Promise<DoctorQuotaProposalDto[]> => {
    const res = await httpClient.get<unknown>(
      `/api/v1/facilities/doctors/${encodeURIComponent(doctorId)}/quota-proposals`
    );
    const unwrapped = unwrapApiEnvelope<{ items?: DoctorQuotaProposalDto[] } | DoctorQuotaProposalDto[]>(res);
    return Array.isArray(unwrapped) ? unwrapped : unwrapped?.items ?? [];
  },

  getFacilityQuotaProposals: async (params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<DoctorQuotaProposalDto[]> => {
    const res = await httpClient.get<unknown>('/api/v1/facilities/quota-proposals', params);
    const unwrapped = unwrapApiEnvelope<{ items?: DoctorQuotaProposalDto[] } | DoctorQuotaProposalDto[]>(res);
    return Array.isArray(unwrapped) ? unwrapped : unwrapped?.items ?? [];
  },

  getAdminQuotaProposals: async (params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: DoctorQuotaProposalDto[]; total: number }> => {
    const res = await httpClient.get<unknown>('/api/v1/admin/quota-proposals', params);
    const unwrapped = unwrapApiEnvelope<{
      items?: DoctorQuotaProposalDto[];
      total?: number;
    }>(res);
    return {
      items: unwrapped?.items ?? [],
      total: unwrapped?.total ?? 0,
    };
  },

  reviewQuotaProposal: async (
    proposalId: string,
    payload: { action: 'APPROVE' | 'REJECT'; reviewNote?: string }
  ): Promise<DoctorQuotaProposalDto> => {
    const res = await httpClient.patch<unknown>(
      `/api/v1/admin/quota-proposals/${encodeURIComponent(proposalId)}`,
      payload
    );
    return unwrapApiEnvelope<DoctorQuotaProposalDto>(res);
  },

  updateDoctorPanelCapacity: async (
    doctorId: string,
    payload: { maxPanelCapacity: number; reason: string }
  ): Promise<{ id: string; doctorName: string; maxPanelCapacity: number; activePanelCount: number }> => {
    const res = await httpClient.patch<unknown>(
      `/api/v1/admin/doctors/${encodeURIComponent(doctorId)}/panel-capacity`,
      payload
    );
    return unwrapApiEnvelope(res) as {
      id: string;
      doctorName: string;
      maxPanelCapacity: number;
      activePanelCount: number;
    };
  },

  deleteFacilityDoctor: async (
    doctorId: string,
    reason: string
  ): Promise<{ id: string; deleted: boolean }> => {
    const res = await httpClient.delete<unknown>(
      `/api/v1/facilities/doctors/${encodeURIComponent(doctorId)}`,
      { body: JSON.stringify({ reason }) }
    );
    return unwrapApiEnvelope<{ id: string; deleted: boolean }>(res);
  },

  suspendFacilityDoctor: async (
    doctorId: string,
    reason: string
  ): Promise<{ id: string; onboardingStatus: 'SUSPENDED' }> => {
    const res = await httpClient.post<unknown>(
      `/api/v1/facilities/doctors/${encodeURIComponent(doctorId)}/suspend`,
      { reason }
    );
    return unwrapApiEnvelope<{ id: string; onboardingStatus: 'SUSPENDED' }>(res);
  },
};
