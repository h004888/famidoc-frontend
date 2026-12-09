import { httpClient } from './http-client';
import type { DoctorDegree, DoctorPriceGroup, FacilityTier } from './pricing-policy.api';
import { FALLBACK_VIETQR_BANKS, type VietQRBankItem } from '../vietqr';

export type DoctorClinicalTier = 'JUNIOR' | 'STANDARD' | 'SENIOR';

export interface PublicDoctorsQuery {
  search?: string;
  facilityId?: string;
  specialty?: string;
  specialtyId?: string;
  academicTitle?: string;
  city?: string;
  minExperienceYears?: number;
  clinicalTier?: DoctorClinicalTier;
  facilityTier?: FacilityTier;
  doctorGroup?: DoctorPriceGroup;
  onlyAvailable?: boolean;
  page?: number;
  limit?: number;
  sortBy?: 'ratingAvg' | 'experienceYears' | 'doctorName';
  sortOrder?: 'asc' | 'desc';
}

export interface PublicPackagesQuery {
  search?: string;
  durationMonths?: number;
  minPrice?: number;
  maxPrice?: number;
  maxMembers?: number;
  page?: number;
  limit?: number;
}

export interface PublicPackageItemDto {
  id: string;
  packageCode: string;
  packageName: string;
  durationMonths: number;
  basePrice: number;
  periodicVisitsQuota: number;
  telehealthQuota: number;
  videoQuotaPolicy?: string;
  homeVisitUnitPriceVnd?: number;
  maxMembers: number;
  includedMembers: number;
  additionalMemberMonthlyPrice: number;
  quotaPeriod: string;
  description?: string | null;
  publishedAt?: string | Date | null;
}

export interface PublicPackageDetailDto extends PublicPackageItemDto {
  benefits?: {
    periodicVisitsQuota: number;
    telehealthQuota: number;
    clinicalServices: string[];
    emergencySupport?: string;
  };
  sampleTerms?: {
    rescheduleNoticeHours?: string;
    cancellationPolicy?: string;
    dataPrivacyPolicy?: string;
  };
}

export interface PublicPackagesResponse {
  items: PublicPackageItemDto[];
  pagination?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalRecords: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}

export interface PublicDoctorFacilityDto {
  id: string;
  facilityName: string;
  address?: string;
  hotline?: string;
}

export interface PublicDoctorSpecialtyDto {
  id?: string;
  code?: string;
  nameVi: string;
  isPrimary?: boolean;
}

export interface PublicDoctorDto {
  id: string;
  doctorName: string;
  fullName?: string;
  specialty: string;
  specialties?: PublicDoctorSpecialtyDto[];
  academicTitle?: string | null;
  title?: string;
  experienceYears?: number;
  clinicalTier?: DoctorClinicalTier;
  /** Hạng CSYT / nhóm trình độ có hiệu lực tính giá. */
  doctorDegree?: DoctorDegree | null;
  facilityTier?: FacilityTier;
  doctorGroup?: DoctorPriceGroup;
  bio?: string | null;
  ratingAvg?: number;
  rating?: number;
  totalReviews?: number;
  reviewCount?: number;
  isAvailable?: boolean;
  activePanelCount?: number;
  maxPanelCapacity?: number;
  remainingSlots?: number;
  isQuotaFull?: boolean;
  avatarUrl?: string | null;
  avatar?: string;
  facilityName?: string;
  phone?: string;
  facility?: PublicDoctorFacilityDto | null;
}

export interface PublicDoctorStatsDto {
  experienceYears: number;
  ratingAvg: number | null;
  totalReviews: number;
  completedEncounters: number;
}

export interface PublicDoctorPanelDto {
  activeCount: number;
  maxCapacity: number;
}

export interface PublicDoctorFacilitySummaryDto {
  id: string;
  facilityName: string;
  address: string;
  verificationStatus: string;
}

export interface PublicDoctorCredentialDto {
  id: string;
  type: string;
  typeLabel: string;
  issuingAuthority: string;
  issueYear: number;
  verified: boolean;
}

export interface PublicDoctorTreatedCaseDto {
  id: string;
  summary: string;
}

export interface CareModelItemDto {
  id: string;
  category: 'SERVICE_MODE' | 'COMMITMENT';
  title: string;
  description: string;
  icon?: string | null;
  sortOrder: number;
}

export interface DoctorCareModelDto {
  serviceModes: CareModelItemDto[];
  commitments: CareModelItemDto[];
}

export interface PublicDoctorCarePackageDto {
  id: string;
  packageCode: string;
  packageName: string;
  durationMonths: number;
  basePrice: number;
  formattedPrice?: string;
  monthlyPrice?: string;
  periodicVisitsQuota: number;
  telehealthQuota: number;
  highlight?: string;
  features?: string[];
  includedMembers: number;
  maxMembers: number;
  additionalMemberMonthlyPrice: number;
}

