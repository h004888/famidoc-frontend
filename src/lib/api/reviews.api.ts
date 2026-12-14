import { unwrapApiEnvelope } from './envelope';
import { httpClient } from './http-client';
import type { ComplaintOutcome, ComplaintStatus } from './admin.api';
import type { ComplaintCategory } from '@/lib/complaint-labels';

export type { ComplaintCategory, ComplaintOutcome, ComplaintStatus };

export interface DoctorReviewPayload {
  encounterId: string;
  ratingStars: number; // 1-5
  reviewComment?: string;
}

export interface SubmitComplaintPayload {
  contractId: string;
  encounterId?: string;
  category: ComplaintCategory;
  description: string;
  evidenceKeys?: string[];
}

export interface ComplaintItem {
  id: string;
  complaintCode: string;
  contractId: string;
  encounterId?: string | null;
  complaintCategory: string;
  description: string;
  evidenceAttachments?: string[] | null;
  doctorResponse?: string | null;
  doctorEvidenceAttachments?: string[] | null;
  doctorRespondedAt?: string | null;
  familyResponse?: string | null;
  familyEvidenceAttachments?: string[] | null;
  familyRespondedAt?: string | null;
  status: ComplaintStatus;
  facilityResponse?: string | null;
  facilityReviewedAt?: string | null;
  resolutionOutcome?: ComplaintOutcome | null;
  resolutionNotes?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  complainantUser?: { id?: string; fullName: string; role?: string };
  contract?: {
    contractNumber?: string;
    careGroupName?: string | null;
    facility?: { facilityName?: string };
    doctor?: { doctorName?: string } | null;
    familyUnit?: {
      representativeUser?: { id?: string; fullName?: string | null } | null;
    } | null;
  };
}

export interface ComplaintPage {
  items: ComplaintItem[];
  total: number;
  page: number;
  limit: number;
}

export interface DoctorReviewOversightItem {
  id: string;
  encounterId: string;
  familyRepresentativeName: string;
  careGroupName?: string | null;
  contractNumber?: string | null;
  packageName?: string | null;
  ratingStars: number;
  comment?: string | null;
  createdAt: string;
}

export interface DoctorReviewOversightPage {
  items: DoctorReviewOversightItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export const reviewsApi = {
  /** Admin / CSYT: chi tiết từng đánh giá kèm họ tên đầy đủ của gia đình. */
  listDoctorReviewsDetail: async (
    doctorId: string,
    params?: { page?: number; limit?: number; rating?: number },
  ): Promise<DoctorReviewOversightPage> => {
    const raw = await httpClient.get<unknown>(
      `/api/v1/reviews/doctors/${encodeURIComponent(doctorId)}/detail`,
      params,
      { cache: 'no-store' },
    );
    const data = unwrapApiEnvelope<DoctorReviewOversightPage>(raw);
    return {
      items: data?.items ?? [],
      meta: data?.meta ?? { total: 0, page: 1, limit: params?.limit ?? 5, totalPages: 1 },
    };
  },

  submitDoctorReview: (
    payload: DoctorReviewPayload,
  ): Promise<{ id: string; success: boolean }> => {
    return httpClient.post<{ id: string; success: boolean }>(
      '/api/v1/reviews/doctors',
      payload,
    );
  },

  updateDoctorReview: (
    encounterId: string,
    payload: Omit<DoctorReviewPayload, 'encounterId'>,
  ): Promise<{ id: string; ratingStars?: number; reviewComment?: string | null }> => {
    return httpClient.patch<{
      id: string;
      ratingStars?: number;
      reviewComment?: string | null;
    }>(`/api/v1/reviews/doctors/${encodeURIComponent(encounterId)}`, payload);
  },

  listComplaints: async (params?: {
    status?: ComplaintStatus;
    page?: number;
    limit?: number;
    contractId?: string;
  }): Promise<ComplaintPage> => {
    const raw = await httpClient.get<unknown>(
      '/api/v1/complaints',
      params,
      { cache: 'no-store' },
    );
    const data = unwrapApiEnvelope<ComplaintPage | ComplaintItem[]>(raw);
    if (Array.isArray(data)) {
      return {
        items: data,
        total: data.length,
        page: params?.page ?? 1,
        limit: params?.limit ?? 20,
      };
    }
    return data;
  },

  uploadComplaintEvidence: async (
    file: File,
  ): Promise<{ evidenceKey: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    const raw = await httpClient.upload<unknown>(
      '/api/v1/complaints/evidence',
      formData,
    );
    return unwrapApiEnvelope<{ evidenceKey: string }>(raw);
  },

  submitComplaint: async (
    payload: SubmitComplaintPayload,
  ): Promise<ComplaintItem> => {
    const raw = await httpClient.post<unknown>('/api/v1/complaints', payload);
    return unwrapApiEnvelope<ComplaintItem>(raw);
  },

  getComplaintById: async (id: string): Promise<ComplaintItem> => {
    const raw = await httpClient.get<unknown>(
      `/api/v1/complaints/${id}`,
      undefined,
      { cache: 'no-store' },
    );
    return unwrapApiEnvelope<ComplaintItem>(raw);
  },

  downloadComplaintEvidenceBlob: (
    complaintId: string,
    key: string,
  ): Promise<Blob> => {
    return httpClient.getBlob(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/evidence?key=${encodeURIComponent(key)}`,
    );
  },

  submitDoctorExplanation: async (
    id: string,
    payload: { notes: string; evidenceKeys?: string[] },
  ): Promise<ComplaintItem> => {
    const raw = await httpClient.patch<unknown>(
      `/api/v1/complaints/${encodeURIComponent(id)}/resolve`,
      {
        action: 'DOCTOR_RESPONSE',
        notes: payload.notes,
        ...(payload.evidenceKeys?.length
          ? { evidenceKeys: payload.evidenceKeys }
          : {}),
      },
    );
    return unwrapApiEnvelope<ComplaintItem>(raw);
  },

  submitFamilyExplanation: async (
    id: string,
    payload: { notes: string; evidenceKeys?: string[] },
  ): Promise<ComplaintItem> => {
    const raw = await httpClient.patch<unknown>(
      `/api/v1/complaints/${encodeURIComponent(id)}/resolve`,
      {
        action: 'FAMILY_RESPONSE',
        notes: payload.notes,
        ...(payload.evidenceKeys?.length
          ? { evidenceKeys: payload.evidenceKeys }
          : {}),
      },
    );
    return unwrapApiEnvelope<ComplaintItem>(raw);
  },

  confirmCloseComplaint: async (id: string): Promise<ComplaintItem> => {
    const raw = await httpClient.patch<unknown>(
      `/api/v1/complaints/${encodeURIComponent(id)}/resolve`,
      { action: 'CLOSE' },
    );
    return unwrapApiEnvelope<ComplaintItem>(raw);
  },
};
