'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { PublicDoctorCarePackageDto, PublicDoctorDto } from '@/lib/api';
import {
  doctorGroupLabel,
  facilityTierLabel,
  quoteCarePackage,
  type CarePackageQuoteDto,
} from '@/lib/api/pricing-policy.api';

export interface DoctorPackageSelectorProps {
  doctorId: string;
  doctorName: string;
  isAvailable: boolean;
  isQuotaFull?: boolean;
  remainingSlots?: number;
  facilityId: string | null;
  carePackages: PublicDoctorCarePackageDto[];
  juniorAlternatives?: PublicDoctorDto[];
  lowerPricePackages?: PublicDoctorCarePackageDto[];
  /** Mã gói người dùng đã chọn trước đó (ví dụ từ `/doctors?packageId=BASIC`). */
  initialPackageCode?: string | null;
  initialMembers?: number | null;
  onSelectionChange?: (selection: {
    packageName: string;
    durationMonths: number;
    memberCount: number;
    formattedTotal: string;
  }) => void;
}

/**
 * Tìm gói khớp `packageCode` hoặc `id` (không phân biệt hoa/thường) để pre-select.
 */
export function resolveInitialPackageId(
  carePackages: PublicDoctorCarePackageDto[],
  initialPackageCode?: string | null
): string {
  const wanted = (initialPackageCode ?? '').trim().toLowerCase();
  if (wanted) {
    const matched = carePackages.find(
      (pkg) =>
        pkg.packageCode.toLowerCase() === wanted || pkg.id.toLowerCase() === wanted
    );
    if (matched) return matched.id;
  }
  return carePackages[0]?.id ?? '';
}

export function clampSelectorMemberCount(
  count: number,
  includedMembers: number,
  maxMembers: number
): number {
  const safeMax = Math.max(1, maxMembers);
  const safeMin = Math.min(Math.max(1, includedMembers), safeMax);
  return Math.min(Math.max(safeMin, count), safeMax);
}

export function calculatePackagePrice(
  pkg: Pick<
    PublicDoctorCarePackageDto,
    'basePrice' | 'includedMembers' | 'additionalMemberMonthlyPrice' | 'durationMonths'
  >,
  memberCount: number
): {
  extraMembers: number;
  additionalCost: number;
  totalPrice: number;
} {
  const extraMembers = Math.max(0, memberCount - pkg.includedMembers);
  const additionalCost =
    extraMembers * pkg.additionalMemberMonthlyPrice * pkg.durationMonths;
  return {
    extraMembers,
    additionalCost,
    totalPrice: pkg.basePrice + additionalCost,
  };
}

function formatPackageBasePrice(packageItem: PublicDoctorCarePackageDto): string {
  return (
    packageItem.formattedPrice ||
    `${packageItem.basePrice.toLocaleString('vi-VN')}đ`
  );
}

