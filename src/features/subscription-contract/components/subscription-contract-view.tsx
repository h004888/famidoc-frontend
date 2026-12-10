'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  History,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  contractsApi,
  type FamilyGateStatusDto,
  type FourPartyContract,
} from '@/lib/api';
import { ContractRenewalDialog } from './contract-renewal-dialog';
import { DoctorContractInitiationPanel } from './doctor-contract-initiation-panel';
import { FamilyDoctorReplacementCard } from './family-doctor-replacement-card';

const OPEN_CONTRACT_STATUS_SET = new Set([
  'ACTIVE',
  'PENDING_DOCTOR_REVIEW',
  'PENDING_APPROVAL',
  'PENDING_PAYMENT',
  'PAID_PENDING_APPROVAL',
  'PENDING_ACTIVATION',
  'DRAFT',
  'FAMILY_SIGNED',
  'FACILITY_ASSIGNED',
  'DOCTOR_ACCEPTED',
  'PLATFORM_SIGNED',
]);

const STATUS_BADGE_MAP: Record<string, { label: string; className: string }> = {
  ACTIVE: {
    label: 'Đang hiệu lực',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  PENDING_DOCTOR_REVIEW: {
    label: 'Chờ BS thẩm định',
    className: 'border-violet-300 bg-violet-50 text-violet-900',
  },
  APPROVAL_REJECTED: {
    label: 'BS từ chối tiếp nhận',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  APPROVAL_EXPIRED: {
    label: 'Quá hạn thẩm định',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  PENDING_PAYMENT: {
    label: 'Chờ thanh toán',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  PAID_PENDING_APPROVAL: {
    label: 'Đã thanh toán – chờ duyệt',
    className: 'border-sky-300 bg-sky-50 text-sky-900',
  },
  PENDING_ACTIVATION: {
    label: 'Đã thanh toán – chờ hiệu lực',
    className: 'border-sky-300 bg-sky-50 text-sky-900',
  },
  PENDING_APPROVAL: {
    label: 'Chờ ký 4 bên',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  DRAFT: {
    label: 'Chờ ký 4 bên',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  FAMILY_SIGNED: {
    label: 'Đang ký 4 bên',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  FACILITY_ASSIGNED: {
    label: 'Đang ký 4 bên',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  DOCTOR_ACCEPTED: {
    label: 'Đang ký 4 bên',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  PLATFORM_SIGNED: {
    label: 'Đang ký 4 bên',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  EXPIRED: {
    label: 'Đã hết hạn',
    className: 'border-slate-300 bg-slate-100 text-slate-700',
  },
  TERMINATED: {
    label: 'Đã chấm dứt',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
};

const shortDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function formatShortDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? shortDateFormatter.format(parsed)
    : value;
}

function cleanDisplayAddress(value?: string | null): string {
  if (!value) return '';
  return value
    .replace(/\s*,\s*/g, ', ')
    .replace(/(,\s*){2,}/g, ', ')
    .replace(/^,\s*|,\s*$/g, '')
    .trim();
}

type ExtendedContractItem = FourPartyContract & {
  contractStatus?: string;
  startDate?: string;
  endDate?: string;
  totalAmountVnd?: number;
  memberCount?: number;
  upgradedFromId?: string | null;
  remainingHomeVisits?: number;
  totalHomeVisits?: number;
  remainingTelehealth?: number;
  totalTelehealth?: number;
};

function getEffectiveContractStatus(item: ExtendedContractItem): string {
  return String(
    item.rawContractStatus || item.contractStatus || item.status || '',
  ).toUpperCase();
}

export function SubscriptionContractView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const packageParam = searchParams?.get('packageId');
  const doctorParam = searchParams?.get('doctorId');
  const facilityParam = searchParams?.get('facilityId');
  const rawMembersParam = searchParams?.get('members');
  const parsedMembersParam =
    rawMembersParam !== null ? Number(rawMembersParam) : 1;
  const requestedMembersValue = Number.isFinite(parsedMembersParam)
    ? Math.trunc(parsedMembersParam)
    : 0;
  const matchSessionParam = searchParams?.get('matchSessionId');
  const queueParam = searchParams?.get('queueId');
  const hasDoctorBookingContext = Boolean(
    (packageParam && doctorParam) || matchSessionParam || queueParam,
  );

  const [contracts, setContracts] = useState<FourPartyContract[]>([]);
  const [gateStatus, setGateStatus] = useState<FamilyGateStatusDto | null>(null);
  const [loading, setLoading] = useState(!hasDoctorBookingContext);
  const [error, setError] = useState('');
  const [renewContractId, setRenewContractId] = useState<string | null>(null);
  const [historyExpanded, setHistoryExpanded] = useState(true);

  const loadContracts = () => {
    setLoading(true);
    setError('');
    Promise.all([
      contractsApi.getMedicalContracts(),
      typeof contractsApi.getFamilyGateStatus === 'function'
        ? contractsApi.getFamilyGateStatus().catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([list, gate]) => {
        setContracts(Array.isArray(list) ? list : []);
        if (gate) setGateStatus(gate);
      })
      .catch(() => {
        setError('Chưa tải được danh sách gói dịch vụ và hợp đồng.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    if (hasDoctorBookingContext) return;
    loadContracts();
  }, [hasDoctorBookingContext]);

  if (hasDoctorBookingContext) {
    return (
      <div className="min-h-screen bg-[#f5f6f8] text-slate-900 font-sans antialiased">
        <main className="w-full max-w-4xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
          <DoctorContractInitiationPanel
            packageId={packageParam ?? undefined}
            doctorId={doctorParam ?? undefined}
            facilityId={facilityParam ?? undefined}
            matchSessionId={matchSessionParam ?? undefined}
            queueId={queueParam ?? undefined}
            requestedMembers={requestedMembersValue}
          />
        </main>
      </div>
    );
  }

  const extendedContracts = contracts as ExtendedContractItem[];
  const activeContracts = extendedContracts.filter(
    (item) => getEffectiveContractStatus(item) === 'ACTIVE',
  );
  const pendingOpenContracts = extendedContracts.filter((item) => {
    const status = getEffectiveContractStatus(item);
    return status !== 'ACTIVE' && OPEN_CONTRACT_STATUS_SET.has(status);
  });
  const historyContracts = extendedContracts.filter(
    (item) => !OPEN_CONTRACT_STATUS_SET.has(getEffectiveContractStatus(item)),
  );

  const computedOpenCount = extendedContracts.filter((item) =>
    OPEN_CONTRACT_STATUS_SET.has(getEffectiveContractStatus(item)),
  ).length;

  const openContractCount = gateStatus?.openContractCount ?? computedOpenCount;
  const maxOpenContracts = gateStatus?.maxOpenContracts ?? 3;
  const isContractCapReached = openContractCount >= maxOpenContracts;

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 font-sans antialiased">
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {!loading &&
          activeContracts.map((activeContract) => (
            <FamilyDoctorReplacementCard
              key={activeContract.id}
              contractId={activeContract.id}
              showResolvedCard={false}
              onReplaced={loadContracts}
            />
          ))}

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="flex items-center gap-2 text-lg sm:text-xl font-bold text-slate-900">
                  <History className="size-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Gói Chăm Sóc &amp; Hợp Đồng Gia Đình</span>
                </h1>
                <Badge
                  data-testid="open-contracts-quota-badge"
                  variant="outline"
                  className={`text-[11px] font-semibold tabular-nums ${
                    isContractCapReached
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-primary/25 bg-primary/5 text-primary'
                  }`}
                >
                  {openContractCount} / {maxOpenContracts} gói đang mở
                </Badge>
              </div>
              <p className="text-xs text-slate-600">
                Chọn một gói dịch vụ bên dưới để xem hạn mức quyền lợi và bản hợp đồng PDF. Tài khoản có thể quản lý tối đa {maxOpenContracts} nhóm chăm sóc song song.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isContractCapReached ? (
                <Button
                  type="button"
                  size="sm"
                  disabled
                  data-testid="add-care-group-contract-btn"
                  title={`Tài khoản đã đạt giới hạn tối đa ${maxOpenContracts} gói chăm sóc đang mở`}
                  className="rounded-xl text-xs font-semibold"
                >
                  <Plus className="mr-1 size-3.5" aria-hidden="true" />
                  Đăng ký thêm gói chăm sóc
                </Button>
              ) : (
                <Button
                  asChild
                  size="sm"
                  data-testid="add-care-group-contract-btn"
                  className="rounded-xl text-xs font-semibold"
                >
                  <Link href="/doctors">
                    <Plus className="mr-1 size-3.5" aria-hidden="true" />
                    Đăng ký thêm gói chăm sóc
                  </Link>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={loadContracts}
                className="rounded-xl text-xs font-semibold cursor-pointer"
              >
                <RefreshCw
                  className={`mr-1.5 size-3.5 ${loading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Làm mới
              </Button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div
              role="status"
              className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500"
            >
              <RefreshCw
                className="size-4 animate-spin text-primary"
                aria-hidden="true"
              />
              <span>Đang tải danh sách gói dịch vụ &amp; hợp đồng…</span>
            </div>
          ) : contracts.length === 0 ? (
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-6 text-center text-xs text-slate-600">
              <p>Gia đình chưa có gói dịch vụ hoặc hợp đồng nào.</p>
              <Link
                href="/doctors"
                className="mt-2 inline-block font-semibold text-primary hover:underline"
              >
                Tìm bác sĩ &amp; đăng ký gói
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              {/* 1. Gói đang hoạt động (Card nổi bật) */}
              {activeContracts.length > 0 && (
                <div data-testid="active-contracts-section" className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Gói đang hoạt động ({activeContracts.length})
                  </h2>
                  <div className="space-y-3">
                    {activeContracts.map((item) => {
                      const price = Number(
                        item.totalAmountVnd ?? item.packagePrice ?? 0,
                      );
                      const members = item.memberCount ?? item.membersCount ?? 1;
                      const startStr = formatShortDate(
                        item.startDate || item.activatedAt,
                      );
                      const endStr = formatShortDate(
                        item.endDate || item.expiresAt,
                      );
                      const cleanedAddress = cleanDisplayAddress(item.homeVisitAddress);
                      const hasHomeQuota =
                        typeof item.remainingHomeVisits === 'number' ||
                        typeof item.totalHomeVisits === 'number';
                      const hasTeleQuota =
                        typeof item.remainingTelehealth === 'number' ||
                        typeof item.totalTelehealth === 'number';

                      return (
                        <article
                          key={item.id}
                          data-testid={`active-contract-card-${item.id}`}
                          onClick={(e) => {
                            if ((e.target as HTMLElement).closest('button, a')) return;
                            router.push(`/family/subscription/${item.id}`);
                          }}
                          className="cursor-pointer rounded-2xl border border-emerald-200/90 bg-emerald-50/25 p-4 sm:p-5 shadow-xs space-y-4 transition-colors hover:bg-emerald-50/40"
                        >
                          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-base font-bold text-slate-900">
                                  {item.careGroupName ||
                                    item.packageName ||
                                    'Gói Chăm Sóc Sức Khỏe Gia Đình'}
                                </span>
                                <Badge
                                  variant="outline"
                                  className="border-emerald-300 bg-emerald-50 text-emerald-900 text-[11px] font-semibold"
                                >
                                  Đang hiệu lực
                                </Badge>
                                {item.upgradedFromId && (
                                  <Badge
                                    variant="outline"
                                    className="border-sky-200 bg-sky-50 text-sky-800 text-[10px] font-semibold"
                                  >
                                    Kỳ gia hạn
                                  </Badge>
                                )}
                                {item.isProxyRegistration && (
                                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800 border border-blue-200/80">
                                    Đăng ký hộ
                                  </span>
                                )}
                                {item.contractNumber && (
                                  <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums border border-slate-200">
                                    {item.contractNumber}
                                  </span>
                                )}
                              </div>
                              {item.careGroupName && item.packageName && (
                                <p className="text-xs font-semibold text-slate-700">
                                  {item.packageName}
                                </p>
                              )}
                              <p className="text-xs text-slate-600">
                                Bác sĩ phụ trách:{' '}
                                <strong className="text-slate-900">
                                  {item.doctorName || 'Chờ phân công bác sĩ'}
                                </strong>
                                {item.facilityName ? ` · ${item.facilityName}` : ''}
                              </p>
                              {cleanedAddress && (
                                <p className="text-xs text-slate-600">
                                  Điểm khám: {cleanedAddress}
                                </p>
                              )}
                              {(item.onSiteContactName || item.onSiteContactPhone) && (
                                <p className="text-xs text-slate-600">
                                  Người liên hệ:{' '}
                                  {[item.onSiteContactName, item.onSiteContactPhone]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>

                            <div className="text-left sm:text-right shrink-0 space-y-0.5">
                              <p className="text-sm sm:text-base font-bold text-primary tabular-nums">
                                {price.toLocaleString('vi-VN')} đ
                                <span className="text-xs font-medium text-slate-500">
                                  {' '}
                                  · {members} thành viên
                                </span>
                              </p>
                              <p className="text-xs text-slate-600 tabular-nums">
                                Hiệu lực: {startStr} – {endStr}
                              </p>
                            </div>
                          </div>

                          {(hasHomeQuota || hasTeleQuota) && (
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 rounded-xl border border-emerald-200/70 bg-white/90 px-3.5 py-2.5 text-xs">
                              {hasHomeQuota && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-600 font-medium">
                                    Khám tại nhà
                                  </span>
                                  <span className="font-bold text-slate-900 tabular-nums">
                                    Còn {item.remainingHomeVisits ?? 0}
                                    {typeof item.totalHomeVisits === 'number'
                                      ? ` / ${item.totalHomeVisits}`
                                      : ''}{' '}
                                    lượt
                                  </span>
                                </div>
                              )}
                              {hasTeleQuota && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-600 font-medium">
                                    Tư vấn Video
                                  </span>
                                  <span className="font-bold text-slate-900 tabular-nums">
                                    Còn {item.remainingTelehealth ?? 0}
                                    {typeof item.totalTelehealth === 'number'
                                      ? ` / ${item.totalTelehealth}`
                                      : ''}{' '}
                                    lượt
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/60 pt-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                asChild
                                size="sm"
                                variant="outline"
                                className="rounded-xl bg-white text-xs font-semibold"
                              >
                                <Link href={`/family/subscription/${item.id}`}>
                                  <FileText className="mr-1.5 size-3.5" aria-hidden="true" />
                                  Xem chi tiết &amp; PDF
                                </Link>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => setRenewContractId(item.id)}
                                className="rounded-xl text-xs font-semibold cursor-pointer"
                              >
                                Gia hạn hợp đồng
                              </Button>
                            </div>
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="rounded-xl border-rose-200 bg-white text-rose-700 hover:bg-rose-50 hover:text-rose-800 text-xs font-semibold"
                            >
                              <Link href={`/family/subscription/${item.id}`}>
                                Hủy gói dịch vụ
                              </Link>
                            </Button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Gói đang chờ xử lý / chờ thanh toán */}
              {pendingOpenContracts.length > 0 && (
                <div data-testid="pending-contracts-section" className="space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    Gói đang chờ xử lý ({pendingOpenContracts.length})
                  </h2>
                  <div className="overflow-x-auto rounded-xl border border-amber-200/80">
                    <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
                      <thead className="bg-amber-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <tr className="border-b border-amber-200/70">
                          <th className="px-4 py-3">Gói dịch vụ</th>
                          <th className="px-4 py-3">Bác sĩ / CSYT</th>
                          <th className="px-4 py-3">Hiệu lực</th>
                          <th className="px-4 py-3">Trạng thái</th>
                          <th className="px-4 py-3 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {pendingOpenContracts.map((item) => {
                          const statusKey = getEffectiveContractStatus(item);
                          const statusBadge = STATUS_BADGE_MAP[statusKey] ?? {
                            label: 'Đang xử lý',
                            className: 'border-slate-200 bg-slate-50 text-slate-700',
                          };
                          const price = Number(
                            item.totalAmountVnd ?? item.packagePrice ?? 0,
                          );
                          const members = item.memberCount ?? item.membersCount ?? 1;
                          const startStr = formatShortDate(
                            item.startDate || item.activatedAt,
                          );
                          const endStr = formatShortDate(
                            item.endDate || item.expiresAt,
                          );
                          const cleanedAddress = cleanDisplayAddress(
                            item.homeVisitAddress,
                          );

                          return (
                            <tr
                              key={item.id}
                              tabIndex={0}
                              onClick={() =>
                                router.push(`/family/subscription/${item.id}`)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  router.push(`/family/subscription/${item.id}`);
                                }
                              }}
                              className="cursor-pointer transition-colors hover:bg-slate-50/90 focus-visible:bg-slate-50 focus-visible:outline-none"
                            >
                              <td className="px-4 py-3.5 align-top">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold text-slate-900">
                                    {item.careGroupName ||
                                      item.packageName ||
                                      'Gói Chăm Sóc Sức Khỏe Gia Đình'}
                                  </span>
                                  {item.upgradedFromId && (
                                    <Badge
                                      variant="outline"
                                      className="border-sky-200 bg-sky-50 text-sky-800 text-[10px] font-semibold"
                                    >
                                      Kỳ gia hạn
                                    </Badge>
                                  )}
                                  {item.isProxyRegistration && (
                                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800 border border-blue-200/80">
                                      Đăng ký hộ
                                    </span>
                                  )}
                                </div>
                                {item.careGroupName && item.packageName && (
                                  <div className="mt-0.5 text-xs font-medium text-slate-700">
                                    {item.packageName}
                                  </div>
                                )}
                                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                  {item.contractNumber ? `${item.contractNumber} · ` : ''}
                                  {price.toLocaleString('vi-VN')} đ · {members} thành viên
                                </div>
                                {cleanedAddress && (
                                  <div className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                                    Điểm khám: {cleanedAddress}
                                  </div>
                                )}
                                {(item.onSiteContactName || item.onSiteContactPhone) && (
                                  <div className="mt-0.5 text-[11px] text-slate-500">
                                    Người liên hệ:{' '}
                                    {[item.onSiteContactName, item.onSiteContactPhone]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <div className="font-medium text-slate-900">
                                  {item.doctorName || 'Chờ phân công bác sĩ'}
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-500">
                                  {item.facilityName || '—'}
                                </div>
                              </td>
                              <td className="px-4 py-3.5 align-top text-xs text-slate-600 tabular-nums">
                                {startStr} – {endStr}
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <Badge
                                  variant="outline"
                                  className={`text-[11px] font-semibold ${statusBadge.className}`}
                                >
                                  {statusBadge.label}
                                </Badge>
                              </td>
                              <td className="px-4 py-3.5 align-middle text-right">
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                                  Chi tiết
                                  <ChevronRight className="size-4" aria-hidden="true" />
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. Lịch sử gói & hợp đồng đã kết thúc */}
              {historyContracts.length > 0 && (
                <div data-testid="history-contracts-section" className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Lịch sử gói &amp; hợp đồng đã kết thúc ({historyContracts.length})
                    </h2>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      data-testid="toggle-history-contracts-btn"
                      onClick={() => setHistoryExpanded((prev) => !prev)}
                      className="h-7 rounded-lg px-2.5 text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      {historyExpanded ? (
                        <>
                          Thu gọn
                          <ChevronUp className="ml-1 size-3.5" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          Mở rộng
                          <ChevronDown className="ml-1 size-3.5" aria-hidden="true" />
                        </>
                      )}
                    </Button>
                  </div>

                  {historyExpanded && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                      <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
                        <thead className="bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <tr className="border-b border-slate-200">
                            <th className="px-4 py-3">Gói dịch vụ</th>
                            <th className="px-4 py-3">Bác sĩ / CSYT</th>
                            <th className="px-4 py-3">Hiệu lực</th>
                            <th className="px-4 py-3">Trạng thái</th>
                            <th className="px-4 py-3 text-right">Chi tiết</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {historyContracts.map((item) => {
                            const statusKey = getEffectiveContractStatus(item);
                            const statusBadge = STATUS_BADGE_MAP[statusKey] ?? {
                              label: 'Đã kết thúc',
                              className: 'border-slate-200 bg-slate-50 text-slate-700',
                            };
                            const price = Number(
                              item.totalAmountVnd ?? item.packagePrice ?? 0,
                            );
                            const members = item.memberCount ?? item.membersCount ?? 1;
                            const startStr = formatShortDate(
                              item.startDate || item.activatedAt,
                            );
                            const endStr = formatShortDate(
                              item.endDate || item.expiresAt,
                            );
                            const cleanedAddress = cleanDisplayAddress(
                              item.homeVisitAddress,
                            );

                            return (
                              <tr
                                key={item.id}
                                tabIndex={0}
                                onClick={() =>
                                  router.push(`/family/subscription/${item.id}`)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    router.push(`/family/subscription/${item.id}`);
                                  }
                                }}
                                className="cursor-pointer transition-colors hover:bg-slate-50/90 focus-visible:bg-slate-50 focus-visible:outline-none text-slate-700"
                              >
                                <td className="px-4 py-3.5 align-top">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold text-slate-900">
                                      {item.careGroupName ||
                                        item.packageName ||
                                        'Gói Chăm Sóc Sức Khỏe Gia Đình'}
                                    </span>
                                    {item.upgradedFromId && (
                                      <Badge
                                        variant="outline"
                                        className="border-sky-200 bg-sky-50 text-sky-800 text-[10px] font-semibold"
                                      >
                                        Kỳ gia hạn
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                    {item.contractNumber ? `${item.contractNumber} · ` : ''}
                                    {price.toLocaleString('vi-VN')} đ · {members} thành viên
                                  </div>
                                  {cleanedAddress && (
                                    <div className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                                      Điểm khám: {cleanedAddress}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 align-top">
                                  <div className="font-medium text-slate-800">
                                    {item.doctorName || '—'}
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-slate-500">
                                    {item.facilityName || '—'}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 align-top text-xs text-slate-600 tabular-nums">
                                  {startStr} – {endStr}
                                </td>
                                <td className="px-4 py-3.5 align-top">
                                  <Badge
                                    variant="outline"
                                    className={`text-[11px] font-semibold ${statusBadge.className}`}
                                  >
                                    {statusBadge.label}
                                  </Badge>
                                </td>
                                <td className="px-4 py-3.5 align-middle text-right text-slate-400">
                                  <ChevronRight className="inline size-4" aria-hidden="true" />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {renewContractId && (
        <ContractRenewalDialog
          contractId={renewContractId}
          onClose={() => setRenewContractId(null)}
          onSuccess={() => {
            setRenewContractId(null);
            loadContracts();
          }}
        />
      )}
    </div>
  );
}
