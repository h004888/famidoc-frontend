import type { Facility } from '@/features/doctors';
import type { PublicFacilityDto } from '@/lib/api';
import { facilityTierLabel, type FacilityTier } from '@/lib/api/pricing-policy.api';

export const FACILITY_FALLBACK_IMAGE = '/images/medsev/home-one/4.jpg';
export const DOCTOR_FALLBACK_IMAGE = '/images/medsev/home-one/doctor/1.jpg';

export const FACILITY_LOCAL_IMAGES = [
  '/images/medsev/home-one/4.jpg',
  '/images/medsev/home-one/1.jpg',
  '/images/medsev/home-one/6.jpg',
  '/images/medsev/home-one/7.jpg',
  '/images/medsev/home-one/11.jpg',
  '/images/medsev/home-one/12.jpg',
] as const;

export function technicalLevelLabel(
  level?: 'INITIAL' | 'BASIC' | 'SPECIALIZED' | null
): string | null {
  switch (level) {
    case 'INITIAL':
      return 'Cấp ban đầu';
    case 'BASIC':
      return 'Cấp cơ bản';
    case 'SPECIALIZED':
      return 'Cấp chuyên sâu';
    default:
      return null;
  }
}

export interface MappedFacilityCardItem {
  id: string;
  name: string;
  tierLabel: string;
  facilityTier?: FacilityTier;
  facilityTierName?: string | null;
  technicalLevel?: 'INITIAL' | 'BASIC' | 'SPECIALIZED' | null;
  technicalLevelLabel: string | null;
  totalActiveDoctors: number;
  specialties: string[];
  address: string;
  city: string;
  phone: string;
  hasValidPhone: boolean;
  licenseNumber?: string;
  taxCode?: string;
  imageUrl: string;
}

/** Suy luận tỉnh/thành phố từ địa chỉ mà không ép các tỉnh khác về TP. Hồ Chí Minh. */
export function detectFacilityCity(address?: string | null): string {
  const raw = (address || '').trim();
  if (!raw) return 'Toàn quốc';

  const normalized = raw.toLowerCase();
  if (
    normalized.includes('hà nội') ||
    normalized.includes('ha noi') ||
    normalized.includes('hanoi')
  ) {
    return 'Hà Nội';
  }
  if (
    normalized.includes('hồ chí minh') ||
    normalized.includes('ho chi minh') ||
    normalized.includes('tp.hcm') ||
    normalized.includes('tphcm') ||
    normalized.includes('tp hcm')
  ) {
    return 'TP. Hồ Chí Minh';
  }
  if (normalized.includes('đà nẵng') || normalized.includes('da nang')) {
    return 'Đà Nẵng';
  }
  if (normalized.includes('cà mau') || normalized.includes('ca mau')) {
    return 'Cà Mau';
  }

  const segments = raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (segments.length > 0) {
    return segments[segments.length - 1];
  }
  return 'Toàn quốc';
}

/** Trả về nhãn Hạng CSYT thật từ API hoặc từ enum FacilityTier. */
export function resolveFacilityTierLabel(
  dto: Pick<PublicFacilityDto, 'facilityTierName' | 'facilityTier' | 'tier' | 'type'>
): string {
  if (typeof dto.facilityTierName === 'string' && dto.facilityTierName.trim()) {
    return dto.facilityTierName.trim();
  }
  if (dto.facilityTier) {
    return facilityTierLabel(dto.facilityTier);
  }
  if (typeof dto.tier === 'string' && dto.tier.trim()) {
    return dto.tier.trim();
  }
  if (typeof dto.type === 'string' && dto.type.trim()) {
    return dto.type.trim();
  }
  return 'Cơ sở y tế đối tác';
}

