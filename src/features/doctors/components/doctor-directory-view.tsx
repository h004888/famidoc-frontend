'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { LandingHeader, LandingFooter } from '@/features/landing';
import { publicApi, type DoctorClinicalTier } from '@/lib/api';
import {
  catalogsApi,
  FALLBACK_PUBLIC_CATALOGS,
  type CatalogItemDto,
} from '@/lib/api/catalogs.api';
import { matchingApi } from '@/lib/api/matching.api';
import { formatDoctorSpecialties } from '@/lib/utils/doctor-display';
import {
  pricingPolicyApi,
  type DoctorPriceGroup,
  type FacilityTier,
  type PublicPricingPolicy,
} from '@/lib/api/pricing-policy.api';
import { Pagination } from '@/components/ui/pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DoctorDetailView } from './doctor-detail-view';
import { DoctorTierBadges } from './doctor-tier-badges';

// Types
export interface Doctor {
  id: string;
  name: string;
  title: string; // PGS.TS, ThS.BS, BS.CKII, BS.CKI
  cchnNumber?: string;
  specialty: string;
  specialties?: Array<{ id?: string; code?: string; nameVi?: string; isPrimary?: boolean }>;
  specialtyIds?: string[];
  specialtyKey: 'general' | 'pediatric' | 'geriatric' | 'cardio' | 'internal' | 'obgyn' | 'ortho' | 'ent' | 'traditional';
  experienceYears: number;
  rating: number;
  reviewCount: number;
  consultationCount: number;
  hospital: string;
  location: 'Hà Nội' | 'TP. Hồ Chí Minh' | 'Đà Nẵng' | 'Cà Mau' | string;
  avatarUrl: string;
  services: ('home' | 'telehealth' | 'clinic')[];
  fee: string;
  bio: string;
  clinicalTier?: DoctorClinicalTier;
  facilityTier?: FacilityTier;
  doctorGroup?: DoctorPriceGroup;
  remainingSlots?: number;
  maxPanelCapacity?: number;
  isQuotaFull?: boolean;
  treatedCases?: string[];
  education: string[];
  schedule: string;
}

export interface FacilityFeaturedDoctor {
  id: string;
  doctorName?: string;
  fullName?: string;
  name?: string;
  academicTitle?: string | null;
  title?: string;
  specialty: string;
  avatarUrl?: string | null;
  rating?: number;
  experienceYears?: number;
  cchnNumber?: string;
}

export interface Facility {
  id: string;
  name: string;
  facility_name?: string;
  type: string;
  tier?: string;
  facilityTier?: FacilityTier;
  facilityTierName?: string | null;
  totalActiveDoctors?: number;
  status?: string;
  address: string;
  city: 'Hà Nội' | 'TP. Hồ Chí Minh' | 'Đà Nẵng' | string;
  phone: string;
  hotline?: string;
  email?: string;
  websiteUrl?: string;
  website?: string;
  workingHours?: string;
  imageUrl: string;
  logoUrl?: string;
  specialties: string[];
  privileges?: string[];
  bedCount: string;
  license_number?: string;
  tax_code?: string;
  featuredDoctors?: FacilityFeaturedDoctor[];
  verification_status?: 'VERIFIED' | 'PENDING' | 'REJECTED';
  created_at?: string;
  updated_at?: string;
}

function DoctorCardSkeleton() {
  return (
    <div
      data-testid="doctor-skeleton"
      className="bg-white rounded-2xl shadow-[0_4px_25px_0_rgba(0,0,0,0.06)] border border-slate-100 overflow-hidden animate-pulse flex flex-col justify-between"
    >
      <div className="aspect-[4/4] bg-slate-200" />
      <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
        <div className="space-y-2">
          <div className="h-3 bg-slate-200 rounded-full w-1/3 mx-auto" />
          <div className="h-5 bg-slate-200 rounded-md w-2/3 mx-auto" />
          <div className="h-4 bg-slate-200 rounded-md w-1/2 mx-auto" />
          <div className="h-3 bg-slate-200 rounded-md w-3/4 mx-auto" />
        </div>
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
          <div className="h-4 bg-slate-200 rounded w-1/4" />
          <div className="h-4 bg-slate-200 rounded w-1/4" />
        </div>
      </div>
    </div>
  );
}

