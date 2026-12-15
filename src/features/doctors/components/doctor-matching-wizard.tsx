'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CalendarX,
  ChevronDown,
  Info,
  Phone,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LandingHeader, LandingFooter } from '@/features/landing';
import {
  extractErrorMessage,
  matchingApi,
  pricingPolicyApi,
  publicApi,
  type DoctorPriceGroup,
  type FacilityTier,
  type FamilyMatchingContextDto,
  type MatchedDoctorPreviewDto,
  type MatchingOptionsDto,
  type PlatformFullMatchingResultDto,
  type PublicPackageItemDto,
  type PublicPricingPolicy,
} from '@/lib/api';
import { PricingTierPicker } from './pricing-tier-picker';
import {
  combineSurcharge,
  quoteCarePackage,
  type CarePackageQuoteDto,
} from '@/lib/api/pricing-policy.api';
import { FamilyMatchingQueuePanel } from '@/features/subscription-contract/components/family-matching-queue-panel';
import { useInitialAuthSession } from '@/features/auth/context/initial-auth-session-context';
import { COOKIE_KEYS } from '@/lib/auth-storage';
import {
  MatchingAlternativeCard,
  MatchingResultTopCard,
} from './matching-result-cards';

const FALLBACK_AGE_GROUPS = [
  'Trẻ nhỏ (<12 tuổi)',
  'Người lớn (12–59 tuổi)',
  'Người cao tuổi (≥60 tuổi)',
  'Mẹ bầu & sau sinh',
];

const FALLBACK_CARE_CATEGORIES = [
  'Khám định kỳ cả nhà',
  'Tim mạch · Huyết áp',
  'Tiểu đường · Nội tiết',
  'Nhi · Dinh dưỡng',
  'Hô hấp · Tai mũi họng',
  'Xương khớp · Phục hồi',
];

const FALLBACK_AREAS: Array<{ city: string; districts: string[] }> = [
  { city: 'TP. Hồ Chí Minh', districts: ['Quận 1', 'Quận 3', 'Quận 7'] },
  { city: 'Hà Nội', districts: ['Đống Đa', 'Cầu Giấy'] },
  { city: 'Đà Nẵng', districts: ['Hải Châu'] },
];

const PINNED_CITY_KEYWORDS = ['hà nội', 'hồ chí minh', 'đà nẵng'];
const MATCHING_SESSION_KEY = 'famidoc_matching_state_v1';

function getPinnedCityRank(city: string): number {
  const lower = city.toLowerCase();
  return PINNED_CITY_KEYWORDS.findIndex((kw) => lower.includes(kw));
}

function sortAreasWithPinned(
  areas: Array<{ city: string; districts: string[] }>
): Array<{ city: string; districts: string[] }> {
  return [...areas].sort((a, b) => {
    const idxA = getPinnedCityRank(a.city);
    const idxB = getPinnedCityRank(b.city);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.city.localeCompare(b.city, 'vi');
  });
}