export interface PublicDoctorReviewDto {
  id: string;
  patientDisplayName: string;
  ratingStars: number;
  comment?: string | null;
  packageName?: string | null;
  district?: string | null;
  reviewedAt?: string | Date;
  createdAt?: string | Date;
  [key: string]: unknown;
}

export interface PublicDoctorReviewsSummaryDto {
  ratingAvg: number | null;
  totalReviews: number;
  items: PublicDoctorReviewDto[];
}

export interface PublicDoctorDetailDto {
  id: string;
  doctorName: string;
  academicTitle?: string | null;
  specialty: string;
  specialtyKey: string;
  avatarUrl?: string | null;
  bio?: string | null;
  isVerified: boolean;
  isAvailable: boolean;
  clinicalTier?: DoctorClinicalTier;
  /** Hạng CSYT / nhóm trình độ có hiệu lực tính giá. */
  doctorDegree?: DoctorDegree | null;
  facilityTier?: FacilityTier;
  doctorGroup?: DoctorPriceGroup;
  remainingSlots?: number;
  isQuotaFull?: boolean;
  juniorAlternatives?: PublicDoctorDto[];
  lowerPricePackages?: PublicDoctorCarePackageDto[];
  panel: PublicDoctorPanelDto;
  stats: PublicDoctorStatsDto;
  facility: PublicDoctorFacilitySummaryDto | null;
  credentials: PublicDoctorCredentialDto[];
  treatedCases: PublicDoctorTreatedCaseDto[];
  careModel: DoctorCareModelDto;
  carePackages: PublicDoctorCarePackageDto[];
  reviews: PublicDoctorReviewsSummaryDto;
}

export interface PublicDoctorsResponse {
  items: PublicDoctorDto[];
  pagination?: PaginationMeta;
}

export interface PublicDoctorReviewsQuery {
  page?: number;
  limit?: number;
  rating?: number;
}

export interface PublicDoctorReviewsResponse {
  items: PublicDoctorReviewDto[];
  pagination?: PaginationMeta;
}

export interface SubmitConsultationPayload {
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
  preferredPackageId?: string;
  healthNeeds: string;
  familyMemberCount?: number;
}

export interface ConsultationResponseDto {
  ticketId?: string;
  status?: string;
  message?: string;
  submittedAt?: string | Date;
  data?: {
    ticketId: string;
    status: string;
    message: string;
    submittedAt?: string | Date;
  };
}

export interface PublicFacilitiesQuery {
  search?: string;
  city?: string;
  facilityTier?: FacilityTier;
  onlyWithDoctors?: boolean;
  page?: number;
  limit?: number;
}

export interface PublicFacilitiesResponse {
  items: PublicFacilityDto[];
  pagination?: PaginationMeta;
}

export interface PublicFacilityFeaturedDoctorDto {
  id: string;
  doctorName?: string;
  fullName?: string;
  academicTitle?: string | null;
  title?: string;
  specialty: string;
  avatarUrl?: string | null;
  avatar?: string;
  rating?: number;
  experienceYears?: number;
  cchnNumber?: string;
}

export interface PublicFacilityDto {
  id: string;
  name?: string;
  facilityName?: string;
  facility_name?: string;
  type?: string;
  tier?: string;
  facilityTier?: FacilityTier;
  technicalLevel?: 'INITIAL' | 'BASIC' | 'SPECIALIZED' | null;
  facilityTierName?: string | null;
  totalActiveDoctors?: number;
  status?: string;
  address?: string;
  city?: string;
  phone?: string;
  hotline?: string;
  email?: string | null;
  contactEmail?: string | null;
  websiteUrl?: string;
  website?: string;
  workingHours?: string;
  working_hours?: string;
  bedCount?: string;
  bed_count?: string;
  imageUrl?: string;
  image_url?: string;
  logoUrl?: string;
  logo_url?: string;
  specialties?: string[];
  privileges?: string[];
  featuredDoctors?: PublicFacilityFeaturedDoctorDto[];
  rating?: number;
  licenseNumber?: string;
  license_number?: string;
  operatingLicense?: string;
  taxCode?: string;
  tax_code?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  createdAt?: string;
  created_at?: string;
  [key: string]: unknown;
}

interface RawPublicEnvelopeResponse<T> {
  success?: boolean;
  code?: number;
  message?: string;
  data?: T;
  meta?: { pagination?: PaginationMeta };
}

interface RawPublicDoctorsApiResponse {
  data?: PublicDoctorDto[];
  meta?: { pagination?: PaginationMeta };
  items?: PublicDoctorDto[];
}

