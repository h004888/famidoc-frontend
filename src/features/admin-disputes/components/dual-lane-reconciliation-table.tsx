'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bell, Eye, Search, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { encountersApi, type EncounterItem } from '@/lib/api/encounters.api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  deriveDualLaneState,
  formatRemainingRecordDeadline,
} from '@/lib/encounter-dual-lane';

type ReconciliationFilter =
  | 'ALL'
  | 'DISPUTED'
  | 'PENDING_RECORD'
  | 'ACTIVE_OR_UPCOMING'
  | 'COMPLETED'
  | 'CANCELLED';

const PAGE_SIZE = 10;

const RECONCILED_STATUS_LABELS: Record<string, string> = {
  DISPUTED: 'Tranh chấp / Vắng mặt',
  NO_SHOW: 'Vắng mặt (đã xử lý)',
  PENDING_RECORD: 'Chờ ghi bệnh án',
  COMPLETED: 'Đã hoàn thành',
  ACTIVE: 'Đang diễn ra',
  UPCOMING: 'Sắp diễn ra',
  CANCELLED: 'Đã hủy',
};

function resolveFamilyTitle(enc: EncounterItem): string {
  const repName =
    enc.contract?.familyUnit?.representativeUser?.fullName ||
    enc.contract?.familyUnit?.representativeUser?.name;
  const isFamilyVisit =
    enc.visitScope === 'FAMILY' ||
    (enc.participants && enc.participants.length > 1);
  return (
    enc.contract?.careGroupName ||
    enc.contract?.familyUnit?.familyName ||
    (isFamilyVisit
      ? repName
        ? `Hộ ${repName}`
        : 'Toàn bộ gia đình'
      : enc.participants?.[0]?.patient?.fullName ||
        enc.patient?.fullName ||
        (repName ? `Hộ ${repName}` : 'Hộ gia đình'))
  );
}

function resolveDoctorName(enc: EncounterItem): string {
  return enc.doctor?.doctorName || enc.doctor?.user?.name || 'Bác sĩ phụ trách';
}

export interface DualLaneReconciliationTableProps {
  encounters?: EncounterItem[];
  now?: Date;
  onInspectDispute?: (encounter: EncounterItem) => void;
  onViewDetail?: (encounter: EncounterItem) => void;
}

