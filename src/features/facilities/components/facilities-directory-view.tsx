'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  BriefcaseMedical,
  Building2,
  Home,
  MapPin,
  Navigation,
  Phone,
  Search,
  Stethoscope,
  X,
} from 'lucide-react';
import { LandingHeader, LandingFooter } from '@/features/landing';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { publicApi } from '@/lib/api';
import { matchingApi } from '@/lib/api/matching.api';
import {
  FACILITY_TIER_OPTIONS,
  pricingPolicyApi,
  type FacilityTier,
} from '@/lib/api/pricing-policy.api';
import {
  mapPublicFacilityToCardItem,
  type MappedFacilityCardItem,
} from '../utils/facility-mapping';

const FACILITY_PAGE_SIZE = 6;
const MAX_SEARCH_LENGTH = 100;
const FACILITY_SEARCH_REGEX = /^[\p{L}\p{N}\s.,\-/()&']+$/u;

function validateFacilitySearch(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_SEARCH_LENGTH) {
    return `Từ khóa tìm kiếm tối đa ${MAX_SEARCH_LENGTH} ký tự.`;
  }
  if (!FACILITY_SEARCH_REGEX.test(trimmed)) {
    return 'Từ khóa chỉ được chứa chữ cái, số và các ký tự hợp lệ (., - / ( ) & \').';
  }
  return null;
}

