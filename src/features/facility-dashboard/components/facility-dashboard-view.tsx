'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { facilitiesApi, type FacilityOverviewDto } from '@/lib/api/facilities.api';
import { contractsApi, type StaffingContractItem } from '@/lib/api/contracts.api';
import { extractErrorMessage } from '@/lib/api';
import { formatEncounterTime } from '@/lib/encounter-dual-lane';
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from 'recharts';
import { KpiStatCard, DashboardChartCard } from '@/components/dashboard';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Progress } from '@/components/ui/progress';

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const channelChartConfig = {
  visits: {
    label: 'Lượt khám',
    color: 'var(--chart-1)',
  },
} satisfies ChartConfig;

const ENCOUNTER_TYPE_LABELS: Record<string, { label: string; className: string }> = {
  HOME_VISIT: {
    label: 'Khám tại nhà',
    className: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  TELEHEALTH: {
    label: 'Telehealth',
    className: 'border-teal-200 bg-teal-50 text-teal-700',
  },
  FACILITY_VISIT: {
    label: 'Tại cơ sở',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
};

const ENCOUNTER_STATUS_LABELS: Record<string, { label: string; className: string }> = {
  REQUESTED: {
    label: 'Chờ xác nhận',
    className: 'border-slate-200 bg-slate-50 text-slate-700',
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    className: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  ON_THE_WAY: {
    label: 'Đang di chuyển',
    className: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  ARRIVED: {
    label: 'Đã đến nơi',
    className: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  },
  IN_PROGRESS: {
    label: 'Đang khám',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  PENDING_RECORD: {
    label: 'Chờ ghi bệnh án',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  WRAP_UP: {
    label: 'Đang hoàn tất',
    className: 'border-teal-200 bg-teal-50 text-teal-700',
  },
  COMPLETED: {
    label: 'Hoàn tất',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  NO_SHOW: {
    label: 'Vắng mặt',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  DISPUTED: {
    label: 'Đang tranh chấp',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
};

function formatDateVi(rawDate: string): string {
  if (!rawDate) return '—';
  const parts = rawDate.slice(0, 10).split('-');
  if (parts.length !== 3) return rawDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function FacilityDashboardView() {
  const [facilityName, setFacilityName] = useState<string>('Cơ sở Y tế Đối tác');
  const [facilityCode, setFacilityCode] = useState<string>('CSYT-VN');
  const [isFacilityActive, setIsFacilityActive] = useState<boolean | null>(null);
  const [facilityOnboardingStatus, setFacilityOnboardingStatus] = useState<string | null>(null);
  const [hasActiveB2b, setHasActiveB2b] = useState<boolean>(false);
  const [legalRejectionReason, setLegalRejectionReason] = useState<string | null>(null);
  const [pendingContract, setPendingContract] = useState<StaffingContractItem | null>(null);

  const [overview, setOverview] = useState<FacilityOverviewDto | null>(null);
  const [isLoadingOverview, setIsLoadingOverview] = useState<boolean>(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const loadDashboardData = useCallback(async (isMountedCheck?: () => boolean) => {
    setIsLoadingOverview(true);
    setOverviewError(null);

    const profilePromise = facilitiesApi.getMyFacilityProfile().catch(() => null);
    const overviewPromise = facilitiesApi.getMyOverview();

    const [profileSettled, overviewResult] = await Promise.allSettled([
      profilePromise,
      overviewPromise,
    ]);

    if (isMountedCheck && !isMountedCheck()) return;

    const data = profileSettled.status === 'fulfilled' ? profileSettled.value : null;
    if (data) {
      if (data.facilityName) setFacilityName(data.facilityName);
      setFacilityCode(
        data.operatingLicense ||
          (data.id ? data.id.slice(0, 8).toUpperCase() : '---')
      );
      const active = Boolean(data.verificationStatus === 'ACTIVE' || data.status === 'ACTIVE');
      setIsFacilityActive(active);
      setFacilityOnboardingStatus(data.onboardingStatus ?? null);
      setHasActiveB2b(Boolean(data.hasActiveStaffingContract));
      setLegalRejectionReason(data.legalRejectionReason ?? null);

      if (active) {
        contractsApi
          .getStaffingContracts()
          .then((res) => {
            if (isMountedCheck && !isMountedCheck()) return;
            if (res && Array.isArray(res.data)) {
              const activeB2bFromList = res.data.some((c) => c.status === 'ACTIVE');
              if (activeB2bFromList) {
                setHasActiveB2b(true);
              }
              const draft = res.data.find(
                (c) =>
                  c.rawStatus === 'PENDING_FACILITY_SIGNATURE' ||
                  (c.status === 'DRAFT' &&
                    c.rawStatus !== 'REVISION_REQUESTED' &&
                    !c.facilitySigned)
              );
              setPendingContract(draft || null);
            }
          })
          .catch(() => {});
      }
    }

    if (overviewResult.status === 'fulfilled') {
      setOverview(overviewResult.value);
      if (overviewResult.value.revenue.activeB2bContractCode) {
        setHasActiveB2b(true);
      }
    } else {
      setOverview(null);
      setOverviewError(
        extractErrorMessage(
          overviewResult.reason,
          'Không thể tải số liệu tổng quan vận hành của cơ sở y tế.'
        )
      );
    }

    setIsLoadingOverview(false);
  }, []);

  useEffect(() => {
    let isMounted = true;
    void loadDashboardData(() => isMounted);
    return () => {
      isMounted = false;
    };
  }, [loadDashboardData]);

  const stats = overview
    ? [
        {
          title: 'Bác sĩ trực thuộc',
          value: overview.doctors.total.toLocaleString('vi-VN'),
          subtitle: `${overview.doctors.active} đang hoạt động • ${overview.doctors.pending} chờ duyệt`,
          href: '/facility/doctors',
          icon: 'group',
          iconBg: 'bg-blue-50 text-blue-600',
        },
        {
          title: 'Lượt khám tháng này',
          value: overview.encounters.total.toLocaleString('vi-VN'),
          subtitle: `${overview.encounters.completed} hoàn tất • ${overview.encounters.confirmed + overview.encounters.inProgress} đang/sắp khám`,
          href: '/facility/schedules',
          icon: 'calendar_month',
          iconBg: 'bg-emerald-50 text-emerald-600',
        },
        {
          title: 'Tỷ lệ hoàn thành lịch khám',
          value: `${overview.encounters.completionRatePercent}%`,
          subtitle: `Hạn mức hộ ${overview.doctors.panelUtilizationPercent}% (${overview.doctors.activePanelCount}/${overview.doctors.maxPanelCapacity} hộ)`,
          href: '/facility/coordination',
          icon: 'vital_signs',
          iconBg: 'bg-violet-50 text-violet-600',
        },
        {
          title: 'Doanh thu B2B tháng này',
          value: vndFormatter.format(overview.revenue.facilityShareVnd),
          subtitle: `Tổng thu ${vndFormatter.format(overview.revenue.grossVnd)} • ${overview.revenue.invoiceCount} hóa đơn`,
          href: '/facility/revenue',
          icon: 'verified_user',
          iconBg: 'bg-amber-50 text-amber-600',
        },
      ]
    : [];

  const totalEncounters = overview?.encounters.total ?? 0;
  const homeCount = overview?.encounters.byChannel.HOME_VISIT ?? 0;
  const teleCount = overview?.encounters.byChannel.TELEHEALTH ?? 0;
  const calcChannelPct = (count: number) =>
    totalEncounters > 0 ? Math.round((count / totalEncounters) * 100) : 0;

  const channelChartData = [
    {
      channel: 'Tại nhà',
      visits: homeCount,
      share: `${calcChannelPct(homeCount)}%`,
      fill: 'var(--chart-1)',
    },
    {
      channel: 'Telehealth',
      visits: teleCount,
      share: `${calcChannelPct(teleCount)}%`,
      fill: 'var(--chart-2)',
    },
  ];

  return (
    <div className="min-h-screen bg-[#f5f6f8] font-sans text-slate-900 antialiased">
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        {/* Compact Facility Header (above-the-fold priority) */}
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-primary">
              <span className="material-symbols-outlined text-[22px]">local_hospital</span>
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                {facilityName}
              </h1>
              <p className="text-xs text-slate-500">
                Số GPHĐ: <span className="font-semibold text-slate-700 tabular-nums">{facilityCode}</span> •
                Quản lý mạng lưới Bác sĩ Gia đình FamiDoc
              </p>
            </div>
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            {isFacilityActive === true ? (
              hasActiveB2b ? (
                <>
                  <Button asChild size="sm" className="flex-1 rounded-full px-4 text-xs font-semibold sm:flex-none">
                    <Link href="/facility/doctors">
                      <span className="material-symbols-outlined text-[16px]">person_add</span>
                      <span>Quản lý Bác sĩ</span>
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="flex-1 rounded-full border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
                  >
                    <Link href="/facility/coordination">
                      <span className="material-symbols-outlined text-[16px] text-primary">rule_settings</span>
                      <span>Điều phối cơ sở</span>
                    </Link>
                  </Button>
                </>
              ) : (
                <Button asChild size="sm" className="flex-1 rounded-full px-4 text-xs font-semibold sm:flex-none">
                  <Link
                    href={
                      pendingContract
                        ? `/facility/contracts/${pendingContract.id}`
                        : '/facility/contracts'
                    }
                  >
                    <span className="material-symbols-outlined text-[16px]">contract_edit</span>
                    <span>
                      {pendingContract ? 'Xem & Ký Hợp đồng B2B' : 'Hợp đồng Hợp tác B2B'}
                    </span>
                  </Link>
                </Button>
              )
            ) : (
              <Button asChild size="sm" className="flex-1 rounded-full bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 sm:flex-none">
                <Link href="/facility/legal-profile">
                  <span className="material-symbols-outlined text-[16px]">policy</span>
                  <span>Hoàn thiện Hồ sơ Pháp lý</span>
                </Link>
              </Button>
            )}
          </div>
        </header>

        {/* Action Banner: Hoàn thiện hồ sơ pháp lý hoặc đang chờ thẩm định khi chưa ACTIVE */}
        {isFacilityActive === false && (
          facilityOnboardingStatus === 'LEGAL_SUBMITTED' ? (
            <div className="p-4 sm:p-5 rounded-2xl border border-indigo-200 bg-indigo-50 text-indigo-950 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-800">
                  <span className="material-symbols-outlined text-base">hourglass_top</span>
                  <span>Hồ sơ pháp lý đã nộp · Đang chờ Admin FamiDoc thẩm định</span>
                </div>
                <p className="text-xs sm:text-sm text-indigo-900 leading-relaxed">
                  Hệ thống đã tiếp nhận hồ sơ pháp lý của cơ sở y tế và đang chờ Quản trị viên đối soát CSDL Quốc gia. Các chức năng B2B &amp; quản lý bác sĩ sẽ tự động mở khóa ngay khi được kích hoạt ACTIVE.
                </p>
              </div>
              <Link
                href="/facility/legal-profile"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-all shrink-0 self-start md:self-auto"
              >
                <span>Xem hồ sơ đã nộp</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </Link>
            </div>
          ) : (
            <div className="p-4 sm:p-5 rounded-2xl border border-amber-300 bg-amber-50 text-amber-950 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                  <span className="material-symbols-outlined text-base">policy</span>
                  <span>Tài khoản cơ sở y tế đang chờ duyệt pháp lý</span>
                </div>
                <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                  {legalRejectionReason
                    ? `Hồ sơ pháp lý cần bổ sung: "${legalRejectionReason}". Vui lòng cập nhật và nộp lại để Admin kích hoạt.`
                    : 'Vui lòng hoàn thiện và nộp hồ sơ pháp lý (GPHĐ, Mã số thuế, Tài khoản ngân hàng và bản scan PDF/Ảnh). Các chức năng B2B & quản lý bác sĩ sẽ tự động mở khóa sau khi Admin duyệt.'}
                </p>
              </div>
              <Link
                href="/facility/legal-profile"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-all shrink-0 self-start md:self-auto"
              >
                <span>Nộp / Cập nhật Hồ sơ Pháp lý</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </Link>
            </div>
          )
        )}

        {/* Action Banner: Hợp đồng B2B chờ ký kết (Flow 2.1) */}
        {pendingContract && (
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4 border border-slate-800">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                  Hợp đồng Hợp tác B2B cần hoàn tất ký số
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                {pendingContract.contractNumber} ({pendingContract.facilitySharePercent}% Doanh thu CSYT)
              </h3>
              <p className="text-xs text-slate-300">
                Quản trị viên FamiDoc đã phát hành dự thảo hợp đồng B2B. Cơ sở y tế vui lòng xem xét và ký số Bước 1 để hoàn tất kích hoạt với FamiDoc.
              </p>
            </div>

            <Link
              href={`/facility/contracts/${pendingContract.id}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all shrink-0 self-start md:self-auto"
            >
              <span className="material-symbols-outlined text-base">draw</span>
              <span>Xem &amp; Ký số ngay</span>
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </Link>
          </div>
        )}

        {/* Loading State */}
        {isLoadingOverview && !overview && (
          <div role="status" className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {[1, 2, 3, 4].map((idx) => (
              <Card key={idx} className="h-32 animate-pulse rounded-2xl border-slate-200/80 bg-white p-5">
                <div className="h-4 w-28 rounded bg-slate-100" />
                <div className="mt-4 h-7 w-20 rounded bg-slate-100" />
                <div className="mt-3 h-3 w-40 rounded bg-slate-100" />
              </Card>
            ))}
          </div>
        )}

        {/* Error State */}
        {overviewError && !isLoadingOverview && (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-rose-600">error</span>
              <div>
                <p className="text-sm font-bold">Không thể tải dữ liệu tổng quan cơ sở y tế</p>
                <p className="mt-0.5 text-xs text-rose-800">{overviewError}</p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => void loadDashboardData()}
              className="shrink-0 cursor-pointer rounded-xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-700"
            >
              Thử lại
            </Button>
          </div>
        )}

        {/* Real Overview Content */}
        {overview && !overviewError && (
          <>
            {/* 4 Clean KPI Cards (Reference-inspired) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {stats.map((s) => (
                <Link
                  key={s.title}
                  href={s.href}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_4px_rgba(0,0,0,0.03)] transition-all hover:border-slate-300 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-full ${s.iconBg}`}>
                      <span className="material-symbols-outlined text-[20px]">{s.icon}</span>
                    </div>
                    <span className="material-symbols-outlined text-[18px] text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-600">
                      chevron_right
                    </span>
                  </div>
                  <div className="mt-4">
                    <div className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                      {s.value}
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-slate-700">{s.title}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{s.subtitle}</p>
                  </div>
                </Link>
              ))}
            </div>

            {/* 2-Column Operational Hub (7/12 Left + 5/12 Right) */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left: Recent Encounters with Date Box (7 cols) */}
              <Card className="flex flex-col justify-between gap-0 overflow-hidden rounded-2xl border-slate-200/80 bg-white py-0 shadow-[0_1px_4px_rgba(0,0,0,0.03)] lg:col-span-7">
                <div>
                  <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="material-symbols-outlined text-[20px] text-primary">calendar_month</span>
                      <CardTitle className="text-base font-bold text-slate-900">
                        Lịch Khám &amp; Điều Phối Gần Đây
                      </CardTitle>
                      {overview.pendingRescheduleCount > 0 && (
                        <Badge
                          variant="outline"
                          className="rounded-full border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums"
                        >
                          {overview.pendingRescheduleCount} đổi lịch chờ duyệt
                        </Badge>
                      )}
                    </div>
                    {isFacilityActive === true && (
                      <Link
                        href="/facility/coordination"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        <span>Xem tất cả</span>
                        <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                      </Link>
                    )}
                  </CardHeader>

                  <CardContent className="divide-y divide-slate-100 p-0">
                    {overview.recentEncounters.length === 0 ? (
                      <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                        <span className="material-symbols-outlined text-[34px] text-slate-300">
                          event_available
                        </span>
                        <p className="mt-2 text-sm font-semibold text-slate-700">
                          Chưa có lịch khám nào phát sinh tại cơ sở
                        </p>
                        <p className="mt-1 max-w-md text-xs text-slate-500">
                          Khi hộ gia đình ký hợp đồng và đặt lịch khám với bác sĩ trực thuộc, lịch điều phối sẽ hiển thị tại đây.
                        </p>
                      </div>
                    ) : (
                      overview.recentEncounters.slice(0, 3).map((enc) => {
                        const typeMeta = ENCOUNTER_TYPE_LABELS[enc.encounterType] ?? {
                          label: enc.encounterType,
                          className: 'border-slate-200 bg-slate-50 text-slate-700',
                        };
                        const statusMeta = ENCOUNTER_STATUS_LABELS[enc.encounterStatus] ?? {
                          label: enc.encounterStatus,
                          className: 'border-slate-200 bg-slate-50 text-slate-700',
                        };
                        const patientLabel =
                          enc.patientNames.length > 0
                            ? enc.patientNames.join(', ')
                            : 'Bệnh nhân hộ gia đình';
                        const dateObj = new Date(enc.scheduledDate);
                        const hasValidDate = Number.isFinite(dateObj.getTime());
                        const dayNum = hasValidDate ? dateObj.getDate() : '--';
                        const monthNum = hasValidDate ? `Tháng ${dateObj.getMonth() + 1}` : '';
                        const weekday = hasValidDate
                          ? ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][dateObj.getDay()]
                          : '';

                        return (
                          <div key={enc.id} className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-slate-50/60 sm:flex-row sm:items-start sm:justify-between sm:px-5">
                            <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
                              {/* Date Box */}
                              <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-200/70 bg-slate-50 py-2 text-center sm:w-16">
                                <span className="text-[10px] font-medium text-slate-500">{weekday}</span>
                                <span className="text-lg font-bold leading-tight text-slate-900 tabular-nums">{dayNum}</span>
                                <span className="text-[10px] font-medium text-slate-500">{monthNum}</span>
                              </div>

                              {/* Details */}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-sm font-bold text-slate-900">{patientLabel}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                                  <span className="material-symbols-outlined text-[15px] text-slate-400">schedule</span>
                                  <span>{formatEncounterTime(enc.scheduledTime)}</span>
                                  <span className="text-slate-300">•</span>
                                  <span className="font-medium text-slate-700">{enc.doctorName}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                  <span className="material-symbols-outlined text-[15px] text-primary">stethoscope</span>
                                  <span>{typeMeta.label}</span>
                                  {enc.specialty && (
                                    <>
                                      <span className="text-slate-300">•</span>
                                      <span>{enc.specialty}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <Badge
                              variant="outline"
                              className={`self-start shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </Badge>
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </div>

                {isFacilityActive === true && (
                  <div className="border-t border-slate-100 p-4">
                    <Button
                      asChild
                      variant="outline"
                      className="w-full rounded-full border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Link href="/facility/schedules">
                        <span className="material-symbols-outlined text-[16px] text-primary">calendar_today</span>
                        <span>Xem lịch khám chi tiết</span>
                        <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                      </Link>
                    </Button>
                  </div>
                )}
              </Card>

              {/* Right: 3 Stacked Clean Cards (5 cols) */}
              <div className="space-y-5 lg:col-span-5">
                {/* Card 1: Operational Health / Capacity */}
                <Card className="gap-4 rounded-2xl border-slate-200/80 bg-white p-5 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                      <span className="material-symbols-outlined text-[20px] text-primary">monitoring</span>
                      <span>Công Suất Vận Hành</span>
                    </CardTitle>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      Tháng {overview.encounters.month}/{overview.encounters.year}
                    </span>
                  </div>

                  <div className="space-y-3.5 text-xs">
                    <div>
                      <div className="mb-1.5 flex justify-between font-semibold">
                        <span className="text-slate-600">Tỷ lệ hoàn thành lịch khám</span>
                        <span className="font-bold text-primary tabular-nums">
                          {overview.encounters.completionRatePercent}% ({overview.encounters.completed}/{overview.encounters.total} ca)
                        </span>
                      </div>
                      <Progress
                        value={overview.encounters.completionRatePercent}
                        aria-label="Tỷ lệ hoàn thành lịch khám"
                        className="h-2 bg-slate-100 [&_[data-slot=progress-indicator]]:bg-emerald-500"
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex justify-between font-semibold">
                        <span className="text-slate-600">Công suất Panel Cap (Bác sĩ/Hộ)</span>
                        <span className="font-bold text-emerald-600 tabular-nums">
                          {overview.doctors.panelUtilizationPercent}% ({overview.doctors.activePanelCount}/{overview.doctors.maxPanelCapacity} hộ)
                        </span>
                      </div>
                      <Progress
                        value={overview.doctors.panelUtilizationPercent}
                        aria-label="Công suất Panel Cap"
                        className="h-2 bg-slate-100 [&_[data-slot=progress-indicator]]:bg-primary"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-600">
                        Đổi lịch chờ duyệt:{' '}
                        <strong className="text-slate-900 tabular-nums">{overview.pendingRescheduleCount} yêu cầu</strong>
                      </span>
                      <Button asChild size="sm" variant="outline" className="h-8 rounded-full border-slate-200 px-3 text-xs font-semibold">
                        <Link href="/facility/coordination">
                          <span>Xem chi tiết</span>
                          <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                        </Link>
                      </Button>
                    </div>
                  </div>
                </Card>

                {/* Card 2: Channel Distribution Chart */}
                <DashboardChartCard
                  title="Phân Bổ Kênh Dịch Vụ Y Tế"
                  description={`Tỷ lệ các kênh khám tháng ${overview.encounters.month}/${overview.encounters.year}`}
                  config={channelChartConfig}
                  chartClassName="h-[150px]"
                  footer={
                    <div className="grid grid-cols-2 gap-2 text-center text-[11px]">
                      <div className="rounded-xl bg-slate-50 px-2 py-1.5">
                        <div className="font-medium text-slate-500">Tại nhà</div>
                        <div className="font-bold text-slate-900 tabular-nums">
                          {calcChannelPct(homeCount)}% ({homeCount} ca)
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 px-2 py-1.5">
                        <div className="font-medium text-slate-500">Telehealth</div>
                        <div className="font-bold text-slate-900 tabular-nums">
                          {calcChannelPct(teleCount)}% ({teleCount} ca)
                        </div>
                      </div>
                    </div>
                  }
                >
                  <BarChart data={channelChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="channel" tickLine={false} axisLine={false} tickMargin={6} />
                    <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
                    <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                    <Bar dataKey="visits" radius={[8, 8, 0, 0]}>
                      {channelChartData.map((entry) => (
                        <Cell key={entry.channel} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </DashboardChartCard>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
