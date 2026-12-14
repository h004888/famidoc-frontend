'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  BriefcaseMedical,
  Building2,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  HeartHandshake,
  Home,
  Mail,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Stethoscope,
  User,
  Users,
  Video,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DoctorReviewsSection } from '@/components/shared';
import { LandingHeader, LandingFooter } from '@/features/landing';
import { publicApi, type PublicDoctorDetailDto } from '@/lib/api';
import {
  pricingPolicyApi,
  type PublicPricingPolicy,
} from '@/lib/api/pricing-policy.api';
import { DoctorPackageSelector } from './doctor-package-selector';
import { DoctorTierBadges } from './doctor-tier-badges';
import type { Facility, FacilityFeaturedDoctor } from './doctor-directory-view';
import { imageFallback } from '@/lib/utils/image-fallback';



function renderServiceModeIcon(icon?: string | null) {
  switch (icon) {
    case 'home':
      return <Home className="size-4" aria-hidden="true" />;
    case 'video_call':
    case 'videocam':
      return <Video className="size-4" aria-hidden="true" />;
    case 'local_hospital':
    case 'domain':
      return <Building2 className="size-4" aria-hidden="true" />;
    default:
      return <HeartHandshake className="size-4" aria-hidden="true" />;
  }
}

function renderCommitmentIcon(icon?: string | null) {
  switch (icon) {
    case 'folder_shared':
      return <FileText className="size-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />;
    case 'verified_user':
      return <ShieldCheck className="size-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />;
    default:
      return <CheckCircle2 className="size-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />;
  }
}

