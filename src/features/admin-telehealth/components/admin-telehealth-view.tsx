'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import {
  Activity,
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  Home,
  RefreshCw,
  Search,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { PageHeader, EmptyState } from '@/components/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  telehealthApi,
  type AdminEncounterDetailDto,
  type TelehealthEncounterItem,
  type EncounterStatus,
} from '@/lib/api/telehealth.api';
import { cn } from '@/lib/utils';
import { extractEncounterTimeHm } from '@/lib/utils/encounter-format';
import { AdminEncounterDetailDialog } from './admin-encounter-detail-dialog';
import {
  AdminFamilyScheduleDialog,
  type FamilyContractQuotaSummary,
  type FamilyScheduleGroup,
} from './admin-family-schedule-dialog';

type TelehealthFilterStatus = 'ALL' | EncounterStatus;

function isOnlineEncounter(item: TelehealthEncounterItem): boolean {
  return item.encounterType === 'TELEHEALTH' || item.encounterType === 'TELEMEDICINE';
}

function sortEncountersByScheduleDesc(a: TelehealthEncounterItem, b: TelehealthEncounterItem): number {
  const dateA = (a.scheduledDate || '').slice(0, 10);
  const dateB = (b.scheduledDate || '').slice(0, 10);
  if (dateA !== dateB) return dateB.localeCompare(dateA);
  const timeA = extractEncounterTimeHm(a.scheduledTime) || '';
  const timeB = extractEncounterTimeHm(b.scheduledTime) || '';
  return timeB.localeCompare(timeA);
}

function getPatientNames(encounter: TelehealthEncounterItem): string {
  return encounter.participants
    ?.map(({ patient }) => patient?.fullName)
    .filter(Boolean)
    .join(', ') || encounter.patient?.fullName || '';
}

function groupEncountersByFamily(encounters: TelehealthEncounterItem[]): FamilyScheduleGroup[] {
  const map = new Map<
    string,
    {
      familyKey: string;
      familyName: string;
      careGroupName?: string | null;
      familyPhone?: string | null;
      homeAddress?: string | null;
      primaryDoctorName: string;
      primaryFacilityName: string;
      contractsMap: Map<string, FamilyContractQuotaSummary>;
      allEncounters: TelehealthEncounterItem[];
      onlineEncounters: TelehealthEncounterItem[];
      directEncounters: TelehealthEncounterItem[];
      inProgressCount: number;
      rescheduleCount: number;
    }
  >();

  for (const item of encounters) {
    const familyUnitId = item.contract?.familyUnit?.id;
    const repName = item.contract?.familyUnit?.representativeUser?.fullName?.trim();
    const careGroup = item.contract?.careGroupName?.trim();
    const familyKey =
      familyUnitId ||
      (repName ? `rep:${repName.toLowerCase()}` : '') ||
      item.contract?.id ||
      item.contractId ||
      item.id;

    const doctorName =
      item.doctor?.doctorName ||
      item.doctor?.user?.fullName ||
      item.contract?.doctor?.doctorName ||
      item.contract?.doctor?.user?.fullName ||
      'Chưa phân công bác sĩ';
    const facilityName =
      item.contract?.facility?.facilityName ||
      item.doctor?.facility?.facilityName ||
      'Chưa xác định CSYT';

    let group = map.get(familyKey);
    if (!group) {
      group = {
        familyKey,
        familyName: repName || careGroup || 'Hộ gia đình',
        careGroupName: careGroup || null,
        familyPhone: item.contract?.familyUnit?.representativeUser?.phone || null,
        homeAddress:
          item.contract?.homeVisitAddress ||
          item.contract?.familyUnit?.homeAddress ||
          null,
        primaryDoctorName: doctorName,
        primaryFacilityName: facilityName,
        contractsMap: new Map(),
        allEncounters: [],
        onlineEncounters: [],
        directEncounters: [],
        inProgressCount: 0,
        rescheduleCount: 0,
      };
      map.set(familyKey, group);
    }

    const contractId = item.contract?.id || item.contractId || `ct:${item.id}`;
    if (!group.contractsMap.has(contractId)) {
      const pkg = item.contract?.servicePackage;
      group.contractsMap.set(contractId, {
        contractId,
        contractNumber: item.contract?.contractNumber || '',
        contractStatus: item.contract?.contractStatus,
        packageName: pkg?.packageName || pkg?.name || 'Gói chăm sóc gia đình',
        durationMonths: pkg?.durationMonths,
        startDate: item.contract?.startDate ?? null,
        endDate: item.contract?.endDate ?? null,
        memberCount: item.contract?.memberCount,
        doctorName,
        facilityName,
        remainingHomeVisits: item.contract?.remainingHomeVisits,
        totalHomeVisits: pkg?.periodicVisitsQuota,
        remainingTelehealth: item.contract?.remainingTelehealth,
        totalTelehealth: pkg?.telehealthQuota,
        videoQuotaPolicy: pkg?.videoQuotaPolicy,
      });
    }

    group.allEncounters.push(item);
    if (isOnlineEncounter(item)) {
      group.onlineEncounters.push(item);
    } else {
      group.directEncounters.push(item);
    }
    if (item.encounterStatus === 'IN_PROGRESS') group.inProgressCount += 1;
    if (item.encounterStatus === 'RESCHEDULE_REQUESTED') group.rescheduleCount += 1;
  }

  return Array.from(map.values())
    .map((group) => ({
      familyKey: group.familyKey,
      familyName: group.familyName,
      careGroupName: group.careGroupName,
      familyPhone: group.familyPhone,
      homeAddress: group.homeAddress,
      primaryDoctorName: group.primaryDoctorName,
      primaryFacilityName: group.primaryFacilityName,
      contracts: Array.from(group.contractsMap.values()),
      allEncounters: [...group.allEncounters].sort(sortEncountersByScheduleDesc),
      onlineEncounters: [...group.onlineEncounters].sort(sortEncountersByScheduleDesc),
      directEncounters: [...group.directEncounters].sort(sortEncountersByScheduleDesc),
      inProgressCount: group.inProgressCount,
      rescheduleCount: group.rescheduleCount,
    }))
    .sort((a, b) => {
      if (b.inProgressCount !== a.inProgressCount) return b.inProgressCount - a.inProgressCount;
      if (b.rescheduleCount !== a.rescheduleCount) return b.rescheduleCount - a.rescheduleCount;
      return a.familyName.localeCompare(b.familyName, 'vi');
    });
}