export const publicApi = {
  getPackages: async (params?: PublicPackagesQuery): Promise<PublicPackagesResponse> => {
    const res = await httpClient.get<
      | RawPublicEnvelopeResponse<PublicPackageItemDto[]>
      | { items?: PublicPackageItemDto[]; meta?: { pagination?: PaginationMeta } }
      | PublicPackageItemDto[]
    >(
      '/api/v1/public/packages',
      params as Record<string, string | number | boolean | undefined>
    );

    if (Array.isArray(res)) {
      return { items: res };
    }

    if (res && typeof res === 'object') {
      if ('data' in res && Array.isArray(res.data)) {
        return { items: res.data, pagination: res.meta?.pagination };
      }
      if ('items' in res && Array.isArray(res.items)) {
        return { items: res.items, pagination: res.meta?.pagination };
      }
    }

    return { items: [] };
  },

  getPackageDetail: async (id: string): Promise<PublicPackageDetailDto> => {
    const res = await httpClient.get<
      RawPublicEnvelopeResponse<PublicPackageDetailDto> | PublicPackageDetailDto
    >(`/api/v1/public/packages/${encodeURIComponent(id)}`);

    if (res && typeof res === 'object' && 'data' in res && res.data) {
      return res.data;
    }

    return res as PublicPackageDetailDto;
  },

  getDoctors: async (params?: PublicDoctorsQuery): Promise<PublicDoctorsResponse> => {
    const res = await httpClient.get<RawPublicDoctorsApiResponse | PublicDoctorDto[]>(
      '/api/v1/public/doctors',
      params as Record<string, string | number | boolean | undefined>
    );

    if (res && !Array.isArray(res) && res.data && Array.isArray(res.data)) {
      return {
        items: res.data,
        pagination: res.meta?.pagination,
      };
    }

    if (Array.isArray(res)) {
      return { items: res };
    }

    return { items: [] };
  },

  getFacilities: async (params?: PublicFacilitiesQuery): Promise<PublicFacilityDto[]> => {
    const { items } = await publicApi.getFacilitiesPage(params);
    return items;
  },

  getFacilitiesPage: async (params?: PublicFacilitiesQuery): Promise<PublicFacilitiesResponse> => {
    interface RawFacilitiesMeta {
      total?: number;
      page?: number;
      limit?: number;
      totalPages?: number;
      pagination?: PaginationMeta;
    }

    const normalizePagination = (
      pagination?: PaginationMeta,
      meta?: RawFacilitiesMeta
    ): PaginationMeta | undefined => {
      if (pagination) return pagination;
      if (
        meta &&
        (typeof meta.total === 'number' ||
          typeof meta.page === 'number' ||
          typeof meta.totalPages === 'number')
      ) {
        const page = meta.page ?? params?.page ?? 1;
        const pageSize = meta.limit ?? params?.limit ?? 10;
        const totalRecords = meta.total ?? 0;
        const totalPages = meta.totalPages ?? (Math.ceil(totalRecords / Math.max(1, pageSize)) || 1);
        return {
          page,
          pageSize,
          totalRecords,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        };
      }
      return undefined;
    };

    const res = await httpClient.get<
      | RawPublicEnvelopeResponse<PublicFacilityDto[] | { items?: PublicFacilityDto[]; meta?: RawFacilitiesMeta }>
      | PublicFacilityDto[]
      | { items?: PublicFacilityDto[]; meta?: RawFacilitiesMeta; pagination?: PaginationMeta }
    >(
      '/api/v1/public/facilities',
      params as Record<string, string | number | boolean | undefined> | undefined
    );

    if (Array.isArray(res)) {
      return { items: res };
    }

    if (res && typeof res === 'object') {
      const topMeta = (res as { meta?: RawFacilitiesMeta }).meta;
      if ('data' in res) {
        const data = (res as RawPublicEnvelopeResponse<PublicFacilityDto[] | { items?: PublicFacilityDto[]; meta?: RawFacilitiesMeta }>).data;
        if (Array.isArray(data)) {
          return {
            items: data,
            pagination: normalizePagination(topMeta?.pagination, topMeta),
          };
        }
        if (data && typeof data === 'object' && Array.isArray(data.items)) {
          return {
            items: data.items,
            pagination: normalizePagination(data.meta?.pagination ?? topMeta?.pagination, data.meta ?? topMeta),
          };
        }
      }
      if ('items' in res && Array.isArray((res as { items?: unknown }).items)) {
        const payload = res as { items: PublicFacilityDto[]; meta?: RawFacilitiesMeta; pagination?: PaginationMeta };
        return {
          items: payload.items,
          pagination: normalizePagination(payload.pagination ?? payload.meta?.pagination, payload.meta),
        };
      }
    }

    return { items: [] };
  },

  getFacilityDetail: async (id: string): Promise<PublicFacilityDto | null> => {
    try {
      const res = await httpClient.get<RawPublicEnvelopeResponse<PublicFacilityDto> | PublicFacilityDto>(
        `/api/v1/public/facilities/${id}`
      );

      if (res && typeof res === 'object' && 'data' in res && (res as { data?: PublicFacilityDto }).data) {
        return (res as { data: PublicFacilityDto }).data;
      }

      return (res as PublicFacilityDto) || null;
    } catch {
      return null;
    }
  },

  getDoctorDetail: async (id: string): Promise<PublicDoctorDetailDto> => {
    const res = await httpClient.get<RawPublicEnvelopeResponse<PublicDoctorDetailDto> | PublicDoctorDetailDto>(
      `/api/v1/public/doctors/${id}`
    );

    if (res && typeof res === 'object' && 'data' in res && res.data) {
      return res.data;
    }

    return res as PublicDoctorDetailDto;
  },

  getDoctorReviews: async (
    id: string,
    params?: PublicDoctorReviewsQuery
  ): Promise<PublicDoctorReviewsResponse> => {
    interface RawDoctorReviewsMeta {
      total?: number;
      page?: number;
      limit?: number;
      totalPages?: number;
      pagination?: PaginationMeta;
    }

    interface RawDoctorReviewsPayload {
      items?: PublicDoctorReviewDto[];
      meta?: RawDoctorReviewsMeta;
      pagination?: PaginationMeta;
    }

    const normalizeReview = (item: PublicDoctorReviewDto): PublicDoctorReviewDto => ({
      ...item,
      reviewedAt: item.reviewedAt ?? item.createdAt,
    });

    const normalizePagination = (
      pagination?: PaginationMeta,
      meta?: RawDoctorReviewsMeta
    ): PaginationMeta | undefined => {
      if (pagination) return pagination;
      if (meta?.pagination) return meta.pagination;
      if (
        meta &&
        (typeof meta.total === 'number' ||
          typeof meta.page === 'number' ||
          typeof meta.totalPages === 'number')
      ) {
        const page = meta.page ?? 1;
        const pageSize = meta.limit ?? 5;
        const totalRecords = meta.total ?? 0;
        const totalPages = meta.totalPages ?? (Math.ceil(totalRecords / Math.max(1, pageSize)) || 1);
        return {
          page,
          pageSize,
          totalRecords,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        };
      }
      return undefined;
    };

    const res = await httpClient.get<
      | RawPublicEnvelopeResponse<PublicDoctorReviewDto[] | RawDoctorReviewsPayload>
      | PublicDoctorReviewsResponse
      | RawDoctorReviewsPayload
      | PublicDoctorReviewDto[]
    >(
      `/api/v1/public/doctors/${id}/reviews`,
      params as Record<string, string | number | boolean | undefined>
    );

    if (Array.isArray(res)) {
      return { items: res.map(normalizeReview) };
    }

    if (res && typeof res === 'object') {
      if ('data' in res) {
        const data = (res as RawPublicEnvelopeResponse<PublicDoctorReviewDto[] | RawDoctorReviewsPayload>).data;
        const topMeta = (res as { meta?: RawDoctorReviewsMeta }).meta;

        if (Array.isArray(data)) {
          return {
            items: data.map(normalizeReview),
            pagination: normalizePagination(undefined, topMeta),
          };
        }

        if (data && typeof data === 'object' && Array.isArray(data.items)) {
          return {
            items: data.items.map(normalizeReview),
            pagination: normalizePagination(data.pagination, data.meta ?? topMeta),
          };
        }
      }

      if ('items' in res && Array.isArray(res.items)) {
        const payload = res as RawDoctorReviewsPayload;
        return {
          items: payload.items!.map(normalizeReview),
          pagination: normalizePagination(payload.pagination, payload.meta),
        };
      }
    }

    return { items: [] };
  },

  getBanks: async (): Promise<VietQRBankItem[]> => {
    try {
      const res = await httpClient.get<
        | RawPublicEnvelopeResponse<{ items?: VietQRBankItem[] } | VietQRBankItem[]>
        | { items?: VietQRBankItem[] }
        | VietQRBankItem[]
      >('/api/v1/public/banks');

      if (Array.isArray(res) && res.length > 0) {
        return res;
      }

      if (res && typeof res === 'object') {
        const inner = 'data' in res && res.data ? res.data : res;
        if (Array.isArray(inner) && inner.length > 0) {
          return inner;
        }
        if (
          inner &&
          typeof inner === 'object' &&
          'items' in inner &&
          Array.isArray(inner.items) &&
          inner.items.length > 0
        ) {
          return inner.items;
        }
      }
    } catch {
      // Fallback sang danh sách ngân hàng phổ biến nếu backend/upstream tạm gián đoạn
    }

    return FALLBACK_VIETQR_BANKS;
  },
};