function DoctorDetailViewInner({
  initialDoctor,
  initialPackageCode,
  initialMembers,
}: {
  initialDoctor?: PublicDoctorDetailDto | null;
  initialPackageCode?: string | null;
  initialMembers?: number | null;
}) {
  // Bảng giá phụ thu hạng dùng để hiển thị phụ thu mỗi lượt trên hồ sơ bác sĩ.
  const [policy, setPolicy] = useState<PublicPricingPolicy | null>(null);
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const [stickySelection, setStickySelection] = useState<{
    packageName: string;
    durationMonths: number;
    memberCount: number;
    formattedTotal: string;
  } | null>(null);
  useEffect(() => {
    let cancelled = false;
    pricingPolicyApi
      .getPublic()
      .then((p) => {
        if (!cancelled) setPolicy(p);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!initialDoctor) return null;
  const doctor = initialDoctor;
  const fullTitle = doctor.academicTitle
    ? `${doctor.academicTitle} ${doctor.doctorName}`
    : doctor.doctorName;
  const hasCareModel =
    doctor.careModel.serviceModes.length > 0 ||
    doctor.careModel.commitments.length > 0;
  const primaryPackage = doctor.carePackages[0] ?? null;
  const shouldCollapseBio = Boolean(doctor.bio && doctor.bio.length > 260);

  return (
    <div className="min-h-screen bg-canvas text-foreground font-sans antialiased flex flex-col justify-between selection:bg-primary-soft selection:text-primary-deep">
      <LandingHeader />

      <main className={`flex-1 ${doctor.carePackages.length > 0 ? 'pb-40 md:pb-16' : 'pb-24 md:pb-16'}`}>
        <section className="bg-background border-b border-border py-1.5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs text-muted-foreground"
            >
              <Link href="/" className="hover:text-primary transition-colors min-h-11 inline-flex items-center">
                Trang chủ
              </Link>
              <span className="text-border-strong" aria-hidden="true">/</span>
              <Link
                href="/doctors"
                className="hover:text-primary transition-colors min-h-11 inline-flex items-center"
              >
                Bác sĩ gia đình
              </Link>
              <span className="text-border-strong" aria-hidden="true">/</span>
              <span className="font-semibold text-foreground line-clamp-1">
                {fullTitle}
              </span>
            </nav>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-background rounded-xl border border-border shadow-xs p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row items-start gap-5 sm:gap-6">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-muted ring-1 ring-border shrink-0">
                    {doctor.avatarUrl ? (
                      <img
                        src={doctor.avatarUrl}
                        alt={doctor.doctorName}
                        onError={imageFallback()}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-muted-foreground bg-surface-subtle">
                        {doctor.doctorName.charAt(0)}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 w-full space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                      <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-[-0.02em] leading-snug break-words">
                          {fullTitle}
                        </h1>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-sm">
                          <p className="font-semibold text-primary">
                            {doctor.specialty}
                          </p>
                          <span className="text-border-strong" aria-hidden="true">•</span>
                          <span className="inline-flex items-center gap-1.5 text-foreground-secondary">
                            <Award className="size-4 text-primary shrink-0" aria-hidden="true" />
                            <span>
                              Kinh nghiệm:{' '}
                              <span className="font-semibold text-foreground tabular-nums">
                                {doctor.stats.experienceYears} năm
                              </span>
                            </span>
                          </span>
                        </div>
                        <DoctorTierBadges
                          facilityTier={doctor.facilityTier}
                          doctorGroup={doctor.doctorGroup}
                          policy={policy}
                          showStandardBadge
                          className="mt-2 !justify-start"
                        />
                      </div>

                      <span
                        data-testid="doctor-detail-slot-badge"
                        className={`inline-flex items-center gap-1.5 self-start shrink-0 text-xs font-semibold tabular-nums px-3 py-1 rounded-full border ${
                          doctor.isQuotaFull || !doctor.isAvailable
                            ? 'bg-warning-subtle text-warning-text border-warning/40'
                            : 'bg-success-subtle text-emerald-800 border-emerald-200'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${
                            doctor.isQuotaFull || !doctor.isAvailable
                              ? 'bg-warning'
                              : 'bg-success'
                          }`}
                        />
                        <span>
                          {doctor.isQuotaFull
                            ? 'Đã kín lịch (0 slot trống)'
                            : !doctor.isAvailable
                              ? 'Tạm ngừng nhận hợp đồng mới'
                              : 'Còn nhận gia đình'}
                        </span>
                      </span>
                    </div>

                    {doctor.facility && (
                      <div className="pt-3 border-t border-border flex flex-col gap-2 text-xs sm:text-sm text-foreground-secondary">
                        <div className="flex items-start gap-2">
                          <Building2 className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                          <Link
                            href={`/facilities/${encodeURIComponent(doctor.facility.id)}`}
                            className="font-medium text-foreground hover:text-primary hover:underline inline-flex items-center gap-1 min-h-11 transition-colors"
                          >
                            <span>{doctor.facility.facilityName}</span>
                            <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
                          </Link>
                        </div>
                        <div className="flex items-start gap-2">
                          <MapPin className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                          <span className="leading-relaxed">{doctor.facility.address}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-background rounded-xl border border-border p-5 sm:p-6 space-y-3">
                <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                  <User className="size-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Giới thiệu</span>
                </h2>
                {doctor.bio ? (
                  <div className="space-y-2">
                    <p
                      className={`text-foreground-secondary text-xs sm:text-sm leading-relaxed text-pretty ${
                        shouldCollapseBio && !isBioExpanded ? 'line-clamp-4' : ''
                      }`}
                    >
                      {doctor.bio}
                    </p>
                    {shouldCollapseBio && (
                      <button
                        type="button"
                        onClick={() => setIsBioExpanded((prev) => !prev)}
                        className="text-xs font-semibold text-primary hover:underline cursor-pointer min-h-11 inline-flex items-center"
                      >
                        {isBioExpanded ? 'Thu gọn' : 'Xem thêm'}
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-xs">
                    Chưa có thông tin giới thiệu.
                  </p>
                )}
              </div>

              <div className="bg-background rounded-xl border border-border p-5 sm:p-6 space-y-3">
                <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                  <GraduationCap className="size-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Chứng Chỉ &amp; Bằng Cấp</span>
                </h2>

                {doctor.credentials.length > 0 ? (
                  <ul className="space-y-2 text-xs text-foreground-secondary">
                    {doctor.credentials.map((credential) => (
                      <li
                        key={credential.id}
                        className="flex items-start justify-between gap-2 p-3 rounded-lg bg-surface-subtle border border-border"
                      >
                        <div className="flex items-start gap-2.5">
                          <BadgeCheck className="size-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                          <div>
                            <p className="font-semibold text-foreground">
                              {credential.typeLabel}
                            </p>
                            <p className="text-muted-foreground">
                              {credential.issuingAuthority} ({credential.issueYear})
                            </p>
                          </div>
                        </div>
                        {credential.verified && (
                          <span className="text-xs font-semibold text-emerald-800 bg-success-subtle px-2.5 py-0.5 rounded border border-emerald-200 shrink-0">
                            Đã xác thực
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground text-xs">
                    Chưa có chứng chỉ được công bố.
                  </p>
                )}
              </div>

              {doctor.treatedCases.length > 0 && (
                <Card className="bg-background rounded-xl border-border p-5 sm:p-6 space-y-3 shadow-none gap-0">
                  <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                    <ClipboardList className="size-4 text-primary shrink-0" aria-hidden="true" />
                    <span>Ca Bệnh Tiêu Biểu Đã Xử Lý</span>
                  </h2>
                  <ul className="space-y-2 text-xs text-foreground-secondary">
                    {doctor.treatedCases.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start gap-2.5 p-3 rounded-lg bg-surface-subtle border border-border"
                      >
                        <ClipboardList className="size-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="leading-snug font-medium">
                          {item.summary}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              <Card className="bg-background rounded-xl border-border p-5 sm:p-6 space-y-4 shadow-none gap-0">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                  <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                    <HeartHandshake className="size-5 text-primary shrink-0" aria-hidden="true" />
                    <span>Phạm Vi Chăm Sóc</span>
                  </h2>
                  <Badge variant="outline" className="text-xs text-emerald-800 bg-success-subtle px-2.5 py-0.5 rounded-md font-semibold border-emerald-200">
                    Chính sách nền tảng
                  </Badge>
                </div>

                {hasCareModel ? (
                  <div className="space-y-4">
                    {doctor.careModel.serviceModes.length > 0 && (
                      <div
                        className={`grid grid-cols-1 gap-3 ${
                          doctor.careModel.serviceModes.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                        }`}
                      >
                        {doctor.careModel.serviceModes.map((item) => (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl border border-border bg-surface-subtle space-y-2 hover:border-primary/40 transition-colors"
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-primary text-on-primary flex items-center justify-center shrink-0">
                                {renderServiceModeIcon(item.icon)}
                              </div>
                              <h3 className="font-bold text-foreground text-sm leading-snug">
                                {item.title}
                              </h3>
                            </div>
                            <p className="text-xs sm:text-sm text-foreground-secondary leading-relaxed">
                              {item.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {doctor.careModel.commitments.length > 0 && (
                      <ul className="space-y-2.5 text-xs sm:text-sm text-foreground-secondary">
                        {doctor.careModel.commitments.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-subtle border border-border"
                          >
                            {renderCommitmentIcon(item.icon)}
                            <div className="space-y-0.5">
                              <p className="font-semibold text-foreground">
                                {item.title}
                              </p>
                              <p className="text-foreground-secondary leading-relaxed">
                                {item.description}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    Chưa có thông tin phạm vi chăm sóc.
                  </p>
                )}
              </Card>

              <DoctorReviewsSection
                doctorId={doctor.id}
                ratingAvg={doctor.stats.ratingAvg}
                totalReviews={doctor.stats.totalReviews}
                summaryOnly
                title="Điểm đánh giá trung bình"
                subtitle="Điểm trung bình từ các hộ gia đình đã khám cùng bác sĩ."
              />
            </div>

            <div id="doctor-package-selector" className="lg:col-span-4 lg:sticky lg:top-20 scroll-mt-24">
              <DoctorPackageSelector
                doctorId={doctor.id}
                doctorName={fullTitle}
                isAvailable={doctor.isAvailable}
                isQuotaFull={doctor.isQuotaFull}
                remainingSlots={doctor.remainingSlots}
                facilityId={doctor.facility?.id ?? null}
                carePackages={doctor.carePackages}
                juniorAlternatives={doctor.juniorAlternatives}
                lowerPricePackages={doctor.lowerPricePackages}
                initialPackageCode={initialPackageCode}
                initialMembers={initialMembers}
                onSelectionChange={setStickySelection}
              />
            </div>
          </div>
        </section>
      </main>

      {primaryPackage && (
        <div
          data-testid="doctor-sticky-mobile-bar"
          className="fixed bottom-[68px] inset-x-0 z-40 md:hidden bg-background/95 backdrop-blur-sm border-t border-border px-4 py-2 shadow-glass flex items-center justify-between gap-3"
        >
          {!doctor.isQuotaFull && doctor.isAvailable ? (
            <>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground truncate">
                  {stickySelection
                    ? `${stickySelection.packageName} · ${stickySelection.memberCount} người`
                    : `${primaryPackage.packageName} (${primaryPackage.durationMonths} tháng)`}
                </p>
                <p className="text-sm font-bold text-primary tabular-nums">
                  {stickySelection
                    ? stickySelection.formattedTotal
                    : primaryPackage.formattedPrice ?? `${primaryPackage.basePrice.toLocaleString('vi-VN')}đ`}
                </p>
              </div>
              <a
                href="#doctor-package-selector"
                className="shrink-0 px-4 py-2 min-h-11 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold inline-flex items-center justify-center transition-colors"
              >
                Chọn gói &amp; Đặt lịch
              </a>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-warning-text truncate">
                  {doctor.isQuotaFull ? 'Bác sĩ đã kín lịch' : 'Tạm ngừng nhận hợp đồng'}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  Có gợi ý bác sĩ thay thế phù hợp
                </p>
              </div>
              <a
                href="#doctor-package-selector"
                className="shrink-0 px-4 py-2 min-h-11 rounded-lg border border-primary bg-background hover:bg-primary-soft text-primary text-xs font-semibold inline-flex items-center justify-center transition-colors"
              >
                Xem bác sĩ gợi ý
              </a>
            </>
          )}
        </div>
      )}

      <LandingFooter />
    </div>
  );
}

interface FacilityDoctorCard {
  id: string;
  name: string;
  title: string;
  specialty: string;
  avatarUrl: string;
}

function toFacilityDoctorCard(d: FacilityFeaturedDoctor): FacilityDoctorCard {
  const rawAvatar = (d.avatarUrl || '').trim();
  return {
    id: d.id,
    name: d.doctorName || d.fullName || d.name || 'Bác sĩ',
    title: d.academicTitle || d.title || 'BS',
    specialty: d.specialty || 'Chuyên khoa',
    avatarUrl: rawAvatar.includes('/images/medsev/') ? '' : rawAvatar,
  };
}

export interface DoctorDetailViewProps {
  id?: string;
  type?: 'doctor' | 'facility';
  onBack?: () => void;
  initialDoctor?: PublicDoctorDetailDto | null;
  initialFacility?: Facility | null;
  /** Mã gói đã chọn từ `/doctors?packageId=...` để pre-select `DoctorPackageSelector`. */
  initialPackageCode?: string | null;
  initialMembers?: number | null;
}

function FacilityDetailViewInner({
  id = 'fac-01',
  initialFacility,
  onBack,
}: DoctorDetailViewProps) {
  const facilityId = initialFacility?.id ?? id;

  const [facilityDoctors, setFacilityDoctors] = useState<FacilityDoctorCard[]>(() =>
    initialFacility?.featuredDoctors && initialFacility.featuredDoctors.length > 0
      ? initialFacility.featuredDoctors.map(toFacilityDoctorCard)
      : [],
  );
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(
    () => !(initialFacility?.featuredDoctors && initialFacility.featuredDoctors.length > 0),
  );
  const [doctorsError, setDoctorsError] = useState<string | null>(null);
  const [doctorsReloadTick, setDoctorsReloadTick] = useState(0);
  const [facilityImgError, setFacilityImgError] = useState(false);
  const [failedDoctorAvatars, setFailedDoctorAvatars] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let isMounted = true;
    if (!initialFacility) {
      setFacilityDoctors([]);
      setIsLoadingDoctors(false);
      setDoctorsError(null);
      return;
    }

    if (initialFacility.featuredDoctors && initialFacility.featuredDoctors.length > 0) {
      setFacilityDoctors(initialFacility.featuredDoctors.map(toFacilityDoctorCard));
      setIsLoadingDoctors(false);
      setDoctorsError(null);
      return;
    }

    setIsLoadingDoctors(true);
    setDoctorsError(null);

    try {
      const req = publicApi.getDoctors?.({ facilityId });
      if (req && typeof req.then === 'function') {
        req
          .then((res) => {
            if (!isMounted) return;
            const items = res?.items || [];
            setFacilityDoctors(
              items.map((doc) => {
                const rawAvatar = (doc.avatarUrl || '').trim();
                return {
                  id: doc.id,
                  name: doc.doctorName || doc.fullName || 'Bác sĩ',
                  title: doc.academicTitle || 'BS',
                  specialty: doc.specialty || 'Đa khoa',
                  avatarUrl: rawAvatar.includes('/images/medsev/') ? '' : rawAvatar,
                };
              })
            );
          })
          .catch(() => {
            if (!isMounted) return;
            setFacilityDoctors([]);
            setDoctorsError('Không thể tải danh sách bác sĩ trực thuộc lúc này.');
          })
          .finally(() => {
            if (isMounted) setIsLoadingDoctors(false);
          });
      } else {
        setIsLoadingDoctors(false);
      }
    } catch {
      setIsLoadingDoctors(false);
    }

    return () => {
      isMounted = false;
    };
  }, [facilityId, initialFacility, doctorsReloadTick]);

  if (!initialFacility) {
    return (
      <div className="min-h-screen bg-canvas text-foreground font-sans antialiased flex flex-col justify-between">
        <LandingHeader />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full bg-background rounded-xl border border-border p-8 text-center space-y-3 shadow-xs">
            <div className="size-12 rounded-full bg-primary-soft text-primary flex items-center justify-center mx-auto">
              <Building2 className="size-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-foreground">Không tìm thấy thông tin cơ sở y tế</h1>
            <p className="text-sm text-muted-foreground">
              Cơ sở y tế này chưa được kích hoạt hoặc không tồn tại trên hệ thống.
            </p>
            <Button asChild size="lg" className="min-h-11 sm:min-h-10">
              <Link href="/facilities">Quay lại danh sách cơ sở y tế</Link>
            </Button>
          </div>
        </main>
        <LandingFooter />
      </div>
    );
  }

  const facility = initialFacility;
  const rawHotline = (facility.hotline || facility.phone || '').trim();
  const hasRealHotline = Boolean(rawHotline && /\d/.test(rawHotline));
  const activeDoctorsCount =
    typeof facility.totalActiveDoctors === 'number'
      ? facility.totalActiveDoctors
      : facilityDoctors.length;
  const specialtiesCount = facility.specialties?.length ?? 0;
  const showFacilityImage =
    Boolean(facility.imageUrl) &&
    !facility.imageUrl.includes('/images/medsev/') &&
    !facilityImgError;

  return (
    <div className="min-h-screen bg-canvas text-foreground font-sans antialiased flex flex-col justify-between pb-20 md:pb-0 selection:bg-primary-soft selection:text-primary-deep">
      <LandingHeader />

      <main className="flex-1 pb-16">
        <section className="bg-background border-b border-border py-3">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
              <Link
                href="/"
                className="hover:text-primary transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                Trang chủ
              </Link>
              <span className="text-border-strong" aria-hidden="true">/</span>
              {onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  className="hover:text-primary transition-colors cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  Cơ sở y tế đối tác
                </button>
              ) : (
                <Link
                  href="/facilities"
                  className="hover:text-primary transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  Cơ sở y tế đối tác
                </Link>
              )}
              <span className="text-border-strong" aria-hidden="true">/</span>
              <span aria-current="page" className="font-semibold text-foreground line-clamp-1">
                {facility.name}
              </span>
            </nav>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-background rounded-xl border border-border p-5 sm:p-6 shadow-xs">
                <div className="flex flex-col sm:flex-row items-start gap-4">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-primary-soft border border-border shrink-0 relative flex items-center justify-center text-primary">
                    {showFacilityImage ? (
                      <img
                        src={facility.imageUrl}
                        alt={facility.name}
                        onError={() => setFacilityImgError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Building2 className="size-10" aria-hidden="true" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="border-primary/20 bg-primary-soft text-primary text-xs font-semibold">
                        {facility.tier || 'Cơ sở chuẩn Bộ Y Tế'}
                      </Badge>
                      <Badge variant="outline" className="border-success/25 bg-success-subtle text-success text-xs font-semibold">
                        {facility.status === 'ACTIVE' ? 'Đối tác bảo trợ chính thức' : (facility.status || 'Đang hoạt động')}
                      </Badge>
                    </div>

                    <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight text-balance">
                      {facility.name}
                    </h1>

                    <p className="text-xs sm:text-sm text-foreground-secondary flex items-start gap-1.5">
                      <MapPin className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{facility.address}</span>
                    </p>
                    {(facility.license_number || facility.tax_code) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-muted-foreground">
                        {facility.license_number && (
                          <span>
                            Giấy phép KCB:{' '}
                            <strong className="text-foreground font-medium">
                              {facility.license_number}
                            </strong>
                          </span>
                        )}
                        {facility.license_number && facility.tax_code && (
                          <span aria-hidden="true">•</span>
                        )}
                        {facility.tax_code && (
                          <span>
                            Mã số thuế:{' '}
                            <strong className="text-foreground font-medium tabular-nums">
                              {facility.tax_code}
                            </strong>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-4 mt-4 border-t border-border text-center text-xs">
                  <div className="p-2.5 rounded-lg bg-surface-subtle border border-border/60">
                    <span className="text-muted-foreground block text-xs font-semibold">Bác sĩ liên kết</span>
                    <strong className="text-foreground text-sm tabular-nums mt-0.5 block">
                      {activeDoctorsCount} bác sĩ
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface-subtle border border-border/60">
                    <span className="text-muted-foreground block text-xs font-semibold">Chuyên khoa</span>
                    <strong className="text-foreground text-sm tabular-nums mt-0.5 block">
                      {specialtiesCount > 0 ? `${specialtiesCount} chuyên khoa` : 'Đang cập nhật'}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface-subtle border border-border/60">
                    <span className="text-muted-foreground block text-xs font-semibold">Phạm vi hợp tác</span>
                    <strong className="text-primary text-sm mt-0.5 block">
                      Hợp đồng gia đình
                    </strong>
                  </div>
                </div>
              </div>

              {/* Affiliated Doctors Section */}
              <div id="facility-doctors" className="bg-background rounded-xl border border-border p-5 sm:p-6 space-y-4 shadow-xs scroll-mt-24">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                      <Users className="size-5 text-primary shrink-0" aria-hidden="true" />
                      <span>Đội Ngũ Bác Sĩ Trực Thuộc {facility.name}</span>
                    </h2>
                    <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                      Chọn bác sĩ gia đình phụ trách chăm sóc dài hạn và ký hợp đồng 4 bên cùng gia đình bạn.
                    </p>
                  </div>
                  <Badge variant="outline" className="border-primary/20 bg-primary-soft text-primary text-xs font-semibold tabular-nums shrink-0">
                    {activeDoctorsCount} Bác sĩ chính quy
                  </Badge>
                </div>

                {isLoadingDoctors ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
                    {[1, 2].map((i) => (
                      <div key={i} className="p-3 rounded-xl border border-border bg-muted animate-pulse h-24" />
                    ))}
                  </div>
                ) : doctorsError ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-destructive/20 bg-destructive-subtle p-5 text-center space-y-3"
                  >
                    <p className="text-sm text-destructive font-medium">{doctorsError}</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDoctorsReloadTick((prev) => prev + 1)}
                      className="min-h-11 sm:min-h-9"
                    >
                      Thử lại
                    </Button>
                  </div>
                ) : facilityDoctors.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-surface-subtle p-6 text-center text-xs sm:text-sm text-muted-foreground">
                    Cơ sở y tế hiện chưa có bác sĩ nào đang hoạt động trên hệ thống.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {facilityDoctors.map((doc) => {
                      const showAvatar = Boolean(doc.avatarUrl) && !failedDoctorAvatars[doc.id];
                      return (
                        <div
                          key={doc.id}
                          className="p-4 rounded-xl border border-border bg-surface-subtle/50 hover:border-primary/50 hover:bg-background transition-all flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-14 h-14 rounded-lg overflow-hidden bg-primary-soft border border-border shrink-0 flex items-center justify-center text-primary">
                              {showAvatar ? (
                                <img
                                  src={doc.avatarUrl}
                                  alt={doc.name}
                                  onError={() =>
                                    setFailedDoctorAvatars((prev) => ({ ...prev, [doc.id]: true }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <User className="size-6" aria-hidden="true" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-xs font-semibold text-primary block truncate">{doc.title}</span>
                              <h3 className="text-sm font-bold text-foreground truncate">{doc.name}</h3>
                              <p className="text-xs text-muted-foreground truncate mt-0.5">{doc.specialty}</p>
                            </div>
                          </div>

                          <Link
                            href={'/doctors/' + doc.id}
                            className="w-full min-h-11 sm:min-h-9 px-3 rounded-lg bg-primary-soft hover:bg-primary text-primary hover:text-on-primary text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                          >
                            <span>Hồ sơ &amp; Đặt khám</span>
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Specialties */}
              <div className="bg-background rounded-xl border border-border p-5 sm:p-6 space-y-4 shadow-xs">
                <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                  <BriefcaseMedical className="size-5 text-primary shrink-0" aria-hidden="true" />
                  <span>Chuyên Khoa Hiện Có</span>
                </h2>

                {facility.specialties && facility.specialties.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {facility.specialties.map((spec, idx) => (
                      <div key={idx} className="p-2.5 bg-surface-subtle rounded-lg border border-border/70 flex items-center gap-2 text-xs sm:text-sm text-foreground-secondary font-medium">
                        <CheckCircle2 className="size-4 text-primary shrink-0" aria-hidden="true" />
                        <span>{spec}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs sm:text-sm text-muted-foreground bg-surface-subtle rounded-lg border border-dashed border-border p-3">
                    Danh sách chuyên khoa đang được cập nhật theo đội ngũ bác sĩ trực thuộc.
                  </p>
                )}
              </div>
            </div>

            {/* Right Column: Family Care CTA & Contact Card */}
            <div className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
              <div className="bg-background rounded-xl border border-border p-5 sm:p-6 shadow-xs space-y-4">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-primary block">
                    Chăm sóc gia đình FamiDoc
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-foreground">
                    Kết Nối Bác Sĩ &amp; Liên Hệ
                  </h2>
                </div>

                {facilityDoctors.length > 0 ? (
                  <a
                    href="#facility-doctors"
                    className="w-full min-h-11 px-4 rounded-xl bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors flex items-center justify-center gap-2 shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <Stethoscope className="size-4" aria-hidden="true" />
                    <span>Chọn bác sĩ gia đình tại cơ sở</span>
                  </a>
                ) : (
                  <Link
                    href="/packages"
                    className="w-full min-h-11 px-4 rounded-xl bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors flex items-center justify-center gap-2 shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <Stethoscope className="size-4" aria-hidden="true" />
                    <span>Xem gói Bác sĩ Gia đình</span>
                  </Link>
                )}

                {hasRealHotline ? (
                  <a
                    href={'tel:' + rawHotline.replace(/[^0-9+]/g, '')}
                    className="w-full min-h-11 sm:min-h-10 px-4 rounded-xl border border-border-strong hover:bg-muted bg-background text-foreground font-semibold text-sm transition-colors flex items-center justify-center gap-2 tabular-nums focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <Phone className="size-4 text-primary shrink-0" aria-hidden="true" />
                    <span>Hotline: {rawHotline}</span>
                  </a>
                ) : (
                  <div className="w-full py-2.5 px-3 rounded-lg bg-surface-subtle border border-border text-xs text-muted-foreground flex items-center justify-center gap-1.5">
                    <Phone className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Hotline đang cập nhật</span>
                  </div>
                )}

                {facility.phone && facility.hotline && facility.phone !== facility.hotline && (
                  <div className="flex items-center justify-between text-xs text-foreground-secondary py-2 px-3 bg-surface-subtle rounded-lg border border-border">
                    <span className="text-muted-foreground">Số bàn hành chính:</span>
                    <a
                      href={`tel:${facility.phone.replace(/[^0-9+]/g, '')}`}
                      className="font-semibold text-foreground hover:text-primary tabular-nums"
                    >
                      {facility.phone}
                    </a>
                  </div>
                )}

                <div className="space-y-2.5 pt-3 border-t border-border text-xs sm:text-sm text-muted-foreground">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(facility.name + ' ' + facility.address)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-primary hover:underline font-medium min-h-11 sm:min-h-0 rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <Navigation className="size-4 shrink-0" aria-hidden="true" />
                    <span>Chỉ đường trên Google Maps</span>
                  </a>
                  {facility.email && (
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                      <a href={`mailto:${facility.email}`} className="text-primary hover:underline truncate">
                        {facility.email}
                      </a>
                    </div>
                  )}
                  {facility.websiteUrl && (
                    <div className="flex items-center gap-2 truncate">
                      <Globe className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                      <a href={facility.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline truncate">
                        {facility.websiteUrl.replace(/^https?:\/\//, '')}
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />

      {/* Sticky Mobile Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-background/95 backdrop-blur-md border-t border-border px-4 py-2.5 md:hidden flex items-center justify-between gap-2.5 shadow-lg">
        {facilityDoctors.length > 0 ? (
          <a
            href="#facility-doctors"
            className="flex-1 min-h-11 px-4 bg-primary hover:bg-primary-hover text-on-primary rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
          >
            <Stethoscope className="size-4" aria-hidden="true" />
            <span>Chọn bác sĩ ({activeDoctorsCount})</span>
          </a>
        ) : (
          <Link
            href="/packages"
            className="flex-1 min-h-11 px-4 bg-primary hover:bg-primary-hover text-on-primary rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
          >
            <Stethoscope className="size-4" aria-hidden="true" />
            <span>Xem gói gia đình</span>
          </Link>
        )}
        {hasRealHotline && (
          <a
            href={'tel:' + rawHotline.replace(/[^0-9+]/g, '')}
            className="min-h-11 px-4 border border-border-strong bg-background hover:bg-muted text-foreground rounded-lg text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 tabular-nums"
          >
            <Phone className="size-4 text-primary" aria-hidden="true" />
            <span>Gọi viện</span>
          </a>
        )}
      </div>
    </div>
  );
}

export function DoctorDetailView(props: DoctorDetailViewProps) {
  if (props.type === 'facility' || props.initialFacility) {
    return <FacilityDetailViewInner {...props} />;
  }
  return (
    <DoctorDetailViewInner
      initialDoctor={props.initialDoctor}
      initialPackageCode={props.initialPackageCode}
      initialMembers={props.initialMembers}
    />
  );
}
