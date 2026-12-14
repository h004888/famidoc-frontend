'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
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
  const doctor = initialDoctor;  const fullTitle = doctor.academicTitle
    ? `${doctor.academicTitle} ${doctor.doctorName}`
    : doctor.doctorName;
  const hasCareModel =
    doctor.careModel.serviceModes.length > 0 ||
    doctor.careModel.commitments.length > 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased flex flex-col justify-between selection:bg-blue-100 selection:text-blue-900">
      <LandingHeader />

      <main className="flex-1 pb-16">
        <section className="bg-white border-b border-slate-200 py-3">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs text-slate-500"
            >
              <Link href="/" className="hover:text-[#0046c0] transition-colors">
                Trang chủ
              </Link>
              <span className="text-slate-300">/</span>
              <Link
                href="/doctors"
                className="hover:text-[#0046c0] transition-colors"
              >
                Bác sĩ gia đình
              </Link>
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-800 line-clamp-1">
                {fullTitle}
              </span>
            </nav>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6">
                <div className="flex flex-col sm:flex-row items-start gap-5 sm:gap-6">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-slate-100 ring-1 ring-slate-200/80 shrink-0">
                    {doctor.avatarUrl ? (
                      <img
                        src={doctor.avatarUrl}
                        alt={doctor.doctorName}
                        onError={imageFallback()}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-slate-500 bg-slate-50">
                        {doctor.doctorName.charAt(0)}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 w-full space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                      <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-[-0.02em] leading-snug break-words">
                          {fullTitle}
                        </h1>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-sm">
                          <p className="font-semibold text-[#0037c1]">
                            {doctor.specialty}
                          </p>
                          <span className="text-slate-300" aria-hidden="true">•</span>
                          <span className="inline-flex items-center gap-1.5 text-slate-700">
                            <span className="material-symbols-outlined text-[#0037c1] text-[17px] shrink-0">
                              workspace_premium
                            </span>
                            <span>
                              Kinh nghiệm:{' '}
                              <span className="font-semibold text-slate-900 tabular-nums">
                                {doctor.stats.experienceYears} năm
                              </span>
                            </span>
                          </span>
                        </div>
                        <DoctorTierBadges
                          facilityTier={doctor.facilityTier}
                          doctorGroup={doctor.doctorGroup}
                          policy={policy}
                          className="mt-2 !justify-start"
                        />
                      </div>

                      <span
                        data-testid="doctor-detail-slot-badge"
                        className={`inline-flex items-center gap-1.5 self-start shrink-0 text-xs font-semibold tabular-nums px-3 py-1 rounded-full border ${
                          doctor.isQuotaFull || !doctor.isAvailable
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-[#03864b] border-emerald-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            doctor.isQuotaFull || !doctor.isAvailable
                              ? 'bg-amber-500'
                              : 'bg-[#03864b] animate-pulse'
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
                      <div className="pt-3 border-t border-slate-100 flex flex-col gap-2 text-xs sm:text-sm text-slate-600">
                        <div className="flex items-start gap-2">
                          <span className="material-symbols-outlined text-slate-500 text-[18px] shrink-0 mt-0.5">
                            domain
                          </span>
                          <span className="font-medium text-slate-800">
                            {doctor.facility.facilityName}
                          </span>
                        </div>
                        <div className="flex items-start gap-2">
                          <span className="material-symbols-outlined text-slate-500 text-[18px] shrink-0 mt-0.5">
                            location_on
                          </span>
                          <span className="leading-relaxed">{doctor.facility.address}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0046c0] text-lg">
                    person
                  </span>
                  <span>Giới thiệu</span>
                </h2>
                {doctor.bio ? (
                  <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">
                    {doctor.bio}
                  </p>
                ) : (
                  <p className="text-slate-500 text-xs">
                    Chưa có thông tin giới thiệu.
                  </p>
                )}
              </div>

              <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0046c0] text-lg">
                    school
                  </span>
                  <span>Chứng Chỉ &amp; Bằng Cấp</span>
                </h2>

                {doctor.credentials.length > 0 ? (
                  <ul className="space-y-2 text-xs text-slate-700">
                    {doctor.credentials.map((credential) => (
                      <li
                        key={credential.id}
                        className="flex items-start justify-between gap-2 p-2.5 rounded-md bg-slate-50 border border-slate-100"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="material-symbols-outlined text-[#0046c0] text-base shrink-0 mt-0.5">
                            verified
                          </span>
                          <div>
                            <p className="font-semibold text-slate-800">
                              {credential.typeLabel}
                            </p>
                            <p className="text-slate-600">
                              {credential.issuingAuthority} ({credential.issueYear})
                            </p>
                          </div>
                        </div>
                        {credential.verified && (
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 shrink-0">
                            Đã xác thực
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500 text-xs">
                    Chưa có chứng chỉ được công bố.
                  </p>
                )}
              </div>

              <Card className="bg-white rounded-lg border-slate-200 p-5 space-y-2 shadow-none gap-0">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0046c0] text-lg">
                    clinical_notes
                  </span>
                  <span>Ca Bệnh Tiêu Biểu Đã Xử Lý</span>
                </h2>
                {doctor.treatedCases.length > 0 ? (
                  <ul className="space-y-2 text-xs text-slate-700">
                    {doctor.treatedCases.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start gap-2.5 p-2.5 rounded-md bg-slate-50 border border-slate-100"
                      >
                        <span className="material-symbols-outlined text-emerald-600 text-base shrink-0 mt-0.5">
                          clinical_notes
                        </span>
                        <span className="leading-snug font-medium">
                          {item.summary}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500 text-xs">
                    Chưa có ca bệnh tiêu biểu được công bố.
                  </p>
                )}
              </Card>

              <Card className="bg-white rounded-xl border-slate-200 p-5 sm:p-6 space-y-4 shadow-none gap-0">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#0046c0] text-xl">
                      home_health
                    </span>
                    <span>Phạm Vi Chăm Sóc</span>
                  </h2>
                  <Badge variant="outline" className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md font-semibold border-emerald-200/80">
                    Chính sách nền tảng
                  </Badge>
                </div>

                {hasCareModel ? (
                  <div className="space-y-4">
                    {doctor.careModel.serviceModes.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {doctor.careModel.serviceModes.map((item) => (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/70 space-y-2 hover:border-blue-200 transition-colors"
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-[#0046c0] text-white flex items-center justify-center shrink-0">
                                <span className="material-symbols-outlined text-base">
                                  {item.icon || 'home'}
                                </span>
                              </div>
                              <h3 className="font-bold text-slate-900 text-sm leading-snug">
                                {item.title}
                              </h3>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                              {item.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {doctor.careModel.commitments.length > 0 && (
                      <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
                        {doctor.careModel.commitments.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70"
                          >
                            <span className="material-symbols-outlined text-emerald-600 text-lg shrink-0 mt-0.5">
                              {item.icon || 'verified_user'}
                            </span>
                            <div className="space-y-0.5">
                              <p className="font-semibold text-slate-900">
                                {item.title}
                              </p>
                              <p className="text-slate-600 leading-relaxed">
                                {item.description}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-slate-500 text-sm">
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

            <div className="lg:col-span-4 lg:sticky lg:top-20">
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
              />
            </div>
          </div>
        </section>
      </main>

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

const FACILITY_FALLBACK_IMAGE = '/images/medsev/home-one/4.jpg';
const DOCTOR_FALLBACK_IMAGE = '/images/medsev/home-one/doctor/1.jpg';

function toFacilityDoctorCard(d: FacilityFeaturedDoctor): FacilityDoctorCard {
  return {
    id: d.id,
    name: d.doctorName || d.fullName || d.name || 'Bác sĩ',
    title: d.academicTitle || d.title || 'BS',
    specialty: d.specialty || 'Chuyên khoa',
    avatarUrl: d.avatarUrl || DOCTOR_FALLBACK_IMAGE,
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

  useEffect(() => {
    let isMounted = true;
    if (!initialFacility) {
      setFacilityDoctors([]);
      setIsLoadingDoctors(false);
      return;
    }

    if (initialFacility.featuredDoctors && initialFacility.featuredDoctors.length > 0) {
      setFacilityDoctors(initialFacility.featuredDoctors.map(toFacilityDoctorCard));
      setIsLoadingDoctors(false);
      return;
    }

    try {
      const req = publicApi.getDoctors?.({ facilityId });
      if (req && typeof req.then === 'function') {
        req
          .then((res) => {
            if (!isMounted) return;
            const items = res?.items || [];
            setFacilityDoctors(
              items.map((doc) => ({
                id: doc.id,
                name: doc.doctorName || doc.fullName || 'Bác sĩ',
                title: doc.academicTitle || 'BS',
                specialty: doc.specialty || 'Đa khoa',
                avatarUrl: doc.avatarUrl || DOCTOR_FALLBACK_IMAGE,
              }))
            );
          })
          .catch(() => {
            if (!isMounted) return;
            setFacilityDoctors([]);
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
  }, [facilityId, initialFacility]);

  if (!initialFacility) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased flex flex-col justify-between">
        <LandingHeader />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3 shadow-xs">
            <span className="material-symbols-outlined text-4xl text-slate-400">local_hospital</span>
            <h1 className="text-lg font-bold text-slate-900">Không tìm thấy thông tin cơ sở y tế</h1>
            <p className="text-xs text-slate-500">
              Cơ sở y tế này chưa được kích hoạt hoặc không tồn tại trên hệ thống.
            </p>
            <Link
              href="/facilities"
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0046c0] text-white text-xs font-semibold hover:bg-[#003899]"
            >
              Quay lại danh sách cơ sở y tế
            </Link>
          </div>
        </main>
        <LandingFooter />
      </div>
    );
  }

  const facility = initialFacility;
  const hotline = facility.hotline || facility.phone || '1900 6868';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased flex flex-col justify-between selection:bg-blue-100 selection:text-blue-900">
      <LandingHeader />

      <main className="flex-1 pb-16">
        <section className="bg-white border-b border-slate-200 py-3">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500">
              <Link href="/" className="hover:text-[#0046c0] transition-colors">
                Trang chủ
              </Link>
              <span className="text-slate-300">/</span>
              {onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  className="hover:text-[#0046c0] transition-colors cursor-pointer"
                >
                  Cơ sở y tế đối tác
                </button>
              ) : (
                <Link href="/facilities" className="hover:text-[#0046c0] transition-colors">
                  Cơ sở y tế đối tác
                </Link>
              )}
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-800 line-clamp-1">
                {facility.name}
              </span>
            </nav>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
                <div className="flex flex-col sm:flex-row items-start gap-4">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-md overflow-hidden bg-slate-100 border border-slate-200 shrink-0 relative flex items-center justify-center">
                    <img
                      src={facility.imageUrl || FACILITY_FALLBACK_IMAGE}
                      alt={facility.name}
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.src.endsWith(FACILITY_FALLBACK_IMAGE)) {
                          img.src = FACILITY_FALLBACK_IMAGE;
                        }
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold">
                        {facility.tier || 'Cơ sở chuẩn Bộ Y Tế'}
                      </Badge>
                      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold">
                        {facility.status === 'ACTIVE' ? 'Đối tác bảo trợ chính thức' : (facility.status || 'Đang hoạt động')}
                      </Badge>
                    </div>

                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                      {facility.name}
                    </h1>
                    {facility.type && (
                      <p className="text-xs sm:text-sm font-semibold text-[#0046c0] mt-0.5">
                        {facility.type}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-slate-400 text-sm">domain</span>
                        <span className="font-medium text-slate-800">{facility.address}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-slate-400 text-sm">location_on</span>
                        <span>{facility.city}</span>
                      </div>
                    </div>

                    {(facility.license_number || facility.tax_code) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-slate-500">
                        {facility.license_number && (
                          <span>Giấy phép KCB: <strong className="text-slate-700 font-medium">{facility.license_number}</strong></span>
                        )}
                        {facility.license_number && facility.tax_code && <span>•</span>}
                        {facility.tax_code && (
                          <span>Mã số thuế: <strong className="text-slate-700 font-medium">{facility.tax_code}</strong></span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-4 mt-4 border-t border-slate-100 text-center text-xs">
                  <div className="p-2 rounded bg-slate-50">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Hạng cơ sở y tế</span>
                    <strong className="text-slate-900">
                      {facility.facilityTierName || facility.tier || facility.type || 'Cơ sở đối tác'}
                    </strong>
                  </div>
                  <div className="p-2 rounded bg-slate-50">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Bác sĩ liên kết</span>
                    <strong className="text-slate-900 tabular-nums">
                      {typeof facility.totalActiveDoctors === 'number'
                        ? facility.totalActiveDoctors
                        : facilityDoctors.length}{' '}
                      bác sĩ
                    </strong>
                  </div>
                  <div className="p-2 rounded bg-slate-50">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Trạng thái đối tác</span>
                    <strong className="text-emerald-700">
                      {facility.status === 'ACTIVE' ? 'Đang hoạt động' : (facility.status || 'Đang hoạt động')}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Affiliated Doctors Section */}
              <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                      <span className="material-symbols-outlined text-primary text-xl">groups</span>
                      <span>Đội Ngũ Bác Sĩ Trực Thuộc {facility.name}</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Đội ngũ bác sĩ chuyên khoa, bác sĩ gia đình đang tiếp nhận bệnh nhân và thăm khám định kỳ.
                    </p>
                  </div>
                  <Badge variant="outline" className="border-blue-200 bg-blue-50 text-primary text-xs font-semibold">
                    {facilityDoctors.length} Bác sĩ chính quy
                  </Badge>
                </div>

                {isLoadingDoctors ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
                    {[1, 2].map((i) => (
                      <div key={i} className="p-3 rounded-lg border border-slate-200 bg-slate-50 animate-pulse h-20" />
                    ))}
                  </div>
                ) : facilityDoctors.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                    Cơ sở y tế hiện chưa có bác sĩ nào đang hoạt động trên hệ thống.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {facilityDoctors.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-primary/70 hover:shadow-xs transition-all flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-14 h-14 rounded-md overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                            <img
                              src={doc.avatarUrl}
                              alt={doc.name}
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.src.endsWith(DOCTOR_FALLBACK_IMAGE)) {
                                  img.src = DOCTOR_FALLBACK_IMAGE;
                                }
                              }}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <span className="text-[10px] font-semibold text-primary block truncate">{doc.title}</span>
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">{doc.name}</h3>
                            <p className="text-xs text-slate-600 truncate mt-0.5">{doc.specialty}</p>
                          </div>
                        </div>

                        <Link
                          href={'/doctors/' + doc.id}
                          className="w-full py-1.5 px-3 rounded-md bg-slate-100 hover:bg-primary hover:text-white text-slate-700 text-xs font-semibold transition-colors text-center"
                        >
                          Hồ sơ & Đặt khám
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Specialties */}
              <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-4 shadow-xs">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-lg">medical_services</span>
                  <span>Chuyên Khoa Hiện Có</span>
                </h2>

                {facility.specialties && facility.specialties.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {facility.specialties.map((spec, idx) => (
                      <div key={idx} className="p-2.5 bg-slate-50 rounded-md border border-slate-100 flex items-center gap-2 text-xs text-slate-800 font-medium">
                        <span className="material-symbols-outlined text-sm text-primary">check_circle</span>
                        <span>{spec}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 bg-slate-50 rounded-md border border-dashed border-slate-200 p-3">
                    Danh sách chuyên khoa đang được cập nhật theo đội ngũ bác sĩ trực thuộc.
                  </p>
                )}
              </div>
            </div>

            {/* Right Column: Contact & Hotline Card */}
            <div className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
              <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-primary uppercase tracking-wider block">
                    Tiếp nhận cấp cứu & Khám bệnh
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    Tổng Đài Hỗ Trợ 24/7
                  </h3>
                </div>

                <a
                  href={'tel:' + hotline.replace(/\s+/g, '')}
                  className="w-full py-3 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 shadow-xs"
                >
                  <span className="material-symbols-outlined text-lg">call</span>
                  <span>Hotline: {facility.hotline || facility.phone || '1900 6868'}</span>
                </a>

                {facility.phone && facility.hotline && facility.phone !== facility.hotline && (
                  <div className="flex items-center justify-between text-xs text-slate-600 py-1.5 px-3 bg-slate-50 rounded-md border border-slate-100">
                    <span className="text-slate-500">Số bàn hành chính:</span>
                    <a href={`tel:${facility.phone.replace(/\s+/g, '')}`} className="font-semibold text-slate-800 hover:text-[#0046c0]">
                      {facility.phone}
                    </a>
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-slate-400 text-sm shrink-0 mt-0.5">location_on</span>
                    <span>{facility.address}</span>
                  </div>
                  {facility.email && (
                    <div className="flex items-center gap-2 truncate">
                      <span className="material-symbols-outlined text-base text-slate-400 shrink-0">mail</span>
                      <a href={`mailto:${facility.email}`} className="text-[#0046c0] hover:underline truncate">
                        {facility.email}
                      </a>
                    </div>
                  )}
                  {facility.websiteUrl && (
                    <div className="flex items-center gap-2 truncate">
                      <span className="material-symbols-outlined text-base text-slate-400 shrink-0">language</span>
                      <a href={facility.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-[#0046c0] hover:underline truncate">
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
      <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 p-2.5 md:hidden flex items-center justify-between gap-3 shadow-lg">
        <div className="min-w-0 flex-1">
          <span className="text-[10px] text-slate-500 block uppercase font-medium truncate">{facility.name}</span>
          <span className="font-bold text-xs text-red-600 tabular-nums flex items-center gap-1">
            <span className="material-symbols-outlined text-sm">call</span>
            <span>{hotline}</span>
          </span>
        </div>
        <a
          href={'tel:' + hotline.replace(/\s+/g, '')}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-bold transition-colors shrink-0 shadow-xs flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-sm">call</span>
          <span>Gọi viện</span>
        </a>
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
