import { httpClient } from './http-client';
import { unwrapApiEnvelope } from './envelope';

export type FacilityTier = string;

export type DoctorPriceGroup = string;

export type DoctorDegree =
  | 'BS'
  | 'BSNT'
  | 'THS'
  | 'CKI'
  | 'CKII'
  | 'TS'
  | 'PGS'
  | 'GS';

export const FACILITY_TIER_OPTIONS: Array<{ value: FacilityTier; label: string; hint: string }> = [
  { value: 'STANDARD_CLINIC', label: 'Phòng khám thông thường', hint: 'Mức cơ bản' },
  { value: 'PREMIUM_PRIVATE', label: 'Phòng khám/BV tư nhân cao cấp', hint: '' },
  { value: 'PROVINCIAL', label: 'CSYT tuyến tỉnh/huyện', hint: '' },
  { value: 'CENTRAL', label: 'CSYT tuyến trung ương', hint: '' },
];

export const DOCTOR_GROUP_OPTIONS: Array<{ value: DoctorPriceGroup; label: string; hint: string }> = [
  { value: 'BASIC', label: 'Bác sĩ đa khoa', hint: 'BS — mức cơ bản' },
  { value: 'GROUP_1', label: 'BSNT / ThS / CKI', hint: 'Nội trú, Thạc sĩ, Chuyên khoa I' },
  { value: 'GROUP_2', label: 'CKII / Tiến sĩ', hint: 'Chuyên khoa II, Tiến sĩ' },
  { value: 'GROUP_3', label: 'PGS / GS', hint: 'Phó Giáo sư, Giáo sư' },
];

export const DOCTOR_DEGREE_OPTIONS: Array<{ value: DoctorDegree; label: string; title: string }> = [
  { value: 'BS', label: 'Bác sĩ (BS)', title: 'BS' },
  { value: 'BSNT', label: 'Bác sĩ nội trú (BSNT)', title: 'BSNT' },
  { value: 'THS', label: 'Thạc sĩ (ThS.BS)', title: 'ThS.BS' },
  { value: 'CKI', label: 'Chuyên khoa I (BS.CKI)', title: 'BS.CKI' },
  { value: 'CKII', label: 'Chuyên khoa II (BS.CKII)', title: 'BS.CKII' },
  { value: 'TS', label: 'Tiến sĩ (TS.BS)', title: 'TS.BS' },
  { value: 'PGS', label: 'Phó Giáo sư (PGS.TS.BS)', title: 'PGS.TS.BS' },
  { value: 'GS', label: 'Giáo sư (GS.TS.BS)', title: 'GS.TS.BS' },
];

export const facilityTierLabel = (tier?: FacilityTier | null) =>
  FACILITY_TIER_OPTIONS.find((o) => o.value === tier)?.label ?? 'Phòng khám thông thường';

export const doctorGroupLabel = (group?: DoctorPriceGroup | null) =>
  DOCTOR_GROUP_OPTIONS.find((o) => o.value === group)?.label ?? 'Bác sĩ đa khoa';

export interface SurchargeRate {
  homeVisitVnd: number;
  videoVnd: number;
}

export interface PricingPolicySnapshot {
  version: number;
  facilityTierSurcharges: Record<FacilityTier, SurchargeRate>;
  doctorGroupSurcharges: Record<DoctorPriceGroup, SurchargeRate>;
  note: string | null;
  createdAt: string | null;
}

/** Một dòng phụ thu theo hạng CSYT, nạp từ bảng facility_tiers phía backend. */
export interface PricingFacilityTierOption {
  tier: FacilityTier;
  label: string;
  isBase?: boolean;
  sortOrder?: number;
  /** Tên các hạng catalog gộp về tier này (VD: Hạng Đặc biệt, Hạng I). */
  items: string[];
}

/** Một dòng phụ thu theo nhóm trình độ bác sĩ, nạp từ DB. */
export interface PricingDoctorGroupOption {
  group: DoctorPriceGroup;
  label: string;
  rankOrder?: number;
  isBase?: boolean;
  sortOrder?: number;
  items?: string[];
}

export interface PricingPolicyOptions {
  facilityTiers: PricingFacilityTierOption[];
  doctorGroups: PricingDoctorGroupOption[];
}

export interface PublicPricingPolicy {
  version: number;
  facilityTiers: Array<
    { tier: FacilityTier; label: string; isBase?: boolean; sortOrder?: number } & SurchargeRate
  >;
  doctorGroups: Array<
    {
      group: DoctorPriceGroup;
      label: string;
      rankOrder?: number;
      isBase?: boolean;
      sortOrder?: number;
    } & SurchargeRate
  >;
}