function getAggregatedFamilyStatus(group: FamilyScheduleGroup): EncounterStatus {
  if (group.inProgressCount > 0) return 'IN_PROGRESS';
  if (group.rescheduleCount > 0) return 'RESCHEDULE_REQUESTED';
  if (group.allEncounters.some((e) => e.encounterStatus === 'CONFIRMED')) return 'CONFIRMED';
  if (group.allEncounters.some((e) => e.encounterStatus === 'ON_THE_WAY')) return 'ON_THE_WAY';
  if (group.allEncounters.some((e) => e.encounterStatus === 'ARRIVED')) return 'ARRIVED';
  if (group.allEncounters.some((e) => e.encounterStatus === 'REQUESTED')) return 'REQUESTED';
  if (group.allEncounters.some((e) => e.encounterStatus === 'PROPOSED')) return 'PROPOSED';
  if (group.allEncounters.some((e) => e.encounterStatus === 'WRAP_UP')) return 'WRAP_UP';
  if (group.allEncounters.some((e) => e.encounterStatus === 'COMPLETED')) return 'COMPLETED';
  if (group.allEncounters.some((e) => e.encounterStatus === 'NO_SHOW')) return 'NO_SHOW';
  return group.allEncounters[0]?.encounterStatus ?? 'CANCELLED';
}

