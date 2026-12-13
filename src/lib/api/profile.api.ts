import { httpClient } from './http-client';
import { unwrapApiEnvelope } from './envelope';

export interface AvatarUploadResult {
  avatarUrl: string;
  avatarThumbUrl: string;
}

export type ProfileRevisionStatus =
  | 'PENDING_FACILITY_REVIEW'
  | 'PENDING_ADMIN_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export interface RevisionFileDto {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  fileUrl?: string;
}

export interface RevisionChangeDto {
  field: string;
  label: string;
  currentValue: string | null;
  proposedValue: string | null;
  currentFiles?: RevisionFileDto[];
  files?: RevisionFileDto[];
}

export interface ProfileRevisionDto {
  id: string;
  subjectType: 'DOCTOR' | 'FACILITY';
  subjectId: string;
  subjectName: string;
  facilityName?: string | null;
  status: ProfileRevisionStatus;
  rejectionReason?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  updatedAt: string;
  facilityReviewedAt?: string | null;
  adminReviewedAt?: string | null;
  changes: RevisionChangeDto[];
}

export interface ProfileRevisionPage {
  items: ProfileRevisionDto[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface RevisionListParams {
  status?: ProfileRevisionStatus;
  subjectType?: 'DOCTOR' | 'FACILITY';
  page?: number;
  limit?: number;
}

export interface ReviewRevisionPayload {
  approved: boolean;
  rejectionReason?: string;
}

export type RevisionOwner = 'doctors' | 'facilities';

const DOCTOR_REVIEW_PATH = '/api/v1/facilities/me/doctor-profile-revisions';
const ADMIN_REVIEW_PATH = '/api/v1/admin/profile-revisions';
const ownerPath = (owner: RevisionOwner) => `/api/v1/${owner}/me/profile-revisions`;

/**
 * Backend trả danh sách phân trang dạng `{ data: [...], meta: { pagination } }`.
 * Vẫn nhận dạng `{ items, meta }` để không phụ thuộc lớp bọc phản hồi.
 */
const toPage = (res: unknown): ProfileRevisionPage => {
  const data = unwrapApiEnvelope<ProfileRevisionDto[] | Partial<ProfileRevisionPage>>(res);
  const items = (Array.isArray(data) ? data : data?.items) ?? [];
  const paging = (res as { meta?: { pagination?: Record<string, number> } } | null)?.meta
    ?.pagination;
  return {
    items,
    meta: paging
      ? {
          total: paging.totalRecords ?? items.length,
          page: paging.page ?? 1,
          limit: paging.pageSize ?? 20,
          totalPages: paging.totalPages || 1,
        }
      : ((!Array.isArray(data) && data?.meta) || {
          total: items.length,
          page: 1,
          limit: 20,
          totalPages: 1,
        }),
  };
};

export const profileApi = {
  uploadAvatar: async (file: File): Promise<AvatarUploadResult> => {
    const form = new FormData();
    form.append('avatar', file);
    const res = await httpClient.upload<unknown>('/api/v1/users/me/avatar', form, 'PUT');
    return unwrapApiEnvelope<AvatarUploadResult>(res);
  },

  updateDoctorBasic: async (payload: { bio?: string; experienceYears?: number }) =>
    unwrapApiEnvelope<unknown>(
      await httpClient.patch('/api/v1/doctors/me/basic-profile', payload),
    ),

  updateFacilityBasic: async (payload: { hotline?: string; contactEmail?: string }) =>
    unwrapApiEnvelope<unknown>(
      await httpClient.patch('/api/v1/facilities/me/basic-profile', payload),
    ),

  getCurrentRevision: async (owner: RevisionOwner): Promise<ProfileRevisionDto | null> => {
    const res = await httpClient.get<unknown>(`${ownerPath(owner)}/current`);
    const data = unwrapApiEnvelope<ProfileRevisionDto | null>(res);
    return data?.id ? data : null;
  },

  submitRevision: async (owner: RevisionOwner, form: FormData): Promise<ProfileRevisionDto> =>
    unwrapApiEnvelope<ProfileRevisionDto>(
      await httpClient.upload<unknown>(ownerPath(owner), form),
    ),

  cancelRevision: async (owner: RevisionOwner, id: string): Promise<ProfileRevisionDto> =>
    unwrapApiEnvelope<ProfileRevisionDto>(
      await httpClient.post<unknown>(`${ownerPath(owner)}/${id}/cancel`),
    ),

  listDoctorRevisions: async (params: RevisionListParams = {}) =>
    toPage(await httpClient.get<unknown>(DOCTOR_REVIEW_PATH, { ...params })),

  reviewDoctorRevision: async (id: string, payload: ReviewRevisionPayload) =>
    unwrapApiEnvelope<ProfileRevisionDto>(
      await httpClient.post<unknown>(`${DOCTOR_REVIEW_PATH}/${id}/review`, payload),
    ),

  listAdminRevisions: async (params: RevisionListParams = {}) =>
    toPage(await httpClient.get<unknown>(ADMIN_REVIEW_PATH, { ...params })),

  reviewAdminRevision: async (id: string, payload: ReviewRevisionPayload) =>
    unwrapApiEnvelope<ProfileRevisionDto>(
      await httpClient.post<unknown>(`${ADMIN_REVIEW_PATH}/${id}/review`, payload),
    ),

  /** Tệp scan cần header Authorization nên phải tải thành blob rồi mới mở. */
  fetchFileBlobUrl: async (path: string): Promise<string> =>
    URL.createObjectURL(await httpClient.getBlob(path)),
};