export interface PublishPricingPolicyPayload {
  facilityTierSurcharges: Record<FacilityTier, SurchargeRate>;
  doctorGroupSurcharges: Record<DoctorPriceGroup, SurchargeRate>;
  note?: string;
}

export interface FacilityTierView {
  facilityId: string;
  facilityName: string;
  facilityTierId?: string | null;
  technicalLevel?: string | null;
  facilityTierCatalog?: {
    id: string;
    code: string;
    nameVi: string;
    hospitalGrade: string | null;
    technicalLevel: string;
    pricingTier: FacilityTier;
  } | null;
  declaredTier: FacilityTier;
  declaredTierLabel: string;
  verifiedAt: string | null;
  verifiedBy: string | null;
  effectiveTier: FacilityTier;
  effectiveTierLabel: string;
  pendingVerification: boolean;
}

/** Phụ thu mỗi lượt = hạng CSYT + nhóm trình độ (khớp backend resolveTierSurcharge). */
export function combineSurcharge(
  policy: PublicPricingPolicy | null | undefined,
  facilityTier: FacilityTier,
  doctorGroup: DoctorPriceGroup,
): SurchargeRate {
  const f = policy?.facilityTiers.find((t) => t.tier === facilityTier);
  const d = policy?.doctorGroups.find((g) => g.group === doctorGroup);
  return {
    homeVisitVnd: (f?.homeVisitVnd ?? 0) + (d?.homeVisitVnd ?? 0),
    videoVnd: (f?.videoVnd ?? 0) + (d?.videoVnd ?? 0),
  };
}

export const pricingPolicyApi = {
  getPublic: async (): Promise<PublicPricingPolicy> => {
    const res = await httpClient.get<unknown>('/api/v1/pricing-policy');
    return unwrapApiEnvelope<PublicPricingPolicy>(res);
  },

  getAdmin: async (): Promise<{
    active: PricingPolicySnapshot;
    history: PricingPolicySnapshot[];
  }> => {
    const res = await httpClient.get<unknown>('/api/v1/admin/pricing-policy');
    return unwrapApiEnvelope(res);
  },

  getAdminOptions: async (): Promise<PricingPolicyOptions> => {
    const res = await httpClient.get<unknown>(
      '/api/v1/admin/pricing-policy/options',
    );
    return unwrapApiEnvelope<PricingPolicyOptions>(res);
  },

  publish: async (payload: PublishPricingPolicyPayload): Promise<PricingPolicySnapshot> => {
    const res = await httpClient.post<unknown>('/api/v1/admin/pricing-policy', payload);
    return unwrapApiEnvelope<PricingPolicySnapshot>(res);
  },
};

