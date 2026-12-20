import { httpClient } from './http-client';
import { unwrapApiEnvelope } from './envelope';
import { fetchPaginatedList } from './paginated-list';

export interface FacilityOverviewDto {
  doctors: {
    total: number;
    active: number;
    pending: number;
    activePanelCount: number;
    maxPanelCapacity: number;
    panelUtilizationPercent: number;
  };
  encounters: {
    month: number;
    year: number;
    total: number;
    completed: number;
    inProgress: number;
    confirmed: number;
    requested: number;
    cancelled: number;
    completionRatePercent: number;
    byChannel: {
      HOME_VISIT: number;
      TELEHEALTH: number;
      FACILITY_VISIT: number;
    };
  };
  revenue: {
    month: number;
    year: number;
    grossVnd: number;
    facilityShareVnd: number;
    platformFeeVnd: number;
    invoiceCount: number;
    facilitySharePercent: number;
    platformSharePercent: number;
    activeB2bContractCode: string | null;
    activeB2bValidTo: string | null;
  };
  recentEncounters: Array<{
    id: string;
    encounterType: string;
    encounterStatus: string;
    scheduledDate: string;
    scheduledTime: string;
    doctorName: string;
    specialty: string;
    patientNames: string[];
    contractNumber: string | null;
  }>;
  pendingRescheduleCount: number;
}

export interface FacilityTierCatalogItem {
  id: string;
  code: string;
  nameVi: string;
  hospitalGrade: 'SPECIAL' | 'GRADE_1' | 'GRADE_2' | 'GRADE_3' | 'GRADE_4' | 'UNRANKED';
  technicalLevel: 'INITIAL' | 'BASIC' | 'SPECIALIZED';
  facilityCategory: 'HOSPITAL' | 'POLYCLINIC' | 'SPECIALTY_CLINIC' | 'HEALTH_STATION';
  ownershipType: 'PUBLIC' | 'PRIVATE' | 'ANY';
  pricingTier: 'STANDARD_CLINIC' | 'PREMIUM_PRIVATE' | 'PROVINCIAL' | 'CENTRAL';
  sortOrder: number;
  description?: string | null;
}

export interface CreateFacilityByAdminPayload {
  facilityName: string;
  facilityTierId: string;
  representativeName: string;
  email: string;
  phone: string;
  provinceName: string;
  wardName: string;
  address: string;
}

export interface FacilityLegalSnapshotDocRef {
  id: string;
  fileKey: string;
}

export interface FacilityLegalSnapshot {
  facilityName: string;
  representativeName: string;
  licenseNumber: string;
  licenseIssuer: string;
  licenseDate: string | null;
  taxCode: string;
  hotline: string;
  address: string;
  provinceName: string | null;
  wardName: string | null;
  bankName: string;
  bankBin: string | null;
  bankCode: string | null;
  bankAccountNumber: string;
  bankAccountHolder: string;
  avatarKey: string | null;
  operatingDocs: FacilityLegalSnapshotDocRef[];
  businessDocs: FacilityLegalSnapshotDocRef[];
}

export interface AdminFacilityItem {
  id: string;
  userId?: string;
  facilityName: string;
  representativeName: string;
  email: string;
  phone: string;
  address: string;
  provinceName?: string | null;
  wardName?: string | null;
  verificationStatus?: 'PENDING' | 'ACTIVE' | 'REJECTED';
  onboardingStatus:
    | 'PENDING_LEGAL'
    | 'LEGAL_SUBMITTED'
    | 'ACTIVE'
    | 'REJECTED'
    | 'SUSPENDED';
  status: 'PENDING' | 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  updatedAt?: string;
  legalSubmittedAt?: string | null;
  facilityTierId?: string | null;
  technicalLevel?: 'INITIAL' | 'BASIC' | 'SPECIALIZED' | null;
  facilityTierCatalog?: {
    id: string;
    code: string;
    nameVi: string;
    hospitalGrade: string | null;
    technicalLevel: string;
    pricingTier: string;
  } | null;
  emailDeliveryStatus?: 'SENT' | 'FAILED';
  taxCode?: string;
  operatingLicense?: string;
  licenseIssuer?: string;
  licenseDate?: string;
  legalRejectionReason?: string | null;
  legalRejectedSnapshot?: FacilityLegalSnapshot | null;
  suspensionReason?: string | null;
  suspendedAt?: string | null;
  hasLegalDocument?: boolean;
  hasOperatingLicense?: boolean;
  hasBusinessLicense?: boolean;
  hasActiveStaffingContract?: boolean;
  hasHistoricalStaffingContract?: boolean;
  autoB2bContractSent?: boolean;
  autoB2bContractWarning?: string;
  bankName?: string;
  bankBin?: string;
  bankCode?: string;
  bankAccount?: string;
  bankAccountHolder?: string;
  licenseFiles?: string[];
  avatarUrl?: string | null;
  contactEmail?: string | null;
}

