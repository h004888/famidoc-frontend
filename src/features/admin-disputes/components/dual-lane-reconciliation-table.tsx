'use client';

import { useEffect, useState } from 'react';
import { Bell, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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

type ReconciliationFilter = 'ALL' | 'DISPUTED' | 'PENDING_RECORD';

const RECONCILED_STATUS_LABELS: Record<string, string> = {
  DISPUTED: 'Tranh chấp / Vắng mặt',
  NO_SHOW: 'Vắng mặt (đã xử lý)',
  PENDING_RECORD: 'Chờ ghi bệnh án',
  COMPLETED: 'Đã hoàn thành',
  ACTIVE: 'Đang diễn ra',
  UPCOMING: 'Sắp diễn ra',
  CANCELLED: 'Đã hủy',
};

export interface DualLaneReconciliationTableProps {
  encounters?: EncounterItem[];
  now?: Date;
  onInspectDispute?: (encounter: EncounterItem) => void;
}

export function DualLaneReconciliationTable({
  encounters: propEncounters,
  now,
  onInspectDispute,
}: DualLaneReconciliationTableProps) {
  const [encounters, setEncounters] = useState<EncounterItem[]>(propEncounters ?? []);
  const [loading, setLoading] = useState(!propEncounters);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<ReconciliationFilter>('ALL');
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
  const rows = encounters.map((enc) => ({
    enc,
    lane: deriveDualLaneState(enc, currentNow),
  }));

  const disputedCount = rows.filter((r) => r.lane.reconciledStatus === 'DISPUTED').length;
  const pendingRecordCount = rows.filter(
    (r) => r.lane.reconciledStatus === 'PENDING_RECORD',
  ).length;

  const visibleRows = rows.filter((r) => {
    if (filter === 'DISPUTED') return r.lane.reconciledStatus === 'DISPUTED';
    if (filter === 'PENDING_RECORD') return r.lane.reconciledStatus === 'PENDING_RECORD';
    return true;
  });

  const handleRemind = async (encounterId: string) => {
    setRemindingId(encounterId);
    try {
      await encountersApi.remindWrapUp(encounterId);
      setRemindedIds((prev) => ({ ...prev, [encounterId]: true }));
      toast.success('Đã gửi nhắc nhở hoàn tất hồ sơ cho bác sĩ.');
    } catch (error: unknown) {
      toast.error(
        extractErrorMessage(error, 'Không gửi được nhắc nhở cho bác sĩ.'),
      );
    } finally {
      setRemindingId(null);
    }
  };

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 px-4 py-3 sm:px-5">
        <h2 className="text-base font-bold text-slate-900">Đối soát Ca khám</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={filter === 'ALL' ? 'default' : 'outline'}
            onClick={() => setFilter('ALL')}
          >
            Tất cả ({rows.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filter === 'DISPUTED' ? 'default' : 'outline'}
            onClick={() => setFilter('DISPUTED')}
          >
            Cần xử lý: Tranh chấp / Vắng mặt ({disputedCount})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filter === 'PENDING_RECORD' ? 'default' : 'outline'}
            onClick={() => setFilter('PENDING_RECORD')}
          >
            Chờ hoàn tất hồ sơ ({pendingRecordCount})
          </Button>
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
            {visibleRows.map(({ enc, lane }) => {
              const repName =
                enc.contract?.familyUnit?.representativeUser?.fullName ||
                enc.contract?.familyUnit?.representativeUser?.name;
              const isFamilyVisit =
                enc.visitScope === 'FAMILY' ||
                (enc.participants && enc.participants.length > 1);
              const familyTitle =
                enc.contract?.careGroupName ||
                enc.contract?.familyUnit?.familyName ||
                (isFamilyVisit
                  ? repName
                    ? `Hộ ${repName}`
                    : 'Toàn bộ gia đình'
                  : enc.participants?.[0]?.patient?.fullName ||
                    enc.patient?.fullName ||
                    (repName ? `Hộ ${repName}` : 'Hộ gia đình'));
              const doctorName =
                enc.doctor?.doctorName || enc.doctor?.user?.name || 'Bác sĩ phụ trách';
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
              return (
                <TableRow key={enc.id}>
                  <TableCell className="space-y-0.5 px-4 py-2.5 text-xs sm:pl-5">
                    <div className="font-bold text-slate-900">
                      {familyTitle}
                      {enc.contract?.contractNumber && (
                        <span className="ml-1.5 font-normal tabular-nums text-slate-500">
                          #{enc.contract.contractNumber}
                        </span>
                      )}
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
                              : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      }
                    >
                      {statusLabel}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap px-4 py-2.5 text-right sm:pr-5">
                    {lane.reconciledStatus === 'DISPUTED' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => onInspectDispute?.(enc)}
                      >
                        <ShieldAlert className="mr-1 h-3.5 w-3.5" />
                        Xử lý đối soát
                      </Button>
                    ) : lane.reconciledStatus === 'PENDING_RECORD' ? (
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
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
