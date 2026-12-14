'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { LandingHeader, LandingFooter } from '@/features/landing';
import { publicApi, type PublicPackageDetailDto } from '@/lib/api';
import { ApiError } from '@/lib/http/errors';

export interface PackageDetailViewProps {
  packageId?: string;
  initialPackage?: PublicPackageDetailDto | null;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

function formatQuotaPeriod(period: string): string {
  if (period === 'PER_TERM') return 'Theo toàn kỳ hạn gói';
  if (period === 'PER_MONTH') return 'Theo từng tháng';
  if (period === 'PER_YEAR') return 'Theo từng năm';
  return period;
}

function stripParentheticalNotes(text: string): string {
  return text
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function PackageDetailView({
  packageId,
  initialPackage,
}: PackageDetailViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialMembersParam = Number(searchParams?.get('members') ?? 0);
  const [pkg, setPkg] = useState<PublicPackageDetailDto | null>(
    initialPackage ?? null
  );
  const [isLoading, setIsLoading] = useState(!initialPackage && Boolean(packageId));
  const [errorState, setErrorState] = useState<{
    message: string;
    canRetry: boolean;
  } | null>(null);
  const [memberCount, setMemberCount] = useState<number>(
    initialMembersParam > 0 ? initialMembersParam : (initialPackage?.includedMembers ?? 1)
  );

  const loadPackage = useCallback(async () => {
    if (!packageId) return;
    setIsLoading(true);
    setErrorState(null);
    try {
      const data = await publicApi.getPackageDetail(packageId);
      setPkg(data);
      const requestedMembers =
        Number.isFinite(initialMembersParam) && initialMembersParam > 0
          ? initialMembersParam
          : data.includedMembers;
      setMemberCount(
        Math.min(
          Math.max(1, requestedMembers),
          Math.max(1, data.maxMembers)
        )
      );
    } catch (err) {
      setPkg(null);
      const isNotFound = err instanceof ApiError && err.status === 404;
      setErrorState(
        isNotFound
          ? {
              message: 'Gói chăm sóc không tồn tại hoặc đã ngừng phát hành.',
              canRetry: false,
            }
          : {
              message: 'Không thể kết nối máy chủ để tải thông tin gói chăm sóc.',
              canRetry: true,
            }
      );
    } finally {
      setIsLoading(false);
    }
  }, [packageId, initialMembersParam]);

  useEffect(() => {
    if (initialPackage || !packageId) return;
    void loadPackage();
  }, [packageId, initialPackage, loadPackage]);

  const handleMemberCountChange = (nextCount: number) => {
    setMemberCount(nextCount);
    if (!pathname || typeof router?.replace !== 'function') return;
    const params = new URLSearchParams(searchParams?.toString() ?? '');
    params.set('members', String(nextCount));
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex flex-col justify-between font-sans">
        <LandingHeader />
        <main className="flex-1" data-testid="package-detail-loading">
          <div className="h-56 bg-gradient-to-b from-primary-soft/60 via-surface-subtle to-background border-b border-border animate-pulse" />
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
              <div className="h-56 rounded-2xl bg-slate-100 animate-pulse" />
            </div>
            <div className="lg:col-span-5 h-96 rounded-2xl bg-slate-100 animate-pulse" />
          </div>
        </main>
        <LandingFooter />
      </div>
    );
  }

  if (!pkg || errorState) {
    return (
      <div className="min-h-screen bg-white flex flex-col justify-between font-sans">
        <LandingHeader />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-md w-full text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                inventory_2
              </span>
            </div>
            <h1 className="text-lg font-bold text-slate-900">
              {errorState?.canRetry
                ? 'Không thể tải gói chăm sóc'
                : 'Không tìm thấy gói chăm sóc'}
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {errorState?.message ||
                'Gói dịch vụ không tồn tại hoặc đã ngừng phát hành trên nền tảng.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {errorState?.canRetry && (
                <button
                  type="button"
                  onClick={() => void loadPackage()}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    refresh
                  </span>
                  <span>Thử lại</span>
                </button>
              )}
              <Link
                href="/packages"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#0037c1] text-white text-xs font-semibold hover:bg-[#002c9a] transition-colors"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  arrow_back
                </span>
                <span>Quay lại danh mục gói</span>
              </Link>
            </div>
          </div>
        </main>
        <LandingFooter />
      </div>
    );
  }