export interface FacilityPricingTierItem {
  id: string;
  code: string;
  nameVi: string;
  description: string | null;
  isBase: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface DoctorPricingGroupItem {
  id: string;
  code: string;
  nameVi: string;
  description: string | null;
  rankOrder: number;
  isBase: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface FacilityTierCatalogAdminItem {
  id: string;
  code: string;
  nameVi: string;
  hospitalGrade: 'SPECIAL' | 'GRADE_1' | 'GRADE_2' | 'GRADE_3' | 'GRADE_4' | 'UNRANKED';
  technicalLevel: 'INITIAL' | 'BASIC' | 'SPECIALIZED';
  facilityCategory: 'HOSPITAL' | 'POLYCLINIC' | 'SPECIALTY_CLINIC' | 'HEALTH_STATION';
  ownershipType: 'PUBLIC' | 'PRIVATE' | 'ANY';
  pricingTier: string;
  sortOrder: number;
  isActive: boolean;
  description: string | null;
}

export interface DoctorGroupMappedCatalogItem {
  id: string;
  code: string;
  nameVi: string;
  shortName: string | null;
  priceGroup: string;
  sortOrder: number;
  isActive: boolean;
  description: string | null;
}

export interface DoctorClinicalTierCatalogItem {
  id: string;
  code: string;
  clinicalTier: 'JUNIOR' | 'STANDARD' | 'SENIOR';
  nameVi: string;
  shortName: string | null;
  sortOrder: number;
  isActive: boolean;
  description: string | null;
}

export interface DeleteOrDeactivateResponse {
  deleted: boolean;
  deactivated: boolean;
  id: string;
  message?: string;
}

function makeCrud<TItem, TCreate, TUpdate>(segment: string) {
  const base = `/api/v1/admin/tier-catalogs/${segment}`;
  return {
    list: async (activeOnly = false): Promise<TItem[]> => {
      const res = await httpClient.get<unknown>(
        activeOnly ? `${base}?activeOnly=true` : base,
      );
      return unwrapApiEnvelope<TItem[]>(res);
    },
    create: async (payload: TCreate): Promise<TItem> => {
      const res = await httpClient.post<unknown>(base, payload);
      return unwrapApiEnvelope<TItem>(res);
    },
    update: async (id: string, payload: TUpdate): Promise<TItem> => {
      const res = await httpClient.patch<unknown>(
        `${base}/${encodeURIComponent(id)}`,
        payload,
      );
      return unwrapApiEnvelope<TItem>(res);
    },
    remove: async (id: string): Promise<DeleteOrDeactivateResponse> => {
      const res = await httpClient.delete<unknown>(
        `${base}/${encodeURIComponent(id)}`,
      );
      return unwrapApiEnvelope<DeleteOrDeactivateResponse>(res);
    },
  };
}

export const tierCatalogsApi = {
  facilityPricingTiers: makeCrud<
    FacilityPricingTierItem,
    { code: string; nameVi: string; description?: string; sortOrder?: number },
    { nameVi?: string; description?: string; sortOrder?: number; isActive?: boolean }
  >('facility-pricing-tiers'),
  doctorPricingGroups: makeCrud<
    DoctorPricingGroupItem,
    { code: string; nameVi: string; description?: string; rankOrder: number; sortOrder?: number },
    { nameVi?: string; description?: string; rankOrder?: number; sortOrder?: number; isActive?: boolean }
  >('doctor-pricing-groups'),
  facilityTiers: makeCrud<
    FacilityTierCatalogAdminItem,
    Omit<FacilityTierCatalogAdminItem, 'id' | 'isActive' | 'description'> & { description?: string },
    Partial<Omit<FacilityTierCatalogAdminItem, 'id' | 'code' | 'description'>> & { description?: string }
  >('facility-tiers'),
  doctorDegrees: makeCrud<
    DoctorGroupMappedCatalogItem,
    { code: string; nameVi: string; shortName?: string; priceGroup: string; sortOrder?: number; description?: string },
    { nameVi?: string; shortName?: string; priceGroup?: string; sortOrder?: number; isActive?: boolean; description?: string }
  >('doctor-degrees'),
  doctorAcademicTitles: makeCrud<
    DoctorGroupMappedCatalogItem,
    { code: string; nameVi: string; shortName?: string; priceGroup: string; sortOrder?: number; description?: string },
    { nameVi?: string; shortName?: string; priceGroup?: string; sortOrder?: number; isActive?: boolean; description?: string }
  >('doctor-academic-titles'),
  doctorClinicalTiers: makeCrud<
    DoctorClinicalTierCatalogItem,
    { code: string; clinicalTier: 'JUNIOR' | 'STANDARD' | 'SENIOR'; nameVi: string; shortName?: string; sortOrder?: number; description?: string },
    { nameVi?: string; shortName?: string; sortOrder?: number; isActive?: boolean; description?: string }
  >('doctor-clinical-tiers'),
};

export interface CarePackageQuoteDto {
  members: { requestedCount: number; includedCount: number; additionalCount: number; maxCount: number };
  pricing: {
    facilityTier?: FacilityTier;
    doctorGroup?: DoctorPriceGroup;
    pricingPolicyVersion?: number;
    doctorSurchargePerVisitVnd?: number;
    tierSurchargePerVideoVnd?: number;
    doctorSurchargeTotalVnd?: number;
    basePriceVnd: number;
    additionalMembersTotalVnd: number;
    totalPriceVnd: number;
  };
  benefits: { quotas: { homeVisits: number; videoConsultations: number | null } };
}

export interface CarePackageQuotePayload {
  memberCount: number;
  doctorId?: string;
  facilityId?: string;
  matchingSessionId?: string;
  queueRequestId?: string;
  facilityTier?: FacilityTier;
  doctorGroup?: DoctorPriceGroup;
}

/** Báo giá từ backend (nguồn giá duy nhất, cùng quy tắc với lúc tạo hợp đồng). */
export async function quoteCarePackage(
  packageId: string,
  payload: CarePackageQuotePayload,
): Promise<CarePackageQuoteDto> {
  const res = await httpClient.post<unknown>(
    `/api/v1/care-packages/${encodeURIComponent(packageId)}/quote`,
    payload,
  );
  return unwrapApiEnvelope<CarePackageQuoteDto>(res);
}
