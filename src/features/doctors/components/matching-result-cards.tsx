'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import type {
  DoctorPriceGroup,
  FacilityTier,
  MatchedDoctorAlternativeDto,
  MatchedDoctorPreviewDto,
} from '@/lib/api';
import {
  quoteCarePackage,
  type CarePackageQuoteDto,
  doctorGroupLabel,
  facilityTierLabel,
} from '@/lib/api/pricing-policy.api';
import { formatDoctorSpecialties } from '@/lib/utils/doctor-display';
import { imageFallback } from '@/lib/utils/image-fallback';

interface MatchingResultTopCardProps {
  matchedResult: MatchedDoctorPreviewDto;
  careCategories: string[];
  effectiveDistrictArea: string;
  topQuote: CarePackageQuoteDto | null;
  topQuoteStatus: 'loading' | 'ready' | 'error';
  onReset: () => void;
}

export function MatchingResultTopCard({
  matchedResult,
  careCategories,
  effectiveDistrictArea,
  topQuote,
  topQuoteStatus,
  onReset,
}: MatchingResultTopCardProps) {
  const topTierSurcharge = topQuote?.pricing.doctorSurchargeTotalVnd ?? 0;
  const fitPercent = Math.round(matchedResult.scores.jevFitScore * 100);

  return (
    <div
      data-testid="matching-top1-card"
      className="bg-white rounded-2xl border-2 border-[#0037c1]/25 p-6 sm:p-8 shadow-md space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0037c1]">
          <span className="material-symbols-outlined text-base material-symbols-filled">
            star
          </span>
          <span>Bác sĩ phù hợp nhất với gia đình bạn (Top 1)</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="bg-blue-50 text-[#0037c1] border-blue-200 text-xs font-semibold tabular-nums"
          >
            {fitPercent}% phù hợp
          </Badge>
          <Badge
            variant="outline"
            className="bg-emerald-50 text-[#03864b] border-emerald-200 text-xs font-semibold"
          >
            Còn {matchedResult.doctor.remainingSlots}/{matchedResult.doctor.maxPanelCapacity} chỗ
          </Badge>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start gap-5">
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-slate-100 ring-1 ring-slate-200 shrink-0">
          {matchedResult.doctor.avatarUrl ? (
            <img
              src={matchedResult.doctor.avatarUrl}
              alt={matchedResult.doctor.doctorName}
              onError={imageFallback()}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-slate-500">
              {matchedResult.doctor.doctorName.charAt(0)}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
            {matchedResult.doctor.academicTitle
              ? `${matchedResult.doctor.academicTitle} `
              : ''}
            {matchedResult.doctor.doctorName}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <p className="font-semibold text-[#0037c1]">
              {formatDoctorSpecialties(matchedResult.doctor)} · {matchedResult.doctor.experienceYears} năm
              kinh nghiệm
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 tabular-nums">
              ★ {matchedResult.doctor.ratingAvg.toFixed(1)} ({matchedResult.doctor.totalReviews} đánh giá)
            </span>
          </div>
          <div className="text-xs sm:text-sm text-slate-600 space-y-1">
            <p className="flex items-start gap-1.5">
              <span className="material-symbols-outlined text-base text-slate-400 shrink-0 mt-0.5">
                domain
              </span>
              <span className="font-medium text-slate-800">
                {matchedResult.facility.facilityName}
              </span>
            </p>
            <p className="flex items-start gap-1.5">
              <span className="material-symbols-outlined text-base text-slate-400 shrink-0 mt-0.5">
                location_on
              </span>
              <span>{matchedResult.facility.address}</span>
            </p>
          </div>
        </div>
      </div>

      {matchedResult.rationale && (
        <div className="rounded-xl bg-blue-50/60 border border-blue-100 px-4 py-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
          <span className="font-semibold text-[#0037c1]">Lý do gợi ý: </span>
          {matchedResult.rationale}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
          So sánh độ phù hợp với nhu cầu gia đình
        </p>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="py-2.5 px-3.5 font-semibold w-[28%]">Tiêu chí</th>
                <th className="py-2.5 px-3.5 font-semibold w-[36%]">Gia đình bạn cần</th>
                <th className="py-2.5 px-3.5 font-semibold w-[36%]">Bác sĩ đáp ứng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {(matchedResult.comparisonRows && matchedResult.comparisonRows.length > 0
                ? matchedResult.comparisonRows
                : [
                    {
                      criterion: 'Nhu cầu sức khỏe',
                      familyNeed: careCategories.join(', ') || 'Chăm sóc gia đình',
                      doctorMatch: `Chuyên khoa ${formatDoctorSpecialties(matchedResult.doctor)}`,
                      isMatched: true,
                    },
                    {
                      criterion: 'Khu vực sống',
                      familyNeed: effectiveDistrictArea || 'Mọi khu vực',
                      doctorMatch: matchedResult.facility.address,
                      isMatched: true,
                    },
                    {
                      criterion: 'Học hàm / Học vị',
                      familyNeed:
                        matchedResult.requestedAcademicTitle || 'Linh hoạt phù hợp nhất',
                      doctorMatch: matchedResult.doctor.academicTitle || 'Bác sĩ',
                      isMatched: !matchedResult.relaxedAcademicTitle,
                    },
                    {
                      criterion: 'Lịch nhận hộ',
                      familyNeed: 'Cần tiếp nhận ngay',
                      doctorMatch: 'Đang còn lịch trống',
                      isMatched: true,
                    },
                  ]
              ).map((row) => (
                <tr key={row.criterion}>
                  <td className="py-2.5 px-3.5 font-semibold text-slate-800 align-top">
                    {row.criterion}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-600 align-top">
                    {row.familyNeed}
                  </td>
                  <td className="py-2.5 px-3.5 align-top">
                    <span className="inline-flex items-start gap-1.5 font-medium text-slate-900">
                      <span
                        className={`material-symbols-outlined text-base shrink-0 mt-0.5 ${
                          row.isMatched ? 'text-[#03864b]' : 'text-amber-600'
                        }`}
                        aria-hidden="true"
                      >
                        {row.isMatched ? 'check_circle' : 'info'}
                      </span>
                      <span>{row.doctorMatch}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div
        data-testid="matching-top1-price"
        className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 space-y-1 text-xs text-slate-700"
      >
        {topQuoteStatus === 'loading' ? (
          <span className="text-slate-500">Đang tính giá theo hạng của bác sĩ…</span>
        ) : topQuoteStatus === 'error' || !topQuote ? (
          <span className="font-semibold text-rose-700">
            Không tính được giá cho bác sĩ này. Vui lòng chọn bác sĩ khác hoặc thử lại.
          </span>
        ) : (
          <>
            <p>
              Tổng dự kiến gói {topQuote.members.requestedCount} thành viên:{' '}
              <span className="font-bold tabular-nums text-primary">
                {topQuote.pricing.totalPriceVnd.toLocaleString('vi-VN')}đ
              </span>
            </p>
            {topTierSurcharge > 0 && (
              <p className="text-slate-600">
                Phụ thu hạng ({facilityTierLabel(topQuote.pricing.facilityTier)} ·{' '}
                {doctorGroupLabel(topQuote.pricing.doctorGroup)}):{' '}
                <span className="font-semibold tabular-nums text-slate-800">
                  +{topTierSurcharge.toLocaleString('vi-VN')}đ
                </span>
              </p>
            )}
          </>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={onReset}
          className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
        >
          ← Chỉnh lại nhu cầu
        </button>
        <Link
          href={`/booking?matchSessionId=${encodeURIComponent(matchedResult.matchingSessionId)}`}
          className="px-6 py-3 rounded-xl bg-[#0037c1] hover:bg-[#002c9a] text-white text-xs sm:text-sm font-semibold text-center transition-colors shadow-xs"
        >
          Chọn bác sĩ này &amp; Tiếp tục đặt gói →
        </Link>
      </div>
    </div>
  );
}

interface MatchingAlternativeCardProps {
  alt: MatchedDoctorAlternativeDto;
  packageId: string;
  memberCount: number;
  matchingSessionId: string;
  facilityTier: FacilityTier;
  doctorGroup: DoctorPriceGroup;
}

export function MatchingAlternativeCard({
  alt,
  packageId,
  memberCount,
  matchingSessionId,
  facilityTier,
  doctorGroup,
}: MatchingAlternativeCardProps) {
  const [altQuote, setAltQuote] = useState<CarePackageQuoteDto | null>(null);

  useEffect(() => {
    let cancelled = false;
    quoteCarePackage(packageId, {
      doctorId: alt.doctor.id,
      facilityTier,
      doctorGroup,
      memberCount,
    })
      .then((q) => {
        if (!cancelled) setAltQuote(q);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [packageId, alt.doctor.id, facilityTier, doctorGroup, memberCount]);

  return (
    <div
      data-testid={`matching-alt-card-${alt.rank}`}
      className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col h-full gap-3.5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-[#0037c1]">
          #{alt.rank}
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#03864b] border border-emerald-200 tabular-nums">
          <span className="w-1.5 h-1.5 rounded-full bg-[#03864b]" />
          Còn {alt.doctor.remainingSlots} chỗ
        </span>
      </div>

      <div className="flex items-center gap-3 min-h-[3.5rem]">
        <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200 shrink-0">
          {alt.doctor.avatarUrl ? (
            <img
              src={alt.doctor.avatarUrl}
              alt={alt.doctor.doctorName}
              onError={imageFallback()}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-base font-bold text-slate-500">
              {alt.doctor.doctorName.charAt(0)}
            </div>
          )}
        </div>
        <div className="min-w-0">
          {alt.doctor.academicTitle && (
            <p className="text-[11px] font-semibold text-[#0037c1] uppercase tracking-wide truncate">
              {alt.doctor.academicTitle}
            </p>
          )}
          <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug line-clamp-2">
            {alt.doctor.doctorName}
          </h4>
        </div>
      </div>

      <div className="space-y-1 text-xs min-h-[4.5rem]">
        <p className="font-semibold text-[#0037c1] line-clamp-2 leading-snug">
          {formatDoctorSpecialties(alt.doctor)} · {alt.doctor.experienceYears} năm KN · ★{' '}
          {alt.doctor.ratingAvg.toFixed(1)}
        </p>
        <p className="text-slate-700 font-medium truncate">{alt.facility.facilityName}</p>
        <p className="text-slate-500 truncate">{alt.facility.address}</p>
      </div>

      <div className="flex-1 rounded-xl bg-slate-50 border border-slate-200/70 p-3 text-xs text-slate-600 leading-relaxed">
        <span className="font-semibold text-slate-800 block mb-1">Vì sao xếp sau:</span>
        {alt.shortReason ||
          (alt.rationale.startsWith('Độ phù hợp')
            ? `Bác sĩ ${formatDoctorSpecialties(alt.doctor)} (${alt.doctor.experienceYears} năm kinh nghiệm) tại ${alt.facility.facilityName}, hiện vẫn còn lịch trống nhận gia đình.`
            : alt.rationale)}
      </div>

      {altQuote && (
        <p
          data-testid={`matching-alt-price-${alt.rank}`}
          className="text-xs font-semibold text-slate-800 tabular-nums"
        >
          Tổng gói dự kiến:{' '}
          <span className="text-[#0037c1] font-bold">
            {altQuote.pricing.totalPriceVnd.toLocaleString('vi-VN')}đ
          </span>
        </p>
      )}

      <Link
        href={`/booking?packageId=${encodeURIComponent(packageId)}&doctorId=${encodeURIComponent(alt.doctor.id)}&facilityId=${encodeURIComponent(alt.facility.id)}&members=${memberCount}&matchSessionId=${encodeURIComponent(matchingSessionId)}`}
        className="mt-auto w-full py-2.5 px-3 rounded-xl border border-[#0037c1] bg-blue-50 hover:bg-blue-100 text-[#0037c1] text-xs font-semibold text-center transition-colors"
      >
        Chọn bác sĩ này
      </Link>
    </div>
  );
}