  const minMembers = Math.min(
    Math.max(1, pkg.includedMembers),
    Math.max(1, pkg.maxMembers)
  );
  const maxMembers = Math.max(1, pkg.maxMembers);
  const clampedMembers = Math.min(Math.max(minMembers, memberCount), maxMembers);
  const extraMembers = Math.max(0, clampedMembers - pkg.includedMembers);
  const extraMemberCost =
    extraMembers * pkg.additionalMemberMonthlyPrice * pkg.durationMonths;
  const totalEstimatedPrice = pkg.basePrice + extraMemberCost;
  const monthlyAverage = Math.round(
    totalEstimatedPrice / Math.max(1, pkg.durationMonths)
  );

  const trackAHref = `/doctors?packageId=${encodeURIComponent(
    pkg.id
  )}&members=${clampedMembers}`;
  const trackBHref = `/doctors/matching?packageId=${encodeURIComponent(
    pkg.id
  )}&members=${clampedMembers}`;

  const emergencySupport =
    pkg.benefits?.emergencySupport ||
    'Hỗ trợ điều phối y tế khẩn cấp & thay thế bác sĩ theo Hợp đồng 4 bên.';

  return (
    <div className="min-h-screen bg-white text-[#20283d] font-sans antialiased flex flex-col justify-between">
      <LandingHeader />

      <main className="flex-1 pb-24 lg:pb-0">
        {/* Hero */}
        <section className="relative overflow-hidden bg-gradient-to-b from-primary-soft/80 via-surface-subtle to-background border-b border-border py-12 sm:py-16 text-foreground">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(0,55,193,0.08),transparent_55%)]"
          />
          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs text-foreground-secondary font-medium"
            >
              <Link href="/" className="hover:text-primary transition-colors">
                Trang chủ
              </Link>
              <span aria-hidden="true">/</span>
              <Link href="/packages" className="hover:text-primary transition-colors">
                Gói chăm sóc
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-foreground font-semibold">{pkg.packageName}</span>
            </nav>

            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-primary-soft text-primary text-xs font-semibold tabular-nums">
                Kỳ hạn {pkg.durationMonths} tháng
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              {pkg.packageName}
            </h1>
            {pkg.description && (
              <p className="text-sm sm:text-base text-foreground-secondary max-w-2xl leading-relaxed">
                {pkg.description}
              </p>
            )}
          </div>
        </section>

        {/* Main Detail & Dual-Track Selector */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Quantitative Limits, Benefits & Terms */}
            <div className="lg:col-span-7 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">Thành viên mặc định</div>
                  <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                    {pkg.includedMembers} người
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">Thành viên tối đa</div>
                  <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                    {pkg.maxMembers} người
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">Khám tại nhà</div>
                  <div className="text-xl font-bold text-[#0037c1] tabular-nums mt-1">
                    {pkg.periodicVisitsQuota} lượt
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">Telehealth</div>
                  <div className="text-xl font-bold text-[#0037c1] tabular-nums mt-1">
                    {pkg.telehealthQuota} lượt
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-lg font-bold text-slate-900">
                  Quyền Lợi Lâm Sàng Bao Gồm Trong Gói
                </h2>
                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
                  {(
                    pkg.benefits?.clinicalServices ?? [
                      'Khám lâm sàng tổng quát định kỳ tại nhà bởi bác sĩ gia đình',
                      'Tư vấn video Telehealth theo hạn mức gói',
                      'Hồ sơ sức khỏe điện tử (EHR) đồng bộ cho cả hộ gia đình',
                    ]
                  ).map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span
                        className="material-symbols-outlined text-emerald-600 text-base shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <Table className="text-xs sm:text-sm">
                  <TableHeader>
                    <TableRow className="bg-slate-100 border-b border-slate-200">
                      <TableHead className="py-3.5 px-4 font-bold text-slate-800">
                        Chính sách & đơn giá bổ sung
                      </TableHead>
                      <TableHead className="py-3.5 px-4 font-bold text-slate-800 text-right">
                        Thông số áp dụng
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    <TableRow>
                      <TableCell className="py-3 px-4 font-medium text-slate-700">
                        Chu kỳ áp dụng hạn mức
                      </TableCell>
                      <TableCell className="py-3 px-4 text-right font-bold text-slate-900">
                        {formatQuotaPeriod(pkg.quotaPeriod)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="py-3 px-4 font-medium text-slate-700">
                        Phụ phí thành viên vượt mức
                      </TableCell>
                      <TableCell className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                        {formatVnd(pkg.additionalMemberMonthlyPrice)} / người / tháng
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="py-3 px-4 font-medium text-slate-700">
                        Đơn giá khám tại nhà tham chiếu
                      </TableCell>
                      <TableCell className="py-3 px-4 text-right font-bold text-[#0037c1] tabular-nums">
                        {pkg.homeVisitUnitPriceVnd
                          ? `${formatVnd(pkg.homeVisitUnitPriceVnd)} / lượt`
                          : 'Theo hạn mức gói'}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="py-3 px-4 font-medium text-slate-700">
                        Chính sách tư vấn Video
                      </TableCell>
                      <TableCell className="py-3 px-4 text-right font-bold text-slate-900">
                        {pkg.videoQuotaPolicy || 'Áp dụng theo hạn mức Telehealth của gói'}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-lg font-bold text-slate-900">
                  Điều Khoản & Cam Kết Dịch Vụ
                </h2>
                <dl className="space-y-3 text-xs sm:text-sm">
                  <div className="flex items-start gap-2.5">
                    <span
                      className="material-symbols-outlined text-[#0037c1] text-base shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      emergency
                    </span>
                    <div>
                      <dt className="font-semibold text-slate-900">Hỗ trợ khẩn cấp & liên tục</dt>
                      <dd className="text-slate-600 leading-relaxed mt-0.5">{emergencySupport}</dd>
                    </div>
                  </div>
                  {pkg.sampleTerms?.rescheduleNoticeHours && (
                    <div className="flex items-start gap-2.5">
                      <span
                        className="material-symbols-outlined text-[#0037c1] text-base shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        event_available
                      </span>
                      <div>
                        <dt className="font-semibold text-slate-900">Đổi lịch khám</dt>
                        <dd className="text-slate-600 leading-relaxed mt-0.5">
                          {stripParentheticalNotes(pkg.sampleTerms.rescheduleNoticeHours)}
                        </dd>
                      </div>
                    </div>
                  )}
                  {pkg.sampleTerms?.cancellationPolicy && (
                    <div className="flex items-start gap-2.5">
                      <span
                        className="material-symbols-outlined text-[#0037c1] text-base shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        gavel
                      </span>
                      <div>
                        <dt className="font-semibold text-slate-900">Chính sách hủy gói</dt>
                        <dd className="text-slate-600 leading-relaxed mt-0.5">
                          {stripParentheticalNotes(pkg.sampleTerms.cancellationPolicy)}
                        </dd>
                      </div>
                    </div>
                  )}
                  {pkg.sampleTerms?.dataPrivacyPolicy && (
                    <div className="flex items-start gap-2.5">
                      <span
                        className="material-symbols-outlined text-[#0037c1] text-base shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        shield_lock
                      </span>
                      <div>
                        <dt className="font-semibold text-slate-900">Bảo mật hồ sơ y tế</dt>
                        <dd className="text-slate-600 leading-relaxed mt-0.5">
                          {stripParentheticalNotes(pkg.sampleTerms.dataPrivacyPolicy)}
                        </dd>
                      </div>
                    </div>
                  )}
                </dl>
              </div>
            </div>

            {/* Right: Member Selector + Dual-Track Entry Points */}
            <div
              id="package-config-panel"
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5 lg:sticky lg:top-6"
            >
              <div className="space-y-1.5" aria-live="polite">
                <h2 className="text-xs font-bold text-[#0037c1] uppercase tracking-wide">
                  Cấu Hình Đăng Ký Gói
                </h2>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-2xl font-bold text-[#0037c1] tabular-nums">
                    {formatVnd(totalEstimatedPrice)}
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    ~ {formatVnd(monthlyAverage)}/tháng
                  </span>
                </div>
                <p className="text-xs text-slate-600 tabular-nums">
                  Giá gốc {formatVnd(pkg.basePrice)} cho {pkg.includedMembers} thành viên trong{' '}
                  {pkg.durationMonths} tháng.
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Giá niêm yết (chưa gồm phụ thu hạng CSYT/trình độ bác sĩ; mức phụ thu hiển thị rõ khi chọn bác sĩ).
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Số lượng thành viên gia đình
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Từ {minMembers} đến {maxMembers} người
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg p-1">
                    <button
                      type="button"
                      aria-label="Giảm số thành viên"
                      disabled={clampedMembers <= minMembers}
                      onClick={() =>
                        handleMemberCountChange(Math.max(minMembers, clampedMembers - 1))
                      }
                      className="w-11 h-11 sm:w-10 sm:h-10 rounded flex items-center justify-center text-slate-700 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-bold"
                    >
                      -
                    </button>
                    <span
                      data-testid="package-detail-member-count"
                      className="min-w-[3.5rem] text-center text-xs font-bold text-slate-900 tabular-nums"
                    >
                      {clampedMembers} người
                    </span>
                    <button
                      type="button"
                      aria-label="Tăng số thành viên"
                      disabled={clampedMembers >= maxMembers}
                      onClick={() =>
                        handleMemberCountChange(Math.min(maxMembers, clampedMembers + 1))
                      }
                      className="w-11 h-11 sm:w-10 sm:h-10 rounded flex items-center justify-center text-slate-700 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>

                {extraMembers > 0 && (
                  <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-100 tabular-nums">
                    <span>
                      Phụ phí +{extraMembers} thành viên ({pkg.durationMonths} tháng)
                    </span>
                    <span className="font-semibold text-slate-900">
                      +{formatVnd(extraMemberCost)}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div className="space-y-1">
                  <Link
                    href={trackAHref}
                    className="w-full py-3 px-4 rounded-xl bg-[#0037c1] hover:bg-[#002c9a] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-xs"
                  >
                    <span className="material-symbols-outlined text-lg" aria-hidden="true">
                      person_search
                    </span>
                    <span>Gia đình tự chọn bác sĩ</span>
                  </Link>
                  <p className="text-xs text-slate-500 px-1">
                    Xem danh sách, chuyên khoa và mức phụ thu của từng bác sĩ.
                  </p>
                </div>

                <div className="space-y-1">
                  <Link
                    href={trackBHref}
                    className="w-full py-3 px-4 rounded-xl border border-[#0037c1] bg-blue-50 hover:bg-blue-100 text-[#0037c1] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <span className="material-symbols-outlined text-lg" aria-hidden="true">
                      auto_awesome
                    </span>
                    <span>Hệ thống gợi ý bác sĩ phù hợp</span>
                  </Link>
                  <p className="text-xs text-slate-500 px-1">
                    Trả lời nhanh nhu cầu để hệ thống ghép bác sĩ phù hợp nhất.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Sticky Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-slate-200 px-4 py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.08)]">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 tabular-nums">
              {clampedMembers} thành viên · {pkg.durationMonths} tháng
            </div>
            <div className="text-base font-bold text-[#0037c1] tabular-nums truncate">
              Tổng: {formatVnd(totalEstimatedPrice)}
            </div>
          </div>
          <a
            href="#package-config-panel"
            className="shrink-0 px-4 py-2.5 rounded-xl bg-[#0037c1] hover:bg-[#002c9a] text-white text-xs font-semibold transition-colors"
          >
            Chọn bác sĩ ngay
          </a>
        </div>
      </div>

      <LandingFooter />
    </div>
  );
}