// Medsev Authentic 9 Qualified Doctors
const MOCK_DOCTORS: Doctor[] = [
  {
    id: 'doc-01',
    name: 'Nguyễn Văn Hoài',
    title: 'PGS. TS. Bác sĩ',
    specialty: 'Bác sĩ Gia đình & Nội Tổng Quát',
    specialtyKey: 'general',
    experienceYears: 24,
    rating: 4.96,
    reviewCount: 384,
    consultationCount: 2400,
    hospital: 'Bệnh viện Đại học Y Dược TP.HCM',
    location: 'TP. Hồ Chí Minh',
    avatarUrl: '/images/medsev/home-one/doctor/1.jpg',
    services: ['home', 'telehealth', 'clinic'],
    fee: '450.000đ / lượt',
    bio: 'Nguyên Phó Trưởng khoa Khám bệnh - Bệnh viện Đại học Y Dược. Hơn 20 năm nghiên cứu mô hình Y học gia đình tại Pháp và ứng dụng quản lý sức khỏe cộng đồng liên thế hệ.',
    education: [
      'Tiến sĩ Y khoa - Đại học Y Dược Paris Descartes, Cộng hòa Pháp (2008)',
      'Thạc sĩ Nội khoa - Đại học Y Dược TP.HCM (2002)',
      'Bác sĩ Đa khoa - Đại học Y Dược TP.HCM (1998)',
    ],
    schedule: 'Thứ 2 - Thứ 7: 08:00 - 18:00 (Nhận khám tại nhà các buổi chiều)',
  },
  {
    id: 'doc-02',
    name: 'Trần Thị Thu Trang',
    title: 'ThS. BS. CKII',
    specialty: 'Nhi Khoa & Dinh Dưỡng Trẻ Em',
    specialtyKey: 'pediatric',
    experienceYears: 16,
    rating: 4.98,
    reviewCount: 512,
    consultationCount: 3150,
    hospital: 'Bệnh viện Nhi Đồng 1',
    location: 'TP. Hồ Chí Minh',
    avatarUrl: '/images/medsev/home-one/doctor/2.jpg',
    services: ['home', 'telehealth'],
    fee: '400.000đ / lượt',
    bio: 'Chuyên gia Nhi khoa tận tâm, đồng hành cùng hơn 3.000 trẻ em phát triển toàn diện. Có kinh nghiệm sâu rộng về các bệnh hô hấp sơ sinh, miễn dịch trẻ nhỏ và chế độ ăn dinh dưỡng chuyên biệt.',
    education: [
      'Bác sĩ Chuyên khoa II Nhi - Đại học Y Dược TP.HCM (2018)',
      'Thạc sĩ Nhi khoa Lâm sàng - Đại học Y Dược TP.HCM (2012)',
      'Chứng chỉ Chăm sóc Sơ sinh Nâng cao (APLS) - Hoa Kỳ',
    ],
    schedule: 'Thứ 2 - Chủ Nhật: 07:30 - 20:00 (Sẵn sàng cấp cứu Telehealth )',
  },
  {
    id: 'doc-03',
    name: 'Lê Hoàng Nam',
    title: 'BS. CKII',
    specialty: 'Tim Mạch & Lão Khoa',
    specialtyKey: 'geriatric',
    experienceYears: 19,
    rating: 4.92,
    reviewCount: 290,
    consultationCount: 1820,
    hospital: 'Bệnh viện Bạch Mai',
    location: 'Hà Nội',
    avatarUrl: '/images/medsev/home-one/doctor/3.jpg',
    services: ['home', 'telehealth', 'clinic'],
    fee: '500.000đ / lượt',
    bio: 'Chuyên gia đầu ngành về quản lý bệnh mạn tính ở người cao tuổi: Tăng huyết áp, Đái tháo đường, Suy tim và Bệnh phổi tắc nghẽn mạn tính (COPD). Thành viên Hội Tim mạch Quốc gia Việt Nam.',
    education: [
      'Bác sĩ Chuyên khoa II Tim mạch - Học viện Quân Y (2015)',
      'Chứng chỉ Can thiệp Tim mạch - Viện Tim Quốc gia Việt Nam (2010)',
      'Bác sĩ Đa khoa - Đại học Y Hà Nội (2005)',
    ],
    schedule: 'Thứ 3, 5, 7: 08:30 - 17:30 (Thăm khám định kỳ tại gia đình)',
  },
  {
    id: 'doc-04',
    name: 'Phạm Minh Đức',
    title: 'TS. Bác sĩ',
    specialty: 'Nội Tiết & Bệnh Chuyển Hóa',
    specialtyKey: 'internal',
    experienceYears: 15,
    rating: 4.89,
    reviewCount: 215,
    consultationCount: 1420,
    hospital: 'Bệnh viện Chợ Rẫy',
    location: 'TP. Hồ Chí Minh',
    avatarUrl: '/images/medsev/home-one/doctor/4.jpg',
    services: ['telehealth', 'clinic'],
    fee: '450.000đ / lượt',
    bio: 'Tiến sĩ Nội tiết từng tu nghiệp tại Nhật Bản. Chuyên sâu về kiểm soát đường huyết gia đình, phòng ngừa biến chứng tim - thận ở bệnh nhân tiểu đường và quản lý hội chứng rối loạn chuyển hóa.',
    education: [
      'Tiến sĩ Y khoa (Nội tiết) - Đại học Y khoa Kobe, Nhật Bản (2016)',
      'Bác sĩ Nội trú Bệnh viện - Đại học Y Dược TP.HCM (2011)',
    ],
    schedule: 'Thứ 2 - Thứ 6: 08:00 - 17:00 (Khám tư vấn trực tuyến và tại viện)',
  },
  {
    id: 'doc-05',
    name: 'Võ Thị Phương Thảo',
    title: 'ThS. Bác sĩ',
    specialty: 'Sản Phụ Khoa & Chăm Sóc Thai Kỳ',
    specialtyKey: 'obgyn',
    experienceYears: 12,
    rating: 4.95,
    reviewCount: 420,
    consultationCount: 2200,
    hospital: 'Bệnh viện Từ Dũ',
    location: 'TP. Hồ Chí Minh',
    avatarUrl: '/images/medsev/home-one/doctor/5.jpg',
    services: ['home', 'telehealth'],
    fee: '420.000đ / lượt',
    bio: 'Đồng hành cùng hàng ngàn mẹ bầu trong suốt thai kỳ an toàn và giai đoạn hậu sản tại nhà. Tư vấn chuyên sâu về nuôi con bằng sữa mẹ, phục hồi sàn chậu và sức khỏe tiền mãn kinh.',
    education: [
      'Thạc sĩ Sản Phụ khoa - Đại học Y Dược TP.HCM (2016)',
      'Bác sĩ Đa khoa - Đại học Y Dược Cần Thơ (2012)',
    ],
    schedule: 'Thứ 2 - Thứ 7: 09:00 - 19:30 (Thăm khám mẹ và bé tại nhà)',
  },
  {
    id: 'doc-06',
    name: 'Đặng Quốc Huy',
    title: 'BS. CKI',
    specialty: 'Y Học Gia Đình & Sức Khỏe Toàn Diện',
    specialtyKey: 'general',
    experienceYears: 10,
    rating: 4.88,
    reviewCount: 180,
    consultationCount: 1150,
    hospital: 'Bệnh viện Đa khoa Đà Nẵng',
    location: 'Đà Nẵng',
    avatarUrl: '/images/medsev/home-one/doctor/6.jpg',
    services: ['home', 'telehealth', 'clinic'],
    fee: '380.000đ / lượt',
    bio: 'Bác sĩ trẻ năng động, tận tụy, đam mê y học dự phòng. Thường xuyên tổ chức các buổi tầm soát chỉ số sinh hiệu cho các hộ gia đình nhiều thế hệ tại miền Trung.',
    education: [
      'Bác sĩ Chuyên khoa I Y học Gia đình - Đại học Y Dược Huế (2018)',
      'Bác sĩ Đa khoa - Đại học Kỹ thuật Y Dược Đà Nẵng (2014)',
    ],
    schedule: 'Thứ 2 - Chủ Nhật: 08:00 - 18:30 (Khám gia đình tại nhà & Telehealth)',
  },
  {
    id: 'doc-07',
    name: 'Hoàng Minh Tuấn',
    title: 'BS. CKII',
    specialty: 'Cơ Xương Khớp & Phục Hồi Chức Năng',
    specialtyKey: 'ortho',
    experienceYears: 21,
    rating: 4.94,
    reviewCount: 310,
    consultationCount: 2050,
    hospital: 'Bệnh viện Chợ Rẫy',
    location: 'TP. Hồ Chí Minh',
    avatarUrl: '/images/medsev/home-one/doctor/7.jpg',
    services: ['home', 'clinic'],
    fee: '480.000đ / lượt',
    bio: 'Chuyên gia vật lý trị liệu và thoái hóa khớp tư gia. Hướng dẫn tập phục hồi vận động sau đột quỵ, tai biến và chấn thương thể thao cho các thành viên gia đình.',
    education: [
      'Bác sĩ Chuyên khoa II Cơ Xương Khớp - Đại học Y Dược TP.HCM (2013)',
      'Tu nghiệp Phục hồi Chức năng tại Singapore General Hospital (2017)',
    ],
    schedule: 'Thứ 2, 4, 6: 08:00 - 17:00 (Hẹn khám tại tư gia và bệnh viện)',
  },
  {
    id: 'doc-08',
    name: 'Lê Thị Kim Oanh',
    title: 'BS. CKI',
    specialty: 'Tai Mũi Họng & Hô Hấp Trẻ Em',
    specialtyKey: 'ent',
    experienceYears: 14,
    rating: 4.91,
    reviewCount: 265,
    consultationCount: 1680,
    hospital: 'Bệnh viện Tai Mũi Họng Trung Ương',
    location: 'Hà Nội',
    avatarUrl: '/images/medsev/home-one/doctor/8.jpg',
    services: ['home', 'telehealth'],
    fee: '400.000đ / lượt',
    bio: 'Thăm khám và xử lý nhẹ nhàng các chứng viêm tai giữa, viêm xoang, viêm họng hạt và dị vật đường thở cho trẻ nhỏ và người cao tuổi tại nhà.',
    education: [
      'Bác sĩ Chuyên khoa I Tai Mũi Họng - Đại học Y Hà Nội (2015)',
      'Bác sĩ Đa khoa - Đại học Y Dược Hải Phòng (2010)',
    ],
    schedule: 'Thứ 2 - Thứ 7: 08:30 - 19:00 (Nhận khám ngoài giờ theo yêu cầu)',
  },
  {
    id: 'doc-09',
    name: 'Đỗ Anh Dũng',
    title: 'ThS. Bác sĩ',
    specialty: 'Y Học Cổ Truyền & Dưỡng Sinh Gia Đình',
    specialtyKey: 'traditional',
    experienceYears: 18,
    rating: 4.97,
    reviewCount: 450,
    consultationCount: 2890,
    hospital: 'Bệnh viện Y Học Cổ Truyền Trung Ương',
    location: 'Hà Nội',
    avatarUrl: '/images/medsev/home-one/doctor/9.jpg',
    services: ['home', 'telehealth', 'clinic'],
    fee: '420.000đ / lượt',
    bio: 'Kết hợp tinh hoa Đông y và Y học hiện đại. Chuyên châm cứu, bấm huyệt trị liệu đau thần kinh tọa, mất ngủ kinh niên và thiết lập chế độ dưỡng sinh tự nhiên.',
    education: [
      'Thạc sĩ Y học Cổ truyền - Học viện Y Dược học Cổ truyền Việt Nam (2012)',
      'Bác sĩ Đa khoa Y học Cổ truyền - Đại học Y Hà Nội (2006)',
    ],
    schedule: 'Thứ 2 - Chủ Nhật: 08:00 - 18:00 (Trị liệu bấm huyệt tại nhà)',
  },
];

