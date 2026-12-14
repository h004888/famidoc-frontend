'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Home,
  PackageOpen,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { LandingHeader, LandingFooter } from '@/features/landing';
import { publicApi, type PublicPackageItemDto } from '@/lib/api';

export interface PackagesCatalogViewProps {
  initialPackages?: PublicPackageItemDto[];
}

type FamilySizeFilter = 'ALL' | 'SMALL' | 'MEDIUM' | 'LARGE';
type DurationFilter = 'ALL' | 'SHORT' | 'LONG';

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

function getPackageAudienceHint(pkg: PublicPackageItemDto): string {
  if (pkg.description && pkg.description.trim().length > 0) {
    return pkg.description.trim();
  }
  return `Phù hợp gia đình ${pkg.includedMembers}–${pkg.maxMembers} người, thời hạn ${pkg.durationMonths} tháng.`;
}

function getFeaturedPackageId(packages: PublicPackageItemDto[]): string | null {
  if (packages.length < 2) return null;
  const preferred =
    packages.find((p) => p.packageCode === 'AN_TAM') ??
    packages.find((p) => p.packageCode === 'DONG_HANH');
  return preferred?.id ?? packages[1]?.id ?? null;
}

export function PackagesCatalogView({ initialPackages }: PackagesCatalogViewProps = {}) {
  const [packages, setPackages] = useState<PublicPackageItemDto[]>(initialPackages ?? []);
  const [isLoading, setIsLoading] = useState(!initialPackages);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isMonthlyView, setIsMonthlyView] = useState(false);

  const [familySizeFilter, setFamilySizeFilter] = useState<FamilySizeFilter>('ALL');
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('ALL');

  const [selectedEstimatorPkgId, setSelectedEstimatorPkgId] = useState<string>(
    initialPackages?.[0]?.id ?? ''
  );
  const [memberCount, setMemberCount] = useState<number>(
    initialPackages?.[0]?.includedMembers ?? 1
  );

  const fetchPackages = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await publicApi.getPackages({ limit: 50 });
      const items = res.items ?? [];
      setPackages(items);
      if (items.length > 0) {
        setSelectedEstimatorPkgId((prev) =>
          prev && items.some((p) => p.id === prev) ? prev : items[0]!.id
        );
        setMemberCount((prev) => (prev > 0 ? prev : items[0]!.includedMembers));
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách gói chăm sóc từ máy chủ.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialPackages) return;
    void fetchPackages();
  }, [initialPackages]);

  const filteredPackages = useMemo(() => {
    return packages.filter((pkg) => {
      if (familySizeFilter === 'SMALL' && pkg.includedMembers > 2) return false;
      if (familySizeFilter === 'MEDIUM' && (pkg.maxMembers < 3 || pkg.includedMembers > 5)) {
        return false;
      }
      if (familySizeFilter === 'LARGE' && pkg.maxMembers < 6) return false;

      if (durationFilter === 'SHORT' && pkg.durationMonths > 3) return false;
      if (durationFilter === 'LONG' && pkg.durationMonths < 6) return false;

      return true;
    });
  }, [packages, familySizeFilter, durationFilter]);

  const featuredPackageId = useMemo(() => getFeaturedPackageId(packages), [packages]);

  const estimatorPkg = useMemo(() => {
    return (
      packages.find((p) => p.id === selectedEstimatorPkgId) ?? packages[0] ?? null
    );
  }, [packages, selectedEstimatorPkgId]);

  const handleSelectEstimatorPkg = (pkg: PublicPackageItemDto) => {
    setSelectedEstimatorPkgId(pkg.id);
    setMemberCount(Math.max(1, pkg.includedMembers));
  };

  const minMembers = estimatorPkg
    ? Math.min(Math.max(1, estimatorPkg.includedMembers), Math.max(1, estimatorPkg.maxMembers))
    : 1;
  const maxMembers = estimatorPkg ? Math.max(1, estimatorPkg.maxMembers) : 1;
  const clampedMemberCount = Math.min(Math.max(minMembers, memberCount), maxMembers);
  const extraMembers = estimatorPkg
    ? Math.max(0, clampedMemberCount - estimatorPkg.includedMembers)
    : 0;
  const extraMemberFeeTotal = estimatorPkg
    ? extraMembers * estimatorPkg.additionalMemberMonthlyPrice * estimatorPkg.durationMonths
    : 0;
  const totalEstimatedPrice = (estimatorPkg?.basePrice ?? 0) + extraMemberFeeTotal;
  const monthlyAverageEstimated = estimatorPkg
    ? Math.round(totalEstimatedPrice / Math.max(1, estimatorPkg.durationMonths))
    : 0;

  return (
    <div className="bg-background min-h-screen text-foreground font-sans antialiased flex flex-col justify-between pb-24 md:pb-0">
      <LandingHeader />

      <main className="w-full flex-1">
        {/* Hero Title */}
        <section className="relative bg-gradient-to-b from-primary-soft/80 via-surface-subtle to-background border-b border-border pt-12 pb-16 sm:pt-16 sm:pb-20 text-center text-foreground">
          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] xl:text-5xl font-bold tracking-tight text-foreground text-balance">
              Gói Bác Sĩ Gia Đình &amp; Bảng Giá Dịch Vụ
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed text-pretty">
              Rõ ràng số lượt khám tại nhà, tư vấn từ xa và số người trong gia đình. Bạn chỉ cần chọn gói phù hợp rồi chọn bác sĩ mình muốn hoặc để hệ thống gợi ý giúp.
            </p>
            <nav
              aria-label="Breadcrumb"
              className="inline-flex items-center justify-center gap-1.5 text-sm text-muted-foreground font-medium"
            >
              <Link
                href="/"
                className="hover:text-primary transition-colors inline-flex items-center gap-1.5 min-h-11 px-2"
              >
                <Home className="size-4" aria-hidden="true" />
                <span>Trang chủ</span>
              </Link>
              <span className="text-border-strong" aria-hidden="true">/</span>
              <span aria-current="page" className="text-primary font-semibold">Gói dịch vụ</span>
            </nav>
          </div>
        </section>

        {/* Billing View Switcher */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-7 relative z-20 flex justify-center">
          <div className="inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-background border border-border shadow-md text-xs sm:text-sm font-semibold">
            <button
              type="button"
              aria-pressed={!isMonthlyView}
              onClick={() => setIsMonthlyView(false)}
              className={`px-5 py-2.5 rounded-xl transition-all cursor-pointer min-h-11 ${
                !isMonthlyView
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle'
              }`}
            >
              Giá Trọn Gói Cả Kỳ
            </button>
            <button
              type="button"
              aria-pressed={isMonthlyView}
              onClick={() => setIsMonthlyView(true)}
              className={`px-5 py-2.5 rounded-xl transition-all cursor-pointer min-h-11 ${
                isMonthlyView
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle'
              }`}
            >
              Bình Quân Theo Tháng
            </button>
          </div>
        </div>

        {/* Packages Grid */}
        <section className="pt-12 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-8 space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground text-balance">
              Danh Mục Gói Chăm Sóc Sức Khỏe
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground text-pretty">
              Toàn bộ thông số giá và hạn mức dưới đây là giá niêm yết, được đồng bộ từ hệ thống gói dịch vụ đang
              phát hành. Giá cuối cùng được cập nhật theo hạng cơ sở y tế và trình độ bác sĩ khi bạn chọn bác sĩ.
            </p>
          </div>

          {/* Quick Filters */}
          {!isLoading && !loadError && packages.length > 0 && (
            <div
              className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl bg-surface-subtle border border-border"
              aria-label="Bộ lọc gói chăm sóc"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground-secondary mr-1">
                  <SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />
                  <span>Quy mô:</span>
                </span>
                {(
                  [
                    { value: 'ALL', label: 'Tất cả' },
                    { value: 'SMALL', label: '1–2 người' },
                    { value: 'MEDIUM', label: '3–5 người' },
                    { value: 'LARGE', label: '6+ người' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={familySizeFilter === item.value}
                    onClick={() => setFamilySizeFilter(item.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-9 ${
                      familySizeFilter === item.value
                        ? 'bg-primary text-on-primary'
                        : 'bg-background text-foreground-secondary border border-border hover:border-border-strong'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-foreground-secondary mr-1">
                  Thời hạn:
                </span>
                {(
                  [
                    { value: 'ALL', label: 'Mọi thời hạn' },
                    { value: 'SHORT', label: '1–3 tháng' },
                    { value: 'LONG', label: '6–12 tháng' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={durationFilter === item.value}
                    onClick={() => setDurationFilter(item.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-9 ${
                      durationFilter === item.value
                        ? 'bg-primary text-on-primary'
                        : 'bg-background text-foreground-secondary border border-border hover:border-border-strong'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6" data-testid="packages-loading">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="bg-background rounded-2xl border border-border p-6 space-y-4 animate-pulse"
                >
                  <div className="h-4 w-24 bg-muted rounded" />
                  <div className="h-6 w-40 bg-muted rounded" />
                  <div className="h-8 w-32 bg-muted rounded" />
                  <div className="space-y-2 pt-3 border-t border-border">
                    <div className="h-3 bg-muted rounded w-full" />
                    <div className="h-3 bg-muted rounded w-5/6" />
                    <div className="h-3 bg-muted rounded w-4/6" />
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="bg-destructive-subtle rounded-2xl border border-destructive/30 p-8 text-center max-w-lg mx-auto space-y-4">
              <p className="text-sm font-semibold text-destructive">{loadError}</p>
              <button
                type="button"
                onClick={() => void fetchPackages()}
                className="px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold cursor-pointer min-h-11"
              >
                Thử tải lại
              </button>
            </div>
          ) : packages.length === 0 ? (
            <div
              role="status"
              className="bg-background rounded-2xl border border-border p-10 text-center max-w-md mx-auto space-y-4 shadow-sm"
            >
              <div className="w-14 h-14 bg-primary-soft text-primary rounded-full flex items-center justify-center mx-auto">
                <PackageOpen className="size-6" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-foreground">Chưa có gói chăm sóc nào</h3>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Hiện chưa có gói chăm sóc sức khỏe nào đang phát hành.
              </p>
            </div>
          ) : filteredPackages.length === 0 ? (
            <div
              role="status"
              className="bg-surface-subtle rounded-2xl border border-border p-10 text-center max-w-md mx-auto space-y-4"
            >
              <h3 className="text-lg font-bold text-foreground">
                Không có gói phù hợp với bộ lọc
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Thử điều chỉnh quy mô gia đình hoặc thời hạn để xem các gói đang phát hành.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFamilySizeFilter('ALL');
                  setDurationFilter('ALL');
                }}
                className="px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold cursor-pointer min-h-11"
              >
                Xem tất cả gói
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
              {filteredPackages.map((pkg) => {
                const monthlyAvg = Math.round(
                  pkg.basePrice / Math.max(1, pkg.durationMonths)
                );
                const displayPrice = isMonthlyView ? formatVnd(monthlyAvg) : formatVnd(pkg.basePrice);
                const displayPeriod = isMonthlyView ? '/tháng' : `/${pkg.durationMonths} tháng`;
                const isFeatured = pkg.id === featuredPackageId;

                return (
                  <div
                    key={pkg.id}
                    data-testid={`package-card-${pkg.packageCode}`}
                    className={`rounded-2xl p-6 flex flex-col justify-between bg-background transition-all ${
                      isFeatured
                        ? 'border-2 border-primary shadow-glow-cobalt'
                        : 'border border-border shadow-xs hover:shadow-md hover:border-primary/50'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-soft text-primary tabular-nums">
                            {pkg.durationMonths} tháng
                          </span>
                          {isFeatured && (
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary text-on-primary">
                              Phổ biến nhất
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-bold text-foreground leading-snug line-clamp-2">
                          {pkg.packageName}
                        </h3>
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {getPackageAudienceHint(pkg)}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-border">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-bold text-primary tabular-nums">
                            {displayPrice}
                          </span>
                          <span className="text-xs sm:text-sm text-muted-foreground font-medium tabular-nums">
                            {displayPeriod}
                          </span>
                        </div>
                      </div>

                      <ul className="space-y-2.5 pt-3 border-t border-border text-xs sm:text-sm text-foreground-secondary">
                        <li className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Thành viên mặc định</span>
                          <span className="font-bold text-foreground tabular-nums">
                            {pkg.includedMembers} người
                          </span>
                        </li>
                        <li className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Thành viên tối đa</span>
                          <span className="font-bold text-foreground tabular-nums">
                            {pkg.maxMembers} người
                          </span>
                        </li>
                        <li className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Khám tại nhà</span>
                          <span className="font-bold text-foreground tabular-nums">
                            {pkg.periodicVisitsQuota} lượt
                          </span>
                        </li>
                        <li className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Telehealth</span>
                          <span className="font-bold text-foreground tabular-nums">
                            {pkg.telehealthQuota} lượt
                          </span>
                        </li>
                      </ul>
                    </div>

                    <div className="pt-5 mt-5 border-t border-border">
                      <Link
                        href={`/packages/${encodeURIComponent(pkg.id)}`}
                        className="w-full py-2.5 px-3 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors min-h-11"
                      >
                        <span>Xem chi tiết</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* FamiDoc Trust & Legal Strip */}
          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-surface-subtle border border-border flex items-start gap-3">
              <div className="p-2 rounded-lg bg-primary-soft text-primary shrink-0">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">Hợp đồng gia đình 4 bên</h3>
                <p className="text-xs text-muted-foreground">
                  Ký kết minh bạch giữa Gia đình, Bác sĩ gia đình, Cơ sở y tế đối tác và FamiDoc.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-subtle border border-border flex items-start gap-3">
              <div className="p-2 rounded-lg bg-primary-soft text-primary shrink-0">
                <Building2 className="size-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">CSYT đối tác có GPHĐ</h3>
                <p className="text-xs text-muted-foreground">
                  100% phòng khám, bệnh viện liên kết đã được xác thực Giấy phép hoạt động y tế.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-subtle border border-border flex items-start gap-3">
              <div className="p-2 rounded-lg bg-primary-soft text-primary shrink-0">
                <RefreshCw className="size-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">Thay thế bác sĩ bất khả kháng</h3>
                <p className="text-xs text-muted-foreground">
                  Đảm bảo chăm sóc liên tục bằng bác sĩ tương đương nếu bác sĩ phụ trách vắng mặt đột xuất.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Estimator */}
        {estimatorPkg && (
          <section className="py-14 bg-canvas border-t border-b border-border">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              <div className="text-center max-w-2xl mx-auto space-y-2">
                <h2 className="text-2xl sm:text-3xl font-bold text-foreground text-balance">
                  Dự Toán Chi Phí Thực Tế Theo Gia Đình Bạn
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Chọn gói và số thành viên để xem ngay chi phí trọn gói và bình quân mỗi tháng.
                </p>
              </div>

              <div className="bg-background rounded-2xl shadow-sm border border-border p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-7 space-y-6">
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-foreground uppercase">
                      Bước 1: Chọn gói dịch vụ
                    </h3>
                    <div className="grid grid-cols-2 gap-2.5">
                      {packages.map((p) => {
                        const isSelected = estimatorPkg.id === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleSelectEstimatorPkg(p)}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              isSelected
                                ? 'border-primary bg-primary-soft ring-2 ring-primary/20'
                                : 'border-border hover:border-border-strong bg-background'
                            }`}
                          >
                            <div className="font-bold text-xs sm:text-sm text-foreground">
                              {p.packageName}
                            </div>
                            <div className="text-xs text-primary font-medium tabular-nums">
                              {p.durationMonths} tháng · {formatVnd(p.basePrice)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center gap-2 flex-wrap">
                      <h3 className="text-xs font-bold text-foreground uppercase">
                        Bước 2: Số thành viên gia đình
                      </h3>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Gói gồm <strong>{estimatorPkg.includedMembers}</strong> · Tối đa{' '}
                        <strong>{estimatorPkg.maxMembers}</strong> người
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={clampedMemberCount <= minMembers}
                        onClick={() =>
                          setMemberCount(Math.max(minMembers, clampedMemberCount - 1))
                        }
                        aria-label="Giảm số thành viên gia đình"
                        className="w-11 h-11 rounded-lg border border-border-strong bg-surface-subtle hover:bg-muted flex items-center justify-center font-bold text-lg text-foreground disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                      >
                        -
                      </button>
                      <div className="w-24 text-center tabular-nums font-bold text-xl text-foreground">
                        {clampedMemberCount}{' '}
                        <span className="text-xs font-normal text-muted-foreground">người</span>
                      </div>
                      <button
                        type="button"
                        disabled={clampedMemberCount >= maxMembers}
                        onClick={() =>
                          setMemberCount(Math.min(maxMembers, clampedMemberCount + 1))
                        }
                        aria-label="Tăng số thành viên gia đình"
                        className="w-11 h-11 rounded-lg border border-border-strong bg-surface-subtle hover:bg-muted flex items-center justify-center font-bold text-lg text-foreground disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                <div
                  className="lg:col-span-5 bg-surface-subtle rounded-xl p-5 border border-border space-y-4"
                  aria-live="polite"
                >
                  <h3 className="font-bold text-sm text-foreground pb-2 border-b border-border">
                    Bảng Bóc Tách Dự Toán
                  </h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-border/60">
                      <span className="text-muted-foreground tabular-nums">
                        Gói cơ bản ({estimatorPkg.durationMonths} tháng · {estimatorPkg.includedMembers} người):
                      </span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatVnd(estimatorPkg.basePrice)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/60">
                      <span className="text-muted-foreground tabular-nums">
                        Phụ phí thêm người ({extraMembers} người):
                      </span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {extraMembers > 0 ? `+${formatVnd(extraMemberFeeTotal)}` : '0đ'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 text-muted-foreground">
                      <span>Lượt khám tại nhà / Telehealth:</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {estimatorPkg.periodicVisitsQuota} / {estimatorPkg.telehealthQuota} lượt
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border space-y-2">
                    <div className="text-xs text-muted-foreground font-medium">
                      Giá niêm yết (chưa gồm phụ thu hạng CSYT/trình độ bác sĩ):
                    </div>
                    <div className="text-2xl font-bold text-primary tabular-nums">
                      {formatVnd(totalEstimatedPrice)}
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      Bình quân: <strong className="text-foreground">{formatVnd(monthlyAverageEstimated)}/tháng</strong>
                    </div>
                    <p className="text-xs text-muted-foreground pt-1">
                      Phụ thu hạng CSYT/trình độ bác sĩ chỉ áp dụng khi bạn chọn bác sĩ chuyên khoa sâu hoặc bệnh viện tuyến đầu và luôn hiển thị rõ trước khi ký hợp đồng.
                    </p>
                  </div>

                  <Link
                    href={`/packages/${encodeURIComponent(estimatorPkg.id)}?members=${clampedMemberCount}`}
                    className="w-full py-2.5 px-4 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors min-h-11"
                  >
                    <span>
                      Xem chi tiết {estimatorPkg.packageName} ({clampedMemberCount} người)
                    </span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      <LandingFooter />
    </div>
  );
}