export function DualLaneReconciliationTable({
  encounters: propEncounters,
  now,
  onInspectDispute,
  onViewDetail,
}: DualLaneReconciliationTableProps) {
  const [encounters, setEncounters] = useState<EncounterItem[]>(propEncounters ?? []);
  const [loading, setLoading] = useState(!propEncounters);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<ReconciliationFilter>('ALL');
  const [doctorFilter, setDoctorFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [remindedIds, setRemindedIds] = useState<Record<string, boolean>>({});
  const [remindingId, setRemindingId] = useState<string | null>(null);

  useEffect(() => {
    if (propEncounters) {
      setEncounters(propEncounters);
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    setLoadError('');
    encountersApi
      .getFacilityScheduleBoard()
      .then((res) => {
        if (mounted && Array.isArray(res?.encounters)) {
          setEncounters(
            res.encounters.filter((enc) => enc.encounterType !== 'TELEHEALTH'),
          );
        }
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        // Không nuốt lỗi: hiển thị để người dùng biết danh sách chưa tải được, tránh hiểu nhầm là "0 ca".
        setEncounters([]);
        setLoadError(extractErrorMessage(error, 'Không tải được danh sách ca khám cần đối soát.'));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [propEncounters, reloadKey]);

  const currentNow = now ?? new Date();
  const rows = useMemo(
    () =>
      encounters.map((enc) => ({
        enc,
        lane: deriveDualLaneState(enc, currentNow),
        familyTitle: resolveFamilyTitle(enc),
        doctorName: resolveDoctorName(enc),
      })),
    [encounters, currentNow],
  );

  const doctorOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const row of rows) {
      unique.add(row.doctorName);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [rows]);

  const disputedCount = rows.filter((r) => r.lane.reconciledStatus === 'DISPUTED').length;
  const pendingRecordCount = rows.filter(
    (r) => r.lane.reconciledStatus === 'PENDING_RECORD',
  ).length;
  const activeOrUpcomingCount = rows.filter(
    (r) => r.lane.reconciledStatus === 'ACTIVE' || r.lane.reconciledStatus === 'UPCOMING',
  ).length;
  const completedCount = rows.filter((r) => r.lane.reconciledStatus === 'COMPLETED').length;
  const cancelledCount = rows.filter((r) => r.lane.reconciledStatus === 'CANCELLED').length;

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === 'DISPUTED' && r.lane.reconciledStatus !== 'DISPUTED') return false;
      if (filter === 'PENDING_RECORD' && r.lane.reconciledStatus !== 'PENDING_RECORD') return false;
      if (
        filter === 'ACTIVE_OR_UPCOMING' &&
        r.lane.reconciledStatus !== 'ACTIVE' &&
        r.lane.reconciledStatus !== 'UPCOMING'
      ) {
        return false;
      }
      if (filter === 'COMPLETED' && r.lane.reconciledStatus !== 'COMPLETED') return false;
      if (filter === 'CANCELLED' && r.lane.reconciledStatus !== 'CANCELLED') return false;
      if (doctorFilter !== 'ALL' && r.doctorName !== doctorFilter) return false;
      if (q) {
        const matchFamily = r.familyTitle.toLowerCase().includes(q);
        const matchDoctor = r.doctorName.toLowerCase().includes(q);
        if (!matchFamily && !matchDoctor) return false;
      }
      return true;
    });
  }, [rows, filter, doctorFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = visibleRows.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const handleFilterChange = (next: ReconciliationFilter) => {
    setFilter(next);
    setPage(1);
  };

  const handleDoctorFilterChange = (next: string) => {
    setDoctorFilter(next);
    setPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setPage(1);
  };

  const handleRemind = async (encounterId: string) => {
    setRemindingId(encounterId);
    try {
      await encountersApi.remindWrapUp(encounterId);
      setRemindedIds((prev) => ({ ...prev, [encounterId]: true }));
      toast.success('Đã gửi nhắc hoàn tất hồ sơ đến bác sĩ.');
    } catch (error: unknown) {
      toast.error(extractErrorMessage(error, 'Không thể gửi nhắc bác sĩ.'));
    } finally {
      setRemindingId(null);
    }
  };

  return (
    <Card className="gap-0 overflow-hidden rounded-2xl border-0 py-0 shadow-xs">
      <div className="space-y-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-bold text-slate-900">Đối soát Ca khám</h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Tìm gia đình, bệnh nhân, bác sĩ..."
                aria-label="Tìm kiếm ca khám"
                className="h-8 pl-8 text-xs"
              />
            </div>
            <select
              aria-label="Lọc theo bác sĩ"
              value={doctorFilter}
              onChange={(e) => handleDoctorFilterChange(e.target.value)}
              className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="ALL">Tất cả bác sĩ</option>
              {doctorOptions.map((doc) => (
                <option key={doc} value={doc}>
                  {doc}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/80 p-1">
          {(
            [
              { key: 'ALL', label: 'Tất cả', count: rows.length },
              {
                key: 'DISPUTED',
                label: 'Cần xử lý: Tranh chấp / Vắng mặt',
                count: disputedCount,
                alertTone: 'rose',
              },
              {
                key: 'PENDING_RECORD',
                label: 'Chờ hoàn tất hồ sơ',
                count: pendingRecordCount,
                alertTone: 'amber',
              },
              {
                key: 'ACTIVE_OR_UPCOMING',
                label: 'Đang / Sắp diễn ra',
                count: activeOrUpcomingCount,
              },
              { key: 'COMPLETED', label: 'Đã hoàn thành', count: completedCount },
              { key: 'CANCELLED', label: 'Đã hủy', count: cancelledCount },
            ] as const
          ).map((item) => {
            const isActive = filter === item.key;
            const badgeTone = isActive
              ? 'bg-white/20 text-white'
              : 'alertTone' in item && item.count > 0
                ? item.alertTone === 'rose'
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-amber-100 text-amber-800'
                : 'bg-slate-200/80 text-slate-600';
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleFilterChange(item.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-primary text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>{' '}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none ${badgeTone}`}
                >
                  ({item.count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <p className="px-4 py-4 text-sm text-slate-600 sm:px-5">Đang tải dữ liệu đối soát...</p>
      ) : loadError ? (
        <div
          role="alert"
          className="m-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:mx-5"
        >
          <span>{loadError}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            Thử lại
          </Button>
        </div>
      ) : visibleRows.length === 0 ? (
        <p className="px-4 py-4 text-sm text-slate-600 sm:px-5">Không có ca khám nào trong bộ lọc này.</p>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/70 hover:bg-slate-50/70">
                <TableHead className="px-4 text-xs font-semibold text-slate-600 sm:pl-5">Ca khám</TableHead>
                <TableHead className="w-[1%] whitespace-nowrap px-3 text-xs font-semibold text-slate-600">Xác nhận gia đình</TableHead>
                <TableHead className="px-3 text-xs font-semibold text-slate-600">Hồ sơ bác sĩ</TableHead>
                <TableHead className="w-[1%] whitespace-nowrap px-3 text-xs font-semibold text-slate-600">Trạng thái</TableHead>
                <TableHead className="w-[1%] whitespace-nowrap px-4 text-right text-xs font-semibold text-slate-600 sm:pr-5">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedRows.map(({ enc, lane, familyTitle, doctorName }) => {
                const dateIso = enc.scheduledDate ? String(enc.scheduledDate).slice(0, 10) : '';
                const [year, month, day] = dateIso.split('-');
                const dateStr = year && month && day ? `${day}/${month}/${year}` : dateIso;
                const timeStr = enc.scheduledTime
                  ? String(enc.scheduledTime).includes('T')
                    ? String(enc.scheduledTime).slice(11, 16)
                    : String(enc.scheduledTime).slice(0, 5)
                  : '';
                const statusLabel =
                  RECONCILED_STATUS_LABELS[lane.reconciledStatus] ?? lane.reconciledStatus;
                const handleDisputeClick = () => {
                  if (onInspectDispute) {
                    onInspectDispute(enc);
                  } else {
                    onViewDetail?.(enc);
                  }
                };
                return (
                  <TableRow key={enc.id}>
                    <TableCell className="space-y-0.5 px-4 py-2.5 text-xs sm:pl-5">
                      <div className="font-bold text-slate-900">
                        {familyTitle}
                      </div>
                      <div className="text-slate-600 tabular-nums">
                        <span>Bác sĩ: {doctorName}</span>
                        {dateStr && (
                          <>
                            <span className="mx-1.5 text-slate-300">•</span>
                            <span className="text-slate-500">
                              {dateStr}
                              {timeStr ? ` ${timeStr}` : ''}
                            </span>
                          </>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-2.5 text-xs">
                      {lane.familyReportedNoShow ? (
                        <span className="font-semibold text-red-700">✕ BÁO KHÔNG ĐẾN</span>
                      ) : lane.familyConfirmed ? (
                        <span className="font-semibold text-emerald-700">✓ Có đến</span>
                      ) : (
                        <span className="text-slate-600">Chưa xác nhận</span>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs">
                      <div className="font-medium text-slate-900">{lane.doctorStatusLabel}</div>
                      {lane.reconciledStatus === 'PENDING_RECORD' &&
                        lane.remainingRecordHours !== null && (
                          <div className="text-amber-800">
                            {formatRemainingRecordDeadline(lane.remainingRecordHours)}
                          </div>
                        )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-2.5">
                      <Badge
                        variant="outline"
                        className={
                          lane.reconciledStatus === 'DISPUTED'
                            ? 'border-red-300 bg-red-50 text-red-800'
                            : lane.reconciledStatus === 'NO_SHOW'
                              ? 'border-slate-300 bg-slate-100 text-slate-700'
                              : lane.reconciledStatus === 'PENDING_RECORD'
                                ? 'border-amber-300 bg-amber-50 text-amber-900'
                                : lane.reconciledStatus === 'CANCELLED'
                                  ? 'border-slate-300 bg-slate-100 text-slate-700'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        }
                      >
                        {statusLabel}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-4 py-2.5 text-right sm:pr-5">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {lane.reconciledStatus === 'DISPUTED' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={handleDisputeClick}
                          >
                            <ShieldAlert className="mr-1 h-3.5 w-3.5" />
                            Xử lý đối soát
                          </Button>
                        )}
                        {lane.reconciledStatus === 'PENDING_RECORD' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={remindingId === enc.id || Boolean(remindedIds[enc.id])}
                            onClick={() => void handleRemind(enc.id)}
                          >
                            <Bell className="mr-1 h-3.5 w-3.5" />
                            {remindedIds[enc.id] ? 'Đã gửi nhắc' : 'Gửi nhắc bác sĩ'}
                          </Button>
                        )}
                        {onViewDetail && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onViewDetail(enc)}
                          >
                            <Eye className="mr-1 h-3.5 w-3.5" />
                            Xem chi tiết
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
              <span className="text-xs text-slate-500 tabular-nums">
                Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, visibleRows.length)} / {visibleRows.length} ca khám
              </span>
              <Pagination
                currentPage={safePage}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            </div>
          )}
        </>
      )}
    </Card>
  );
}
