import { httpClient } from './http-client';
import { unwrapApiEnvelope } from './envelope';

export interface CatalogItemDto {
  id: string;
  code: string;
  nameVi: string;
  shortName?: string | null;
  category?: string | null;
  sortOrder: number;
  pricingTier?: string;
  priceGroup?: string;
}

export interface PublicCatalogsResponse {
  facilityTiers: CatalogItemDto[];
  doctorClinicalTiers: CatalogItemDto[];
  doctorDegrees: CatalogItemDto[];
  doctorAcademicTitles: CatalogItemDto[];
  medicalSpecialties: CatalogItemDto[];
}

export const CLINICAL_TIER_LABELS: Record<'JUNIOR' | 'STANDARD' | 'SENIOR', string> = {
  JUNIOR: 'Cơ bản',
  STANDARD: 'Tiêu chuẩn',
  SENIOR: 'Chuyên gia',
};

export const FALLBACK_PUBLIC_CATALOGS: PublicCatalogsResponse = {
  facilityTiers: [
    { id: 'ft-standard', code: 'STANDARD_CLINIC', nameVi: 'Phòng khám thông thường', sortOrder: 1, pricingTier: 'STANDARD_CLINIC' },
    { id: 'ft-premium', code: 'PREMIUM_PRIVATE', nameVi: 'Phòng khám/BV tư nhân cao cấp', sortOrder: 2, pricingTier: 'PREMIUM_PRIVATE' },
    { id: 'ft-provincial', code: 'PROVINCIAL', nameVi: 'CSYT tuyến tỉnh/huyện', sortOrder: 3, pricingTier: 'PROVINCIAL' },
    { id: 'ft-central', code: 'CENTRAL', nameVi: 'CSYT tuyến trung ương', sortOrder: 4, pricingTier: 'CENTRAL' },
  ],
  doctorClinicalTiers: [
    { id: 'ct-junior', code: 'JUNIOR', nameVi: 'Cơ bản', sortOrder: 1 },
    { id: 'ct-standard', code: 'STANDARD', nameVi: 'Tiêu chuẩn', sortOrder: 2 },
    { id: 'ct-senior', code: 'SENIOR', nameVi: 'Chuyên gia', sortOrder: 3 },
  ],
  doctorDegrees: [
    { id: 'deg-bs', code: 'BS', nameVi: 'Bác sĩ', shortName: 'BS', sortOrder: 1, priceGroup: 'BASIC' },
    { id: 'deg-bsnt', code: 'BSNT', nameVi: 'Bác sĩ nội trú', shortName: 'BSNT', sortOrder: 2, priceGroup: 'GROUP_1' },
    { id: 'deg-ths', code: 'THS', nameVi: 'Thạc sĩ Y học', shortName: 'ThS.BS', sortOrder: 3, priceGroup: 'GROUP_1' },
    { id: 'deg-cki', code: 'CKI', nameVi: 'Bác sĩ Chuyên khoa I', shortName: 'BS.CKI', sortOrder: 4, priceGroup: 'GROUP_1' },
    { id: 'deg-ckii', code: 'CKII', nameVi: 'Bác sĩ Chuyên khoa II', shortName: 'BS.CKII', sortOrder: 5, priceGroup: 'GROUP_2' },
    { id: 'deg-ts', code: 'TS', nameVi: 'Tiến sĩ Y học', shortName: 'TS.BS', sortOrder: 6, priceGroup: 'GROUP_2' },
  ],
  doctorAcademicTitles: [
    { id: 'at-pgs', code: 'PGS', nameVi: 'Phó Giáo sư', shortName: 'PGS', sortOrder: 1, priceGroup: 'GROUP_3' },
    { id: 'at-gs', code: 'GS', nameVi: 'Giáo sư', shortName: 'GS', sortOrder: 2, priceGroup: 'GROUP_3' },
  ],
  medicalSpecialties: [
    { id: 'spec-fm', code: 'FAMILY_MEDICINE', nameVi: 'Y học gia đình', sortOrder: 1 },
    { id: 'spec-internal', code: 'INTERNAL_MEDICINE', nameVi: 'Nội khoa', sortOrder: 2 },
    { id: 'spec-peds', code: 'PEDIATRICS', nameVi: 'Nhi khoa', sortOrder: 3 },
    { id: 'spec-cardio', code: 'CARDIOLOGY', nameVi: 'Tim mạch', sortOrder: 7 },
    { id: 'spec-endo', code: 'ENDOCRINOLOGY', nameVi: 'Nội tiết', sortOrder: 11 },
    { id: 'spec-obgyn', code: 'OBSTETRICS_GYNECOLOGY', nameVi: 'Phụ sản', sortOrder: 17 },
    { id: 'spec-rheum', code: 'RHEUMATOLOGY', nameVi: 'Cơ xương khớp', sortOrder: 12 },
    { id: 'spec-rehab', code: 'REHABILITATION', nameVi: 'Phục hồi chức năng', sortOrder: 25 },
    { id: 'spec-ent', code: 'ENT', nameVi: 'Tai mũi họng', sortOrder: 19 },
    { id: 'spec-trad', code: 'TRADITIONAL_MEDICINE', nameVi: 'Y học cổ truyền', sortOrder: 24 },
  ],
};

export const catalogsApi = {
  getCatalogs: async (): Promise<PublicCatalogsResponse> => {
    try {
      const res = await httpClient.get<unknown>('/api/v1/public/catalogs');
      const data = unwrapApiEnvelope<Partial<PublicCatalogsResponse>>(res);
      return {
        facilityTiers:
          Array.isArray(data?.facilityTiers) && data.facilityTiers.length > 0
            ? data.facilityTiers
            : FALLBACK_PUBLIC_CATALOGS.facilityTiers,
        doctorClinicalTiers:
          Array.isArray(data?.doctorClinicalTiers) && data.doctorClinicalTiers.length > 0
            ? data.doctorClinicalTiers
            : FALLBACK_PUBLIC_CATALOGS.doctorClinicalTiers,
        doctorDegrees:
          Array.isArray(data?.doctorDegrees) && data.doctorDegrees.length > 0
            ? data.doctorDegrees
            : FALLBACK_PUBLIC_CATALOGS.doctorDegrees,
        doctorAcademicTitles:
          Array.isArray(data?.doctorAcademicTitles) && data.doctorAcademicTitles.length > 0
            ? data.doctorAcademicTitles
            : FALLBACK_PUBLIC_CATALOGS.doctorAcademicTitles,
        medicalSpecialties:
          Array.isArray(data?.medicalSpecialties) && data.medicalSpecialties.length > 0
            ? data.medicalSpecialties
            : FALLBACK_PUBLIC_CATALOGS.medicalSpecialties,
      };
    } catch {
      return FALLBACK_PUBLIC_CATALOGS;
    }
  },
};
