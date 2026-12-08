'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Home,
  Search,
  Video,
} from 'lucide-react';
import { encountersApi, type EncounterItem } from '@/lib/api/encounters.api';
import { medicalBooksApi, type BookFamily } from '@/lib/api/medical-books.api';
import { formatEncounterTime } from '@/lib/encounter-dual-lane';

function getTodayVnDateKey(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function formatDateVn(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const raw = String(isoDate).slice(0, 10);
  const parts = raw.split('-');
  if (parts.length !== 3) return raw;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getSessionGroup(item: EncounterItem): 'MORNING' | 'AFTERNOON' {
  if (item.slotWindow === 'AFTERNOON') return 'AFTERNOON';
  if (item.slotWindow === 'MORNING') return 'MORNING';
  const hh = Number(formatEncounterTime(item.scheduledTime).split(':')[0] ?? '8');
  return hh >= 12 ? 'AFTERNOON' : 'MORNING';
}

function getFamilyId(item: EncounterItem): string | null {
  return item.contract?.familyUnit?.id ?? null;
}

function getFamilyTitle(item: EncounterItem): string {
  const careGroup = item.contract?.careGroupName?.trim();
  const baseName =
    item.contract?.familyUnit?.familyName ||
    item.contract?.familyRepresentativeName ||
    item.contract?.familyUnit?.representativeUser?.fullName ||
    item.contract?.familyUnit?.representativeUser?.name ||
    item.patient?.fullName ||
    'Gia đình';
  return careGroup ? `${careGroup} (${baseName})` : baseName;
}

function getFamilyAddress(item: EncounterItem): string {
  return (
    item.contract?.homeVisitAddress ||
    item.contract?.familyUnit?.homeAddress ||
    item.contract?.familyUnit?.address ||
    item.patient?.address ||
    'Chưa cập nhật địa chỉ'
  );
}

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function isDoctorDone(item: EncounterItem): boolean {
  return Boolean(item.doctorCompletedAt) || item.encounterStatus === 'COMPLETED';
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  COMPLETED: {
    label: 'Đã hoàn tất',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  PENDING_RECORD: {
    label: 'Chờ hoàn tất hồ sơ',
    className: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  WRAP_UP: {
    label: 'Chờ hoàn tất hồ sơ',
    className: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  IN_PROGRESS: {
    label: 'Đang khám',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
  },
  ARRIVED: {
    label: 'Đã đến nơi',
    className: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  ON_THE_WAY: {
    label: 'Đang di chuyển',
    className: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    className: 'border-slate-200 bg-slate-50 text-slate-700',
  },
  REQUESTED: {
    label: 'Chờ xác nhận',
    className: 'border-slate-200 bg-slate-50 text-slate-600',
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
    className: 'border-rose-300 bg-rose-50 text-rose-800',
  },
};

const CONTRACT_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  ACTIVE: {
    label: 'Đang hoạt động',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  PENDING_ACTIVATION: {
    label: 'Chờ kích hoạt',
    className: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  PENDING_PAYMENT: {
    label: 'Chờ thanh toán',
    className: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  PENDING_APPROVAL: {
    label: 'Chờ duyệt',
    className: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  EXPIRED: {
    label: 'Hết hạn',
    className: 'border-slate-200 bg-slate-100 text-slate-600',
  },
  TERMINATED: {
    label: 'Đã chấm dứt',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
};

const FAMILIES_PER_PAGE = 8;

type ViewTab = 'today' | 'history';
type StatusFilter = 'ALL' | 'COMPLETED' | 'PENDING_RECORD' | 'UPCOMING' | 'CLOSED_OTHER';
type TypeFilter = 'ALL' | 'HOME_VISIT' | 'TELEHEALTH';

export function TodayBooksView() {
  const [encounters, setEncounters] = useState<EncounterItem[]>([]);
  const [families, setFamilies] = useState<BookFamily[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState<ViewTab>('today');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [familyFilter, setFamilyFilter] = useState<string>('ALL');

  // Bộ lọc & phân trang cho bảng "Tất cả gia đình" (8 hộ / trang)
  const [familySearch, setFamilySearch] = useState('');
  const [familyStatusFilter, setFamilyStatusFilter] = useState<string>('ALL');
  const [familyPackageFilter, setFamilyPackageFilter] = useState<string>('ALL');
  const [familyPage, setFamilyPage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const [timetableRes, familiesRes] = await Promise.all([
          encountersApi.getDoctorTimetable({ page: 1, pageSize: 50 }),
          medicalBooksApi.families(1, controller.signal),
        ]);
        if (!active) return;
        const rows = Array.isArray(timetableRes?.data) ? timetableRes.data : [];
        setEncounters(rows);
        setPage(1);
        setHasNextPage(
          Boolean(
            timetableRes?.pagination &&
              timetableRes.pagination.page < timetableRes.pagination.totalPages,
          ),
        );
        let allFamilies: BookFamily[] = Array.isArray(familiesRes?.items)
          ? [...familiesRes.items]
          : [];
        let nextFamPage = 2;
        let famHasMore = Boolean(familiesRes?.hasNextPage);
        while (famHasMore && nextFamPage <= 5 && active) {
          const moreFam = await medicalBooksApi.families(
            nextFamPage,
            controller.signal,
          );
          if (!active) return;
          if (Array.isArray(moreFam?.items)) {
            allFamilies = [...allFamilies, ...moreFam.items];
          }
          famHasMore = Boolean(moreFam?.hasNextPage);
          nextFamPage += 1;
        }
        setFamilies(allFamilies);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách sổ khám.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const handleLoadMore = async () => {
    if (loadingMore || !hasNextPage) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await encountersApi.getDoctorTimetable({
        page: nextPage,
        pageSize: 50,
      });
      const moreRows = Array.isArray(res?.data) ? res.data : [];
      setEncounters((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const merged = [...prev];
        for (const item of moreRows) {
          if (!seen.has(item.id)) merged.push(item);
        }
        return merged;
      });
      setPage(nextPage);
      setHasNextPage(
        Boolean(
          res?.pagination && res.pagination.page < res.pagination.totalPages,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải thêm lịch sử khám.',
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const todayKey = useMemo(() => getTodayVnDateKey(), []);

  const todayHomeVisits = useMemo(() => {
    return encounters.filter((item) => {
      const datePart = String(item.scheduledDate ?? '').slice(0, 10);
      return datePart === todayKey && item.encounterType === 'HOME_VISIT';
    });
  }, [encounters, todayKey]);

  const pendingTodayVisits = useMemo(
    () => todayHomeVisits.filter((item) => !isDoctorDone(item)),
    [todayHomeVisits],
  );
  const completedTodayVisits = useMemo(
    () => todayHomeVisits.filter((item) => isDoctorDone(item)),
    [todayHomeVisits],
  );

  const morningVisits = useMemo(
    () => pendingTodayVisits.filter((item) => getSessionGroup(item) === 'MORNING'),
    [pendingTodayVisits],
  );
  const afternoonVisits = useMemo(
    () => pendingTodayVisits.filter((item) => getSessionGroup(item) === 'AFTERNOON'),
    [pendingTodayVisits],
  );

  const familyVisitStats = useMemo(() => {
    const map = new Map<string, { total: number; completed: number }>();
    for (const item of encounters) {
      const fid = getFamilyId(item);
      if (!fid) continue;
      const current = map.get(fid) ?? { total: 0, completed: 0 };
      current.total += 1;
      if (isDoctorDone(item)) current.completed += 1;
      map.set(fid, current);
    }
    return map;
  }, [encounters]);

  const familyPackageOptions = useMemo(() => {
    const names = new Set<string>();
    for (const f of families) {
      if (f.contract?.packageName) names.add(f.contract.packageName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [families]);

  const filteredFamilies = useMemo(() => {
    const q = normalizeSearchText(familySearch.trim());
    return families.filter((family) => {
      if (
        familyStatusFilter !== 'ALL' &&
        (family.contract?.contractStatus ?? 'NONE') !== familyStatusFilter
      ) {
        return false;
      }
      if (
        familyPackageFilter !== 'ALL' &&
        (family.contract?.packageName ?? '') !== familyPackageFilter
      ) {
        return false;
      }
      if (q) {
        const hay = normalizeSearchText(
          [
            family.representativeName,
            family.homeAddress ?? '',
            family.contract?.packageName ?? '',
            family.contract?.contractNumber ?? '',
          ].join(' '),
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [families, familySearch, familyStatusFilter, familyPackageFilter]);

  const totalFamilyPages = Math.max(
    1,
    Math.ceil(filteredFamilies.length / FAMILIES_PER_PAGE),
  );
  const safeFamilyPage = Math.min(familyPage, totalFamilyPages);
  const paginatedFamilies = useMemo(() => {
    const start = (safeFamilyPage - 1) * FAMILIES_PER_PAGE;
    return filteredFamilies.slice(start, start + FAMILIES_PER_PAGE);
  }, [filteredFamilies, safeFamilyPage]);

  const completedTotalCount = useMemo(
    () => encounters.filter((item) => isDoctorDone(item)).length,
    [encounters],
  );

  const pendingRecordCount = useMemo(
    () =>
      encounters.filter(
        (item) =>
          !isDoctorDone(item) &&
          ['PENDING_RECORD', 'WRAP_UP', 'IN_PROGRESS'].includes(
            String(item.encounterStatus || '').toUpperCase(),
          ),
      ).length,
    [encounters],
  );

  const filteredHistoryEncounters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...encounters]
      .filter((item) => {
        const status = String(item.encounterStatus || '').toUpperCase();
        const done = isDoctorDone(item);

        if (statusFilter === 'COMPLETED' && !done) return false;
        if (
          statusFilter === 'PENDING_RECORD' &&
          (done || !['PENDING_RECORD', 'WRAP_UP', 'IN_PROGRESS'].includes(status))
        ) {
          return false;
        }
        if (
          statusFilter === 'UPCOMING' &&
          (done || !['CONFIRMED', 'REQUESTED', 'ON_THE_WAY', 'ARRIVED'].includes(status))
        ) {
          return false;
        }
        if (
          statusFilter === 'CLOSED_OTHER' &&
          !['CANCELLED', 'NO_SHOW', 'DISPUTED'].includes(status)
        ) {
          return false;
        }

        if (typeFilter !== 'ALL' && item.encounterType !== typeFilter) {
          return false;
        }

        if (familyFilter !== 'ALL') {
          const fid = getFamilyId(item);
          if (fid !== familyFilter) return false;
        }

        if (q) {
          const hay = [
            getFamilyTitle(item),
            getFamilyAddress(item),
            item.patient?.fullName ?? '',
            ...(item.participants?.map((p) => p.patient?.fullName ?? '') ?? []),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const dateCmp = String(b.scheduledDate ?? '')
          .slice(0, 10)
          .localeCompare(String(a.scheduledDate ?? '').slice(0, 10));
        if (dateCmp !== 0) return dateCmp;
        return String(b.scheduledTime ?? '').localeCompare(
          String(a.scheduledTime ?? ''),
        );
      });
  }, [encounters, statusFilter, typeFilter, familyFilter, searchQuery]);

  const openFamilyHistory = (familyId: string) => {
    setFamilyFilter(familyId);
    setStatusFilter('ALL');
    setTypeFilter('ALL');
    setSearchQuery('');
    setActiveTab('history');
  };

  const renderVisitGroup = (
    title: string,
    items: EncounterItem[],
    actionLabel = 'Mở sổ',
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm text-slate-900">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                <th className="px-4 py-2.5">Giờ khám</th>
                <th className="px-4 py-2.5">Gia đình</th>
                <th className="px-4 py-2.5">Địa chỉ</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => {
                const status = String(item.encounterStatus || '').toUpperCase();
                const isWaitingFamilyArrival =
                  !isDoctorDone(item) &&
                  String(item.encounterType || '').toUpperCase() === 'HOME_VISIT' &&
                  !item.familyConfirmedArrivalAt &&
                  status !== 'DISPUTED' &&
                  status !== 'NO_SHOW' &&
                  status !== 'CANCELLED';
                return (
                  <tr key={item.id} className="bg-white">
                    <td className="px-4 py-3 font-medium text-slate-900 tabular-nums">
                      {formatEncounterTime(item.scheduledTime) || '--:--'}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div>{getFamilyTitle(item)}</div>
                      {isWaitingFamilyArrival && (
                        <span className="mt-1 inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                          Đang khóa • Chờ gia đình xác nhận
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>{getFamilyAddress(item)}</div>
                      {(item.contract?.onSiteContactName || item.contract?.onSiteContactPhone) && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          Người liên hệ:{' '}
                          {[item.contract.onSiteContactName, item.contract.onSiteContactPhone]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/doctor/encounters?encounterId=${encodeURIComponent(item.id)}`}
                        className="inline-flex items-center rounded-md border border-slate-900 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                      >
                        {actionLabel}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 bg-white p-6 text-slate-900">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sổ khám sức khỏe gia đình</h1>
          <p className="mt-1 text-sm text-slate-700">
            Mở sổ khám hôm nay, xem lại lịch sử bệnh án đã hoàn tất và quản lý các lần khám theo từng gia đình.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chế độ xem sổ khám"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'today'}
            onClick={() => setActiveTab('today')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'today'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays size={14} aria-hidden="true" />
            Hôm nay
            {todayHomeVisits.length > 0 && (
              <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[11px] tabular-nums">
                {todayHomeVisits.length}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'history'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList size={14} aria-hidden="true" />
            Quản lý &amp; Lịch sử khám
            {encounters.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[11px] tabular-nums ${
                  activeTab === 'history'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {encounters.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-md border border-red-300 bg-white p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tóm tắt nhanh để bác sĩ nắm số ca cần xử lý / đã hoàn tất */}
      {!loading && encounters.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-slate-300"
          >
            <div>
              <p className="text-xs font-medium text-slate-500">Khám tại nhà hôm nay</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                {todayHomeVisits.length}
              </p>
            </div>
            <CalendarDays size={18} className="text-slate-400" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('PENDING_RECORD');
              setFamilyFilter('ALL');
              setActiveTab('history');
            }}
            className="flex cursor-pointer items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3 text-left transition-colors hover:border-amber-300"
          >
            <div>
              <p className="text-xs font-medium text-amber-800">Đang khám / Chờ chốt hồ sơ</p>
              <p className="mt-0.5 text-lg font-bold text-amber-950 tabular-nums">
                {pendingRecordCount}
              </p>
            </div>
            <Clock size={18} className="text-amber-600" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('COMPLETED');
              setFamilyFilter('ALL');
              setActiveTab('history');
            }}
            className="flex cursor-pointer items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-left transition-colors hover:border-emerald-300"
          >
            <div>
              <p className="text-xs font-medium text-emerald-800">Đã hoàn tất (xem lại)</p>
              <p className="mt-0.5 text-lg font-bold text-emerald-950 tabular-nums">
                {completedTotalCount}
              </p>
            </div>
            <CheckCircle2 size={18} className="text-emerald-600" aria-hidden="true" />
          </button>
        </div>
      )}

      {activeTab === 'today' ? (
        <>
          {!loading && completedTodayVisits.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Đã hoàn tất hôm nay</h2>
              {renderVisitGroup(
                'Bác sĩ đã hoàn tất ca khám',
                completedTodayVisits,
                'Xem tổng kết',
              )}
            </section>
          )}

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Tất cả gia đình
                {!loading && (
                  <span className="ml-2 text-xs font-medium text-slate-500 tabular-nums">
                    ({filteredFamilies.length}/{families.length} hộ)
                  </span>
                )}
              </h2>
            </div>

            {!loading && families.length > 0 && (
              <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-3">
                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Tìm theo hộ gia đình, địa chỉ hoặc gói dịch vụ"
                    value={familySearch}
                    onChange={(e) => {
                      setFamilySearch(e.target.value);
                      setFamilyPage(1);
                    }}
                    placeholder="Tìm tên hộ gia đình, địa chỉ, gói..."
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-slate-400"
                  />
                </div>

                <select
                  aria-label="Lọc theo gói dịch vụ"
                  value={familyPackageFilter}
                  onChange={(e) => {
                    setFamilyPackageFilter(e.target.value);
                    setFamilyPage(1);
                  }}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-slate-400"
                >
                  <option value="ALL">Tất cả gói dịch vụ</option>
                  {familyPackageOptions.map((pkgName) => (
                    <option key={pkgName} value={pkgName}>
                      {pkgName}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Lọc theo trạng thái gói"
                  value={familyStatusFilter}
                  onChange={(e) => {
                    setFamilyStatusFilter(e.target.value);
                    setFamilyPage(1);
                  }}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-slate-400"
                >
                  <option value="ALL">Tất cả trạng thái gói</option>
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="PENDING_ACTIVATION">Chờ kích hoạt</option>
                  <option value="PENDING_PAYMENT">Chờ thanh toán</option>
                  <option value="EXPIRED">Hết hạn</option>
                  <option value="TERMINATED">Đã chấm dứt</option>
                </select>
              </div>
            )}

            {loading ? (
              <p className="text-sm text-slate-700">Đang tải danh sách gia đình...</p>
            ) : families.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
                Chưa có gia đình nào được phân công.
              </div>
            ) : filteredFamilies.length === 0 ? (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-700">
                <p>Không tìm thấy hộ gia đình phù hợp với bộ lọc.</p>
                <button
                  type="button"
                  onClick={() => {
                    setFamilySearch('');
                    setFamilyPackageFilter('ALL');
                    setFamilyStatusFilter('ALL');
                    setFamilyPage(1);
                  }}
                  className="cursor-pointer rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full border-collapse text-left text-sm text-slate-900">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                        <th className="px-4 py-2.5">Hộ gia đình</th>
                        <th className="px-4 py-2.5">Địa chỉ</th>
                        <th className="px-4 py-2.5">Gói dịch vụ</th>
                        <th className="px-4 py-2.5">Trạng thái của gói</th>
                        <th className="px-4 py-2.5">Số lượt khám</th>
                        <th className="px-4 py-2.5 text-right">Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {paginatedFamilies.map((family) => {
                        const stats = familyVisitStats.get(family.id) ?? {
                          total: 0,
                          completed: 0,
                        };
                        const contract = family.contract;
                        const contractBadge = contract
                          ? (CONTRACT_STATUS_BADGE[contract.contractStatus] ?? {
                              label: contract.contractStatus,
                              className: 'border-slate-200 bg-slate-50 text-slate-700',
                            })
                          : null;
                        return (
                          <tr key={family.id} className="bg-white hover:bg-slate-50/60">
                            <td className="px-4 py-3 font-medium text-slate-900">
                              {family.representativeName}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700 max-w-[220px]">
                              {family.homeAddress || '—'}
                            </td>
                            <td className="px-4 py-3">
                              {contract ? (
                                <div>
                                  <div className="font-medium text-slate-900">
                                    {contract.packageName}
                                  </div>
                                  <div className="mt-0.5 whitespace-nowrap text-xs text-slate-500 tabular-nums">
                                    {formatDateVn(contract.startDate)} –{' '}
                                    {formatDateVn(contract.endDate)}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {contractBadge ? (
                                <span
                                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${contractBadge.className}`}
                                >
                                  {contractBadge.label}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-700 tabular-nums">
                              {stats.total > 0
                                ? `${stats.completed}/${stats.total} lượt`
                                : '0 lượt'}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openFamilyHistory(family.id)}
                                className="inline-flex cursor-pointer items-center rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                Chi tiết
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {totalFamilyPages > 1 && (
                  <nav
                    aria-label="Phân trang danh sách hộ gia đình"
                    className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600"
                  >
                    <span className="tabular-nums">
                      Hiển thị {(safeFamilyPage - 1) * FAMILIES_PER_PAGE + 1}–
                      {Math.min(
                        safeFamilyPage * FAMILIES_PER_PAGE,
                        filteredFamilies.length,
                      )}{' '}
                      / {filteredFamilies.length} hộ gia đình
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeFamilyPage <= 1}
                        onClick={() => setFamilyPage((p) => Math.max(1, p - 1))}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <ChevronLeft size={14} aria-hidden="true" />
                        Trang trước
                      </button>
                      <span className="px-1 font-semibold text-slate-800 tabular-nums">
                        Trang {safeFamilyPage} / {totalFamilyPages}
                      </span>
                      <button
                        type="button"
                        disabled={safeFamilyPage >= totalFamilyPages}
                        onClick={() =>
                          setFamilyPage((p) => Math.min(totalFamilyPages, p + 1))
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Trang sau
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </nav>
                )}
              </>
            )}
          </section>
        </>
      ) : (
        <section className="space-y-4" aria-label="Quản lý và lịch sử các lần khám">
          {/* Bộ lọc tìm kiếm */}
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Tìm theo gia đình, thành viên hoặc địa chỉ"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm gia đình, bệnh nhân..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-slate-400"
              />
            </div>

            <select
              aria-label="Lọc theo trạng thái lần khám"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-slate-400"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="COMPLETED">Đã hoàn tất</option>
              <option value="PENDING_RECORD">Đang khám / Chờ chốt hồ sơ</option>
              <option value="UPCOMING">Sắp tới / Đã xác nhận</option>
              <option value="CLOSED_OTHER">Đã hủy / Vắng / Tranh chấp</option>
            </select>

            <select
              aria-label="Lọc theo hình thức khám"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-slate-400"
            >
              <option value="ALL">Tất cả hình thức</option>
              <option value="HOME_VISIT">Khám tại nhà</option>
              <option value="TELEHEALTH">Khám từ xa (Video)</option>
            </select>

            <select
              aria-label="Lọc theo gia đình"
              value={familyFilter}
              onChange={(e) => setFamilyFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-slate-400"
            >
              <option value="ALL">Tất cả gia đình</option>
              {families.map((family) => (
                <option key={family.contractId || family.id} value={family.contractId || family.id}>
                  {family.careGroupName
                    ? `${family.careGroupName} (${family.representativeName})`
                    : family.representativeName}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <p className="text-sm text-slate-700">Đang tải danh sách các lần khám...</p>
          ) : filteredHistoryEncounters.length === 0 ? (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-700">
              <p>Không tìm thấy lần khám phù hợp với bộ lọc hiện tại.</p>
              {(statusFilter !== 'ALL' ||
                typeFilter !== 'ALL' ||
                familyFilter !== 'ALL' ||
                searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL');
                    setTypeFilter('ALL');
                    setFamilyFilter('ALL');
                    setSearchQuery('');
                  }}
                  className="cursor-pointer rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-sm text-slate-900">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                    <th className="px-4 py-2.5">Ngày &amp; giờ khám</th>
                    <th className="px-4 py-2.5">Gia đình</th>
                    <th className="px-4 py-2.5">Hình thức</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-4 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredHistoryEncounters.map((item) => {
                    const statusKey = isDoctorDone(item)
                      ? 'COMPLETED'
                      : String(item.encounterStatus || '').toUpperCase();
                    const badge = STATUS_BADGE[statusKey] ?? {
                      label: statusKey || 'Không rõ',
                      className: 'border-slate-200 bg-slate-50 text-slate-700',
                    };
                    const isVideo = item.encounterType === 'TELEHEALTH';
                    return (
                      <tr key={item.id} className="bg-white hover:bg-slate-50/60">
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                          <div className="font-semibold text-slate-900">
                            {formatDateVn(item.scheduledDate)}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatEncounterTime(item.scheduledTime) || '--:--'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {getFamilyTitle(item)}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {getFamilyAddress(item)}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-medium text-slate-700">
                          <span className="inline-flex items-center gap-1">
                            {isVideo ? (
                              <Video size={13} className="text-indigo-600" aria-hidden="true" />
                            ) : (
                              <Home size={13} className="text-teal-700" aria-hidden="true" />
                            )}
                            {isVideo ? 'Khám từ xa' : 'Khám tại nhà'}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <Link
                            href={`/doctor/encounters?encounterId=${encodeURIComponent(item.id)}`}
                            className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              isDoctorDone(item)
                                ? 'border-emerald-700 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                : 'border-slate-900 bg-white text-slate-900 hover:bg-slate-100'
                            }`}
                          >
                            {isDoctorDone(item) ? 'Xem hồ sơ' : 'Mở sổ'}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {hasNextPage && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {loadingMore ? 'Đang tải thêm...' : 'Tải thêm các lần khám cũ hơn'}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