function StatusBadge({ status }: { status: EncounterStatus }) {
  switch (status) {
    case 'IN_PROGRESS':
      return (
        <Badge
          variant="outline"
          className="gap-1.5 rounded-full border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 shadow-xs"
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
          </span>
          <span>Đang khám</span>
        </Badge>
      );
    case 'CONFIRMED':
      return (
        <Badge
          variant="outline"
          className="gap-1.5 rounded-full border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
          <span>Đã xác nhận</span>
        </Badge>
      );
    case 'COMPLETED':
      return (
        <Badge
          variant="outline"
          className="gap-1.5 rounded-full border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700"
        >
          <CheckCircle2 className="h-3 w-3 text-slate-500" aria-hidden="true" />
          <span>Đã hoàn thành</span>
        </Badge>
      );
    case 'RESCHEDULE_REQUESTED':
      return (
        <Badge
          variant="outline"
          className="gap-1.5 rounded-full border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 animate-pulse"
        >
          <Clock className="h-3 w-3 text-amber-600" aria-hidden="true" />
          <span>Yêu cầu dời lịch</span>
        </Badge>
      );
    case 'CANCELLED':
      return (
        <Badge
          variant="outline"
          className="gap-1.5 rounded-full border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800"
        >
          <VideoOff className="h-3 w-3 text-rose-500" aria-hidden="true" />
          <span>Đã hủy</span>
        </Badge>
      );
    case 'ON_THE_WAY':
    case 'ARRIVED':
      return (
        <Badge variant="outline" className="rounded-full border-sky-200 bg-sky-50 text-sky-800">
          {status === 'ON_THE_WAY' ? 'Bác sĩ đang đến' : 'Bác sĩ đã đến'}
        </Badge>
      );
    case 'REQUESTED':
    case 'PROPOSED':
      return (
        <Badge
          variant="outline"
          className="gap-1.5 rounded-full border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-800"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-purple-500" aria-hidden="true" />
          <span>{status === 'REQUESTED' ? 'Chờ xác nhận' : 'Đang đề xuất'}</span>
        </Badge>
      );
    case 'WRAP_UP':
      return (
        <Badge variant="outline" className="rounded-full border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
          Hoàn thiện hồ sơ
        </Badge>
      );
    case 'NO_SHOW':
      return (
        <Badge variant="outline" className="rounded-full border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
          Vắng mặt
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
          {status}
        </Badge>
      );
  }
}

