'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  MapPin,
  Star,
} from 'lucide-react';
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

function getQualitativeFitLabel(score: number): string {
  if (score >= 0.85) return 'Rất phù hợp';
  if (score >= 0.7) return 'Phù hợp tốt';
  return 'Gợi ý phù hợp nhất';
}

function sanitizeSlotJargon(text: string): string {
  return text.replace(/\bslot\b/gi, 'chỗ nhận');
}

function extractDistrictCity(address: string): string {
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return parts.slice(-2).join(', ');
  }
  return address;
}

function isSpecialtyDirectlyMatched(
  careCategories: string[],
  doctorSpecialtyText: string
): boolean {
  const specificCategories = careCategories.filter(
    (cat) => !cat.toLowerCase().includes('khám định kỳ')
  );
  if (specificCategories.length === 0) return true;
  const specLower = doctorSpecialtyText.toLowerCase();
  if (specLower.includes('y học gia đình') || specLower.includes('đa khoa')) {
    return true;
  }
  return specificCategories.some((cat) => {
    const tokens = cat
      .toLowerCase()
      .split(/[·,/]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3);
    return tokens.some((token) => specLower.includes(token));
  });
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
  const fitLabel = getQualitativeFitLabel(matchedResult.scores.jevFitScore);
  const doctorSpecialtiesText = formatDoctorSpecialties(matchedResult.doctor);
  const specialtyMatched = isSpecialtyDirectlyMatched(
    careCategories,
    doctorSpecialtiesText
  );

  const rawRows =
    matchedResult.comparisonRows && matchedResult.comparisonRows.length > 0
      ? matchedResult.comparisonRows
      : [
          {
            criterion: 'Nhu cầu sức khỏe',
            familyNeed: careCategories.join(', ') || 'Chăm sóc gia đình',
            doctorMatch: `Chuyên khoa ${doctorSpecialtiesText}`,
            isMatched: specialtyMatched,
          },
          {
            criterion: 'Khu vực sống',
            familyNeed: effectiveDistrictArea || 'Mọi khu vực',
            doctorMatch: extractDistrictCity(matchedResult.facility.address),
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
        ];

  const comparisonRows = rawRows.map((row) => {
    if (row.criterion === 'Nhu cầu sức khỏe' && !specialtyMatched) {
      return {
        ...row,
        isMatched: false,
        doctorMatch: row.doctorMatch.includes('liên quan')
          ? row.doctorMatch
          : `${row.doctorMatch} (chuyên khoa liên quan hỗ trợ theo dõi)`,
      };
    }
    if (row.criterion === 'Khu vực sống') {
      return {
        ...row,
        doctorMatch: extractDistrictCity(row.doctorMatch),
      };
    }
    return row;
  });

  return (
    <div
      data-testid="matching-top1-card"
      className="bg-background rounded-xl border-2 border-primary/25 p-6 sm:p-8 shadow-md space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
          <Star className="size-4 fill-primary text-primary" strokeWidth={2} aria-hidden="true" />
          <span>Bác sĩ phù hợp nhất với gia đình bạn (Top 1)</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="bg-primary-soft text-primary border-border text-xs font-semibold"
          >
            {fitLabel}
          </Badge>
          <Badge
            variant="outline"
            className="bg-success-subtle text-success border-success/20 text-xs font-semibold tabular-nums"
          >
            Còn {matchedResult.doctor.remainingSlots}/{matchedResult.doctor.maxPanelCapacity} chỗ nhận
          </Badge>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start gap-5">
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-muted ring-1 ring-border shrink-0">
          {matchedResult.doctor.avatarUrl ? (
            <img
              src={matchedResult.doctor.avatarUrl}
              alt={matchedResult.doctor.doctorName}
              onError={imageFallback()}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-muted-foreground">
              {matchedResult.doctor.doctorName.charAt(0)}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold text-foreground leading-snug">
            {matchedResult.doctor.academicTitle
              ? `${matchedResult.doctor.academicTitle} `
              : ''}
            {matchedResult.doctor.doctorName}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <p className="font-semibold text-primary">
              {doctorSpecialtiesText} · {matchedResult.doctor.experienceYears} năm kinh nghiệm
            </p>
            {matchedResult.doctor.totalReviews > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning-text bg-warning-subtle px-2 py-0.5 rounded-full border border-warning/30 tabular-nums">
                ★ {matchedResult.doctor.ratingAvg.toFixed(1)} ({matchedResult.doctor.totalReviews} đánh giá)
              </span>
            ) : (
              <span className="inline-flex items-center text-xs font-semibold text-foreground-secondary bg-surface-subtle px-2 py-0.5 rounded-full border border-border">
                Bác sĩ mới tham gia
              </span>
            )}
          </div>
          <div className="text-xs sm:text-sm text-foreground-secondary space-y-1">
            <p className="flex items-start gap-1.5">
              <Building2 className="size-4 text-muted-foreground shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
              <span className="font-medium text-foreground">
                {matchedResult.facility.facilityName}
              </span>
            </p>
            <p className="flex items-start gap-1.5">
              <MapPin className="size-4 text-muted-foreground shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
              <span>{matchedResult.facility.address}</span>
            </p>
          </div>
        </div>
      </div>

      {matchedResult.rationale && (
        <div className="rounded-xl bg-primary-soft/60 border border-border px-4 py-3 text-xs sm:text-sm text-foreground-secondary leading-relaxed">
          <span className="font-semibold text-primary">Lý do gợi ý: </span>
          {sanitizeSlotJargon(matchedResult.rationale)}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-foreground-secondary">
          So sánh độ phù hợp với nhu cầu gia đình
        </p>

        {/* Mobile stacked comparison */}
        <div className="md:hidden rounded-xl border border-border divide-y divide-border bg-background">
          {comparisonRows.map((row) => (
            <div key={row.criterion} className="p-3.5 space-y-1.5 text-xs">
              <div className="font-semibold text-foreground">{row.criterion}</div>
              <div className="text-muted-foreground">Gia đình cần: {row.familyNeed}</div>
              <div className="flex items-start gap-1.5 font-medium text-foreground">
                {row.isMatched ? (
                  <CheckCircle2 className="size-4 text-success shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <AlertTriangle className="size-4 text-warning-text shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                )}
                <span>{row.doctorMatch}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop table comparison */}
        <div className="hidden md:block overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-surface-subtle border-b border-border text-foreground-secondary">
              <tr>
                <th className="py-2.5 px-3.5 font-semibold w-[28%]">Tiêu chí</th>
                <th className="py-2.5 px-3.5 font-semibold w-[36%]">Gia đình bạn cần</th>
                <th className="py-2.5 px-3.5 font-semibold w-[36%]">Bác sĩ đáp ứng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-background">
              {comparisonRows.map((row) => (
                <tr key={row.criterion}>
                  <td className="py-2.5 px-3.5 font-semibold text-foreground align-top">
                    {row.criterion}
                  </td>
                  <td className="py-2.5 px-3.5 text-foreground-secondary align-top">
                    {row.familyNeed}
                  </td>
                  <td className="py-2.5 px-3.5 align-top">
                    <span className="inline-flex items-start gap-1.5 font-medium text-foreground">
                      {row.isMatched ? (
                        <CheckCircle2 className="size-4 text-success shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="size-4 text-warning-text shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                      )}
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
        className="pt-4 border-t border-border space-y-1 text-xs text-foreground-secondary"
      >
        {topQuoteStatus === 'loading' ? (
          <span className="text-muted-foreground">Đang tính giá theo hạng của bác sĩ…</span>
        ) : topQuoteStatus === 'error' || !topQuote ? (
          <span className="font-semibold text-destructive">
            Không tính được giá cho bác sĩ này. Vui lòng chọn bác sĩ khác hoặc thử lại.
          </span>
        ) : (
          <>
            <p>
              Tổng dự kiến gói {topQuote.members.requestedCount} thành viên:{' '}
              <span className="font-bold tabular-nums text-primary text-sm">
                {topQuote.pricing.totalPriceVnd.toLocaleString('vi-VN')}đ
              </span>
            </p>
            {topTierSurcharge > 0 && (
              <p className="text-foreground-secondary">
                Phụ thu hạng ({facilityTierLabel(topQuote.pricing.facilityTier)} ·{' '}
                {doctorGroupLabel(topQuote.pricing.doctorGroup)}):{' '}
                <span className="font-semibold tabular-nums text-foreground">
                  +{topTierSurcharge.toLocaleString('vi-VN')}đ
                </span>
              </p>
            )}
          </>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-border">
        <button
          type="button"
          onClick={onReset}
          className="px-4 py-2.5 min-h-11 rounded-xl border border-border bg-background hover:bg-surface-subtle text-foreground-secondary text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
        >
          ← Chỉnh lại nhu cầu
        </button>
        <Link
          href={`/booking?matchSessionId=${encodeURIComponent(matchedResult.matchingSessionId)}`}
          className="px-6 py-3 min-h-11 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs sm:text-sm font-semibold text-center flex items-center justify-center transition-colors shadow-xs"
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
  const [altQuoteStatus, setAltQuoteStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    setAltQuoteStatus('loading');
    quoteCarePackage(packageId, {
      doctorId: alt.doctor.id,
      facilityTier,
      doctorGroup,
      memberCount,
    })
      .then((q) => {
        if (!cancelled) {
          setAltQuote(q);
          setAltQuoteStatus(q ? 'ready' : 'error');
        }
      })
      .catch(() => {
        if (!cancelled) setAltQuoteStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [packageId, alt.doctor.id, facilityTier, doctorGroup, memberCount]);

  return (
    <div
      data-testid={`matching-alt-card-${alt.rank}`}
      className="bg-background rounded-xl border border-border p-5 flex flex-col h-full gap-3.5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-soft text-primary">
          #{alt.rank}
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-success-subtle text-success border border-success/20 tabular-nums">
          <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
          Còn {alt.doctor.remainingSlots} chỗ
        </span>
      </div>

      <div className="flex items-center gap-3 min-h-[3.5rem]">
        <div className="w-12 h-12 rounded-xl overflow-hidden bg-muted ring-1 ring-border shrink-0">
          {alt.doctor.avatarUrl ? (
            <img
              src={alt.doctor.avatarUrl}
              alt={alt.doctor.doctorName}
              onError={imageFallback()}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-base font-bold text-muted-foreground">
              {alt.doctor.doctorName.charAt(0)}
            </div>
          )}
        </div>
        <div className="min-w-0">
          {alt.doctor.academicTitle && (
            <p className="text-xs font-semibold text-primary uppercase tracking-wide truncate">
              {alt.doctor.academicTitle}
            </p>
          )}
          <h4 className="text-sm sm:text-base font-bold text-foreground leading-snug line-clamp-2">
            {alt.doctor.doctorName}
          </h4>
        </div>
      </div>

      <div className="space-y-1 text-xs min-h-[4.5rem]">
        <p className="font-semibold text-primary line-clamp-2 leading-snug">
          {formatDoctorSpecialties(alt.doctor)} · {alt.doctor.experienceYears} năm KN
          {alt.doctor.totalReviews > 0
            ? ` · ★ ${alt.doctor.ratingAvg.toFixed(1)}`
            : ' · Bác sĩ mới'}
        </p>
        <p className="text-foreground-secondary font-medium truncate">{alt.facility.facilityName}</p>
        <p className="text-muted-foreground truncate">{alt.facility.address}</p>
      </div>

      <div className="flex-1 pt-3 border-t border-border text-xs text-foreground-secondary leading-relaxed">
        <span className="font-semibold text-foreground block mb-1">Vì sao xếp sau:</span>
        {sanitizeSlotJargon(
          alt.shortReason ||
            (alt.rationale.startsWith('Độ phù hợp')
              ? `Bác sĩ ${formatDoctorSpecialties(alt.doctor)} (${alt.doctor.experienceYears} năm kinh nghiệm) tại ${alt.facility.facilityName}, hiện vẫn còn lịch trống nhận gia đình.`
              : alt.rationale)
        )}
      </div>

      <div className="min-h-[1.25rem]">
        {altQuoteStatus === 'ready' && altQuote ? (
          <p
            data-testid={`matching-alt-price-${alt.rank}`}
            className="text-xs font-semibold text-foreground-secondary tabular-nums"
          >
            Tổng gói dự kiến:{' '}
            <span className="text-primary font-bold">
              {altQuote.pricing.totalPriceVnd.toLocaleString('vi-VN')}đ
            </span>
          </p>
        ) : altQuoteStatus === 'error' ? (
          <p className="text-xs text-muted-foreground">
            Giá chính xác hiển thị ở bước đặt gói
          </p>
        ) : (
          <div className="h-4 w-36 rounded bg-muted animate-pulse" aria-hidden="true" />
        )}
      </div>

      <Link
        href={`/booking?packageId=${encodeURIComponent(packageId)}&doctorId=${encodeURIComponent(alt.doctor.id)}&facilityId=${encodeURIComponent(alt.facility.id)}&members=${memberCount}&matchSessionId=${encodeURIComponent(matchingSessionId)}`}
        className="mt-auto w-full py-2.5 min-h-11 px-3 rounded-xl border border-primary bg-primary-soft hover:bg-primary/15 text-primary text-xs font-semibold text-center flex items-center justify-center transition-colors"
      >
        Chọn bác sĩ này
      </Link>
    </div>
  );
}
