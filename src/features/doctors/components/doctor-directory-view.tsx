'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { Home } from 'lucide-react';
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
  consultationCount?: number;
  hospital: string;
  location: 'Hà Nội' | 'TP. Hồ Chí Minh' | 'Đà Nẵng' | 'Cà Mau' | string;
  avatarUrl: string;
  services: ('home' | 'telehealth' | 'clinic')[];
  fee?: string;
  bio: string;
  clinicalTier?: DoctorClinicalTier;
  facilityTier?: FacilityTier;
  doctorGroup?: DoctorPriceGroup;
  remainingSlots?: number;
  maxPanelCapacity?: number;
  isQuotaFull?: boolean;
  treatedCases?: string[];
  education?: string[];
  schedule?: string;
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

export interface DoctorDirectoryInitialFilters {
  q?: string;
  specialty?: string;
  degree?: string;
  city?: string;
  available?: boolean;
  sort?: DoctorSortOption;
  page?: number;
}

export interface DoctorDirectoryViewProps {
  /**
   * Mã gói người dùng đã chọn từ `/packages` (`/doctors?packageId=<code>`).
   * Dùng để hiển thị banner ngữ cảnh và truyền tiếp sang hồ sơ bác sĩ.
   */
  packageId?: string | null;
  initialMembers?: number | null;
  initialFilters?: DoctorDirectoryInitialFilters;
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

export function buildMatchingHref(
  packageId?: string | null,
  members?: number | null
): string {
  const base = '/doctors/matching';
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

function getDoctorInitials(name: string): string {
  const cleaned = name
    .replace(/^(PGS\.?|TS\.?|ThS\.?|BS\.?|CKII\.?|CKI\.?|GS\.?)\s*/gi, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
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
  if (!address) return '';
  const normalized = address.toLowerCase();
  if (normalized.includes('hà nội') || normalized.includes('ha noi')) return 'Hà Nội';
  if (normalized.includes('hồ chí minh') || normalized.includes('ho chi minh') || normalized.includes('tp.hcm') || normalized.includes('tphcm')) return 'TP. Hồ Chí Minh';
  if (normalized.includes('đà nẵng') || normalized.includes('da nang')) return 'Đà Nẵng';
  if (normalized.includes('cà mau') || normalized.includes('ca mau')) return 'Cà Mau';
  return '';
}

function readInitialSearchParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(key);
}

export function DoctorDirectoryView({
  packageId = null,
  initialMembers = null,
  initialFilters,
}: DoctorDirectoryViewProps = {}) {
  const initialSearchText = initialFilters?.q ?? readInitialSearchParam('q') ?? '';
  const [searchQuery, setSearchQuery] = useState(initialSearchText);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearchText.trim());
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>(
    initialFilters?.specialty ?? readInitialSearchParam('specialty') ?? 'all',
  );
  const [selectedAcademicTitle, setSelectedAcademicTitle] = useState<string>(
    initialFilters?.degree ?? readInitialSearchParam('degree') ?? 'all',
  );
  const [selectedCity, setSelectedCity] = useState<string>(
    initialFilters?.city ?? readInitialSearchParam('city') ?? 'all',
  );
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(
    initialFilters?.available ??
      (readInitialSearchParam('available') === '1' ||
        readInitialSearchParam('available') === 'true'),
  );
  const [sortBy, setSortBy] = useState<DoctorSortOption>(() => {
    const fromProp = initialFilters?.sort;
    if (fromProp) return fromProp;
    const raw = readInitialSearchParam('sort');
    return raw === 'experienceYears' || raw === 'doctorName' || raw === 'ratingAvg'
      ? raw
      : 'ratingAvg';
  });
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);
  const [doctorPage, setDoctorPage] = useState(() => {
    if (initialFilters?.page && initialFilters.page >= 1) return initialFilters.page;
    const raw = Number(readInitialSearchParam('page'));
    return Number.isFinite(raw) && raw >= 1 ? Math.trunc(raw) : 1;
  });
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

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
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams();
    const pkgCode = (packageId ?? '').trim();
    if (pkgCode) params.set('packageId', pkgCode);
    if (typeof initialMembers === 'number' && Number.isFinite(initialMembers) && initialMembers > 0) {
      params.set('members', String(Math.trunc(initialMembers)));
    }
    if (debouncedSearch) params.set('q', debouncedSearch);
    if (selectedSpecialty !== 'all') params.set('specialty', selectedSpecialty);
    if (selectedAcademicTitle !== 'all') params.set('degree', selectedAcademicTitle);
    if (selectedCity !== 'all') params.set('city', selectedCity);
    if (onlyAvailable) params.set('available', '1');
    if (sortBy !== 'ratingAvg') params.set('sort', sortBy);
    if (doctorPage > 1) params.set('page', String(doctorPage));

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [
    packageId,
    initialMembers,
    debouncedSearch,
    selectedSpecialty,
    selectedAcademicTitle,
    selectedCity,
    onlyAvailable,
    sortBy,
    doctorPage,
  ]);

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
            hospital: d.facility?.facilityName || d.facilityName || 'Cơ sở y tế đối tác FamiDoc',
            location: resolveCityFromAddress(d.facility?.address),
            avatarUrl: d.avatarUrl || d.avatar || '',
            services: ['home', 'telehealth', 'clinic'],
            bio: d.bio || '',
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
    <div className="min-h-screen bg-background text-foreground font-sans antialiased flex flex-col justify-between pb-20 md:pb-0">
      <LandingHeader />

      <main className="flex-1 pb-16">
        <section className="relative bg-gradient-to-b from-primary-soft/80 via-surface-subtle to-background border-b border-border pt-12 pb-24 sm:pt-16 sm:pb-28 text-center text-foreground">
          <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground text-balance">
              Đội Ngũ Bác Sĩ Gia Đình FamiDoc
            </h1>

            <nav aria-label="Breadcrumb" className="inline-flex items-center justify-center gap-1.5 text-sm text-muted-foreground font-medium">
              <Link href="/" className="hover:text-primary transition-colors inline-flex items-center gap-1.5 min-h-11 px-2">
                <Home className="size-4" aria-hidden="true" />
                <span>Trang chủ</span>
              </Link>
              <span className="text-border-strong" aria-hidden="true">/</span>
              <span aria-current="page" className="text-primary font-semibold">Đội ngũ Bác sĩ</span>
            </nav>
          </div>
        </section>

        {/* Banner ngữ cảnh gói đã chọn từ /packages */}
        {packageId && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            <div
              data-testid="selected-package-banner"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary-soft px-4 py-3 text-xs sm:text-sm text-primary"
            >
              <div className="flex items-start gap-2">
                <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">inventory_2</span>
                <span>
                  Bạn đang chọn{' '}
                  <strong>{selectedPackageName ?? `gói ${packageId}`}</strong>. Chọn Bác sĩ Gia
                  đình phụ trách để tiếp tục ký hợp đồng và thanh toán.
                </span>
              </div>
              <Link
                href="/packages"
                className="shrink-0 font-semibold underline underline-offset-2 hover:text-primary-hover"
              >
                Đổi gói khác
              </Link>
            </div>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-14 sm:-mt-16 relative z-20">
          <div className="bg-card rounded-2xl shadow-[0_10px_35px_0_rgba(0,0,0,0.08)] border border-border p-4 sm:p-8 space-y-5 sm:space-y-6 overflow-hidden">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setDebouncedSearch(searchQuery.trim());
                setDoctorPage(1);
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6 items-center"
            >
              {/* Field 1: Doctor Name / Keyword */}
              <div className="relative pl-11 sm:pl-12">
                <span className="material-symbols-outlined text-2xl sm:text-3xl text-primary absolute left-0 top-1" aria-hidden="true">
                  stethoscope
                </span>
                <label htmlFor="doctor-search-input" className="block text-xs font-semibold text-muted-foreground mb-1">
                  Tìm Bác Sĩ Gia Đình
                </label>
                <div className="relative flex items-center">
                  <input
                    id="doctor-search-input"
                    aria-label="Tìm bác sĩ gia đình theo tên, cơ sở y tế hoặc học vị"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setDoctorPage(1);
                    }}
                    placeholder="Nhập tên bác sĩ hoặc cơ sở y tế..."
                    className="w-full pb-2 pt-0.5 text-sm sm:text-base font-semibold text-foreground placeholder:text-muted-foreground border-b border-border-strong focus:border-primary focus:outline-none transition-colors pr-14 bg-transparent"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa tìm kiếm"
                      onClick={() => {
                        setSearchQuery('');
                        setDebouncedSearch('');
                        setDoctorPage(1);
                      }}
                      className="absolute right-7 bottom-2 text-muted-foreground hover:text-foreground cursor-pointer p-0.5"
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">close</span>
                    </button>
                  )}
                  <button
                    type="submit"
                    aria-label="Tìm kiếm"
                    className="absolute right-0 bottom-2 text-muted-foreground hover:text-primary cursor-pointer p-0.5"
                  >
                    <span className="material-symbols-outlined text-xl" aria-hidden="true">search</span>
                  </button>
                </div>
              </div>

              {/* Field 2: Academic Title */}
              <div className="relative pl-11 sm:pl-12">
                <span className="material-symbols-outlined text-2xl sm:text-3xl text-primary absolute left-0 top-1" aria-hidden="true">
                  workspace_premium
                </span>
                <label htmlFor="doctor-academic-title" className="block text-xs font-semibold text-muted-foreground mb-1">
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
                    id="doctor-academic-title"
                    aria-label="Học hàm, học vị"
                    className="!h-auto w-full justify-between !rounded-none !border-0 !border-b !border-border-strong !bg-transparent px-0 pb-2 pt-0.5 text-sm sm:text-base font-semibold text-foreground !shadow-none !ring-0 hover:!border-primary/70 focus-visible:!border-primary focus-visible:!ring-0 transition-colors cursor-pointer"
                  >
                    <SelectValue placeholder="Tất cả học hàm, học vị" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    align="start"
                    avoidCollisions={false}
                    className="max-h-72 overflow-y-auto rounded-xl border border-border bg-card shadow-lg"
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
                <span className="material-symbols-outlined text-2xl sm:text-3xl text-primary absolute left-0 top-1" aria-hidden="true">
                  local_hospital
                </span>
                <label htmlFor="doctor-specialty-select" className="block text-xs font-semibold text-muted-foreground mb-1">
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
                    id="doctor-specialty-select"
                    aria-label="Chuyên khoa y tế"
                    className="!h-auto w-full justify-between !rounded-none !border-0 !border-b !border-border-strong !bg-transparent px-0 pb-2 pt-0.5 text-sm sm:text-base font-semibold text-foreground !shadow-none !ring-0 hover:!border-primary/70 focus-visible:!border-primary focus-visible:!ring-0 transition-colors cursor-pointer"
                  >
                    <SelectValue placeholder="Tất cả chuyên khoa" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    align="start"
                    avoidCollisions={false}
                    className="max-h-72 overflow-y-auto rounded-xl border border-border bg-card shadow-lg"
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
                <span className="material-symbols-outlined text-2xl sm:text-3xl text-primary absolute left-0 top-1" aria-hidden="true">
                  location_on
                </span>
                <label htmlFor="doctor-city-select" className="block text-xs font-semibold text-muted-foreground mb-1">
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
                    id="doctor-city-select"
                    aria-label="Khu vực, tỉnh thành"
                    className="!h-auto w-full justify-between !rounded-none !border-0 !border-b !border-border-strong !bg-transparent px-0 pb-2 pt-0.5 text-sm sm:text-base font-semibold text-foreground !shadow-none !ring-0 hover:!border-primary/70 focus-visible:!border-primary focus-visible:!ring-0 transition-colors cursor-pointer"
                  >
                    <SelectValue placeholder="Tất cả tỉnh thành" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    align="start"
                    avoidCollisions={false}
                    className="max-h-72 overflow-y-auto rounded-xl border border-border bg-card shadow-lg"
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
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground font-medium">Sắp xếp theo:</span>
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
                    aria-pressed={sortBy === item.key}
                    onClick={() => {
                      setSortBy(item.key);
                      setDoctorPage(1);
                    }}
                    className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                      sortBy === item.key
                        ? 'bg-primary text-on-primary'
                        : 'bg-muted text-foreground-secondary hover:bg-primary-soft hover:text-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}

                <span className="hidden sm:inline-block h-4 w-px bg-border mx-1" aria-hidden="true" />

                <button
                  type="button"
                  aria-pressed={onlyAvailable}
                  onClick={() => {
                    setOnlyAvailable((prev) => !prev);
                    setDoctorPage(1);
                  }}
                  className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-full font-semibold border transition-colors cursor-pointer ${
                    onlyAvailable
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-card text-foreground-secondary border-border hover:border-primary/40 hover:bg-primary-soft hover:text-primary'
                  }`}
                >
                  Còn nhận hộ gia đình
                </button>
              </div>

              <div className="flex items-center gap-3" aria-live="polite">
                {!isLoading && !apiError && (
                  <span className="text-muted-foreground font-medium">
                    Tìm thấy {totalDoctorCount} bác sĩ
                  </span>
                )}
                {(searchQuery || selectedSpecialty !== 'all' || selectedAcademicTitle !== 'all' || selectedCity !== 'all' || onlyAvailable) && (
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
                    className="min-h-[44px] sm:min-h-0 text-primary hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">restart_alt</span>
                    <span>Xóa bộ lọc</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <section className="relative pt-14 pb-20 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="sr-only">Danh sách bác sĩ gia đình</h2>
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
                <div role="alert" className="bg-card rounded-2xl border border-rose-200 p-10 text-center space-y-4 max-w-lg mx-auto shadow-xs">
                  <div className="w-14 h-14 bg-destructive-subtle text-destructive rounded-full flex items-center justify-center mx-auto">
                    <span className="material-symbols-outlined text-3xl" aria-hidden="true">cloud_off</span>
                  </div>
                  <h2 className="text-lg font-bold text-foreground">
                    Không thể tải danh sách bác sĩ
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    {apiError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="min-h-[44px] px-5 py-2.5 bg-primary hover:bg-primary-hover text-on-primary rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs"
                  >
                    Thử lại
                  </button>
                </div>
              ) : filteredDoctors.length === 0 ? (
                <div role="status" className="bg-card rounded-2xl border border-border p-12 text-center space-y-4 max-w-lg mx-auto shadow-xs">
                  <div className="w-14 h-14 bg-primary-soft text-primary rounded-full flex items-center justify-center mx-auto">
                    <span className="material-symbols-outlined text-3xl" aria-hidden="true">person_search</span>
                  </div>
                  <h2 className="text-lg font-bold text-foreground">
                    Không tìm thấy bác sĩ phù hợp
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    Vui lòng thử tìm kiếm với từ khóa khác, xóa bộ lọc hoặc để FamiDoc gợi ý bác sĩ gia đình phù hợp cho hộ gia đình của bạn.
                  </p>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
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
                      className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-primary hover:bg-primary-hover text-on-primary rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs"
                    >
                      Xem toàn bộ danh sách bác sĩ
                    </button>
                    <Link
                      href={buildMatchingHref(packageId, initialMembers)}
                      className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg border border-primary/30 bg-primary-soft text-primary hover:bg-primary hover:text-on-primary text-xs font-semibold transition-colors"
                    >
                      <span className="material-symbols-outlined text-base" aria-hidden="true">auto_awesome</span>
                      <span>Ghép đôi bác sĩ tự động</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-stretch">
                    {paginatedDoctors.map((doc) => {
                      const showImage = Boolean(doc.avatarUrl) && !failedAvatars[doc.id];
                      return (
                        <article
                          key={doc.id}
                          className="bg-card rounded-2xl shadow-[0_4px_25px_0_rgba(0,0,0,0.06)] hover:shadow-[0_15px_35px_0_rgba(0,55,193,0.16)] hover:-translate-y-1 transition-all duration-300 text-center flex flex-col justify-between h-full overflow-hidden group border border-border"
                        >
                          {/* Doctor Top: Photo or Initial-Letter Avatar + Quota Status Pill */}
                          <div className="relative overflow-hidden aspect-[4/4] bg-primary-soft flex items-center justify-center">
                            {showImage ? (
                              <img
                                src={doc.avatarUrl}
                                alt={doc.name}
                                onError={() => {
                                  setFailedAvatars((prev) => ({ ...prev, [doc.id]: true }));
                                }}
                                className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                              />
                            ) : (
                              <div
                                aria-label={doc.name}
                                className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-primary-soft via-surface-subtle to-primary-soft select-none"
                              >
                                <span className="w-24 h-24 rounded-full bg-primary text-on-primary flex items-center justify-center text-3xl font-bold tracking-tight shadow-sm">
                                  {getDoctorInitials(doc.name)}
                                </span>
                              </div>
                            )}

                            {(doc.isQuotaFull || typeof doc.remainingSlots === 'number') && (
                              <span
                                data-testid={`doctor-slot-status-${doc.id}`}
                                className={`absolute top-3 right-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-xs backdrop-blur-xs ${
                                  doc.isQuotaFull
                                    ? 'bg-warning-subtle/95 text-warning-text border-amber-200'
                                    : 'bg-success-subtle/95 text-success border-emerald-200'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    doc.isQuotaFull ? 'bg-warning' : 'bg-success'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span>
                                  {doc.isQuotaFull
                                    ? 'Đã kín lịch'
                                    : `Còn ${doc.remainingSlots}/${doc.maxPanelCapacity ?? 5} suất gia đình`}
                                </span>
                              </span>
                            )}
                          </div>

                          {/* Doctor Bottom: Information + Metrics + Persistent CTA */}
                          <div className="px-5 py-4 sm:px-6 sm:py-5 text-center flex-1 flex flex-col justify-between min-w-0">
                            <div className="space-y-1.5 min-w-0">
                              {hasAnyClinicalTierBadge && (
                                <div className="min-h-[1.75rem] flex flex-wrap items-center justify-center gap-1.5">
                                  {doc.clinicalTier === 'JUNIOR' && (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                                      Bác sĩ gia đình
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
                                maxBadges={2}
                              />
                              <div className="min-h-[1.25rem] flex items-center justify-center gap-1.5 w-full text-xs font-semibold text-primary uppercase tracking-wider">
                                {doc.title && (
                                  <>
                                    <span className="material-symbols-outlined text-sm shrink-0" aria-hidden="true">
                                      workspace_premium
                                    </span>
                                    <span className="truncate">{doc.title}</span>
                                  </>
                                )}
                              </div>
                              <h3 className="m-0">
                                <Link
                                  href={buildDoctorHref(doc.id, packageId, initialMembers)}
                                  className="font-bold text-[17px] leading-snug text-foreground group-hover:text-primary transition-colors cursor-pointer line-clamp-2 min-h-[2.875rem] flex items-center justify-center break-words"
                                >
                                  {doc.name}
                                </Link>
                              </h3>
                              <p className="flex items-center justify-center gap-1.5 w-full text-sm text-foreground-secondary font-medium">
                                <span className="material-symbols-outlined text-base text-primary shrink-0" aria-hidden="true">
                                  stethoscope
                                </span>
                                <span className="truncate">{doc.specialty}</span>
                              </p>
                              <p className="flex items-center justify-center gap-1.5 w-full text-xs text-muted-foreground font-normal">
                                <span className="material-symbols-outlined text-sm text-muted-foreground shrink-0" aria-hidden="true">
                                  domain
                                </span>
                                <span className="truncate">{doc.hospital}</span>
                              </p>
                            </div>

                            <div className="pt-3 mt-3 border-t border-border space-y-3">
                              <div className="flex items-center justify-center gap-3 text-xs text-foreground-secondary tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <span className="material-symbols-filled text-sm text-amber-500" aria-hidden="true">
                                    star
                                  </span>
                                  <span className="font-semibold text-foreground">
                                    {doc.rating.toFixed(1)}
                                  </span>
                                  <span className="text-muted-foreground">({doc.reviewCount})</span>
                                </span>
                                <span className="text-border-strong" aria-hidden="true">•</span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="material-symbols-outlined text-sm text-primary" aria-hidden="true">
                                    work_history
                                  </span>
                                  <span>{doc.experienceYears} năm KN</span>
                                </span>
                              </div>

                              <div className="space-y-1.5">
                                <Link
                                  href={buildDoctorHref(doc.id, packageId, initialMembers)}
                                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover text-on-primary font-semibold text-xs sm:text-sm px-4 py-2.5 transition-colors shadow-xs"
                                >
                                  <span className="material-symbols-outlined text-base" aria-hidden="true">calendar_month</span>
                                  <span>{doc.isQuotaFull ? 'Xem gợi ý bác sĩ khác' : 'Xem hồ sơ & Đặt gói'}</span>
                                </Link>
                                {doc.isQuotaFull && (
                                  <Link
                                    href={buildMatchingHref(packageId, initialMembers)}
                                    className="w-full min-h-[36px] inline-flex items-center justify-center gap-1 text-xs font-semibold text-primary hover:underline"
                                  >
                                    <span className="material-symbols-outlined text-sm" aria-hidden="true">auto_awesome</span>
                                    <span>Hoặc ghép đôi tự động ngay</span>
                                  </Link>
                                )}
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-10 text-xs text-muted-foreground">
                    <span>
                      Hiển thị {paginatedDoctors.length} trong tổng {totalDoctorCount} bác sĩ
                    </span>
                    <span className="font-semibold text-foreground-secondary">Trang {safeDoctorPage} / {totalDoctorPages}</span>
                  </div>

                  {totalDoctorPages > 1 && (
                    <div className="mt-6">
                      <Pagination
                        currentPage={safeDoctorPage}
                        totalPages={totalDoctorPages}
                        onPageChange={setDoctorPage}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}
