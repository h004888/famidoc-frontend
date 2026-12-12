'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { LandingHeader, LandingFooter } from '@/features/landing';
import { Pagination } from '@/components/ui/pagination';
import { publicApi } from '@/lib/api';
import { matchingApi } from '@/lib/api/matching.api';
import {
  FACILITY_TIER_OPTIONS,
  type FacilityTier,
} from '@/lib/api/pricing-policy.api';
import {
  FACILITY_FALLBACK_IMAGE,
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
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedTier, setSelectedTier] = useState<string>('all');
  const [onlyWithDoctors, setOnlyWithDoctors] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [facilitiesList, setFacilitiesList] = useState<MappedFacilityCardItem[]>([]);
  const [totalRecords, setTotalRecords] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (validateFacilitySearch(searchQuery)) return;
      setDebouncedSearch(searchQuery.trim().replace(/\s+/g, ' '));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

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
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased flex flex-col justify-between">
      {/* 1. Header */}
      <LandingHeader />

      <main className="flex-1 pb-16">
        {/* 2. Hero Title Area */}
        <section
          className="relative bg-cover bg-center py-20 sm:py-28 text-center text-white"
          style={{ backgroundImage: `url('${FACILITY_FALLBACK_IMAGE}')` }}
        >
          <div className="absolute inset-0 bg-[#0046c0]/75 backdrop-brightness-90" />

          <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/20 text-white backdrop-blur-xs border border-white/30">
              <span className="material-symbols-outlined text-sm">apartment</span>
              <span>Mạng Lưới Bệnh Viện &amp; Cơ Sở Y Tế Đối Tác</span>
            </span>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white drop-shadow-xs">
              Mạng Lưới Cơ Sở Y Tế Bảo Trợ
            </h1>

            <p className="text-sm sm:text-base text-blue-100 max-w-3xl mx-auto leading-relaxed text-balance">
              Mạng lưới bệnh viện và phòng khám đa khoa đối tác trên hệ thống FamiDoc, cam kết phân luồng đón tiếp ưu tiên Fast-Track và liên thông dữ liệu hồ sơ sức khỏe cho hội viên.
            </p>

            <nav aria-label="Breadcrumb" className="inline-flex items-center justify-center gap-2 text-xs sm:text-sm text-blue-200 font-medium pt-2">
              <Link href="/" className="hover:text-white transition-colors flex items-center gap-1">
                <span className="material-symbols-outlined text-base">home</span>
                Trang chủ
              </Link>
              <span>/</span>
              <span className="text-white font-semibold">Cơ sở y tế</span>
            </nav>
          </div>
        </section>

        {/* 3. Search & Filter Bar */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-20">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200/80 p-4 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
              {/* Search keyword input */}
              <div className="md:col-span-6">
                <div className="relative">
                  <span className="material-symbols-outlined text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 text-xl">
                    search
                  </span>
                  <input
                    type="text"
                    aria-label="Tìm kiếm cơ sở y tế"
                    aria-invalid={Boolean(searchError)}
                    aria-describedby={searchError ? 'facility-search-error' : undefined}
                    maxLength={MAX_SEARCH_LENGTH + 1}
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder="Tìm theo tên cơ sở y tế..."
                    className={`w-full pl-11 pr-9 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 bg-slate-50/60 ${searchError
                        ? 'border-red-400 focus:border-red-500 focus:ring-red-500'
                        : 'border-slate-200 focus:border-[#0046c0] focus:ring-[#0046c0]'
                      }`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa tìm kiếm"
                      onClick={() => handleSearchChange('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg">close</span>
                    </button>
                  )}
                </div>
                {searchError && (
                  <p id="facility-search-error" role="alert" className="text-[11px] text-red-600 font-medium mt-1 pl-1">
                    {searchError}
                  </p>
                )}
              </div>

              {/* City Filter */}
              <div className="md:col-span-3">
                <select
                  aria-label="Lọc theo tỉnh thành"
                  value={selectedCity}
                  onChange={(e) => handleCityChange(e.target.value)}
                  className="w-full py-2.5 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-50/60 focus:outline-none focus:border-[#0046c0] cursor-pointer"
                >
                  <option value="all">Tất cả tỉnh thành</option>
                  {cityOptions.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>

              {/* Facility Tier Filter */}
              <div className="md:col-span-3">
                <select
                  aria-label="Lọc theo hạng cơ sở y tế"
                  value={selectedTier}
                  onChange={(e) => handleTierChange(e.target.value)}
                  className="w-full py-2.5 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-50/60 focus:outline-none focus:border-[#0046c0] cursor-pointer"
                >
                  <option value="all">Tất cả hạng cơ sở y tế</option>
                  {FACILITY_TIER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Filter summary bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span>
                  Tìm thấy:{' '}
                  <strong className="text-slate-900 font-semibold">{totalRecords}</strong> cơ sở y tế
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-[#0046c0] hover:underline font-semibold cursor-pointer ml-2"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none text-slate-700 font-medium">
                <input
                  type="checkbox"
                  aria-label="Chỉ hiện cơ sở có bác sĩ gia đình"
                  checked={onlyWithDoctors}
                  onChange={(e) => handleOnlyWithDoctorsChange(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#0046c0] focus:ring-[#0046c0]"
                />
                <span>Chỉ hiện cơ sở có bác sĩ gia đình</span>
              </label>
            </div>
          </div>
        </section>

        {/* 4. Facilities Grid */}
        <section ref={listSectionRef} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 animate-pulse">
                  <div className="h-52 bg-slate-100 rounded-xl" />
                  <div className="h-6 bg-slate-100 rounded w-3/4" />
                  <div className="h-4 bg-slate-100 rounded w-1/2" />
                  <div className="h-10 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="bg-white rounded-2xl border border-red-200 p-10 text-center space-y-4 max-w-lg mx-auto shadow-xs"
            >
              <div className="w-14 h-14 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-3xl">error_outline</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Đã xảy ra sự cố kết nối
              </h3>
              <p className="text-xs sm:text-sm text-slate-600">{errorMessage}</p>
              <button
                type="button"
                onClick={reload}
                className="px-5 py-2.5 bg-[#0046c0] hover:bg-[#003899] text-white rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs"
              >
                Thử lại
              </button>
            </div>
          ) : facilitiesList.length === 0 ? (
            <div role="status" className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4 max-w-lg mx-auto shadow-xs">
              <div className="w-14 h-14 bg-blue-50 text-[#0046c0] rounded-full flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-3xl">apartment</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Không tìm thấy cơ sở y tế phù hợp
              </h3>
              <p className="text-xs sm:text-sm text-slate-500">
                Vui lòng thử lại với từ khóa, hạng cơ sở y tế hoặc khu vực tỉnh thành khác.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-5 py-2.5 bg-[#0046c0] hover:bg-[#003899] text-white rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs"
              >
                Xem toàn bộ danh sách cơ sở y tế
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
                {facilitiesList.map((fac) => (
                  <article
                    key={fac.id}
                    className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_25px_0_rgba(0,0,0,0.05)] hover:shadow-[0_15px_35px_0_rgba(0,70,192,0.12)] hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col justify-between group"
                  >
                    <div>
                      {/* Image banner */}
                      <Link
                        href={`/facilities/${fac.id}`}
                        className="relative h-52 w-full overflow-hidden bg-slate-100 block"
                      >
                        <img
                          src={fac.imageUrl}
                          alt={fac.name}
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (!img.src.endsWith(FACILITY_FALLBACK_IMAGE)) {
                              img.src = FACILITY_FALLBACK_IMAGE;
                            }
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute top-3 left-3 bg-white/95 text-slate-900 text-[11px] font-bold px-3 py-1 rounded-lg border border-slate-200 shadow-xs max-w-[75%] truncate">
                          {fac.tierLabel}
                        </div>
                        <div
                          className={`absolute bottom-3 right-3 text-[11px] font-semibold px-2.5 py-1 rounded-md flex items-center gap-1 backdrop-blur-xs ${fac.totalActiveDoctors > 0
                              ? 'bg-[#0046c0]/90 text-white'
                              : 'bg-slate-900/75 text-slate-100'
                            }`}
                        >
                          <span className="material-symbols-outlined text-xs">stethoscope</span>
                          <span>
                            {fac.totalActiveDoctors > 0
                              ? `${fac.totalActiveDoctors} bác sĩ`
                              : 'chưa có bác sĩ'}
                          </span>
                        </div>
                      </Link>

                      {/* Content */}
                      <div className="p-6 space-y-4">
                        <div>
                          <Link
                            href={`/facilities/${fac.id}`}
                            className="text-lg font-bold text-slate-900 group-hover:text-[#0046c0] transition-colors block leading-snug"
                          >
                            {fac.name}
                          </Link>
                          {(fac.licenseNumber || fac.technicalLevelLabel) && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500 font-medium">
                              {fac.licenseNumber && (
                                <span>GPHĐ: {fac.licenseNumber}</span>
                              )}
                              {fac.technicalLevelLabel && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-[#0046c0] font-semibold">
                                  {fac.technicalLevelLabel}
                                </span>
                              )}
                            </div>
                          )}
                          <p className="text-xs text-slate-500 flex items-start gap-1.5 mt-2.5">
                            <span className="material-symbols-outlined text-base text-slate-400 shrink-0">location_on</span>
                            <span>{fac.address}</span>
                          </p>
                        </div>

                        {/* Real Specialties from active doctors */}
                        <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-100 space-y-2">
                          <h4 className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-sm text-[#0046c0]">medical_services</span>
                            <span>Chuyên khoa hiện có</span>
                          </h4>
                          {fac.specialties.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {fac.specialties.slice(0, 3).map((spec) => (
                                <span
                                  key={spec}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 text-[11px] font-medium text-slate-700"
                                >
                                  {spec}
                                </span>
                              ))}
                              {fac.specialties.length > 3 && (
                                <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-100 text-[11px] font-semibold text-[#0046c0]">
                                  +{fac.specialties.length - 3} chuyên khoa
                                </span>
                              )}
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500">
                              Chưa có chuyên khoa cập nhật (chưa có bác sĩ).
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="p-4 bg-slate-50 border-t border-slate-100 space-y-2">
                      <Link
                        href={`/facilities/${fac.id}`}
                        className="w-full py-2.5 px-3 rounded-lg bg-[#0046c0] hover:bg-[#003899] text-white text-xs font-semibold text-center transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        <span>Xem chi tiết cơ sở</span>
                        <span className="material-symbols-outlined text-base">arrow_forward</span>
                      </Link>

                      <div className="flex items-center gap-2">
                        {fac.hasValidPhone ? (
                          <a
                            href={`tel:${fac.phone.replace(/[^0-9+]/g, '')}`}
                            className="flex-1 py-2 px-2.5 rounded-lg border border-slate-300 hover:bg-slate-100 bg-white text-[11px] font-semibold text-slate-700 text-center transition-all duration-200 cursor-pointer flex items-center justify-center gap-1 shadow-2xs truncate"
                          >
                            <span className="material-symbols-outlined text-sm text-emerald-600">call</span>
                            <span className="truncate">{fac.phone}</span>
                          </a>
                        ) : (
                          <span className="flex-1 py-2 px-2.5 rounded-lg border border-slate-200 bg-slate-100 text-[11px] font-medium text-slate-400 text-center flex items-center justify-center gap-1 truncate">
                            <span className="material-symbols-outlined text-sm">call</span>
                            <span className="truncate">Hotline đang cập nhật</span>
                          </span>
                        )}
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fac.name + ' ' + fac.address)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-2 px-2.5 rounded-lg border border-slate-300 hover:bg-slate-100 bg-white text-[11px] font-semibold text-slate-700 text-center transition-all duration-200 cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                        >
                          <span className="material-symbols-outlined text-sm text-[#0046c0]">near_me</span>
                          <span>Chỉ đường</span>
                        </a>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {/* Thông tin & Thanh phân trang server-side */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-10 text-xs text-slate-500">
                <span>
                  Hiển thị {facilitiesList.length} trong tổng {totalRecords} cơ sở y tế
                </span>
                <span className="font-semibold text-slate-700">Trang {currentPage} / {totalPages}</span>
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
