'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Eye,
  FileText,
  Filter,
  ImageIcon,
  Loader2,
  Paperclip,
  Pill,
  Search,
  Stethoscope,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  medicalBooksApi,
  type BookVisitDetail,
  type TimelineEvent,
} from '@/lib/api/medical-books.api';
import { prescriptionErrorMessage } from '@/lib/api/prescriptions.api';
import { cn } from '@/lib/utils';
import { downloadBookDocument } from '@/features/prescriptions/components/download-book-document';

const VN_TZ = 'Asia/Ho_Chi_Minh';

const EVENT_META: Record<
  TimelineEvent['type'],
  { icon: typeof Stethoscope; ring: string; label: string }
> = {
  VISIT: { icon: Stethoscope, ring: 'bg-sky-100 text-sky-700', label: 'Lần khám' },
  PRESCRIPTION: { icon: Pill, ring: 'bg-amber-100 text-amber-700', label: 'Đơn thuốc' },
  REFERRAL: {
    icon: Building2,
    ring: 'bg-emerald-100 text-emerald-700',
    label: 'Chuyển tuyến',
  },
  DOCUMENT: { icon: FileText, ring: 'bg-slate-200 text-slate-700', label: 'Tài liệu' },
};

type EventTypeFilter = 'ALL' | TimelineEvent['type'];
type SourceFilter = 'ALL' | TimelineEvent['source'];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

function dayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: VN_TZ }).format(date);
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

function whenLabel(event: TimelineEvent) {
  const d = new Date(event.occurredAt);
  if (Number.isNaN(d.getTime())) {
    return { primary: event.occurredAt, secondary: null };
  }
  const isToday = dayKey(d) === dayKey(new Date());
  const showTime = event.type !== 'DOCUMENT';
  if (isToday) {
    return {
      primary: showTime ? formatTime(event.occurredAt) : formatDay(event.occurredAt),
      secondary: 'Hôm nay',
    };
  }
  return {
    primary: formatDay(event.occurredAt),
    secondary: showTime ? formatTime(event.occurredAt) : null,
  };
}