export function DoctorPackageSelector({
  doctorId,
  doctorName,
  isAvailable,
  isQuotaFull = false,
  remainingSlots,
  facilityId,
  carePackages,
  juniorAlternatives = [],
  lowerPricePackages = [],
  initialPackageCode,
  initialMembers,
  onSelectionChange,
}: DoctorPackageSelectorProps) {
  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    resolveInitialPackageId(carePackages, initialPackageCode)
  );
  const initialPackage =
    carePackages.find((pkg) => pkg.id === selectedPackageId) ?? carePackages[0];
  const [memberCount, setMemberCount] = useState<number>(
    initialPackage
      ? clampSelectorMemberCount(
          typeof initialMembers === 'number' && Number.isFinite(initialMembers)
            ? initialMembers
            : initialPackage.includedMembers,
          initialPackage.includedMembers,
          initialPackage.maxMembers
        )
      : 1
  );

  // Báo giá từ backend theo hạng thực tế của bác sĩ (CSYT đã xác nhận + văn bằng đã duyệt).
  const [tierQuote, setTierQuote] = useState<CarePackageQuoteDto | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [quoteRetry, setQuoteRetry] = useState(0);
  const quotePackageId = initialPackage?.id;
  const quoteBasePrice = initialPackage?.basePrice ?? 0;
  const quoteMembers = initialPackage
    ? clampSelectorMemberCount(memberCount, initialPackage.includedMembers, initialPackage.maxMembers)
    : 1;
  useEffect(() => {
    if (!quotePackageId) return;
    let cancelled = false;
    setTierQuote(null);
    setQuoteStatus('loading');
    quoteCarePackage(quotePackageId, { memberCount: quoteMembers, doctorId })
      .then((q) => {
        if (cancelled) return;
        setTierQuote(q);
        setQuoteStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setTierQuote(null);
        setQuoteStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [doctorId, quoteMembers, quotePackageId, quoteRetry]);

  // Nếu bảng giá gói vừa đổi (backend trả basePrice khác), gọi lại quote một lần thay vì bỏ giá vĩnh viễn.
  const retriedQuoteKeyRef = useRef<string>('');
  useEffect(() => {
    if (!tierQuote) return;
    if (tierQuote.pricing.basePriceVnd === quoteBasePrice) return;
    const key = `${quotePackageId}:${quoteBasePrice}:${tierQuote.pricing.basePriceVnd}`;
    if (retriedQuoteKeyRef.current === key) return;
    retriedQuoteKeyRef.current = key;
    setQuoteRetry((n) => n + 1);
  }, [quoteBasePrice, quotePackageId, tierQuote]);

  const selectedPackage = initialPackage ?? null;
  const clampedMembers = selectedPackage
    ? clampSelectorMemberCount(
        memberCount,
        selectedPackage.includedMembers,
        selectedPackage.maxMembers
      )
    : 1;
  const localPrice = selectedPackage
    ? calculatePackagePrice(selectedPackage, clampedMembers)
    : null;
  // Chỉ dùng báo giá backend khi khớp đúng gói + số người đang chọn (tránh nháy số cũ).
  const quote =
    selectedPackage &&
    tierQuote &&
    tierQuote.members.requestedCount === clampedMembers &&
    tierQuote.pricing.basePriceVnd === selectedPackage.basePrice
      ? tierQuote
      : null;
  const totalPrice = quote ? quote.pricing.totalPriceVnd : null;

  const localTotalPrice = localPrice?.totalPrice ?? null;

  useEffect(() => {
    if (!onSelectionChange || carePackages.length === 0 || !selectedPackage || localTotalPrice === null) {
      return;
    }
    const displayAmount = totalPrice !== null ? totalPrice : localTotalPrice;
    onSelectionChange({
      packageName: selectedPackage.packageName,
      durationMonths: selectedPackage.durationMonths,
      memberCount: clampedMembers,
      formattedTotal: `${displayAmount.toLocaleString('vi-VN')}đ`,
    });
  }, [
    carePackages.length,
    clampedMembers,
    localTotalPrice,
    onSelectionChange,
    selectedPackage,
    totalPrice,
  ]);

  if (carePackages.length === 0 || !selectedPackage || !localPrice) {
    return (
      <Card className="bg-background rounded-xl border-border p-5 shadow-xs gap-0">
        <h2 className="text-sm font-bold text-foreground">
          Gói Chăm Sóc{' '}
        </h2>
        <p className="text-xs text-muted-foreground mt-3">
          Chưa có gói chăm sóc đang hoạt động.
        </p>
      </Card>
    );
  }

  const minMembers = Math.min(
    Math.max(1, selectedPackage.includedMembers),
    Math.max(1, selectedPackage.maxMembers)
  );
  const quoteLoading = quoteStatus === 'loading' || (quoteStatus === 'ready' && !quote);
  const quoteFailed = quoteStatus === 'error';
  const extraMembers = quote ? quote.members.additionalCount : localPrice.extraMembers;
  const additionalCost = quote ? quote.pricing.additionalMembersTotalVnd : localPrice.additionalCost;
  const tierTotal = quote?.pricing.doctorSurchargeTotalVnd ?? 0;

  const handleSelectPackage = (pkg: PublicDoctorCarePackageDto) => {
    setSelectedPackageId(pkg.id);
    setMemberCount((prev) =>
      clampSelectorMemberCount(prev, pkg.includedMembers, pkg.maxMembers)
    );
  };

  const isPausedUnavailable = !isQuotaFull && !isAvailable;
  const quotaLocked = isQuotaFull || !isAvailable;
  const canBook = !quotaLocked && Boolean(facilityId) && Boolean(quote);
  const bookingHref = facilityId
    ? `/booking?packageId=${encodeURIComponent(
        selectedPackage.id
      )}&doctorId=${encodeURIComponent(doctorId)}&facilityId=${encodeURIComponent(
        facilityId
      )}&members=${clampedMembers}`
    : '';
  const trackBHref = `/doctors/matching?packageId=${encodeURIComponent(
    selectedPackage.id
  )}&members=${clampedMembers}`;

  return (
    <div className="bg-background rounded-xl border border-border p-5 shadow-xs space-y-4">
      <div>
        <h2 className="text-sm font-bold text-foreground">
          Chọn Gói Chăm Sóc
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Chọn gói chăm sóc">
        {carePackages.map((pkg) => {
          const isSelected = pkg.id === selectedPackage.id;
          return (
            <button
              key={pkg.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleSelectPackage(pkg)}
              className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'border-primary bg-primary-soft ring-1 ring-primary'
                  : 'border-border bg-surface-subtle hover:border-border-strong'
              }`}
            >
              <p className="font-bold text-xs text-foreground truncate">
                {pkg.packageName}
              </p>
              <p className="text-xs font-semibold text-primary mt-0.5">
                {pkg.durationMonths} tháng
              </p>
              <p className="text-xs font-bold text-foreground tabular-nums mt-1">
                {formatPackageBasePrice(pkg)}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Tối đa {pkg.maxMembers} người
              </p>
            </button>
          );
        })}
      </div>

      <div className="rounded-lg bg-surface-subtle border border-border p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-foreground">
              Số lượng thành viên
            </p>
            <p className="text-xs text-muted-foreground">
              Bao gồm {selectedPackage.includedMembers} người · Tối đa {selectedPackage.maxMembers} người
            </p>
          </div>
          <div className="inline-flex items-center gap-1 bg-background border border-border rounded-lg p-1 shrink-0">
            <button
              type="button"
              aria-label="Giảm số thành viên"
              disabled={clampedMembers <= minMembers}
              onClick={() =>
                setMemberCount(
                  clampSelectorMemberCount(
                    clampedMembers - 1,
                    selectedPackage.includedMembers,
                    selectedPackage.maxMembers
                  )
                )
              }
              className="min-w-11 min-h-11 sm:min-w-9 sm:min-h-9 rounded flex items-center justify-center text-foreground-secondary hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-sm font-bold"
            >
              -
            </button>
            <span
              data-testid="selected-members-count"
              className="min-w-[3.25rem] text-center text-xs font-bold text-foreground tabular-nums"
            >
              {clampedMembers} người
            </span>
            <button
              type="button"
              aria-label="Tăng số thành viên"
              disabled={clampedMembers >= selectedPackage.maxMembers}
              onClick={() =>
                setMemberCount(
                  clampSelectorMemberCount(
                    clampedMembers + 1,
                    selectedPackage.includedMembers,
                    selectedPackage.maxMembers
                  )
                )
              }
              className="min-w-11 min-h-11 sm:min-w-9 sm:min-h-9 rounded flex items-center justify-center text-foreground-secondary hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-sm font-bold"
            >
              +
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-xs text-foreground-secondary pt-1">
          <span className="rounded bg-background border border-border px-2 py-1.5">
            {selectedPackage.periodicVisitsQuota} lượt khám tại nhà
          </span>
          <span className="rounded bg-background border border-border px-2 py-1.5">
            {selectedPackage.telehealthQuota} lượt telehealth
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          Hạn mức lượt khám dùng chung cho cả hộ gia đình trong suốt kỳ hạn gói.
        </p>
      </div>

      <div className="border-t border-border pt-3 space-y-1.5" aria-live="polite">
        <div className="flex items-center justify-between text-xs text-foreground-secondary">
          <span>Giá gói ({selectedPackage.packageName})</span>
          <span className="tabular-nums font-medium text-foreground">
            {formatPackageBasePrice(selectedPackage)}
          </span>
        </div>
        {quote && extraMembers > 0 && (
          <div className="flex items-center justify-between text-xs text-foreground-secondary">
            <span>
              Phụ phí +{extraMembers} người ({selectedPackage.durationMonths} tháng)
            </span>
            <span className="tabular-nums font-medium text-foreground">
              +{additionalCost.toLocaleString('vi-VN')}đ
            </span>
          </div>
        )}
        {quote && tierTotal > 0 && (
          <div data-testid="selector-tier-surcharge" className="space-y-1 text-xs text-foreground-secondary">
            <div className="flex items-center justify-between gap-2">
              <span>
                Phụ thu hạng ({facilityTierLabel(quote.pricing.facilityTier)} ·{' '}
                {doctorGroupLabel(quote.pricing.doctorGroup)})
              </span>
              <span className="tabular-nums font-medium text-foreground shrink-0">
                +{tierTotal.toLocaleString('vi-VN')}đ
              </span>
            </div>
            <div className="space-y-0.5 pl-2.5 border-l-2 border-border text-[11px] text-muted-foreground">
              {quote.benefits.quotas.homeVisits > 0 && (
                <div
                  data-testid="selector-tier-home-surcharge"
                  className="flex items-center justify-between gap-2"
                >
                  <span>
                    {quote.benefits.quotas.homeVisits} lượt tại nhà ×{' '}
                    {(quote.pricing.doctorSurchargePerVisitVnd ?? 0).toLocaleString('vi-VN')}đ
                  </span>
                  <span className="tabular-nums shrink-0">
                    +
                    {(
                      quote.benefits.quotas.homeVisits *
                      (quote.pricing.doctorSurchargePerVisitVnd ?? 0)
                    ).toLocaleString('vi-VN')}
                    đ
                  </span>
                </div>
              )}
              {(quote.benefits.quotas.videoConsultations ?? 0) > 0 && (
                <div
                  data-testid="selector-tier-video-surcharge"
                  className="flex items-center justify-between gap-2"
                >
                  <span>
                    {quote.benefits.quotas.videoConsultations} lượt video ×{' '}
                    {(quote.pricing.tierSurchargePerVideoVnd ?? 0).toLocaleString('vi-VN')}đ
                  </span>
                  <span className="tabular-nums shrink-0">
                    +
                    {(
                      (quote.benefits.quotas.videoConsultations ?? 0) *
                      (quote.pricing.tierSurchargePerVideoVnd ?? 0)
                    ).toLocaleString('vi-VN')}
                    đ
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-bold text-foreground">
            Tổng dự kiến
          </span>
          <span
            data-testid="estimated-package-total"
            className="text-base font-bold text-primary tabular-nums"
          >
            {quote && totalPrice !== null ? (
              `${totalPrice.toLocaleString('vi-VN')}đ`
            ) : quoteFailed ? (
              'Không tính được giá'
            ) : (
              'Đang tính giá'
            )}
          </span>
        </div>
        {quoteLoading && (
          <div
            aria-hidden="true"
            data-testid="selector-price-skeleton"
            className="h-4 w-28 rounded bg-muted animate-pulse ml-auto"
          />
        )}
      </div>

      {canBook ? (
        <div className="space-y-2.5">
          <Button asChild className="w-full py-2.5 h-auto min-h-11 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs sm:text-sm font-semibold gap-1.5 shadow-xs">
            <Link href={bookingHref}>
              <span>Đăng ký dịch vụ với bác sĩ</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <p className="text-xs text-muted-foreground leading-relaxed flex items-start gap-1.5">
            <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Hợp đồng gia đình 4 bên minh bạch · Bảo trợ bởi cơ sở y tế đạt chuẩn Giấy phép hoạt động · Thay thế bác sĩ tương đương khi bất khả kháng.
            </span>
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <Button
            type="button"
            disabled
            data-testid="doctor-booking-locked-btn"
            className="w-full py-2.5 h-auto min-h-11 rounded-lg bg-muted text-muted-foreground text-xs sm:text-sm font-semibold"
          >
            Đăng ký dịch vụ với bác sĩ
          </Button>
          <div className="text-xs text-warning-text bg-warning-subtle border border-warning/40 rounded-md px-3 py-2 leading-relaxed space-y-2">
            <p>
              {isQuotaFull
                ? 'Bác sĩ hiện đã kín lịch nhận hộ gia đình mới. Vui lòng chọn bác sĩ trẻ còn slot bên dưới hoặc chuyển sang hệ thống gợi ý tự động.'
                : isPausedUnavailable
                  ? 'Bác sĩ hiện đang tạm ngừng tiếp nhận hợp đồng mới. Vui lòng chọn bác sĩ khác hoặc chuyển sang hệ thống gợi ý tự động.'
                  : quoteFailed
                    ? 'Không tính được giá cho gói này. Vui lòng thử lại.'
                    : quoteLoading
                      ? 'Đang tính giá theo hạng cơ sở y tế và trình độ bác sĩ…'
                      : 'Bác sĩ chưa gắn cơ sở y tế phụ trách để đăng ký gói.'}
            </p>
            {quoteFailed && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setQuoteRetry((n) => n + 1)}
                className="gap-1.5 bg-background text-foreground border-border-strong hover:bg-surface-subtle"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Thử tính lại giá</span>
              </Button>
            )}
          </div>

          {quotaLocked && (
            <div
              data-testid="junior-alternatives-section"
              className="rounded-lg border border-primary/25 bg-primary-soft p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-foreground">
                  Gợi ý bác sĩ trẻ còn slot
                </p>
                {isPausedUnavailable ? (
                  <span className="text-xs font-semibold text-warning-text">
                    Tạm ngừng nhận HĐ mới
                  </span>
                ) : typeof remainingSlots === 'number' ? (
                  <span className="text-xs font-semibold text-warning-text tabular-nums">
                    Còn {remainingSlots} slot
                  </span>
                ) : null}
              </div>

              {juniorAlternatives.length > 0 ? (
                <div className="space-y-2">
                  {juniorAlternatives.map((alt) => (
                    <Link
                      key={alt.id}
                      href={`/doctors/${encodeURIComponent(alt.id)}?packageId=${encodeURIComponent(
                        lowerPricePackages[0]?.id ?? selectedPackage.id
                      )}&members=${clampedMembers}`}
                      className="block rounded-md border border-border bg-background p-2.5 hover:border-primary transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-foreground truncate">
                          {alt.academicTitle ? `${alt.academicTitle} ` : ''}
                          {alt.doctorName}
                        </span>
                        <span className="shrink-0 px-2 py-0.5 rounded bg-success-subtle text-emerald-800 text-xs font-semibold tabular-nums">
                          Còn {alt.remainingSlots ?? Math.max(0, (alt.maxPanelCapacity ?? 30) - (alt.activePanelCount ?? 0))} slot
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {alt.specialty} · {alt.facility?.facilityName ?? 'CSYT đối tác'}
                      </p>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-foreground-secondary">
                  Hiện chưa có bác sĩ trẻ trống lịch trực tiếp ở khu vực này.
                </p>
              )}

              {lowerPricePackages.length > 0 && (
                <div className="pt-2 border-t border-primary/20 space-y-1.5">
                  <p className="text-xs font-semibold text-foreground-secondary">
                    Gói chăm sóc mức phí tiết kiệm:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {lowerPricePackages.map((lp) => (
                      <Link
                        key={lp.id}
                        href={`/packages/${encodeURIComponent(lp.id)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-background border border-border hover:border-primary text-xs font-semibold text-foreground tabular-nums"
                      >
                        <span>{lp.packageName}</span>
                        <span className="text-primary">
                          {lp.formattedPrice ?? `${lp.basePrice.toLocaleString('vi-VN')}đ`}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <Link
                href={trackBHref}
                className="w-full py-2 px-3 min-h-11 rounded-md bg-background border border-primary text-primary hover:bg-primary hover:text-on-primary text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Sparkles className="size-4" aria-hidden="true" />
                <span>Tự động ghép bác sĩ phù hợp</span>
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