export interface DoctorDirectoryViewProps {
  /**
   * Mã gói người dùng đã chọn từ `/packages` (`/doctors?packageId=<code>`).
   * Dùng để hiển thị banner ngữ cảnh và truyền tiếp sang hồ sơ bác sĩ.
   */
  packageId?: string | null;
  initialMembers?: number | null;
}

export function buildDoctorHref(
  doctorId: string,
  packageId?: string | null,
  members?: number | null
): string {
  const base = `/doctors/${doctorId}`;
  const params = new URLSearchParams();
  const code = (packageId ?? '').trim();
  if (code) params.set('packageId', code);
  if (typeof members === 'number' && Number.isFinite(members) && members > 0) {
    params.set('members', String(Math.trunc(members)));
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

type DoctorSortOption = 'ratingAvg' | 'experienceYears' | 'doctorName';

const DOCTOR_PAGE_SIZE = 6;

const LOCAL_DOCTOR_AVATARS = [
  '/images/medsev/home-one/doctor/1.jpg',
  '/images/medsev/home-one/doctor/2.jpg',
  '/images/medsev/home-one/doctor/3.jpg',
  '/images/medsev/home-one/doctor/4.jpg',
  '/images/medsev/home-one/doctor/5.jpg',
  '/images/medsev/home-one/doctor/6.jpg',
  '/images/medsev/home-one/doctor/7.jpg',
  '/images/medsev/home-one/doctor/8.jpg',
  '/images/medsev/home-one/doctor/9.jpg',
] as const;

function getFallbackDoctorAvatar(id: string, index: number): string {
  let hash = index;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return LOCAL_DOCTOR_AVATARS[hash % LOCAL_DOCTOR_AVATARS.length];
}

function mergeAcademicTitleAndDegreeOptions(
  academicTitles: CatalogItemDto[],
  degrees: CatalogItemDto[],
): Array<{ value: string; label: string }> {
  const seen = new Set<string>();
  const merged: Array<{ value: string; label: string }> = [];
  for (const item of [...academicTitles, ...degrees]) {
    const code = item.code?.trim();
    const label = item.nameVi?.trim();
    if (!code || !label || seen.has(code)) continue;
    seen.add(code);
    merged.push({ value: code, label });
  }
  return merged;
}

function resolveCityFromAddress(address?: string | null): Doctor['location'] {
  if (!address) return 'TP. Hồ Chí Minh';
  const normalized = address.toLowerCase();
  if (normalized.includes('hà nội') || normalized.includes('ha noi')) return 'Hà Nội';
  if (normalized.includes('đà nẵng') || normalized.includes('da nang')) return 'Đà Nẵng';
  if (normalized.includes('cà mau') || normalized.includes('ca mau')) return 'Cà Mau';
  return 'TP. Hồ Chí Minh';
}

export function DoctorDirectoryView({
  packageId = null,
  initialMembers = null,
}: DoctorDirectoryViewProps = {}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('all');
  const [selectedAcademicTitle, setSelectedAcademicTitle] = useState<string>('all');
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<DoctorSortOption>('ratingAvg');
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);
  const [doctorPage, setDoctorPage] = useState(1);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState<number>(0);
  const [isFallbackMode, setIsFallbackMode] = useState<boolean>(false);
  const [doctorsList, setDoctorsList] = useState<Doctor[]>([]);
  const [totalServerDoctors, setTotalServerDoctors] = useState<number>(0);
  const [totalServerPages, setTotalServerPages] = useState<number>(1);
  const [selectedPackageName, setSelectedPackageName] = useState<string | null>(null);
  const [pricingPolicy, setPricingPolicy] = useState<PublicPricingPolicy | null>(null);
  const [specialtyCatalog, setSpecialtyCatalog] = useState<CatalogItemDto[]>(
    FALLBACK_PUBLIC_CATALOGS.medicalSpecialties,
  );
  const [academicTitleOptions, setAcademicTitleOptions] = useState<
    Array<{ value: string; label: string }>
  >(() =>
    mergeAcademicTitleAndDegreeOptions(
      FALLBACK_PUBLIC_CATALOGS.doctorAcademicTitles,
      FALLBACK_PUBLIC_CATALOGS.doctorDegrees,
    ),
  );
  const [cityOptions, setCityOptions] = useState<string[]>([]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  useEffect(() => {
    let cancelled = false;
    const code = (packageId ?? '').trim();
    if (!code || typeof publicApi.getPackageDetail !== 'function') {
      setSelectedPackageName(null);
      return;
    }
    publicApi
      .getPackageDetail(code)
      .then((pkg) => {
        if (!cancelled && pkg?.packageName) {
          setSelectedPackageName(pkg.packageName);
        }
      })
      .catch(() => {
        if (!cancelled) setSelectedPackageName(null);
      });
    return () => {
      cancelled = true;
    };
  }, [packageId]);

  useEffect(() => {
    let cancelled = false;
    catalogsApi
      .getCatalogs()
      .then((cat) => {
        if (cancelled) return;
        if (Array.isArray(cat?.medicalSpecialties) && cat.medicalSpecialties.length > 0) {
          setSpecialtyCatalog(cat.medicalSpecialties);
        }
        const dynamicTitles = mergeAcademicTitleAndDegreeOptions(
          Array.isArray(cat?.doctorAcademicTitles) ? cat.doctorAcademicTitles : [],
          Array.isArray(cat?.doctorDegrees) ? cat.doctorDegrees : [],
        );
        if (dynamicTitles.length > 0) {
          setAcademicTitleOptions(dynamicTitles);
        }
      })
      .catch(() => undefined);
    matchingApi
      .getMatchingOptions()
      .then((res) => {
        if (!cancelled && Array.isArray(res?.areas)) {
          setCityOptions(res.areas.map((a) => a.city).filter(Boolean));
        }
      })
      .catch(() => undefined);
    pricingPolicyApi
      .getPublic()
      .then((policy) => {
        if (!cancelled && policy) {
          setPricingPolicy(policy);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setIsLoading(true);
      setApiError(null);
    }, 0);

    const selectedCatalogSpec =
      selectedSpecialty !== 'all'
        ? specialtyCatalog.find((s) => s.id === selectedSpecialty || s.code === selectedSpecialty)
        : undefined;

    publicApi
      .getDoctors({
        search: debouncedSearch || undefined,
        city: selectedCity !== 'all' ? selectedCity : undefined,
        specialty: selectedCatalogSpec ? selectedCatalogSpec.nameVi : selectedSpecialty !== 'all' ? selectedSpecialty : undefined,
        specialtyId: selectedCatalogSpec?.id,
        academicTitle: selectedAcademicTitle !== 'all' ? selectedAcademicTitle : undefined,
        onlyAvailable: onlyAvailable ? true : undefined,
        sortBy,
        sortOrder: sortBy === 'doctorName' ? 'asc' : 'desc',
        page: doctorPage,
        limit: DOCTOR_PAGE_SIZE,
      })
      .then((docs) => {
        if (cancelled) return;
        if (docs && docs.items) {
          const mapped: Doctor[] = docs.items.map((d, idx) => ({
            id: d.id,
            name: d.doctorName || d.fullName || 'Bác sĩ',
            title: d.academicTitle || d.title || 'BS',
            specialty: formatDoctorSpecialties(d),
            specialties: d.specialties,
            specialtyIds: Array.isArray(d.specialties)
              ? d.specialties.map((s) => s.id).filter((id): id is string => Boolean(id))
              : undefined,
            specialtyKey: 'general',
            experienceYears: d.experienceYears ?? 0,
            rating: d.ratingAvg ?? d.rating ?? 5.0,
            reviewCount: d.totalReviews ?? d.reviewCount ?? 0,
            consultationCount: 210,
            hospital: d.facility?.facilityName || d.facilityName || 'Cơ sở y tế đối tác FamiDoc',
            location: resolveCityFromAddress(d.facility?.address),
            avatarUrl: d.avatarUrl || d.avatar || getFallbackDoctorAvatar(d.id, idx),
            services: ['home', 'telehealth', 'clinic'],
            fee: '350.000đ',
            bio: d.bio || 'Bác sĩ chuyên khoa y học gia đình và chăm sóc sức khỏe ban đầu.',
            clinicalTier: d.clinicalTier,
            facilityTier: d.facilityTier,
            doctorGroup: d.doctorGroup,
            remainingSlots:
              typeof d.remainingSlots === 'number'
                ? d.remainingSlots
                : typeof d.maxPanelCapacity === 'number' &&
                  typeof d.activePanelCount === 'number'
                  ? Math.max(0, d.maxPanelCapacity - d.activePanelCount)
                  : undefined,
            maxPanelCapacity: d.maxPanelCapacity ?? 5,
            isQuotaFull:
              typeof d.isQuotaFull === 'boolean'
                ? d.isQuotaFull
                : d.isAvailable === false,
            education: ['Đại học Y Dược TP.HCM'],
            schedule: 'Thứ 2 - Thứ 6 (08:00 - 17:00)',
          }));
          setIsFallbackMode(false);
          setApiError(null);
          setDoctorsList(mapped);
          setTotalServerDoctors(docs.pagination?.totalRecords ?? mapped.length);
          setTotalServerPages(Math.max(docs.pagination?.totalPages ?? 1, 1));
        }
      })
      .catch(() => {
        if (cancelled) return;
        setIsFallbackMode(false);
        setDoctorsList([]);
        setApiError('Không thể tải danh sách bác sĩ từ máy chủ. Vui lòng kiểm tra kết nối và thử lại.');
      })
      .finally(() => {
        clearTimeout(timer);
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [debouncedSearch, selectedCity, selectedSpecialty, selectedAcademicTitle, onlyAvailable, sortBy, doctorPage, retryNonce]);

  // Lọc và phân trang: khi có API thì dùng kết quả & pagination từ server; khi fallback mock thì lọc/cắt trang ở client
  const filteredDoctors = useMemo(() => {
    if (!isFallbackMode) return doctorsList;

    const selectedCatalogSpec =
      selectedSpecialty !== 'all'
        ? specialtyCatalog.find((s) => s.id === selectedSpecialty || s.code === selectedSpecialty)
        : undefined;

    return doctorsList.filter((doc) => {
      const displaySpecialty = formatDoctorSpecialties(doc);
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        q === '' ||
        (doc.name ?? '').toLowerCase().includes(q) ||
        (doc.title ?? '').toLowerCase().includes(q) ||
        displaySpecialty.toLowerCase().includes(q) ||
        (doc.hospital ?? '').toLowerCase().includes(q);

      const matchSpecialty =
        selectedSpecialty === 'all' ||
        doc.specialtyKey === selectedSpecialty ||
        (Array.isArray(doc.specialtyIds) && doc.specialtyIds.includes(selectedSpecialty)) ||
        (selectedCatalogSpec
          ? displaySpecialty.toLowerCase().includes(selectedCatalogSpec.nameVi.toLowerCase())
          : displaySpecialty.toLowerCase().includes(selectedSpecialty.toLowerCase()));

      const matchAcademicTitle =
        selectedAcademicTitle === 'all' ||
        (doc.title ?? '').toLowerCase().includes(selectedAcademicTitle.toLowerCase());

      const matchCity = selectedCity === 'all' || doc.location === selectedCity;

      return matchSearch && matchSpecialty && matchAcademicTitle && matchCity;
    });
  }, [isFallbackMode, doctorsList, searchQuery, selectedSpecialty, selectedAcademicTitle, selectedCity, specialtyCatalog]);

  const totalDoctorCount = isFallbackMode ? filteredDoctors.length : totalServerDoctors;
  const totalDoctorPages = isFallbackMode
    ? Math.max(Math.ceil(filteredDoctors.length / DOCTOR_PAGE_SIZE), 1)
    : totalServerPages;
  const safeDoctorPage = Math.min(doctorPage, totalDoctorPages);
  const paginatedDoctors = isFallbackMode
    ? filteredDoctors.slice(
        (safeDoctorPage - 1) * DOCTOR_PAGE_SIZE,
        safeDoctorPage * DOCTOR_PAGE_SIZE
      )
    : filteredDoctors;
  const hasAnyClinicalTierBadge = paginatedDoctors.some(
    (d) => d.clinicalTier === 'JUNIOR' || d.clinicalTier === 'SENIOR'
  );

  if (selectedDetailId) {
    return (
      <DoctorDetailView
        id={selectedDetailId}
        type="doctor"
        initialPackageCode={packageId}
        onBack={() => {
          setSelectedDetailId(null);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans antialiased flex flex-col justify-between">
      {/* 1. UNIFIED MEDSEV HEADER */}
      <LandingHeader />

      <main className="flex-1 pb-16">
        {/* 2. MEDSEV PAGE TITLE AREA (Matching .page-title-area.page-title-one in doctor.html) */}
        <section
          className="relative bg-cover bg-center py-24 sm:py-32 text-center text-white"
          style={{ backgroundImage: "url('/images/medsev/doctor/1.jpg')" }}
        >
          {/* Cobalt Blue Overlay (rgba(0, 70, 192, 0.65)) */}
          <div className="absolute inset-0 bg-[#0046c0]/70 backdrop-brightness-90" />

          <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white drop-shadow-xs text-balance">
              Gặp Gỡ Đội Ngũ Bác Sĩ Của Chúng Tôi
            </h1>

            {/* Medsev Breadcrumbs List */}
            <nav aria-label="Breadcrumb" className="inline-flex items-center justify-center gap-2 text-sm text-blue-100 font-medium">
              <Link href="/" className="hover:text-white transition-colors flex items-center gap-1">
                <span className="material-symbols-outlined text-base">home</span>
                Trang chủ
              </Link>
              <span className="text-blue-200">/</span>
              <span className="text-white font-semibold">Đội ngũ Bác sĩ</span>
            </nav>
          </div>
        </section>

        {/* Banner ngữ cảnh gói đã chọn từ /packages */}
        {packageId && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            <div
              data-testid="selected-package-banner"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs sm:text-sm text-[#0046c0]"
            >
              <div className="flex items-start gap-2">
                <span className="material-symbols-outlined text-[20px] shrink-0">inventory_2</span>
                <span>
                  Bạn đang chọn{' '}
                  <strong>{selectedPackageName ?? `gói ${packageId}`}</strong>. Chọn Bác sĩ Gia
                  đình phụ trách để tiếp tục ký hợp đồng và thanh toán.
                </span>
              </div>
              <Link
                href="/packages"
                className="shrink-0 font-semibold underline underline-offset-2 hover:text-[#003899]"
              >
                Đổi gói khác
              </Link>
            </div>
          </div>
        )}

        {/* 3. MEDSEV DOCTOR SEARCH AREA (Matching .doctor-search-area in doctor.html) */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-14 sm:-mt-16 relative z-20">
          <div className="bg-white rounded-2xl shadow-[0_10px_35px_0_rgba(0,0,0,0.08)] border border-slate-100 p-4 sm:p-8 space-y-5 sm:space-y-6 overflow-hidden">
            {/* Medsev 4-Column Search & Filter Wrap */}
            <form onSubmit={(e) => e.preventDefault()} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6 items-center">
              {/* Field 1: Doctor Name / Keyword */}
              <div className="relative pl-11 sm:pl-12">
                <span className="material-symbols-outlined text-2xl sm:text-3xl text-[#0046c0] absolute left-0 top-1">
                  stethoscope
                </span>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Tìm Bác Sĩ Gia Đình
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setDoctorPage(1);
                    }}
                    placeholder="Nhập tên bác sĩ hoặc bệnh viện, học vị..."
                    className="w-full pb-2 pt-0.5 text-sm sm:text-base font-semibold text-slate-800 placeholder:text-slate-400 border-b border-[#ccd9f2] focus:border-[#0046c0] focus:outline-none transition-colors pr-8 bg-transparent"
                  />
                  <button
                    type="submit"
                    aria-label="Tìm kiếm"
                    className="absolute right-0 bottom-2 text-slate-400 hover:text-[#0046c0] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-xl">search</span>
                  </button>
                </div>
              </div>

              {/* Field 2: Academic Title */}
              <div className="relative pl-11 sm:pl-12">
                <span className="material-symbols-outlined text-2xl sm:text-3xl text-[#0046c0] absolute left-0 top-1">
                  workspace_premium
                </span>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Học Hàm / Học Vị
                </label>
                <Select
                  value={selectedAcademicTitle}
                  onValueChange={(value) => {
                    setSelectedAcademicTitle(value);
                    setDoctorPage(1);
                  }}
                >
                  <SelectTrigger
                    aria-label="Học hàm, học vị"
                    className="!h-auto w-full justify-between !rounded-none !border-0 !border-b !border-[#ccd9f2] !bg-transparent px-0 pb-2 pt-0.5 text-sm sm:text-base font-semibold text-slate-800 !shadow-none !ring-0 hover:!border-[#0046c0]/70 focus-visible:!border-[#0046c0] focus-visible:!ring-0 transition-colors cursor-pointer"
                  >
                    <SelectValue placeholder="Tất cả học hàm, học vị" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    align="start"
                    avoidCollisions={false}
                    className="max-h-72 overflow-y-auto rounded-xl border border-slate-200/90 bg-white shadow-lg"
                  >
                    <SelectItem value="all" className="cursor-pointer rounded-lg text-sm">
                      Tất cả học hàm, học vị
                    </SelectItem>
                    {academicTitleOptions.map((opt) => (
                      <SelectItem
                        key={opt.value}
                        value={opt.value}
                        className="cursor-pointer rounded-lg text-sm"
                      >
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Field 3: Category Specialty */}
              <div className="relative pl-11 sm:pl-12">
                <span className="material-symbols-outlined text-2xl sm:text-3xl text-[#0046c0] absolute left-0 top-1">
                  local_hospital
                </span>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Chuyên Khoa Y Tế
                </label>
                <Select
                  value={selectedSpecialty}
                  onValueChange={(value) => {
                    setSelectedSpecialty(value);
                    setDoctorPage(1);
                  }}
                >
                  <SelectTrigger
                    aria-label="Chuyên khoa y tế"
                    className="!h-auto w-full justify-between !rounded-none !border-0 !border-b !border-[#ccd9f2] !bg-transparent px-0 pb-2 pt-0.5 text-sm sm:text-base font-semibold text-slate-800 !shadow-none !ring-0 hover:!border-[#0046c0]/70 focus-visible:!border-[#0046c0] focus-visible:!ring-0 transition-colors cursor-pointer"
                  >
                    <SelectValue placeholder="Tất cả chuyên khoa" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    align="start"
                    avoidCollisions={false}
                    className="max-h-72 overflow-y-auto rounded-xl border border-slate-200/90 bg-white shadow-lg"
                  >
                    <SelectItem value="all" className="cursor-pointer rounded-lg text-sm">
                      Tất cả chuyên khoa
                    </SelectItem>
                    {specialtyCatalog.map((item) => (
                      <SelectItem
                        key={item.id}
                        value={item.id}
                        className="cursor-pointer rounded-lg text-sm"
                      >
                        {item.nameVi}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Field 4: City / Location */}
              <div className="relative pl-11 sm:pl-12">
                <span className="material-symbols-outlined text-2xl sm:text-3xl text-[#0046c0] absolute left-0 top-1">
                  location_on
                </span>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Khu Vực / Tỉnh Thành
                </label>
                <Select
                  value={selectedCity}
                  onValueChange={(value) => {
                    setSelectedCity(value);
                    setDoctorPage(1);
                  }}
                >
                  <SelectTrigger
                    aria-label="Khu vực, tỉnh thành"
                    className="!h-auto w-full justify-between !rounded-none !border-0 !border-b !border-[#ccd9f2] !bg-transparent px-0 pb-2 pt-0.5 text-sm sm:text-base font-semibold text-slate-800 !shadow-none !ring-0 hover:!border-[#0046c0]/70 focus-visible:!border-[#0046c0] focus-visible:!ring-0 transition-colors cursor-pointer"
                  >
                    <SelectValue placeholder="Tất cả tỉnh thành" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    align="start"
                    avoidCollisions={false}
                    className="max-h-72 overflow-y-auto rounded-xl border border-slate-200/90 bg-white shadow-lg"
                  >
                    <SelectItem value="all" className="cursor-pointer rounded-lg text-sm">
                      Tất cả tỉnh thành
                    </SelectItem>
                    {cityOptions.map((city) => (
                      <SelectItem
                        key={city}
                        value={city}
                        className="cursor-pointer rounded-lg text-sm"
                      >
                        {city}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </form>

            {/* Sort, Availability & Clear filters bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-500 font-medium">Sắp xếp theo:</span>
                {(
                  [
                    { key: 'ratingAvg', label: 'Đánh giá cao nhất' },
                    { key: 'experienceYears', label: 'Kinh nghiệm nhiều nhất' },
                    { key: 'doctorName', label: 'Tên A–Z' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setSortBy(item.key);
                      setDoctorPage(1);
                    }}
                    className={`px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer ${
                      sortBy === item.key
                        ? 'bg-[#0046c0] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-[#0046c0]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}

                <span className="hidden sm:inline-block h-4 w-px bg-slate-200 mx-1" aria-hidden="true" />

                <button
                  type="button"
                  aria-pressed={onlyAvailable}
                  onClick={() => {
                    setOnlyAvailable((prev) => !prev);
                    setDoctorPage(1);
                  }}
                  className={`px-3 py-1 rounded-full font-semibold border transition-colors cursor-pointer ${
                    onlyAvailable
                      ? 'bg-[#0046c0] text-white border-[#0046c0]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#0046c0]/40 hover:bg-blue-50 hover:text-[#0046c0]'
                  }`}
                >
                  Còn nhận hộ gia đình
                </button>
              </div>

              {(searchQuery || selectedSpecialty !== 'all' || selectedAcademicTitle !== 'all' || selectedCity !== 'all' || onlyAvailable) && (
                <div className="flex items-center gap-3">
                  {!isLoading && (
                    <span className="text-slate-500">
                      Tìm thấy {totalDoctorCount} bác sĩ
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setDebouncedSearch('');
                      setSelectedSpecialty('all');
                      setSelectedAcademicTitle('all');
                      setSelectedCity('all');
                      setOnlyAvailable(false);
                      setDoctorPage(1);
                    }}
                    className="text-[#0046c0] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm">restart_alt</span>
                    <span>Xóa bộ lọc</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4. DOCTORS GRID SECTION (Matching .doctors-area.doctors-area-two in doctor.html) */}
        <section className="relative pt-16 pb-20 overflow-hidden">
          {/* Medsev floating decorative shape */}
          <div className="absolute top-1/3 left-0 w-32 md:w-48 opacity-40 pointer-events-none hidden sm:block animate-pulse">
            <img src="/images/medsev/doctor/2.png" alt="Decorative Shape" className="w-full h-auto" />
          </div>

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {/* DOCTORS DIRECTORY (3-Column Grid) */}
            <div>
              {isLoading ? (
                <div
                  data-testid="doctors-skeleton-grid"
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8"
                >
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <DoctorCardSkeleton key={idx} />
                  ))}
                </div>
              ) : apiError ? (
                <div role="alert" className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-4 max-w-lg mx-auto shadow-xs">
                  <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto">
                    <span className="material-symbols-outlined text-3xl">cloud_off</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Không thể tải danh sách bác sĩ
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    {apiError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="px-5 py-2.5 bg-[#0046c0] hover:bg-[#003899] text-white rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs"
                  >
                    Thử lại
                  </button>
                </div>
              ) : filteredDoctors.length === 0 ? (
                <div role="status" className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4 max-w-lg mx-auto shadow-xs">
                  <div className="w-14 h-14 bg-blue-50 text-[#0046c0] rounded-full flex items-center justify-center mx-auto">
                    <span className="material-symbols-outlined text-3xl">person_search</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Không tìm thấy bác sĩ phù hợp
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    Vui lòng thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc để xem lại toàn bộ danh sách bác sĩ.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setDebouncedSearch('');
                      setSelectedSpecialty('all');
                      setSelectedAcademicTitle('all');
                      setSelectedCity('all');
                      setOnlyAvailable(false);
                      setDoctorPage(1);
                    }}
                    className="px-5 py-2.5 bg-[#0046c0] hover:bg-[#003899] text-white rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs"
                  >
                    Xem toàn bộ danh sách bác sĩ
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-stretch">
                    {paginatedDoctors.map((doc, idx) => (
                      <article
                        key={doc.id}
                        className="bg-white rounded-2xl shadow-[0_4px_25px_0_rgba(0,0,0,0.06)] hover:shadow-[0_15px_35px_0_rgba(0,70,192,0.18)] hover:-translate-y-1.5 transition-all duration-300 text-center flex flex-col justify-between h-full overflow-hidden group border border-slate-100"
                      >
                        {/* Doctor Top: Photo + Quota Status Pill */}
                        <div className="relative overflow-hidden aspect-[4/4] bg-slate-100">
                          <img
                            src={doc.avatarUrl}
                            alt={doc.name}
                            onError={(e) => {
                              const fallback = getFallbackDoctorAvatar(doc.id, idx);
                              if (e.currentTarget.getAttribute('src') !== fallback) {
                                e.currentTarget.src = fallback;
                              }
                            }}
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                          />

                          {(doc.isQuotaFull || typeof doc.remainingSlots === 'number') && (
                            <span
                              data-testid={`doctor-slot-status-${doc.id}`}
                              className={`absolute top-3 right-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-xs backdrop-blur-xs ${
                                doc.isQuotaFull
                                  ? 'bg-amber-50/95 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50/95 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  doc.isQuotaFull ? 'bg-amber-500' : 'bg-emerald-500'
                                }`}
                                aria-hidden="true"
                              />
                              <span>
                                {doc.isQuotaFull
                                  ? 'Đã kín lịch'
                                  : `Còn ${doc.remainingSlots}/${doc.maxPanelCapacity ?? 5} chỗ`}
                              </span>
                            </span>
                          )}

                          {/* Hover Slide-up Button Overlay */}
                          <div className="absolute inset-0 bg-[#0046c0]/40 opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-end justify-center pb-5">
                            <Link
                              href={buildDoctorHref(doc.id, packageId, initialMembers)}
                              className="bg-white hover:bg-slate-900 text-[#0046c0] hover:text-white font-semibold text-xs sm:text-sm py-2.5 px-6 rounded-lg shadow-lg transition-all duration-300 transform translate-y-3 group-hover:translate-y-0 cursor-pointer flex items-center gap-1.5"
                            >
                              <span className="material-symbols-outlined text-base" aria-hidden="true">calendar_month</span>
                              <span>{doc.isQuotaFull ? 'Xem gợi ý bác sĩ khác' : 'Xem hồ sơ & Đặt gói'}</span>
                            </Link>
                          </div>
                        </div>

                        {/* Doctor Bottom: Information + Metrics */}
                        <div className="px-5 py-4 sm:px-6 sm:py-5 text-center flex-1 flex flex-col justify-between min-w-0">
                          <div className="space-y-1 min-w-0">
                            {hasAnyClinicalTierBadge && (
                              <div className="min-h-[1.75rem] flex flex-wrap items-center justify-center gap-1.5">
                                {doc.clinicalTier === 'JUNIOR' && (
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                                    Bác sĩ trẻ
                                  </span>
                                )}
                                {doc.clinicalTier === 'SENIOR' && (
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    Chuyên gia cao cấp
                                  </span>
                                )}
                              </div>
                            )}
                            <DoctorTierBadges
                              facilityTier={doc.facilityTier}
                              doctorGroup={doc.doctorGroup}
                              policy={pricingPolicy}
                            />
                            <div className="min-h-[1.25rem] flex items-center justify-center gap-1.5 w-full text-xs font-semibold text-[#0046c0] uppercase tracking-wider">
                              {doc.title && (
                                <>
                                  <span className="material-symbols-outlined text-sm shrink-0" aria-hidden="true">
                                    workspace_premium
                                  </span>
                                  <span className="truncate">{doc.title}</span>
                                </>
                              )}
                            </div>
                            <Link
                              href={buildDoctorHref(doc.id, packageId, initialMembers)}
                              className="font-bold text-[17px] leading-snug text-slate-900 group-hover:text-[#0046c0] transition-colors cursor-pointer line-clamp-2 min-h-[2.875rem] flex items-center justify-center break-words"
                            >
                              {doc.name}
                            </Link>
                            <p className="flex items-center justify-center gap-1.5 w-full text-sm text-slate-600 font-medium">
                              <span className="material-symbols-outlined text-base text-[#0037c1] shrink-0" aria-hidden="true">
                                stethoscope
                              </span>
                              <span className="truncate">{doc.specialty}</span>
                            </p>
                            <p className="flex items-center justify-center gap-1.5 w-full text-xs text-slate-500 font-normal">
                              <span className="material-symbols-outlined text-sm text-slate-400 shrink-0" aria-hidden="true">
                                domain
                              </span>
                              <span className="truncate">{doc.hospital}</span>
                            </p>
                          </div>

                          <div className="pt-2.5 mt-2.5 border-t border-slate-100">
                            <div className="flex items-center justify-center gap-3 text-xs text-slate-600 tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <span className="material-symbols-filled text-sm text-amber-500" aria-hidden="true">
                                  star
                                </span>
                                <span className="font-semibold text-slate-800">
                                  {doc.rating.toFixed(1)}
                                </span>
                                <span className="text-slate-400">({doc.reviewCount})</span>
                              </span>
                              <span className="text-slate-300" aria-hidden="true">•</span>
                              <span className="inline-flex items-center gap-1">
                                <span className="material-symbols-outlined text-sm text-[#0046c0]" aria-hidden="true">
                                  work_history
                                </span>
                                <span>{doc.experienceYears} năm KN</span>
                              </span>
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-10 text-xs text-slate-500">
                    <span>
                      Hiển thị {paginatedDoctors.length} trong tổng {totalDoctorCount} bác sĩ
                    </span>
                    <span className="font-semibold text-slate-700">Trang {safeDoctorPage} / {totalDoctorPages}</span>
                  </div>

                  <div className="mt-6">
                    <Pagination
                      currentPage={safeDoctorPage}
                      totalPages={totalDoctorPages}
                      onPageChange={setDoctorPage}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* 6. UNIFIED MEDSEV FOOTER */}
      <LandingFooter />
    </div>
  );
}