export interface FacilityLegalDocumentItem {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  fileUrl: string;
}

export interface FacilityLegalDocumentsResponse {
  operating: FacilityLegalDocumentItem[];
  business: FacilityLegalDocumentItem[];
}

export interface AdminFacilitiesResponse {
  statusCode?: number;
  message?: string;
  data: AdminFacilityItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminFacilitySummaryCounts {
  all: number;
  legalSubmitted: number;
  pendingLegal: number;
  active: number;
  rejected: number;
  suspended: number;
}

/** Kết quả phân trang server-side của trang `/admin/facilities` (BR-FILTER-01 / BR-LIST-04). */
export interface AdminFacilitiesPagedResponse {
  data: AdminFacilityItem[];
  total: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summaryCounts: AdminFacilitySummaryCounts;
  fetchedAt: string;
}

export interface AdminFacilitiesPagedParams {
  onboardingStatus?: string;
  search?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

function normalizeFacility(item: any): AdminFacilityItem {
  const vStatus = (item.verificationStatus || (item.status === 'ACTIVE' ? 'ACTIVE' : 'PENDING')) as
    | 'PENDING'
    | 'ACTIVE'
    | 'REJECTED';
  const userStatus = item.user?.status;
  const rawLicense = item.operatingLicense || item.licenseNumber || item.license_number || '';
  const rawTax = item.taxCode || item.tax_code || '';
  const rawBankName = item.bankName || item.bank_name || '';

  const isPendingLicense = typeof rawLicense === 'string' && rawLicense.startsWith('PENDING_');
  const isPendingTax = typeof rawTax === 'string' && rawTax.startsWith('PENDING_');

  const hasSubmittedLegal =
    Boolean(rawLicense) &&
    !isPendingLicense &&
    Boolean(rawTax) &&
    !isPendingTax &&
    Boolean(rawBankName) &&
    rawBankName !== 'CHƯA_CẬP_NHẬT';

  const legalRejectionReason: string | null = item.legalRejectionReason ?? null;

  const SERVER_ONBOARDING_STATUSES = [
    'PENDING_LEGAL',
    'LEGAL_SUBMITTED',
    'ACTIVE',
    'REJECTED',
    'SUSPENDED',
  ] as const;

  // Ưu tiên giá trị server đã tính (VAL-STATUSFILTER-BE-02) — không suy luận lại.
  let normalizedOnboarding: AdminFacilityItem['onboardingStatus'];
  const serverOnboarding =
    typeof item.onboardingStatus === 'string' ? item.onboardingStatus : undefined;
  if (
    serverOnboarding &&
    (SERVER_ONBOARDING_STATUSES as readonly string[]).includes(serverOnboarding)
  ) {
    normalizedOnboarding = serverOnboarding as AdminFacilityItem['onboardingStatus'];
  } else if (vStatus === 'ACTIVE' || item.status === 'ACTIVE') {
    normalizedOnboarding = 'ACTIVE';
  } else if (userStatus === 'SUSPENDED' || item.status === 'SUSPENDED') {
    // Tách hoàn toàn SUSPENDED khỏi REJECTED (không gộp như trước).
    normalizedOnboarding = 'SUSPENDED';
  } else if (vStatus === 'REJECTED' || Boolean(legalRejectionReason)) {
    normalizedOnboarding = 'REJECTED';
  } else if (hasSubmittedLegal) {
    normalizedOnboarding = 'LEGAL_SUBMITTED';
  } else {
    normalizedOnboarding = 'PENDING_LEGAL';
  }

  const hasOperatingLicense = Boolean(
    item.hasOperatingLicense ?? (item.hasLegalDocument || item.legalDocumentKey),
  );
  const hasBusinessLicense = Boolean(
    item.hasBusinessLicense || item.businessLicenseKey,
  );
  const hasLegalDocument = hasOperatingLicense;
  let rawFiles: string[] = [];
  if (Array.isArray(item.licenseFiles) && item.licenseFiles.length > 0) {
    rawFiles = item.licenseFiles;
  } else if (Array.isArray(item.license_files) && item.license_files.length > 0) {
    rawFiles = item.license_files;
  } else if (hasOperatingLicense && item.id) {
    rawFiles = [`/api/v1/facilities/${item.id}/legal-document?type=operating`];
    if (hasBusinessLicense) {
      rawFiles.push(`/api/v1/facilities/${item.id}/legal-document?type=business`);
    }
  } else if (typeof item.legalDocumentsUrl === 'string' && item.legalDocumentsUrl.trim()) {
    rawFiles = [item.legalDocumentsUrl.trim()];
  }

  return {
    id: item.id || '',
    userId: item.userId || item.user_id,
    facilityName: item.facilityName || item.facility_name || item.name || 'Cơ sở Y tế FamiDoc',
    representativeName:
      item.representativeName ||
      item.user?.fullName ||
      item.user?.name ||
      item.representative_name ||
      'Đang cập nhật',
    email: item.email || item.user?.email || item.contactEmail || '',
    avatarUrl: item.avatarUrl ?? null,
    contactEmail: item.contactEmail ?? null,
    phone: item.phone || item.hotline || item.user?.phone || '',
    address: item.address || '',
    provinceName: item.provinceName ?? item.province_name ?? null,
    wardName: item.wardName ?? item.ward_name ?? null,
    verificationStatus: vStatus,
    onboardingStatus: normalizedOnboarding,
    status:
      normalizedOnboarding === 'SUSPENDED' || item.status === 'SUSPENDED'
        ? 'SUSPENDED'
        : item.status === 'ACTIVE' ||
            vStatus === 'ACTIVE' ||
            normalizedOnboarding === 'ACTIVE'
          ? 'ACTIVE'
          : 'PENDING',
    createdAt: item.createdAt || item.created_at || new Date().toISOString(),
    updatedAt: item.updatedAt || item.updated_at || undefined,
    legalSubmittedAt:
      item.legalSubmittedAt ?? item.legal_submitted_at ?? null,
    legalRejectedSnapshot:
      item.legalRejectedSnapshot ?? item.legal_rejected_snapshot ?? null,
    facilityTierId: item.facilityTierId ?? item.facility_tier_id ?? null,
    technicalLevel: item.technicalLevel ?? item.technical_level ?? null,
    facilityTierCatalog: item.facilityTierCatalog ?? null,
    emailDeliveryStatus:
      item.emailDeliveryStatus === 'SENT' || item.emailDeliveryStatus === 'FAILED'
        ? item.emailDeliveryStatus
        : undefined,
    taxCode: isPendingTax ? '' : rawTax || undefined,
    operatingLicense: isPendingLicense ? '' : rawLicense || undefined,
    licenseIssuer:
      item.licenseIssuer ||
      item.license_issuer ||
      item.issuingAuthority ||
      item.issuing_authority ||
      undefined,
    licenseDate: item.licenseDate || item.license_date || item.issueDate || item.issue_date || undefined,
    legalRejectionReason,
    suspensionReason: item.suspensionReason ?? item.suspension_reason ?? null,
    suspendedAt: item.suspendedAt ?? item.suspended_at ?? null,
    hasLegalDocument,
    hasOperatingLicense,
    hasBusinessLicense,
    hasActiveStaffingContract:
      typeof item.hasActiveStaffingContract === 'boolean'
        ? item.hasActiveStaffingContract
        : undefined,
    hasHistoricalStaffingContract:
      typeof item.hasHistoricalStaffingContract === 'boolean'
        ? item.hasHistoricalStaffingContract
        : undefined,
    autoB2bContractSent:
      typeof item.autoB2bContractSent === 'boolean'
        ? item.autoB2bContractSent
        : undefined,
    autoB2bContractWarning:
      typeof item.autoB2bContractWarning === 'string' &&
      item.autoB2bContractWarning.trim().length > 0
        ? item.autoB2bContractWarning.trim()
        : undefined,
    bankName: rawBankName && rawBankName !== 'CHƯA_CẬP_NHẬT' ? rawBankName : undefined,
    bankBin:
      (item.bankBin || item.bank_bin) && (item.bankBin || item.bank_bin) !== 'CHƯA_CẬP_NHẬT'
        ? String(item.bankBin || item.bank_bin).trim()
        : undefined,
    bankCode:
      (item.bankCode || item.bank_code) && (item.bankCode || item.bank_code) !== 'CHƯA_CẬP_NHẬT'
        ? String(item.bankCode || item.bank_code).trim().toUpperCase()
        : undefined,
    bankAccount:
      item.bankAccount ||
      (item.bankAccountNumber && item.bankAccountNumber !== 'CHƯA_CẬP_NHẬT'
        ? item.bankAccountNumber
        : undefined) ||
      (item.bank_account_number && item.bank_account_number !== 'CHƯA_CẬP_NHẬT'
        ? item.bank_account_number
        : undefined),
    bankAccountHolder:
      item.bankAccountHolder && item.bankAccountHolder !== 'CHƯA_CẬP_NHẬT'
        ? item.bankAccountHolder
        : item.bank_account_holder && item.bank_account_holder !== 'CHƯA_CẬP_NHẬT'
          ? item.bank_account_holder
          : undefined,
    licenseFiles: rawFiles,
  };
}

export const facilitiesApi = {
  // Lấy danh mục 8 hạng & cấp chuyên môn kỹ thuật CSYT chuẩn Việt Nam (GET /api/v1/admin/facility-tiers)
  getFacilityTiers: async (): Promise<FacilityTierCatalogItem[]> => {
    const res = await httpClient.get<any>('/api/v1/admin/facility-tiers', undefined, {
      cache: 'no-store',
    });
    const unwrapped = unwrapApiEnvelope<FacilityTierCatalogItem[]>(res);
    return Array.isArray(unwrapped) ? unwrapped : [];
  },

  // Admin đặt/đổi phân hạng CSYT (PATCH /api/v1/admin/facility-tiers/:facilityId)
  setFacilityTier: async (
    facilityId: string,
    payload: { facilityTierId: string; verified: boolean },
  ): Promise<unknown> => {
    const res = await httpClient.patch<unknown>(
      `/api/v1/admin/facility-tiers/${encodeURIComponent(facilityId)}`,
      payload,
    );
    return unwrapApiEnvelope<unknown>(res);
  },

  // Admin tạo mới tài khoản Cơ sở Y tế đối tác và gửi email mật khẩu ngẫu nhiên
  createFacilityByAdmin: async (
    payload: CreateFacilityByAdminPayload,
    options?: { idempotencyKey?: string },
  ): Promise<AdminFacilityItem> => {
    const res = await httpClient.post<any>(
      '/api/v1/admin/facilities',
      payload,
      options?.idempotencyKey
        ? { headers: { 'Idempotency-Key': options.idempotencyKey } }
        : undefined,
    );
    return normalizeFacility(res?.data ?? res);
  },

  // Admin gửi lại email thông tin đăng nhập cho CSYT chưa đổi mật khẩu (POST /api/v1/admin/facilities/:id/resend-credentials)
  resendFacilityCredentials: async (
    facilityId: string,
  ): Promise<{ emailDeliveryStatus: 'SENT' | 'FAILED' }> => {
    const res = await httpClient.post<any>(
      `/api/v1/admin/facilities/${facilityId}/resend-credentials`,
      {},
    );
    const data = unwrapApiEnvelope<{ emailDeliveryStatus?: 'SENT' | 'FAILED' }>(res);
    return {
      emailDeliveryStatus:
        data?.emailDeliveryStatus === 'SENT' ? 'SENT' : 'FAILED',
    };
  },

  // Admin hủy / xóa vĩnh viễn CSYT tạo nhầm (DELETE /api/v1/admin/facilities/:id)
  deleteFacility: async (
    facilityId: string,
    reason: string,
  ): Promise<{ id: string; deleted: boolean }> => {
    const res = await httpClient.delete<any>(
      `/api/v1/admin/facilities/${facilityId}`,
      {
        body: JSON.stringify({ reason }),
      },
    );
    const data = unwrapApiEnvelope<{ id?: string; deleted?: boolean }>(res);
    return {
      id: data?.id ?? facilityId,
      deleted: Boolean(data?.deleted ?? true),
    };
  },

  // Admin xem danh sách CSYT kèm lọc và phân trang (tương thích ngược: create-b2b-contract-dialog)
  getAdminFacilities: async (params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: AdminFacilityItem[]; total: number }> => {
    const result = await fetchPaginatedList('/api/v1/admin/facilities', params);
    return { data: result.data.map(normalizeFacility), total: result.total };
  },

  // Admin xem danh sách CSYT phân trang server-side kèm bộ đếm 6 trạng thái
  getAdminFacilitiesPaged: async (
    params: AdminFacilitiesPagedParams = {},
  ): Promise<AdminFacilitiesPagedResponse> => {
    const query: Record<string, string | number | undefined> = {
      onboardingStatus: params.onboardingStatus,
      sort: params.sort,
      page: params.page,
      limit: params.limit,
    };
    const search = params.search?.trim();
    if (search) query.search = search;

    const res = await httpClient.get<any>(
      '/api/v1/admin/facilities',
      query,
      { cache: 'no-store' },
    );
    const payload = unwrapApiEnvelope<any>(res) ?? {};
    const rawItems: any[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.items)
        ? payload.items
        : Array.isArray(payload.data)
          ? payload.data
          : [];
    const data = rawItems.map(normalizeFacility);

    const rawPagination = payload.pagination ?? {};
    const fallbackTotal = Array.isArray(payload)
      ? data.length
      : typeof payload.total === 'number'
        ? payload.total
        : data.length;
    const limit =
      typeof rawPagination.limit === 'number'
        ? rawPagination.limit
        : (params.limit ?? 10);
    const page =
      typeof rawPagination.page === 'number' ? rawPagination.page : (params.page ?? 1);
    const total =
      typeof rawPagination.total === 'number' ? rawPagination.total : fallbackTotal;
    const totalPages =
      typeof rawPagination.totalPages === 'number'
        ? rawPagination.totalPages
        : Math.max(1, Math.ceil(total / Math.max(1, limit)));

    const rawCounts = payload.summaryCounts ?? {};
    const summaryCounts: AdminFacilitySummaryCounts = {
      all: Number(rawCounts.all ?? 0),
      legalSubmitted: Number(rawCounts.legalSubmitted ?? 0),
      pendingLegal: Number(rawCounts.pendingLegal ?? 0),
      active: Number(rawCounts.active ?? 0),
      rejected: Number(rawCounts.rejected ?? 0),
      suspended: Number(rawCounts.suspended ?? 0),
    };

    return {
      data,
      total,
      pagination: { page, limit, total, totalPages },
      summaryCounts,
      fetchedAt:
        typeof payload.fetchedAt === 'string'
          ? payload.fetchedAt
          : new Date().toISOString(),
    };
  },

  // Admin xem chi tiết 1 CSYT
  getAdminFacilityDetail: async (id: string): Promise<AdminFacilityItem | null> => {
    const item = unwrapApiEnvelope(await httpClient.get<unknown>(`/api/v1/admin/facilities/${id}`));
    return item ? normalizeFacility(item) : null;
  },

  // Admin thẩm định & kích hoạt hoặc từ chối hồ sơ pháp lý CSYT
  verifyLegal: async (
    id: string,
    payload?: { verified?: boolean; approved?: boolean; notes?: string; rejectionReason?: string }
  ): Promise<any> => {
    const approved = payload?.approved ?? payload?.verified ?? true;
    const reason = payload?.rejectionReason ?? payload?.notes;
    return httpClient.patch(`/api/v1/admin/facilities/${id}/verify-legal`, {
      approved,
      ...(reason?.trim() ? { rejectionReason: reason.trim() } : {}),
    });
  },

  // Xem trực tiếp bản scan pháp lý qua API bảo mật JWT
  fetchLegalDocumentBlobUrl: async (
    facilityId: string,
    docType: 'operating' | 'business' = 'operating',
  ): Promise<string> => {
    const blob = await httpClient.getBlob(
      `/api/v1/facilities/${facilityId}/legal-document?type=${docType}`,
    );
    return URL.createObjectURL(blob);
  },

  fetchLegalDocumentBlobUrlFromPath: async (path: string): Promise<string> => {
    const blob = await httpClient.getBlob(path);
    return URL.createObjectURL(blob);
  },

  getMyLegalDocuments: async (): Promise<FacilityLegalDocumentsResponse> => {
    const res = await httpClient.get<any>(
      '/api/v1/facilities/me/legal-documents',
    );
    const data = res?.data ?? res;
    return {
      operating: Array.isArray(data?.operating) ? data.operating : [],
      business: Array.isArray(data?.business) ? data.business : [],
    };
  },

  getAdminLegalDocuments: async (
    facilityId: string,
  ): Promise<FacilityLegalDocumentsResponse> => {
    const res = await httpClient.get<any>(
      `/api/v1/admin/facilities/${facilityId}/legal-documents`,
    );
    const data = res?.data ?? res;
    return {
      operating: Array.isArray(data?.operating) ? data.operating : [],
      business: Array.isArray(data?.business) ? data.business : [],
    };
  },

  deleteMyLegalDocument: async (
    documentId: string,
  ): Promise<{ id: string; deleted: boolean }> => {
    const res = await httpClient.delete<any>(
      `/api/v1/facilities/me/legal-documents/${documentId}`,
    );
    return res?.data ?? res;
  },

  // Cơ sở Y tế xem hồ sơ của chính mình
  getMyFacilityProfile: async (): Promise<AdminFacilityItem | null> => {
    const res = await httpClient.get<any>('/api/v1/facilities/me');
    if (res && typeof res === 'object') {
      if (res.data) return normalizeFacility(res.data);
      return normalizeFacility(res);
    }
    return null;
  },

  // Cơ sở Y tế xem số liệu tổng hợp vận hành theo thời gian thực
  getMyOverview: async (): Promise<FacilityOverviewDto> => {
    const res = await httpClient.get<unknown>('/api/v1/facilities/me/overview', undefined, {
      cache: 'no-store',
    });
    return unwrapApiEnvelope<FacilityOverviewDto>(res);
  },

  // Cơ sở Y tế nộp hồ sơ pháp lý kèm danh sách tệp scan (multipart FormData)
  updateLegalProfile: async (payload: {
    facilityName?: string;
    representativeName?: string;
    licenseNumber: string;
    taxCode: string;
    hotline: string;
    bankName: string;
    bankBin?: string;
    bankCode?: string;
    bankAccountNumber: string;
    bankAccountHolder: string;
    address: string;
    provinceName?: string;
    wardName?: string;
    licenseIssuer: string;
    licenseDate: string;
    operatingLicenseFiles?: File[];
    businessLicenseFiles?: File[];
    avatarFile?: File | null;
    operatingLicenseFile?: File | null;
    businessLicenseFile?: File | null;
    file?: File | null;
  }): Promise<any> => {
    const formData = new FormData();
    if (payload.avatarFile) formData.append('avatar', payload.avatarFile);
    formData.append('licenseNumber', payload.licenseNumber.trim());
    formData.append('taxCode', payload.taxCode.trim());
    formData.append('hotline', payload.hotline.trim());
    formData.append('bankName', payload.bankName.trim());
    if (payload.bankBin?.trim()) {
      formData.append('bankBin', payload.bankBin.trim());
    }
    if (payload.bankCode?.trim()) {
      formData.append('bankCode', payload.bankCode.trim().toUpperCase());
    }
    formData.append('bankAccountNumber', payload.bankAccountNumber.trim());
    formData.append('bankAccountHolder', payload.bankAccountHolder.trim().toUpperCase());
    formData.append('address', payload.address.trim());
    if (payload.provinceName) formData.append('provinceName', payload.provinceName);
    if (payload.wardName) formData.append('wardName', payload.wardName);
    formData.append('licenseIssuer', payload.licenseIssuer.trim());
    formData.append('licenseDate', payload.licenseDate.trim());

    if (payload.facilityName?.trim()) {
      formData.append('facilityName', payload.facilityName.trim());
    }
    if (payload.representativeName?.trim()) {
      formData.append('representativeName', payload.representativeName.trim());
    }

    const opFiles = [
      ...(payload.operatingLicenseFiles ?? []),
      ...(payload.operatingLicenseFile ? [payload.operatingLicenseFile] : []),
      ...(payload.file ? [payload.file] : []),
    ];
    for (const file of opFiles) {
      formData.append('operatingLicenseFiles', file);
    }
    const bizFiles = [
      ...(payload.businessLicenseFiles ?? []),
      ...(payload.businessLicenseFile ? [payload.businessLicenseFile] : []),
    ];
    for (const file of bizFiles) {
      formData.append('businessLicenseFiles', file);
    }

    const res = await httpClient.upload<any>('/api/v1/facilities/me/legal-profile', formData, 'PUT');
    return res?.data ? normalizeFacility(res.data) : res;
  },
};