export function AdminTelehealthView() {
  const [encounters, setEncounters] = useState<TelehealthEncounterItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState<TelehealthFilterStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Selected family for schedule detail modal
  const [selectedFamilyKey, setSelectedFamilyKey] = useState<string | null>(null);

  // Selected encounter for deep clinical detail modal
  const [selectedEncounter, setSelectedEncounter] = useState<TelehealthEncounterItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState<AdminEncounterDetailDto | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailRequestSeqRef = useRef(0);

  const fetchEncounters = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const pageSize = 100;
      const first = await telehealthApi.getEncounters({ page: 1, pageSize });
      const items = [...first.data];
      for (let page = 2; page <= first.pagination.totalPages; page += 1) {
        const response = await telehealthApi.getEncounters({ page, pageSize });
        items.push(...response.data);
      }
      setEncounters(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách lịch khám.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEncounters();
  }, [fetchEncounters]);

  // Gom toàn bộ ca khám theo từng hộ gia đình (mỗi gia đình chỉ hiển thị 1 dòng)
  const familyGroups = useMemo(
    () => groupEncountersByFamily(encounters),
    [encounters],
  );

  // Statistics calculation
  const stats = useMemo(() => {
    const totalFamilies = familyGroups.length;
    const total = encounters.length;
    const inProgress = encounters.filter((e) => e.encounterStatus === 'IN_PROGRESS').length;
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayCount = encounters.filter((e) => {
      const itemDate = e.scheduledDate?.includes('T') ? e.scheduledDate.split('T')[0] : e.scheduledDate;
      return itemDate === todayStr && (e.encounterStatus === 'CONFIRMED' || e.encounterStatus === 'IN_PROGRESS');
    }).length;
    const rescheduleRequests = encounters.filter((e) => e.encounterStatus === 'RESCHEDULE_REQUESTED').length;

    return { totalFamilies, total, inProgress, todayCount, rescheduleRequests };
  }, [encounters, familyGroups.length]);

  // Filtered family groups
  const filteredFamilies = useMemo(() => {
    return familyGroups.filter((group) => {
      if (
        statusFilter !== 'ALL' &&
        !group.allEncounters.some((e) => e.encounterStatus === statusFilter)
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesFamily =
          group.familyName.toLowerCase().includes(q) ||
          (group.careGroupName || '').toLowerCase().includes(q) ||
          (group.familyPhone || '').toLowerCase().includes(q) ||
          group.primaryDoctorName.toLowerCase().includes(q) ||
          group.primaryFacilityName.toLowerCase().includes(q) ||
          group.contracts.some(
            (c) =>
              c.packageName.toLowerCase().includes(q) ||
              c.contractNumber.toLowerCase().includes(q) ||
              c.doctorName.toLowerCase().includes(q) ||
              c.facilityName.toLowerCase().includes(q),
          ) ||
          group.allEncounters.some(
            (e) =>
              e.id.toLowerCase().includes(q) ||
              getPatientNames(e).toLowerCase().includes(q),
          );
        return matchesFamily;
      }
      return true;
    });
  }, [familyGroups, statusFilter, searchQuery]);

  // Pagination theo hộ gia đình
  const totalPages = Math.max(1, Math.ceil(filteredFamilies.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedFamilies = useMemo(() => {
    const start = (safePage - 1) * itemsPerPage;
    return filteredFamilies.slice(start, start + itemsPerPage);
  }, [filteredFamilies, safePage, itemsPerPage]);

  const selectedFamily = useMemo(
    () =>
      selectedFamilyKey
        ? familyGroups.find((g) => g.familyKey === selectedFamilyKey) ?? null
        : null,
    [familyGroups, selectedFamilyKey],
  );

  const loadEncounterDetail = useCallback(async (encounterId: string) => {
    const reqSeq = detailRequestSeqRef.current + 1;
    detailRequestSeqRef.current = reqSeq;
    setIsDetailLoading(true);
    setDetailError(null);
    try {
      const detail = await telehealthApi.getAdminEncounterDetail(encounterId);
      if (detailRequestSeqRef.current === reqSeq) {
        setDetailData(detail);
      }
    } catch (err) {
      if (detailRequestSeqRef.current === reqSeq) {
        setDetailError(
          err instanceof Error ? err.message : 'Không thể tải thông tin chi tiết ca khám.'
        );
      }
    } finally {
      if (detailRequestSeqRef.current === reqSeq) {
        setIsDetailLoading(false);
      }
    }
  }, []);

  const handleOpenDetail = (item: TelehealthEncounterItem) => {
    setSelectedEncounter(item);
    setDetailData(null);
    setDetailError(null);
    setIsDetailOpen(true);
    void loadEncounterDetail(item.id);
  };

  const handleCopyMeetingLink = (url?: string | null) => {
    if (!url) {
      toast.error('Chưa có liên kết phòng khám');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url).then(
        () => toast.success('Đã sao chép liên kết phòng khám WebRTC vào clipboard'),
        () => toast.error('Không thể sao chép liên kết vào bộ nhớ tạm')
      );
    } else {
      toast.info(`Liên kết phòng: ${url}`);
    }
  };

  const statusFilterTabs: Array<{ key: TelehealthFilterStatus; label: string; count: number }> = [
    { key: 'ALL', label: 'Tất cả hộ gia đình', count: familyGroups.length },
    {
      key: 'IN_PROGRESS',
      label: 'Đang diễn ra',
      count: familyGroups.filter((g) => g.inProgressCount > 0).length,
    },
    {
      key: 'CONFIRMED',
      label: 'Đã xác nhận',
      count: familyGroups.filter((g) => g.allEncounters.some((e) => e.encounterStatus === 'CONFIRMED')).length,
    },
    {
      key: 'RESCHEDULE_REQUESTED',
      label: 'Yêu cầu dời lịch',
      count: familyGroups.filter((g) => g.rescheduleCount > 0).length,
    },
    {
      key: 'COMPLETED',
      label: 'Đã hoàn thành',
      count: familyGroups.filter((g) => g.allEncounters.some((e) => e.encounterStatus === 'COMPLETED')).length,
    },
    {
      key: 'CANCELLED',
      label: 'Đã hủy',
      count: familyGroups.filter((g) => g.allEncounters.some((e) => e.encounterStatus === 'CANCELLED')).length,
    },
  ];

  return (
    <div className="min-h-full bg-[#f8fafc] font-sans text-slate-900 antialiased">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Header */}
        <PageHeader
          breadcrumbs={[
            { label: 'Quản trị hệ thống', href: '/admin' },
            { label: 'Lịch khám' },
          ]}
          title="Giám sát lịch khám"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchEncounters}
                disabled={isLoading}
                className="cursor-pointer rounded-xl bg-white text-xs font-semibold shadow-xs"
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5 text-slate-500', isLoading && 'animate-spin')}
                  aria-hidden="true"
                />
                <span>Làm mới dữ liệu</span>
              </Button>
            </div>
          }
        />

        {/* KPI Stat Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {/* Card 1: Tổng hộ gia đình có lịch */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter('ALL');
              setCurrentPage(1);
            }}
            className={cn(
              'group flex flex-col justify-between rounded-2xl border bg-white p-4.5 text-left shadow-xs transition-all cursor-pointer outline-hidden hover:border-blue-300 hover:shadow-md',
              statusFilter === 'ALL'
                ? 'border-primary/60 ring-2 ring-primary/15 bg-gradient-to-br from-white to-blue-50/40'
                : 'border-slate-200/90'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-primary transition-transform group-hover:scale-105">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge variant="outline" className="rounded-full border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums">
                {stats.total} ca khám
              </Badge>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                {stats.totalFamilies}
              </span>
              <span className="text-xs font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                Xem tất cả →
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Hộ gia đình có lịch khám</p>
          </button>

          {/* Card 2: Đang diễn ra LIVE */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter('IN_PROGRESS');
              setCurrentPage(1);
            }}
            className={cn(
              'group flex flex-col justify-between rounded-2xl border bg-white p-4.5 text-left shadow-xs transition-all cursor-pointer outline-hidden hover:border-emerald-300 hover:shadow-md',
              statusFilter === 'IN_PROGRESS'
                ? 'border-emerald-500 ring-2 ring-emerald-500/15 bg-gradient-to-br from-white to-emerald-50/40'
                : 'border-slate-200/90'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition-transform group-hover:scale-105">
                <Activity className="h-5 w-5 animate-pulse" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
                {stats.inProgress}
              </span>
              <span className="text-xs font-medium text-emerald-600 opacity-0 transition-opacity group-hover:opacity-100">
                Giám sát ngay →
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Ca khám đang diễn ra</p>
          </button>

          {/* Card 3: Sắp diễn ra hôm nay */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter('CONFIRMED');
              setCurrentPage(1);
            }}
            className={cn(
              'group flex flex-col justify-between rounded-2xl border bg-white p-4.5 text-left shadow-xs transition-all cursor-pointer outline-hidden hover:border-indigo-300 hover:shadow-md',
              statusFilter === 'CONFIRMED'
                ? 'border-indigo-500 ring-2 ring-indigo-500/15 bg-gradient-to-br from-white to-indigo-50/40'
                : 'border-slate-200/90'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition-transform group-hover:scale-105">
                <CalendarClock className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge variant="outline" className="rounded-full border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                Hôm nay
              </Badge>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold tracking-tight text-indigo-900 tabular-nums">
                {stats.todayCount}
              </span>
              <span className="text-xs font-medium text-indigo-600 opacity-0 transition-opacity group-hover:opacity-100">
                Xem lịch →
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Ca khám theo lịch hôm nay</p>
          </button>

          {/* Card 4: Yêu cầu dời lịch */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter('RESCHEDULE_REQUESTED');
              setCurrentPage(1);
            }}
            className={cn(
              'group flex flex-col justify-between rounded-2xl border bg-white p-4.5 text-left shadow-xs transition-all cursor-pointer outline-hidden hover:border-amber-300 hover:shadow-md',
              statusFilter === 'RESCHEDULE_REQUESTED'
                ? 'border-amber-500 ring-2 ring-amber-500/15 bg-gradient-to-br from-white to-amber-50/40'
                : 'border-slate-200/90'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 transition-transform group-hover:scale-105">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge variant="outline" className="rounded-full border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                Cần phản hồi
              </Badge>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold tracking-tight text-amber-800 tabular-nums">
                {stats.rescheduleRequests}
              </span>
              <span className="text-xs font-medium text-amber-600 opacity-0 transition-opacity group-hover:opacity-100">
                Xử lý →
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Gia đình đề xuất khung giờ mới</p>
          </button>
        </div>

        {/* Search & Filter Bar */}
        <Card className="rounded-2xl border-slate-200/90 py-3.5 shadow-xs">
          <CardContent className="flex flex-col gap-3 px-4">
            {/* Status Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {statusFilterTabs.map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setStatusFilter(tab.key);
                      setCurrentPage(1);
                    }}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40',
                      active
                        ? 'bg-primary text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                        active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div className="border-t border-slate-100 pt-3">
              <div className="relative w-full sm:max-w-md">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  aria-label="Tìm kiếm lịch khám"
                  placeholder="Tìm tên bác sĩ, CSYT, gia đình, mã ca..."
                  className="h-9 rounded-xl bg-slate-50/70 pl-9 pr-8 text-xs focus-visible:bg-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCurrentPage(1);
                    }}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive" className="rounded-2xl border-rose-200 bg-rose-50 text-rose-900">
            <AlertDescription className="flex items-center justify-between text-xs sm:text-sm">
              <span>{error}</span>
              <Button
                type="button"
                size="xs"
                variant="destructive"
                onClick={fetchEncounters}
                className="rounded-lg text-xs font-semibold"
              >
                Thử lại
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Content Table / Cards */}
        {isLoading ? (
          <Card className="rounded-2xl border-slate-200/90 shadow-xs">
            <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-slate-500">
              <div className="h-7 w-7 animate-spin rounded-full border-3 border-primary/20 border-t-primary" />
              <span className="text-xs sm:text-sm font-medium">Đang tải dữ liệu ca khám...</span>
            </CardContent>
          </Card>
        ) : paginatedFamilies.length === 0 ? (
          !error && <EmptyState
            icon="calendar_month"
            title="Không tìm thấy lịch khám phù hợp"
            description={
              searchQuery || statusFilter !== 'ALL'
                ? 'Không có hộ gia đình nào khớp với bộ lọc hoặc từ khóa tìm kiếm.'
                : 'Chưa có lịch khám nào trong hệ thống.'
            }
            action={
              (searchQuery || statusFilter !== 'ALL') && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setCurrentPage(1);
                  }}
                  className="rounded-xl text-xs font-semibold"
                >
                  Xóa bộ lọc
                </Button>
              )
            }
          />
        ) : (
          <Card className="overflow-hidden rounded-2xl border-slate-200/90 py-0 gap-0 shadow-xs">
            <Table aria-label="Danh sách lịch khám theo hộ gia đình" className="min-w-[820px] table-fixed text-sm">
              <TableHeader>
                <TableRow className="bg-slate-50 text-slate-700 hover:bg-slate-50">
                  <TableHead scope="col" className="w-[18%] px-4 py-3">Hộ gia đình</TableHead>
                  <TableHead scope="col" className="w-[21%] px-4 py-3">Bác sĩ phụ trách &amp; CSYT</TableHead>
                  <TableHead scope="col" className="w-[22%] px-4 py-3">Gói đã mua &amp; Lượt còn lại</TableHead>
                  <TableHead scope="col" className="w-[14%] px-4 py-3">Lịch khám</TableHead>
                  <TableHead scope="col" className="w-[13%] px-4 py-3">Trạng thái</TableHead>
                  <TableHead scope="col" className="w-[12%] px-4 py-3 text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedFamilies.map((group) => {
                  const primaryContract = group.contracts[0];
                  const isUnlimitedOnline =
                    primaryContract?.videoQuotaPolicy === 'UNLIMITED' ||
                    primaryContract?.videoQuotaPolicy === 'CONTRACT';

                  return (
                    <TableRow
                      key={group.familyKey}
                      className="cursor-pointer hover:bg-blue-50/30"
                      onClick={() => setSelectedFamilyKey(group.familyKey)}
                    >
                      <TableCell className="wrap-break-word px-4 py-3.5 align-top">
                        <div className="font-semibold text-slate-900">
                          {group.familyName}
                        </div>
                        {group.careGroupName && group.careGroupName !== group.familyName && (
                          <div className="mt-0.5 text-xs text-primary font-medium">
                            {group.careGroupName}
                          </div>
                        )}
                        {group.familyPhone && (
                          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                            SĐT: {group.familyPhone}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="wrap-break-word px-4 py-3.5 align-top">
                        <div className="font-semibold text-slate-900">
                          {group.primaryDoctorName}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          Thuộc: {group.primaryFacilityName}
                        </div>
                      </TableCell>

                      <TableCell className="wrap-break-word px-4 py-3.5 align-top">
                        {primaryContract ? (
                          <div className="space-y-1.5">
                            <div className="font-semibold text-slate-900 text-xs">
                              {primaryContract.packageName}
                              {group.contracts.length > 1 && (
                                <span className="ml-1 text-[11px] font-medium text-primary">
                                  (+{group.contracts.length - 1} gói)
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {typeof primaryContract.remainingHomeVisits === 'number' && (
                                <Badge
                                  variant="outline"
                                  className="border-emerald-200 bg-emerald-50 text-emerald-800 text-[10px] font-semibold tabular-nums"
                                >
                                  Trực tiếp: còn {primaryContract.remainingHomeVisits}
                                  {typeof primaryContract.totalHomeVisits === 'number' &&
                                  primaryContract.totalHomeVisits > 0
                                    ? `/${primaryContract.totalHomeVisits}`
                                    : ''}{' '}
                                  lượt
                                </Badge>
                              )}
                              {isUnlimitedOnline ? (
                                <Badge
                                  variant="outline"
                                  className="border-indigo-200 bg-indigo-50 text-indigo-800 text-[10px] font-semibold"
                                >
                                  Online: Không giới hạn
                                </Badge>
                              ) : typeof primaryContract.remainingTelehealth === 'number' ? (
                                <Badge
                                  variant="outline"
                                  className="border-indigo-200 bg-indigo-50 text-indigo-800 text-[10px] font-semibold tabular-nums"
                                >
                                  Online: còn {primaryContract.remainingTelehealth}
                                  {typeof primaryContract.totalTelehealth === 'number' &&
                                  primaryContract.totalTelehealth > 0
                                    ? `/${primaryContract.totalTelehealth}`
                                    : ''}{' '}
                                  lượt
                                </Badge>
                              ) : null}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>

                      <TableCell className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge
                            variant="outline"
                            className="gap-1 border-indigo-200 bg-indigo-50/70 text-indigo-800 text-[11px] font-semibold tabular-nums"
                          >
                            <Video className="h-3 w-3" aria-hidden="true" />
                            Online: {group.onlineEncounters.length}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="gap-1 border-emerald-200 bg-emerald-50/70 text-emerald-800 text-[11px] font-semibold tabular-nums"
                          >
                            <Home className="h-3 w-3" aria-hidden="true" />
                            Trực tiếp: {group.directEncounters.length}
                          </Badge>
                        </div>
                        {(group.inProgressCount > 0 || group.rescheduleCount > 0) && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {group.inProgressCount > 0 && (
                              <Badge
                                variant="outline"
                                className="border-emerald-300 bg-emerald-100/80 text-emerald-900 text-[10px] font-bold"
                              >
                                {group.inProgressCount} đang khám
                              </Badge>
                            )}
                            {group.rescheduleCount > 0 && (
                              <Badge
                                variant="outline"
                                className="border-amber-300 bg-amber-50 text-amber-800 text-[10px] font-bold"
                              >
                                {group.rescheduleCount} dời lịch
                              </Badge>
                            )}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="px-4 py-3.5 align-top">
                        <StatusBadge status={getAggregatedFamilyStatus(group)} />
                      </TableCell>

                      <TableCell className="px-4 py-3.5 text-right align-top">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedFamilyKey(group.familyKey);
                          }}
                          className="cursor-pointer gap-1.5 rounded-xl bg-white text-xs font-semibold text-primary hover:border-primary/40 hover:bg-blue-50/60"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xem chi tiết</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3.5 sm:flex-row">
                <div className="text-xs text-slate-500 tabular-nums">
                  Hiển thị {(safePage - 1) * itemsPerPage + 1} –{' '}
                  {Math.min(safePage * itemsPerPage, filteredFamilies.length)} trên tổng số{' '}
                  {filteredFamilies.length} hộ gia đình
                </div>
                <Pagination
                  currentPage={safePage}
                  totalPages={totalPages}
                  onPageChange={(page) => setCurrentPage(page)}
                />
              </div>
            )}
          </Card>
        )}

        {/* Popup Chi tiết lịch khám của hộ gia đình (Online / Trực tiếp + Lượt còn lại theo gói) */}
        <AdminFamilyScheduleDialog
          open={Boolean(selectedFamily)}
          onOpenChange={(open) => {
            if (!open) setSelectedFamilyKey(null);
          }}
          family={selectedFamily}
          renderStatusBadge={(status) => <StatusBadge status={status} />}
          onOpenEncounterDetail={(enc) => handleOpenDetail(enc)}
        />

        {/* Chi tiết ca khám toàn diện cho Admin */}
        <AdminEncounterDetailDialog
          open={isDetailOpen}
          onOpenChange={setIsDetailOpen}
          encounter={selectedEncounter}
          detail={detailData}
          isLoading={isDetailLoading}
          error={detailError}
          onRetry={() => {
            if (selectedEncounter) {
              void loadEncounterDetail(selectedEncounter.id);
            }
          }}
          onCopyMeetingLink={handleCopyMeetingLink}
          renderStatusBadge={(status) => <StatusBadge status={status} />}
          onRecovered={() => {
            if (selectedEncounter) {
              void loadEncounterDetail(selectedEncounter.id);
            }
            void fetchEncounters();
          }}
        />
      </div>
    </div>
  );
}