function toggleTag(list: string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

export function DoctorMatchingWizard() {
  const searchParams = useSearchParams();
  const initialSession = useInitialAuthSession();
  const [hasFamilySession, setHasFamilySession] = useState<boolean>(
    () => initialSession?.role === 'FAMILY',
  );
  useEffect(() => {
    if (initialSession?.role === 'FAMILY') {
      setHasFamilySession(true);
      return;
    }
    if (typeof window !== 'undefined') {
      const token = window.localStorage.getItem(COOKIE_KEYS.TOKEN);
      const role = window.localStorage.getItem(COOKIE_KEYS.ROLE);
      setHasFamilySession(
        Boolean(token) && (role === 'FAMILY' || role === 'FAMILY_REP'),
      );
    }
  }, [initialSession]);
  const initialPackageParam = searchParams?.get('packageId') ?? '';
  const initialMembersParam = Number(searchParams?.get('members') ?? '');

  const [packages, setPackages] = useState<PublicPackageItemDto[]>([]);
  const [isLoadingPackages, setIsLoadingPackages] = useState(true);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [memberCount, setMemberCount] = useState<number>(1);
  const [facilityTier, setFacilityTier] = useState<FacilityTier>('STANDARD_CLINIC');
  const [doctorGroup, setDoctorGroup] = useState<DoctorPriceGroup>('BASIC');
  const [pricingPolicy, setPricingPolicy] = useState<PublicPricingPolicy | null>(null);
  const [ageGroups, setAgeGroups] = useState<string[]>([]);
  const [careCategories, setCareCategories] = useState<string[]>([]);
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [includeNearbyAreas, setIncludeNearbyAreas] = useState<boolean>(true);
  const [familyContext, setFamilyContext] = useState<FamilyMatchingContextDto | null>(null);
  const [useFamilyHealthProfile, setUseFamilyHealthProfile] = useState<boolean>(false);
  const [matchingOptions, setMatchingOptions] = useState<MatchingOptionsDto | null>(null);
  const [careDescription, setCareDescription] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [matchedResult, setMatchedResult] = useState<MatchedDoctorPreviewDto | null>(null);
  const [platformFullResult, setPlatformFullResult] =
    useState<PlatformFullMatchingResultDto | null>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const hasRestoredSessionRef = useRef(false);

  useEffect(() => {
    if (hasRestoredSessionRef.current || typeof window === 'undefined') return;
    hasRestoredSessionRef.current = true;
    try {
      const raw = window.sessionStorage.getItem(MATCHING_SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        packageId?: string;
        memberCount?: number;
        facilityTier?: FacilityTier;
        doctorGroup?: DoctorPriceGroup;
        ageGroups?: string[];
        careCategories?: string[];
        selectedCity?: string;
        selectedDistrict?: string;
        careDescription?: string;
        matchedResult?: MatchedDoctorPreviewDto | null;
      };
      if (initialPackageParam && saved.packageId && saved.packageId !== initialPackageParam) {
        return;
      }
      if (saved.facilityTier) setFacilityTier(saved.facilityTier);
      if (saved.doctorGroup) setDoctorGroup(saved.doctorGroup);
      if (Array.isArray(saved.ageGroups)) setAgeGroups(saved.ageGroups);
      if (Array.isArray(saved.careCategories)) setCareCategories(saved.careCategories);
      if (typeof saved.selectedCity === 'string') setSelectedCity(saved.selectedCity);
      if (typeof saved.selectedDistrict === 'string') setSelectedDistrict(saved.selectedDistrict);
      if (typeof saved.careDescription === 'string') setCareDescription(saved.careDescription);
      if (saved.matchedResult?.outcome === 'MATCHED') {
        setMatchedResult(saved.matchedResult);
      }
    } catch {
      // Bỏ qua lỗi đọc sessionStorage
    }
  }, [initialPackageParam]);

  useEffect(() => {
    if (typeof window === 'undefined' || !selectedPackageId) return;
    try {
      window.sessionStorage.setItem(
        MATCHING_SESSION_KEY,
        JSON.stringify({
          packageId: selectedPackageId,
          memberCount,
          facilityTier,
          doctorGroup,
          ageGroups,
          careCategories,
          selectedCity,
          selectedDistrict,
          careDescription,
          matchedResult,
        })
      );
    } catch {
      // Bỏ qua lỗi ghi sessionStorage
    }
  }, [
    selectedPackageId,
    memberCount,
    facilityTier,
    doctorGroup,
    ageGroups,
    careCategories,
    selectedCity,
    selectedDistrict,
    careDescription,
    matchedResult,
  ]);

  const loadPackages = useCallback(async () => {
    setIsLoadingPackages(true);
    setPackagesError(null);
    try {
      const res = await publicApi.getPackages({ limit: 50 });
      const list = res.items ?? [];
      setPackages(list);
      if (list.length > 0) {
        const wanted = initialPackageParam.trim().toLowerCase();
        const matched =
          (wanted &&
            list.find(
              (p) =>
                p.id.toLowerCase() === wanted ||
                p.packageCode.toLowerCase() === wanted
            )) ||
          list[0]!;
        setSelectedPackageId(matched.id);
        const minM = Math.min(
          Math.max(1, matched.includedMembers),
          Math.max(1, matched.maxMembers)
        );
        const defaultM =
          Number.isFinite(initialMembersParam) && initialMembersParam >= 1
            ? Math.min(Math.max(minM, Math.trunc(initialMembersParam)), matched.maxMembers)
            : minM;
        setMemberCount(defaultM);
      }
    } catch {
      setPackages([]);
      setPackagesError('Không thể tải danh sách gói chăm sóc. Vui lòng thử lại.');
    } finally {
      setIsLoadingPackages(false);
    }
  }, [initialPackageParam, initialMembersParam]);

  useEffect(() => {
    void loadPackages();
  }, [loadPackages]);

  useEffect(() => {
    let active = true;
    const loadFamilyContext = () => {
      if (typeof matchingApi.getFamilyContext !== 'function') return;
      matchingApi
        .getFamilyContext()
        .then((ctx) => {
          if (!active || !ctx?.hasFamilyProfile) return;
          setFamilyContext(ctx);
          setUseFamilyHealthProfile(true);
          if (ctx.ageGroups.length > 0) {
            setAgeGroups(ctx.ageGroups);
          }
          if (ctx.suggestedCareCategories.length > 0) {
            setCareCategories(ctx.suggestedCareCategories);
          }
          if (!initialMembersParam && ctx.memberCount > 1) {
            setMemberCount(ctx.memberCount);
          }
        })
        .catch(() => {
          // Chưa đăng nhập hoặc chưa có hồ sơ gia đình
        });
    };

    if (typeof matchingApi.getMatchingOptions === 'function') {
      matchingApi
        .getMatchingOptions()
        .then((opts) => {
          if (!active) return;
          if (opts) {
            setMatchingOptions(opts);
            if (opts.matchingPolicy?.defaultIncludeNearbyAreas === false) {
              setIncludeNearbyAreas(false);
            }
          }
          if (opts?.matchingPolicy?.allowFamilyProfilePrefill !== false) {
            loadFamilyContext();
          }
        })
        .catch(() => {
          // Fallback sang danh mục mặc định nếu API tạm thời chưa phản hồi
          if (active) loadFamilyContext();
        });
    } else {
      loadFamilyContext();
    }
    return () => {
      active = false;
    };
  }, [initialMembersParam]);

  const areaOptions = useMemo(
    () =>
      sortAreasWithPinned(
        matchingOptions?.areas?.length ? matchingOptions.areas : FALLBACK_AREAS
      ),
    [matchingOptions]
  );

  const ageGroupOptions = useMemo(
    () =>
      matchingOptions?.ageGroups?.length
        ? matchingOptions.ageGroups.map((a) => a.label)
        : FALLBACK_AGE_GROUPS,
    [matchingOptions]
  );

  const careCategoryOptions = useMemo(
    () =>
      matchingOptions?.careCategories?.length
        ? matchingOptions.careCategories.map((c) => c.label)
        : FALLBACK_CARE_CATEGORIES,
    [matchingOptions]
  );

  useEffect(() => {
    let cancelled = false;
    pricingPolicyApi
      .getPublic()
      .then((p) => {
        if (!cancelled) setPricingPolicy(p);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const availableDistricts = useMemo(() => {
    if (!selectedCity) return [];
    return areaOptions.find((a) => a.city === selectedCity)?.districts ?? [];
  }, [areaOptions, selectedCity]);

  const effectiveDistrictArea = useMemo(() => {
    if (selectedDistrict && selectedCity) {
      return `${selectedDistrict}, ${selectedCity}`;
    }
    return selectedCity || '';
  }, [selectedCity, selectedDistrict]);

  const selectedPackage = useMemo(() => {
    return packages.find((p) => p.id === selectedPackageId) ?? packages[0] ?? null;
  }, [packages, selectedPackageId]);

  const minMembers = selectedPackage
    ? Math.min(
        Math.max(1, selectedPackage.includedMembers),
        Math.max(1, selectedPackage.maxMembers)
      )
    : 1;
  const maxMembers = selectedPackage ? Math.max(1, selectedPackage.maxMembers) : 1;
  const clampedMembers = Math.min(Math.max(minMembers, memberCount), maxMembers);
  const packageTotalBaseVnd = selectedPackage
    ? selectedPackage.basePrice +
      Math.max(0, clampedMembers - selectedPackage.includedMembers) *
        selectedPackage.additionalMemberMonthlyPrice *
        selectedPackage.durationMonths
    : undefined;

  const estimatedGrandTotalVnd = useMemo(() => {
    if (packageTotalBaseVnd === undefined || !selectedPackage) return undefined;
    const perVisit = combineSurcharge(pricingPolicy, facilityTier, doctorGroup);
    const videoCount =
      selectedPackage.videoQuotaPolicy === 'CONTRACT'
        ? 0
        : selectedPackage.telehealthQuota;
    const surcharge =
      perVisit.homeVisitVnd * selectedPackage.periodicVisitsQuota +
      perVisit.videoVnd * videoCount;
    return packageTotalBaseVnd + surcharge;
  }, [packageTotalBaseVnd, selectedPackage, pricingPolicy, facilityTier, doctorGroup]);

  // Giá của bác sĩ Top-1 luôn hỏi backend theo đúng phiên ghép nối (matchingSessionId).
  const [topQuote, setTopQuote] = useState<CarePackageQuoteDto | null>(null);
  const [topQuoteStatus, setTopQuoteStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    if (!matchedResult) {
      setTopQuote(null);
      return;
    }
    let cancelled = false;
    setTopQuote(null);
    setTopQuoteStatus('loading');
    quoteCarePackage(matchedResult.package.id, {
      matchingSessionId: matchedResult.matchingSessionId,
      memberCount: matchedResult.memberCount,
    })
      .then((q) => {
        if (cancelled) return;
        setTopQuote(q);
        setTopQuoteStatus(q ? 'ready' : 'error');
      })
      .catch(() => {
        if (cancelled) return;
        setTopQuote(null);
        setTopQuoteStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [matchedResult]);

  const handleSelectPackage = (pkg: PublicPackageItemDto) => {
    setSelectedPackageId(pkg.id);
    setMemberCount(
      Math.min(
        Math.max(1, pkg.includedMembers),
        Math.max(1, pkg.maxMembers)
      )
    );
  };

  const showValidationError = (message: string) => {
    setSubmitError(message);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        alertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        alertRef.current?.focus();
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackage) {
      showValidationError('Vui lòng chọn gói chăm sóc sức khỏe trước khi ghép nối.');
      return;
    }

    if (
      ageGroups.length === 0 &&
      careCategories.length === 0 &&
      !effectiveDistrictArea &&
      !careDescription.trim()
    ) {
      showValidationError(
        'Vui lòng chọn ít nhất một thẻ nhu cầu nhanh hoặc nhập mô tả nhu cầu gia đình.'
      );
      return;
    }

    setSubmitError(null);
    setMatchedResult(null);
    setPlatformFullResult(null);
    setIsSubmitting(true);

    try {
      const result = await matchingApi.matchDoctors({
        packageId: selectedPackage.id,
        memberCount: clampedMembers,
        requestedFacilityTier: facilityTier,
        requestedDoctorGroup: doctorGroup,
        ageGroups,
        careCategories,
        includeNearbyAreas,
        useFamilyHealthProfile,
        ...(effectiveDistrictArea ? { districtArea: effectiveDistrictArea } : {}),
        ...(careDescription.trim()
          ? { careDescription: careDescription.trim() }
          : {}),
      });

      if (result.outcome === 'MATCHED') {
        setMatchedResult(result);
        return;
      }

      if (result.outcome === 'PLATFORM_FULL') {
        setPlatformFullResult(result);
        return;
      }

      showValidationError('Không thể tải kết quả gợi ý bác sĩ lúc này. Vui lòng thử lại.');
    } catch (err) {
      showValidationError(
        extractErrorMessage(
          err,
          'Không thể thực hiện ghép nối bác sĩ lúc này. Vui lòng thử lại.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col font-sans text-foreground antialiased">
      <LandingHeader />

      <main className="flex-1 pb-28 md:pb-20">
        <section className="relative overflow-hidden bg-gradient-to-b from-primary-soft/80 via-surface-subtle to-background border-b border-border py-12 sm:py-16 text-center text-foreground">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(0,55,193,0.08),transparent_55%)]"
          />
          <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
            <nav
              aria-label="Breadcrumb"
              className="inline-flex items-center justify-center gap-2 text-xs text-foreground-secondary font-medium"
            >
              <Link href="/" className="hover:text-primary transition-colors">
                Trang chủ
              </Link>
              <span aria-hidden="true">/</span>
              <Link href="/packages" className="hover:text-primary transition-colors">
                Gói chăm sóc
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-foreground font-semibold">Gợi ý bác sĩ</span>
            </nav>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground text-balance">
              Hệ Thống Gợi Ý Bác Sĩ Gia Đình Phù Hợp
            </h1>
            <p className="text-sm sm:text-base text-foreground-secondary max-w-2xl mx-auto leading-relaxed text-pretty">
              Chọn gói chăm sóc, trình độ bác sĩ và nhu cầu sức khỏe. Hệ thống cân bằng độ phù hợp chuyên môn và tải hộ gia đình để gợi ý 1 bác sĩ tối ưu nhất cho bạn xác nhận.
            </p>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 relative z-20 space-y-6">
          <FamilyMatchingQueuePanel enabled={hasFamilySession} />
          {matchedResult ? (
            <div data-testid="matching-results-screen" className="max-w-4xl mx-auto space-y-6">
              <div className="rounded-xl border border-border bg-background px-4 py-3 flex flex-wrap items-center gap-2 text-xs text-foreground-secondary">
                <span className="font-semibold text-foreground">Tiêu chí đã gửi:</span>
                <span className="px-2.5 py-0.5 rounded-full bg-primary-soft text-primary font-medium">
                  {matchedResult.package.packageName} · {matchedResult.memberCount} người
                </span>
                {ageGroups.map((item) => (
                  <span key={item} className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-border">
                    {item}
                  </span>
                ))}
                {careCategories.map((item) => (
                  <span key={item} className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-border">
                    {item}
                  </span>
                ))}
                {effectiveDistrictArea && (
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-border">
                    {effectiveDistrictArea}
                  </span>
                )}
              </div>

              {matchedResult.relaxedAcademicTitle && (
                <div
                  data-testid="matching-relaxed-banner"
                  className="rounded-xl border border-border bg-primary-soft px-5 py-4 text-xs sm:text-sm text-primary flex items-start gap-3 shadow-xs"
                >
                  <Info className="size-5 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                  <p className="leading-relaxed">
                    Hiện chưa còn bác sĩ{' '}
                    {matchedResult.requestedAcademicTitle
                      ? `(${matchedResult.requestedAcademicTitle}) `
                      : ''}
                    trống lịch. Hệ thống đã mở rộng sang các bác sĩ phù hợp nhất với nhu cầu gia
                    đình bạn.
                  </p>
                </div>
              )}

              {/* Top 1 Card */}
              <MatchingResultTopCard
                matchedResult={matchedResult}
                careCategories={careCategories}
                effectiveDistrictArea={effectiveDistrictArea}
                topQuote={topQuote}
                topQuoteStatus={topQuoteStatus}
                onReset={() => setMatchedResult(null)}
              />

              {/* Top 2 - 4 Alternatives */}
              {matchedResult.alternatives && matchedResult.alternatives.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-foreground-secondary">
                    Các bác sĩ phù hợp tiếp theo (Xếp hạng 2 – {matchedResult.alternatives.length + 1})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {matchedResult.alternatives.map((alt) => (
                      <MatchingAlternativeCard
                        key={alt.doctor.id}
                        alt={alt}
                        packageId={matchedResult.package.id}
                        memberCount={matchedResult.memberCount}
                        matchingSessionId={matchedResult.matchingSessionId}
                        facilityTier={facilityTier}
                        doctorGroup={doctorGroup}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="text-center pt-2">
                <Link
                  href="/doctors"
                  className="text-xs sm:text-sm font-semibold text-primary hover:underline"
                >
                  Xem toàn bộ danh sách bác sĩ →
                </Link>
              </div>
            </div>
          ) : platformFullResult ? (
            <div
              data-testid="matching-platform-full-banner"
              className="max-w-4xl mx-auto bg-background rounded-xl border border-warning/30 p-8 sm:p-10 shadow-md text-center space-y-5"
            >
              <div className="w-14 h-14 rounded-2xl bg-warning-subtle text-warning-text flex items-center justify-center mx-auto">
                <CalendarX className="size-7" strokeWidth={2} aria-hidden="true" />
              </div>
              <div className="space-y-2 max-w-xl mx-auto">
                <h2 className="text-xl sm:text-2xl font-bold text-foreground">
                  Hiện toàn bộ bác sĩ đều đã kín lịch nhận gia đình
                </h2>
                <p className="text-xs sm:text-sm text-foreground-secondary leading-relaxed">
                  {platformFullResult.message}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <a
                  href={`tel:${platformFullResult.hotline.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-11 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs sm:text-sm font-semibold transition-colors"
                >
                  <Phone className="size-4" strokeWidth={2} aria-hidden="true" />
                  <span>Gọi Hotline: {platformFullResult.hotline}</span>
                </a>
                <Link
                  href="/doctors"
                  className="px-5 py-2.5 min-h-11 rounded-xl border border-border bg-background hover:bg-surface-subtle text-foreground-secondary text-xs sm:text-sm font-semibold flex items-center transition-colors"
                >
                  Xem danh sách bác sĩ
                </Link>
                <button
                  type="button"
                  onClick={() => setPlatformFullResult(null)}
                  className="px-4 py-2.5 min-h-11 text-xs sm:text-sm font-semibold text-foreground-secondary hover:text-primary cursor-pointer"
                >
                  ← Chỉnh lại nhu cầu
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
            >
              <div className="lg:col-span-7 bg-background rounded-xl border border-border p-6 sm:p-8 shadow-sm space-y-7">
              {submitError && (
                <div
                  ref={alertRef}
                  tabIndex={-1}
                  role="alert"
                  className="rounded-xl border border-destructive/30 bg-destructive-subtle px-4 py-3 text-xs sm:text-sm text-destructive font-medium focus:outline-none focus:ring-2 focus:ring-destructive/40"
                >
                  {submitError}
                </div>
              )}

              {familyContext?.hasFamilyProfile && (
                <div
                  data-testid="family-context-banner"
                  className="rounded-xl border border-border bg-primary-soft/70 p-4 space-y-2 text-xs sm:text-sm text-foreground"
                >
                  <p className="font-semibold text-primary">
                    Đã nhận diện hồ sơ gia đình ({familyContext.memberCount} thành viên)
                  </p>
                  {familyContext.chronicConditionLabels.length > 0 && (
                    <p className="text-xs text-foreground-secondary">
                      Bệnh nền đang theo dõi: {familyContext.chronicConditionLabels.join(', ')}
                    </p>
                  )}
                  <label className="inline-flex items-center gap-2 text-xs text-foreground-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useFamilyHealthProfile}
                      onChange={(e) => setUseFamilyHealthProfile(e.target.checked)}
                      className="rounded border-border-strong text-primary focus:ring-primary"
                    />
                    <span>Sử dụng hồ sơ sức khỏe gia đình đã ẩn danh để gợi ý chính xác hơn</span>
                  </label>
                </div>
              )}

              {/* Step 1: Service Package + Member Count */}
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-foreground uppercase leading-snug text-balance">
                  1. Chọn gói chăm sóc &amp; Số lượng thành viên
                </h2>

                {isLoadingPackages ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-busy="true">
                    <div className="h-20 rounded-xl bg-muted animate-pulse" />
                    <div className="h-20 rounded-xl bg-muted animate-pulse" />
                  </div>
                ) : packagesError ? (
                  <div className="rounded-xl border border-destructive/30 bg-destructive-subtle p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-destructive">
                    <span>{packagesError}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void loadPackages()}
                      className="cursor-pointer"
                    >
                      <RefreshCw className="size-3.5" strokeWidth={2} aria-hidden="true" />
                      <span>Thử lại</span>
                    </Button>
                  </div>
                ) : packages.length === 0 ? (
                  <div className="rounded-xl border border-warning/30 bg-warning-subtle p-4 text-xs text-warning-text">
                    Hiện chưa có gói dịch vụ hoạt động. Vui lòng quay lại{' '}
                    <Link href="/packages" className="font-bold underline">
                      danh mục gói
                    </Link>
                    .
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {packages.map((pkg) => {
                      const active = selectedPackage?.id === pkg.id;
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => handleSelectPackage(pkg)}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-primary bg-primary-soft/70 ring-2 ring-primary/20'
                              : 'border-border hover:border-border-strong bg-background'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-foreground">
                              {pkg.packageName}
                            </span>
                            <span className="text-xs font-bold text-primary tabular-nums">
                              {pkg.basePrice.toLocaleString('vi-VN')}đ
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                            {pkg.durationMonths} tháng · {pkg.includedMembers}–{pkg.maxMembers} thành viên · {pkg.periodicVisitsQuota} lượt tại nhà
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedPackage && (
                  <div className="pt-4 border-t border-border flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold text-foreground">
                        Số thành viên đăng ký
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Giới hạn gói {selectedPackage.packageName}: {minMembers} – {maxMembers} người
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1.5 bg-surface-subtle border border-border rounded-lg p-1">
                      <button
                        type="button"
                        aria-label="Giảm số thành viên"
                        disabled={clampedMembers <= minMembers}
                        onClick={() =>
                          setMemberCount(Math.max(minMembers, clampedMembers - 1))
                        }
                        className="w-11 h-11 sm:w-10 sm:h-10 rounded flex items-center justify-center font-bold text-foreground-secondary hover:bg-background disabled:opacity-40 cursor-pointer"
                      >
                        -
                      </button>
                      <span
                        data-testid="matching-member-count"
                        className="min-w-[3.5rem] text-center text-xs font-bold text-foreground tabular-nums"
                      >
                        {clampedMembers} người
                      </span>
                      <button
                        type="button"
                        aria-label="Tăng số thành viên"
                        disabled={clampedMembers >= maxMembers}
                        onClick={() =>
                          setMemberCount(Math.min(maxMembers, clampedMembers + 1))
                        }
                        className="w-11 h-11 sm:w-10 sm:h-10 rounded flex items-center justify-center font-bold text-foreground-secondary hover:bg-background disabled:opacity-40 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Hạng CSYT + trình độ bác sĩ (tính vào giá) */}
              <div className="space-y-3 pt-4 border-t border-border">
                <h2 className="text-sm font-bold text-foreground uppercase leading-snug text-balance">
                  2. Hạng cơ sở y tế &amp; Trình độ bác sĩ
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed text-pretty max-w-lg">
                  Mặc định là mức cơ bản (phòng khám thông thường, bác sĩ đa khoa). Chọn hạng cao hơn sẽ cộng phụ thu
                  cho mỗi lượt khám trong gói. Nếu hạng chọn tạm hết lịch, hệ thống vẫn có thể ghép bác sĩ hạng cao
                  hơn đang còn chỗ (áp dụng đơn giá tương ứng).
                </p>
                <PricingTierPicker
                  policy={pricingPolicy}
                  facilityTier={facilityTier}
                  doctorGroup={doctorGroup}
                  onFacilityTierChange={setFacilityTier}
                  onDoctorGroupChange={setDoctorGroup}
                  homeVisits={selectedPackage?.periodicVisitsQuota ?? 0}
                  videoVisits={selectedPackage?.telehealthQuota ?? 0}
                  videoQuotaPolicy={selectedPackage?.videoQuotaPolicy}
                  tierAvailability={matchingOptions?.tierAvailability}
                  packageTotalBaseVnd={packageTotalBaseVnd}
                />
              </div>

              {/* Step 3: Quick-Select Tags */}
              <div className="space-y-4 pt-4 border-t border-border">
                <div>
                  <h2 className="text-sm font-bold text-foreground uppercase leading-snug text-balance">
                    3. Nhu cầu chăm sóc &amp; Khu vực sinh sống
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Chọn ít nhất 1 thẻ nhu cầu, khu vực hoặc nhập mô tả bên dưới.
                  </p>
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-xs font-semibold text-foreground-secondary">
                    Thành viên trong gia đình
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {ageGroupOptions.map((item) => {
                      const active = ageGroups.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setAgeGroups((prev) => toggleTag(prev, item))}
                          className={`px-3.5 py-2.5 min-h-11 sm:min-h-9 sm:py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-background text-foreground-secondary border-border-strong hover:border-primary'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <fieldset className="space-y-2">
                  <legend className="text-xs font-semibold text-foreground-secondary">
                    Nhu cầu chăm sóc chính
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {careCategoryOptions.map((item) => {
                      const active = careCategories.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setCareCategories((prev) => toggleTag(prev, item))
                          }
                          className={`px-3.5 py-2.5 min-h-11 sm:min-h-9 sm:py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-background text-foreground-secondary border-border-strong hover:border-primary'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="matching-city-select"
                      className="text-xs font-semibold text-foreground-secondary block"
                    >
                      Tỉnh / Thành phố
                    </label>
                    <div className="relative">
                      <select
                        id="matching-city-select"
                        value={selectedCity}
                        onChange={(e) => {
                          setSelectedCity(e.target.value);
                          setSelectedDistrict('');
                        }}
                        className="w-full h-11 pl-3.5 pr-10 appearance-none rounded-xl border border-border-strong bg-background text-sm text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring cursor-pointer"
                      >
                        <option value="">Tất cả khu vực đang hoạt động</option>
                        {areaOptions.map((area) => (
                          <option key={area.city} value={area.city}>
                            {area.city}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        aria-hidden="true"
                        strokeWidth={2}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground size-5"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="matching-district-select"
                      className="text-xs font-semibold text-foreground-secondary block"
                    >
                      Phường / Xã
                    </label>
                    <div className="relative">
                      <select
                        id="matching-district-select"
                        disabled={!selectedCity || availableDistricts.length === 0}
                        value={selectedDistrict}
                        onChange={(e) => setSelectedDistrict(e.target.value)}
                        className="w-full h-11 pl-3.5 pr-10 appearance-none rounded-xl border border-border-strong bg-background text-sm text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring disabled:bg-muted disabled:text-placeholder cursor-pointer disabled:cursor-not-allowed"
                      >
                        <option value="">
                          {selectedCity ? 'Toàn tỉnh / thành phố' : 'Chọn Tỉnh / TP trước'}
                        </option>
                        {availableDistricts.map((dist) => (
                          <option key={dist} value={dist}>
                            {dist}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        aria-hidden="true"
                        strokeWidth={2}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground size-5"
                      />
                    </div>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-foreground-secondary cursor-pointer min-h-11 sm:min-h-0">
                  <input
                    type="checkbox"
                    checked={includeNearbyAreas}
                    onChange={(e) => setIncludeNearbyAreas(e.target.checked)}
                    className="rounded border-border-strong text-primary focus:ring-primary"
                  />
                  <span>Gợi ý thêm bác sĩ ở quận/phường lân cận trong cùng thành phố</span>
                </label>
              </div>

              {/* Step 4: Care Description */}
              <div className="space-y-2 pt-4 border-t border-border">
                <label
                  htmlFor="matching-care-description"
                  className="text-xs font-semibold text-foreground-secondary block"
                >
                  Mô tả thêm nhu cầu chăm sóc (tùy chọn)
                </label>
                <textarea
                  id="matching-care-description"
                  rows={3}
                  value={careDescription}
                  onChange={(e) => setCareDescription(e.target.value)}
                  placeholder="VD: Gia đình có người cao tuổi tăng huyết áp nhẹ, cần bác sĩ theo dõi định kỳ tại nhà vào cuối tuần..."
                  className="w-full rounded-xl border border-border-strong p-3.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring"
                />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Lưu ý bảo mật: Vui lòng không nhập họ tên thật, số điện thoại, email, CCCD hoặc số nhà cụ thể vào ô mô tả.
                </p>
              </div>
              </div>

              {/* Right Sticky Summary & CTA Column (static on mobile, sticky on desktop) */}
              <aside className="lg:col-span-5 bg-background rounded-xl border border-border p-6 shadow-sm space-y-5 lg:sticky lg:top-6">
                <div className="space-y-1.5" aria-live="polite">
                  <h2 className="text-xs font-bold text-primary uppercase tracking-wide">
                    Tóm Tắt Yêu Cầu Ghép Bác Sĩ
                  </h2>
                  {selectedPackage ? (
                    <>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-base font-bold text-foreground">
                          Gói: {selectedPackage.packageName}
                        </span>
                        {estimatedGrandTotalVnd !== undefined && (
                          <span className="text-xl font-bold text-primary tabular-nums">
                            {estimatedGrandTotalVnd.toLocaleString('vi-VN')}đ
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-foreground-secondary tabular-nums">
                        {clampedMembers} thành viên · {selectedPackage.durationMonths} tháng ·{' '}
                        {selectedPackage.periodicVisitsQuota} lượt tại nhà ·{' '}
                        {selectedPackage.telehealthQuota} lượt Telehealth
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Đang tải thông tin gói chăm sóc...
                    </p>
                  )}
                </div>

                {isSubmitting && (
                  <div className="space-y-2 pt-2 border-t border-border" aria-busy="true">
                    <div className="h-4 w-3/4 rounded bg-muted animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-muted animate-pulse" />
                  </div>
                )}

                <div className="space-y-3 pt-3 border-t border-border">
                  <Button
                    type="submit"
                    size="xl"
                    disabled={isSubmitting || !selectedPackage}
                    className="w-full cursor-pointer"
                  >
                    {isSubmitting
                      ? 'Đang phân tích bác sĩ phù hợp...'
                      : 'Tìm bác sĩ phù hợp ngay'}
                  </Button>
                  <div className="text-center">
                    <Link
                      href="/doctors"
                      className="text-xs font-semibold text-foreground-secondary hover:text-primary"
                    >
                      ← Chuyển sang tự chọn bác sĩ
                    </Link>
                  </div>
                </div>
              </aside>
            </form>
          )}
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