function resolveFacilityImageUrl(rawUrl: unknown, fallbackIndex = 0): string {
  if (
    typeof rawUrl === 'string' &&
    rawUrl.trim() &&
    !rawUrl.includes('unsplash.com') &&
    !rawUrl.includes('facility-placeholder') &&
    !rawUrl.includes('doctor-placeholder')
  ) {
    return rawUrl.trim();
  }
  return FACILITY_LOCAL_IMAGES[fallbackIndex % FACILITY_LOCAL_IMAGES.length];
}

export function mapPublicFacilityToCardItem(
  dto: PublicFacilityDto,
  index = 0
): MappedFacilityCardItem {
  const name =
    dto.facilityName || dto.facility_name || dto.name || 'Cơ sở y tế đối tác';
  const rawPhone = (dto.hotline || dto.phone || '').trim();
  const licenseNumber = dto.licenseNumber || dto.license_number || dto.operatingLicense;
  const taxCode = dto.taxCode || dto.tax_code;

  return {
    id: dto.id,
    name,
    tierLabel: resolveFacilityTierLabel(dto),
    facilityTier: dto.facilityTier,
    facilityTierName: dto.facilityTierName ?? null,
    technicalLevel: dto.technicalLevel ?? null,
    technicalLevelLabel: technicalLevelLabel(dto.technicalLevel),
    totalActiveDoctors:
      typeof dto.totalActiveDoctors === 'number' ? dto.totalActiveDoctors : 0,
    specialties: Array.isArray(dto.specialties)
      ? dto.specialties.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [],
    address: dto.address?.trim() || 'Địa chỉ liên kết hệ thống FamiDoc',
    city: detectFacilityCity(dto.address),
    phone: rawPhone || 'Đang cập nhật',
    hasValidPhone: Boolean(rawPhone && /\d/.test(rawPhone)),
    licenseNumber: typeof licenseNumber === 'string' ? licenseNumber : undefined,
    taxCode: typeof taxCode === 'string' ? taxCode : undefined,
    imageUrl: resolveFacilityImageUrl(dto.imageUrl ?? dto.image_url, index),
  };
}

export function mapPublicFacilityToDetail(dto: PublicFacilityDto): Facility {
  const name =
    dto.facilityName || dto.facility_name || dto.name || 'Cơ sở y tế đối tác';
  const tierLabel = resolveFacilityTierLabel(dto);
  const rawHotline = (dto.hotline || dto.phone || '').trim();
  const rawPhone = (dto.phone || dto.hotline || '').trim();
  const licenseNumber = dto.licenseNumber || dto.license_number || dto.operatingLicense;
  const taxCode = dto.taxCode || dto.tax_code;
  const email = (dto.contactEmail || dto.email || '').trim() || undefined;

  return {
    id: dto.id,
    name,
    facility_name: name,
    type: tierLabel,
    tier: tierLabel,
    facilityTier: dto.facilityTier,
    facilityTierName: dto.facilityTierName ?? null,
    totalActiveDoctors:
      typeof dto.totalActiveDoctors === 'number' ? dto.totalActiveDoctors : undefined,
    status:
      dto.status ||
      (typeof dto.verificationStatus === 'string' ? dto.verificationStatus : undefined) ||
      'ACTIVE',
    address: dto.address?.trim() || 'Địa chỉ liên kết hệ thống FamiDoc',
    city: detectFacilityCity(dto.address),
    phone: rawPhone,
    hotline: rawHotline,
    email,
    websiteUrl: dto.websiteUrl || dto.website,
    imageUrl: resolveFacilityImageUrl(dto.imageUrl ?? dto.image_url, 0),
    logoUrl: (dto.logoUrl as string) || (dto.logo_url as string) || undefined,
    specialties: Array.isArray(dto.specialties) ? dto.specialties : [],
    bedCount: '',
    license_number: typeof licenseNumber === 'string' ? licenseNumber : undefined,
    tax_code: typeof taxCode === 'string' ? taxCode : undefined,
    featuredDoctors: Array.isArray(dto.featuredDoctors) ? dto.featuredDoctors : undefined,
  };
}