function TimelineRow({
  event,
  isLast,
  isCurrentEncounter,
  busyId,
  onDownload,
  onDownloadAll,
  onViewImages,
  onOpenDetail,
}: {
  event: TimelineEvent;
  isLast: boolean;
  isCurrentEncounter: boolean;
  busyId: string;
  onDownload: (id: string, name: string) => void;
  onDownloadAll: (event: TimelineEvent) => void;
  onViewImages: (event: TimelineEvent) => void;
  onOpenDetail?: (event: TimelineEvent) => void;
}) {
  const meta = EVENT_META[event.type];
  const Icon = meta.icon;
  const when = whenLabel(event);
  const files = event.attachments.filter((a) => a.downloadAvailable);
  const hasImages = files.some((a) => a.isImage);
  const canInspectVisit =
    Boolean(event.link?.encounterId) && !isCurrentEncounter && Boolean(onOpenDetail);

  return (
    <li className="grid grid-cols-[4.5rem_2.25rem_minmax(0,1fr)] gap-x-2.5 sm:grid-cols-[5.25rem_2.75rem_minmax(0,1fr)] sm:gap-x-3.5">
      <div className="pt-2 text-right text-xs tabular-nums">
        <p className="font-semibold text-slate-900">{when.primary}</p>
        {when.secondary && <p className="text-slate-500">{when.secondary}</p>}
      </div>

      <div className="flex flex-col items-center">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-full sm:size-10',
            meta.ring,
          )}
        >
          <Icon className="size-4 sm:size-5" aria-hidden />
        </span>
        {!isLast && <span aria-hidden className="w-px flex-1 bg-slate-200" />}
      </div>

      <div className={cn('pb-5', isLast && 'pb-0')}>
        <div
          className={cn(
            'relative rounded-xl p-3.5 sm:p-4',
            isCurrentEncounter
              ? 'bg-teal-50/80 ring-1 ring-teal-200'
              : 'bg-slate-100',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'absolute -left-1.5 top-3.5 size-3 rotate-45',
              isCurrentEncounter ? 'bg-teal-50/80 border-l border-b border-teal-200' : 'bg-slate-100',
            )}
          />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">{event.title}</h3>
              {isCurrentEncounter && (
                <Badge className="bg-teal-700 text-white text-[10px]">
                  Lần khám đang xem
                </Badge>
              )}
              {event.source === 'FAMILY_UPLOAD' && (
                <span className="text-[11px] text-slate-500">· Gia đình tự thêm</span>
              )}
            </div>

            {canInspectVisit && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onOpenDetail?.(event)}
                className="h-7 shrink-0 bg-white px-2.5 text-[11px]"
              >
                <Eye className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                Xem chi tiết
              </Button>
            )}
          </div>

          {event.summary && (
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{event.summary}</p>
          )}
          {event.actorName && (
            <p className="mt-1.5 text-xs text-slate-700">
              Bác sĩ phụ trách:{' '}
              <span className="font-medium text-[#2E37A4]">{event.actorName}</span>
            </p>
          )}

          {files.length > 0 && (
            <>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {files.map((file) => {
                  const FileIcon = file.isImage ? ImageIcon : FileText;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      title={`Tải ${file.name}`}
                      aria-label={`Tải ${file.name}`}
                      disabled={busyId === file.id}
                      onClick={() => onDownload(file.id, file.name)}
                      className={cn(
                        'flex size-10 items-center justify-center rounded-lg border bg-white transition-colors disabled:opacity-50',
                        file.isImage
                          ? 'border-violet-200 text-violet-600 hover:bg-violet-50'
                          : 'border-rose-200 text-rose-500 hover:bg-rose-50',
                      )}
                    >
                      <FileIcon className="size-4" aria-hidden />
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600">
                <Paperclip className="size-3.5" aria-hidden />
                <span className="tabular-nums">{files.length} tệp đính kèm —</span>
                <button
                  type="button"
                  disabled={busyId === `all-${event.id}`}
                  onClick={() => onDownloadAll(event)}
                  className="text-[#2E37A4] hover:underline disabled:opacity-50"
                >
                  Tải tất cả tệp
                </button>
                {hasImages && (
                  <>
                    <span aria-hidden className="text-slate-300">|</span>
                    <button
                      type="button"
                      disabled={busyId === `img-${event.id}`}
                      onClick={() => onViewImages(event)}
                      className="text-[#2E37A4] hover:underline disabled:opacity-50"
                    >
                      Xem tất cả ảnh
                    </button>
                  </>
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

export function MemberVisitHistoryTab({
  familyId,
  patientId,
  currentEncounterId,
  renderVisitDetail,
}: {
  familyId: string;
  patientId: string;
  currentEncounterId: string;
  renderVisitDetail?: (visitDetail: BookVisitDetail) => React.ReactNode;
}) {
  const [items, setItems] = useState<TimelineEvent[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<EventTypeFilter>('ALL');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Full detail inspection
  const [selectedEvent, setSelectedEvent] = useState<TimelineEvent | null>(null);
  const [detailById, setDetailById] = useState<Record<string, BookVisitDetail>>({});
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    setSelectedEvent(null);
    setDetailById({});
    setDetailError('');
    setSearchQuery('');
    setTypeFilter('ALL');
    setSourceFilter('ALL');
    setFromDate('');
    setToDate('');
  }, [familyId, patientId]);

  useEffect(() => {
    if (!familyId || !patientId) {
      setLoading(false);
      setError('Không xác định được mã hộ gia đình hoặc bệnh nhân.');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setActionError('');
    setItems([]);
    setNextCursor(null);

    medicalBooksApi
      .timeline(familyId, patientId, null, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setItems(page.items ?? []);
        setNextCursor(page.nextCursor ?? null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(prescriptionErrorMessage(err, 'Không tải được lịch sử khám.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [familyId, patientId, reloadTick]);

  const countsByType = useMemo(() => {
    const counts = {
      ALL: items.length,
      VISIT: 0,
      PRESCRIPTION: 0,
      REFERRAL: 0,
      DOCUMENT: 0,
    };
    for (const item of items) {
      counts[item.type] += 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = normalizeText(searchQuery);
    return items.filter((event) => {
      if (typeFilter !== 'ALL' && event.type !== typeFilter) return false;
      if (sourceFilter !== 'ALL' && event.source !== sourceFilter) return false;
      if (fromDate || toDate) {
        const d = new Date(event.occurredAt);
        if (!Number.isNaN(d.getTime())) {
          const eventDay = dayKey(d);
          if (fromDate && eventDay < fromDate) return false;
          if (toDate && eventDay > toDate) return false;
        }
      }
      if (q) {
        const haystack = normalizeText(
          [
            event.title,
            event.summary ?? '',
            event.actorName ?? '',
            ...event.attachments.map((a) => a.name),
          ].join(' '),
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, searchQuery, typeFilter, sourceFilter, fromDate, toDate]);

  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    typeFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    fromDate !== '' ||
    toDate !== '';

  const resetFilters = () => {
    setSearchQuery('');
    setTypeFilter('ALL');
    setSourceFilter('ALL');
    setFromDate('');
    setToDate('');
  };

  async function loadMore() {
    if (!familyId || !patientId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const page = await medicalBooksApi.timeline(
        familyId,
        patientId,
        nextCursor,
        new AbortController().signal,
      );
      setItems((prev) => [...prev, ...(page.items ?? [])]);
      setNextCursor(page.nextCursor ?? null);
    } catch (err) {
      setError(prescriptionErrorMessage(err, 'Không tải thêm được lịch sử khám.'));
    } finally {
      setLoadingMore(false);
    }
  }

  async function runAction(key: string, task: () => Promise<void>) {
    setBusyId(key);
    setActionError('');
    try {
      await task();
    } catch (err) {
      setActionError(
        prescriptionErrorMessage(err, 'Chưa tải được tệp. Vui lòng thử lại.'),
      );
    } finally {
      setBusyId('');
    }
  }

  function download(id: string, name: string) {
    void runAction(id, () => downloadBookDocument(familyId, patientId, id, name));
  }

  function downloadAll(event: TimelineEvent) {
    const files = event.attachments.filter((a) => a.downloadAvailable);
    void runAction(`all-${event.id}`, async () => {
      for (const file of files) {
        await downloadBookDocument(familyId, patientId, file.id, file.name);
      }
    });
  }

  function viewImages(event: TimelineEvent) {
    const images = event.attachments.filter((a) => a.downloadAvailable && a.isImage);
    const tabs = images.map(() => window.open('', '_blank'));
    void runAction(`img-${event.id}`, async () => {
      try {
        await Promise.all(
          images.map(async (image, index) => {
            const blob = await medicalBooksApi.downloadDocument(
              familyId,
              patientId,
              image.id,
            );
            const url = URL.createObjectURL(blob);
            const tab = tabs[index];
            if (tab) tab.location.href = url;
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
          }),
        );
      } catch (err) {
        tabs.forEach((tab) => tab?.close());
        throw err;
      }
    });
  }

  const handleOpenDetail = async (event: TimelineEvent) => {
    const encounterId = event.link?.encounterId;
    if (!encounterId) return;
    setSelectedEvent(event);
    setDetailError('');
    if (detailById[encounterId]) return;

    setLoadingDetailId(encounterId);
    try {
      const controller = new AbortController();
      const visitDetail = await medicalBooksApi.visit(
        encounterId,
        controller.signal,
        patientId,
      );
      setDetailById((prev) => ({ ...prev, [encounterId]: visitDetail }));
    } catch (err) {
      setDetailError(
        err instanceof Error
          ? err.message
          : 'Không tải được chi tiết lần khám này.',
      );
    } finally {
      setLoadingDetailId((cur) => (cur === encounterId ? null : cur));
    }
  };

  // Full detail view of a past encounter
  if (selectedEvent && selectedEvent.link?.encounterId) {
    const encId = selectedEvent.link.encounterId;
    const fullDetail = detailById[encId];
    const isLoadingDetail = loadingDetailId === encId;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedEvent(null);
                setDetailError('');
              }}
              className="h-7 bg-white px-2.5 text-[11px]"
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              Quay lại dòng thời gian
            </Button>
            <span className="font-bold text-slate-900">{selectedEvent.title}</span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {formatDay(selectedEvent.occurredAt)}
              {selectedEvent.type !== 'DOCUMENT'
                ? ` • ${formatTime(selectedEvent.occurredAt)}`
                : ''}
            </span>
          </div>
          {selectedEvent.actorName && (
            <span className="text-[11px] text-slate-600">
              BS:{' '}
              <strong className="text-[#2E37A4]">{selectedEvent.actorName}</strong>
            </span>
          )}
        </div>

        {isLoadingDetail && (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-teal-700" aria-hidden="true" />
            Đang tải đầy đủ hồ sơ ca khám…
          </div>
        )}

        {detailError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{detailError}</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleOpenDetail(selectedEvent)}
              className="h-7 bg-white px-2.5 text-[11px]"
            >
              Thử lại
            </Button>
          </div>
        )}

        {!isLoadingDetail && !detailError && fullDetail && renderVisitDetail && (
          <div className="rounded-xl border border-slate-200/80 bg-white p-4">
            {renderVisitDetail(fullDetail)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Bộ lọc dòng thời gian */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ALL', label: `Tất cả (${countsByType.ALL})` },
                { key: 'VISIT', label: `Lần khám (${countsByType.VISIT})` },
                { key: 'PRESCRIPTION', label: `Đơn thuốc (${countsByType.PRESCRIPTION})` },
                { key: 'REFERRAL', label: `Chuyển tuyến (${countsByType.REFERRAL})` },
                { key: 'DOCUMENT', label: `Tài liệu (${countsByType.DOCUMENT})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTypeFilter(opt.key)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  typeFilter === opt.key
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Xóa bộ lọc
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm chẩn đoán, bác sĩ, tệp…"
              aria-label="Tìm trong lịch sử khám"
              className="h-8 bg-white pl-8 text-xs"
            />
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
            aria-label="Lọc theo nguồn"
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="ALL">Tất cả nguồn</option>
            <option value="CLINICAL">Bác sĩ / Phòng khám</option>
            <option value="FAMILY_UPLOAD">Gia đình tự thêm</option>
          </select>

          <div className="flex items-center gap-1.5">
            <span className="shrink-0 text-[11px] text-slate-500">Từ</span>
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="Từ ngày"
              className="h-8 bg-white text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="shrink-0 text-[11px] text-slate-500">Đến</span>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="Đến ngày"
              className="h-8 bg-white text-xs"
            />
          </div>
        </div>
      </div>

      {actionError && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {actionError}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" aria-hidden="true" />
          Đang tải hồ sơ sức khỏe…
        </div>
      ) : error && items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-xs text-slate-700">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 rounded-lg text-xs"
            onClick={() => setReloadTick((t) => t + 1)}
          >
            Thử lại
          </Button>
        </div>
      ) : items.length === 0 ? (
        <ol className="space-y-0">
          <li className="grid grid-cols-[4.5rem_2.25rem_minmax(0,1fr)] gap-x-2.5 sm:grid-cols-[5.25rem_2.75rem_minmax(0,1fr)] sm:gap-x-3.5">
            <div className="pt-2 text-right text-xs">
              <p className="font-semibold tabular-nums text-slate-900">
                {formatDay(new Date().toISOString())}
              </p>
              <p className="font-semibold text-slate-900">Hiện tại</p>
            </div>
            <span className="flex size-9 items-center justify-center rounded-full bg-slate-200 text-slate-600 sm:size-10">
              <Stethoscope className="size-4 sm:size-5" aria-hidden />
            </span>
            <div className="relative rounded-xl bg-slate-100 px-4 py-3 text-xs text-slate-500">
              <span
                aria-hidden
                className="absolute -left-1.5 top-3.5 size-3 rotate-45 bg-slate-100"
              />
              Chưa có hoạt động nào
            </div>
          </li>
        </ol>
      ) : filteredItems.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
          <Filter className="h-6 w-6 text-slate-400" aria-hidden="true" />
          <p className="text-xs font-semibold text-slate-700">
            Không có sự kiện nào khớp bộ lọc
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={resetFilters}
            className="h-7 text-[11px]"
          >
            Xóa bộ lọc
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>
              Hiển thị <strong className="text-slate-700">{filteredItems.length}</strong> /{' '}
              {items.length} sự kiện
            </span>
          </div>

          <ol aria-label="Dòng thời gian lịch sử khám">
            {filteredItems.map((event, index) => (
              <TimelineRow
                key={`${event.type}-${event.id}`}
                event={event}
                isLast={index === filteredItems.length - 1}
                isCurrentEncounter={
                  Boolean(event.link?.encounterId) &&
                  event.link.encounterId === currentEncounterId
                }
                busyId={busyId}
                onDownload={download}
                onDownloadAll={downloadAll}
                onViewImages={viewImages}
                onOpenDetail={renderVisitDetail ? handleOpenDetail : undefined}
              />
            ))}
          </ol>

          {error && <p className="text-center text-xs text-rose-700">{error}</p>}

          {nextCursor && (
            <div className="pt-2 text-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-lg text-xs"
                disabled={loadingMore}
                onClick={() => void loadMore()}
              >
                {loadingMore ? 'Đang tải…' : 'Xem thêm'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