export function FacilitiesDirectoryView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const initialSearch = searchParams.get('search') ?? '';
  const initialCity = searchParams.get('city') ?? 'all';
  const initialTier = searchParams.get('tier') ?? 'all';
  const initialHasDoctors = searchParams.get('hasDoctors') === '1';
  const parsedPage = Number(searchParams.get('page') ?? '1');
  const initialPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(
    validateFacilitySearch(initialSearch) ? '' : initialSearch.trim().replace(/\s+/g, ' ')
  );
  const [selectedCity, setSelectedCity] = useState<string>(initialCity);
  const [selectedTier, setSelectedTier] = useState<string>(initialTier);
  const [onlyWithDoctors, setOnlyWithDoctors] = useState<boolean>(initialHasDoctors);
  const [currentPage, setCurrentPage] = useState<number>(initialPage);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [facilitiesList, setFacilitiesList] = useState<MappedFacilityCardItem[]>([]);
  const [totalRecords, setTotalRecords] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [tierOptions, setTierOptions] = useState<Array<{ value: string; label: string }>>(
    FACILITY_TIER_OPTIONS,
  );

  const listSectionRef = useRef<HTMLElement | null>(null);

  const searchError = validateFacilitySearch(searchQuery);

  useEffect(() => {
    let cancelled = false;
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
      .then((res) => {
        if (!cancelled && Array.isArray(res?.facilityTiers) && res.facilityTiers.length > 0) {
          setTierOptions(res.facilityTiers.map((t) => ({ value: t.tier, label: t.label })));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (validateFacilitySearch(searchQuery)) {
        setDebouncedSearch('');
        return;
      }
      setDebouncedSearch(searchQuery.trim().replace(/\s+/g, ' '));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Đồng bộ bộ lọc và trang hiện tại lên URL để giữ trạng thái khi quay lại hoặc chia sẻ
  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (selectedCity !== 'all') params.set('city', selectedCity);
    if (selectedTier !== 'all') params.set('tier', selectedTier);
    if (onlyWithDoctors) params.set('hasDoctors', '1');
    if (currentPage > 1) params.set('page', String(currentPage));

    const nextQuery = params.toString();
    const currentQuery = searchParams.toString();
    if (nextQuery !== currentQuery) {
      router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
    }
  }, [
    debouncedSearch,
    selectedCity,
    selectedTier,
    onlyWithDoctors,
    currentPage,
    pathname,
    router,
    searchParams,
  ]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handleCityChange = (value: string) => {
    setSelectedCity(value);
    setCurrentPage(1);
  };

  const handleTierChange = (value: string) => {
    setSelectedTier(value);
    setCurrentPage(1);
  };

  const handleOnlyWithDoctorsChange = (checked: boolean) => {
    setOnlyWithDoctors(checked);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setSelectedCity('all');
    setSelectedTier('all');
    setOnlyWithDoctors(false);
    setCurrentPage(1);
  };

  const reload = useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setErrorMessage(null);

    publicApi
      .getFacilitiesPage({
        search: debouncedSearch || undefined,
        city: selectedCity !== 'all' ? selectedCity : undefined,
        facilityTier:
          selectedTier !== 'all' ? (selectedTier as FacilityTier) : undefined,
        onlyWithDoctors: onlyWithDoctors ? true : undefined,
        page: currentPage,
        limit: FACILITY_PAGE_SIZE,
      })
      .then((res) => {
        if (!isMounted) return;
        const items = Array.isArray(res?.items) ? res.items : [];
        const mapped = items.map((fac, idx) =>
          mapPublicFacilityToCardItem(fac, (currentPage - 1) * FACILITY_PAGE_SIZE + idx)
        );
        const total = res?.pagination?.totalRecords ?? mapped.length;
        const pages =
          res?.pagination?.totalPages ??
          Math.max(Math.ceil(total / FACILITY_PAGE_SIZE), 1);

        setFacilitiesList(mapped);
        setTotalRecords(total);
        setTotalPages(Math.max(pages, 1));
      })
      .catch(() => {
        if (!isMounted) return;
        setFacilitiesList([]);
        setTotalRecords(0);
        setTotalPages(1);
        setErrorMessage(
          'Không thể tải danh sách cơ sở y tế lúc này. Vui lòng kiểm tra kết nối và thử lại.'
        );
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [debouncedSearch, selectedCity, selectedTier, onlyWithDoctors, currentPage, reloadTick]);

  const effectiveCityOptions = useMemo(() => {
    if (cityOptions.length > 0) return cityOptions;
    const derived = facilitiesList
      .map((fac) => fac.city)
      .filter((city) => city && city !== 'Toàn quốc');
    return Array.from(new Set(derived));
  }, [cityOptions, facilitiesList]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    listSectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCity !== 'all' ||
    selectedTier !== 'all' ||
    onlyWithDoctors;

  return (
    <div className="min-h-screen bg-canvas text-foreground font-sans antialiased flex flex-col justify-between pb-20 md:pb-0">
      {/* 1. Header */}
      <LandingHeader />

      <main className="flex-1 pb-16">
        {/* 2. Hero Title Area */}
        <section className="relative bg-gradient-to-b from-primary-soft/80 via-surface-subtle to-background border-b border-border pt-12 pb-20 sm:pt-16 sm:pb-24 text-center text-foreground">
          <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground text-balance">
              Mạng Lưới Cơ Sở Y Tế Bảo Trợ
            </h1>

            <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed text-pretty">
              Bệnh viện và phòng khám đối tác liên kết FamiDoc, hỗ trợ đón tiếp ưu tiên và liên thông hồ sơ sức khỏe gia đình.
            </p>

            <nav aria-label="Breadcrumb" className="inline-flex items-center justify-center gap-1.5 text-sm text-muted-foreground font-medium">
              <Link
                href="/"
                className="hover:text-primary transition-colors inline-flex items-center gap-1.5 min-h-11 px-2 rounded-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <Home className="size-4" aria-hidden="true" />
                <span>Trang chủ</span>
              </Link>
              <span className="text-border-strong" aria-hidden="true">/</span>
              <span aria-current="page" className="text-primary font-semibold">Cơ sở y tế</span>
            </nav>
          </div>
        </section>

        {/* 3. Search & Filter Bar */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 relative z-20">
          <div className="bg-background rounded-2xl shadow-sm border border-border p-4 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
              {/* Search keyword input */}
              <div className="md:col-span-6">
                <div className="relative">
                  <Search
                    className="size-5 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    aria-label="Tìm kiếm cơ sở y tế"
                    aria-invalid={Boolean(searchError)}
                    aria-describedby={searchError ? 'facility-search-error' : undefined}
                    maxLength={MAX_SEARCH_LENGTH}
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder="Tìm theo tên cơ sở y tế..."
                    className={`w-full min-h-11 sm:min-h-10 pl-11 pr-11 py-2.5 rounded-xl border text-sm font-medium text-foreground placeholder:text-muted-foreground bg-background transition-colors focus-visible:outline-none focus-visible:ring-[3px] ${
                      searchError
                        ? 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/25'
                        : 'border-border focus-visible:border-ring focus-visible:ring-ring/50'
                    }`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa tìm kiếm"
                      onClick={() => handleSearchChange('')}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-11 min-h-11 sm:min-w-9 sm:min-h-9 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {searchError && (
                  <p id="facility-search-error" role="alert" className="text-xs text-destructive font-medium mt-1.5 pl-1">
                    {searchError}
                  </p>
                )}
              </div>

              {/* City Filter */}
              <div className="md:col-span-3">
                <Select value={selectedCity} onValueChange={handleCityChange}>
                  <SelectTrigger
                    aria-label="Lọc theo tỉnh thành"
                    className="w-full min-h-11 sm:min-h-10 rounded-xl border-border bg-background text-sm font-medium text-foreground"
                  >
                    <SelectValue placeholder="Tất cả tỉnh thành" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả tỉnh thành</SelectItem>
                    {effectiveCityOptions.map((city) => (
                      <SelectItem key={city} value={city}>
                        {city}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Facility Tier Filter */}
              <div className="md:col-span-3">
                <Select value={selectedTier} onValueChange={handleTierChange}>
                  <SelectTrigger
                    aria-label="Lọc theo hạng cơ sở y tế"
                    className="w-full min-h-11 sm:min-h-10 rounded-xl border-border bg-background text-sm font-medium text-foreground"
                  >
                    <SelectValue placeholder="Tất cả hạng cơ sở y tế" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả hạng cơ sở y tế</SelectItem>
                    {tierOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Quick Filter summary bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border text-xs sm:text-sm text-muted-foreground">
              <div className="flex flex-wrap items-center gap-2" aria-live="polite">
                {isLoading ? (
                  <span>Đang tải danh sách cơ sở y tế...</span>
                ) : (
                  <span>
                    Tìm thấy:{' '}
                    <strong className="text-foreground font-semibold tabular-nums">
                      {totalRecords}
                    </strong>{' '}
                    cơ sở y tế
                  </span>
                )}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="min-h-11 sm:min-h-8 px-2 inline-flex items-center text-primary hover:text-primary-hover hover:underline font-semibold cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>

              <label className="min-h-11 sm:min-h-9 inline-flex items-center gap-2.5 cursor-pointer select-none text-foreground-secondary font-medium">
                <input
                  type="checkbox"
                  aria-label="Chỉ hiện cơ sở có bác sĩ gia đình"
                  checked={onlyWithDoctors}
                  onChange={(e) => handleOnlyWithDoctorsChange(e.target.checked)}
                  className="size-4 rounded border-border-strong text-primary accent-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                />
                <span>Chỉ hiện cơ sở có bác sĩ gia đình</span>
              </label>
            </div>
          </div>
        </section>

        {/* 4. Facilities Grid */}
        <section ref={listSectionRef} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
          <h2 className="sr-only">Danh sách cơ sở y tế bảo trợ</h2>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="bg-background rounded-2xl border border-border p-6 space-y-4 animate-pulse">
                  <div className="h-52 bg-muted rounded-xl" />
                  <div className="h-6 bg-muted rounded w-3/4" />
                  <div className="h-4 bg-muted rounded w-1/2" />
                  <div className="h-10 bg-muted rounded" />
                </div>
              ))}
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="bg-destructive-subtle rounded-2xl border border-destructive/20 p-8 sm:p-10 text-center space-y-4 max-w-lg mx-auto"
            >
              <div className="size-14 bg-background text-destructive rounded-full flex items-center justify-center mx-auto border border-destructive/20">
                <AlertCircle className="size-7" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-foreground">
                Đã xảy ra sự cố kết nối
              </h3>
              <p className="text-sm text-foreground-secondary">{errorMessage}</p>
              <Button type="button" onClick={reload} size="lg">
                Thử lại
              </Button>
            </div>
          ) : facilitiesList.length === 0 ? (
            <div role="status" className="bg-background rounded-2xl border border-border p-8 sm:p-12 text-center space-y-4 max-w-lg mx-auto shadow-xs">
              <div className="size-14 bg-primary-soft text-primary rounded-full flex items-center justify-center mx-auto">
                <Building2 className="size-7" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-foreground">
                Không tìm thấy cơ sở y tế phù hợp
              </h3>
              <p className="text-sm text-muted-foreground">
                Vui lòng thử lại với từ khóa, hạng cơ sở y tế hoặc khu vực tỉnh thành khác.
              </p>
              <Button type="button" onClick={handleResetFilters} size="lg">
                Xem toàn bộ danh sách cơ sở y tế
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
                {facilitiesList.map((fac) => {
                  const showImage = Boolean(fac.imageUrl) && !failedImages[fac.id];
                  return (
                    <article
                      key={fac.id}
                      className="bg-background rounded-2xl border border-border shadow-xs hover:shadow-md hover:-translate-y-1 transition-all duration-300 motion-reduce:transition-none motion-reduce:hover:translate-y-0 overflow-hidden flex flex-col justify-between group"
                    >
                      <div>
                        {/* Image banner */}
                        <Link
                          href={`/facilities/${fac.id}`}
                          className="relative h-52 w-full overflow-hidden bg-surface-subtle block focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                          {showImage ? (
                            <img
                              src={fac.imageUrl}
                              alt={fac.name}
                              onError={() =>
                                setFailedImages((prev) => ({ ...prev, [fac.id]: true }))
                              }
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-primary-soft via-surface-subtle to-muted flex flex-col items-center justify-center gap-2 text-primary/50">
                              <Building2 className="size-12" aria-hidden="true" />
                            </div>
                          )}
                          <div className="absolute top-3 left-3 bg-background/95 text-foreground text-xs font-bold px-3 py-1 rounded-lg border border-border shadow-xs max-w-[75%] truncate">
                            {fac.tierLabel}
                          </div>
                          <div
                            className={`absolute bottom-3 right-3 text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1.5 backdrop-blur-xs tabular-nums ${
                              fac.totalActiveDoctors > 0
                                ? 'bg-primary text-on-primary'
                                : 'bg-foreground/85 text-background'
                            }`}
                          >
                            <Stethoscope className="size-3.5" aria-hidden="true" />
                            <span>
                              {fac.totalActiveDoctors > 0
                                ? `${fac.totalActiveDoctors} bác sĩ`
                                : 'Chưa có bác sĩ'}
                            </span>
                          </div>
                        </Link>

                        {/* Content */}
                        <div className="p-6 space-y-4">
                          <div>
                            <h3 className="text-lg font-bold leading-snug">
                              <Link
                                href={`/facilities/${fac.id}`}
                                className="text-foreground group-hover:text-primary transition-colors block rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                              >
                                {fac.name}
                              </Link>
                            </h3>
                            {(fac.licenseNumber || fac.technicalLevelLabel) && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-muted-foreground font-medium">
                                {fac.licenseNumber && (
                                  <span className="tabular-nums">GPHĐ: {fac.licenseNumber}</span>
                                )}
                                {fac.technicalLevelLabel && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary-soft text-primary font-semibold">
                                    {fac.technicalLevelLabel}
                                  </span>
                                )}
                              </div>
                            )}
                            <p className="text-sm text-muted-foreground flex items-start gap-1.5 mt-2.5">
                              <MapPin className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                              <span>{fac.address}</span>
                            </p>
                          </div>

                          {/* Real Specialties from active doctors */}
                          <div className="pt-3 border-t border-border space-y-2">
                            <h4 className="text-xs font-bold text-foreground-secondary flex items-center gap-1.5">
                              <BriefcaseMedical className="size-4 text-primary shrink-0" aria-hidden="true" />
                              <span>Chuyên khoa hiện có</span>
                            </h4>
                            {fac.specialties.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {fac.specialties.slice(0, 3).map((spec) => (
                                  <span
                                    key={spec}
                                    className="px-2.5 py-1 rounded-md bg-surface-subtle border border-border text-xs font-medium text-foreground-secondary"
                                  >
                                    {spec}
                                  </span>
                                ))}
                                {fac.specialties.length > 3 && (
                                  <span className="px-2.5 py-1 rounded-md bg-primary-soft border border-primary/15 text-xs font-semibold text-primary tabular-nums">
                                    +{fac.specialties.length - 3} chuyên khoa
                                  </span>
                                )}
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground">
                                Chưa có chuyên khoa cập nhật (chưa có bác sĩ).
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Footer Actions */}
                      <div className="p-4 bg-surface-subtle border-t border-border space-y-2">
                        <Link
                          href={`/facilities/${fac.id}`}
                          className="w-full min-h-11 sm:min-h-10 px-3 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs sm:text-sm font-semibold text-center transition-colors flex items-center justify-center gap-1.5 shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                          <span>Xem chi tiết cơ sở</span>
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </Link>

                        <div className="flex items-center gap-2">
                          {fac.hasValidPhone ? (
                            <a
                              href={`tel:${fac.phone.replace(/[^0-9+]/g, '')}`}
                              className="flex-1 min-h-11 sm:min-h-9 px-2.5 rounded-lg border border-border-strong hover:bg-muted bg-background text-xs font-semibold text-foreground-secondary text-center transition-colors flex items-center justify-center gap-1.5 truncate tabular-nums focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                            >
                              <Phone className="size-3.5 text-success shrink-0" aria-hidden="true" />
                              <span className="truncate">{fac.phone}</span>
                            </a>
                          ) : (
                            <span className="flex-1 min-h-11 sm:min-h-9 px-2.5 text-xs font-medium text-muted-foreground flex items-center justify-center gap-1.5 truncate">
                              <Phone className="size-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">Hotline đang cập nhật</span>
                            </span>
                          )}
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fac.name + ' ' + fac.address)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-h-11 sm:min-h-9 px-2.5 rounded-lg border border-border-strong hover:bg-muted bg-background text-xs font-semibold text-foreground-secondary text-center transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                          >
                            <Navigation className="size-3.5 text-primary shrink-0" aria-hidden="true" />
                            <span>Chỉ đường</span>
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Thông tin & Thanh phân trang server-side */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-10 text-xs sm:text-sm text-muted-foreground tabular-nums">
                <span>
                  Hiển thị {facilitiesList.length} trong tổng {totalRecords} cơ sở y tế
                </span>
                <span className="font-semibold text-foreground-secondary">
                  Trang {currentPage} / {totalPages}
                </span>
              </div>

              <div className="mt-6">
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={handlePageChange}
                />
              </div>
            </>
          )}
        </section>
      </main>

      {/* 5. Footer */}
      <LandingFooter />
    </div>
  );
}
