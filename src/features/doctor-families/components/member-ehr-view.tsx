'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, FileText, ImageIcon, Paperclip, Pill, Stethoscope } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { doctorsApi, type DoctorFamilyDetailDto } from '@/lib/api/doctors.api';
import { medicalBooksApi, type TimelineEvent } from '@/lib/api/medical-books.api';
import { prescriptionErrorMessage } from '@/lib/api/prescriptions.api';
import { cn } from '@/lib/utils';
import { downloadBookDocument } from '@/features/prescriptions/components/download-book-document';

const VN_TZ = 'Asia/Ho_Chi_Minh';

const EVENT_META: Record<
  TimelineEvent['type'],
  { icon: typeof Stethoscope; ring: string }
> = {
  VISIT: { icon: Stethoscope, ring: 'bg-sky-100 text-sky-700' },
  PRESCRIPTION: { icon: Pill, ring: 'bg-amber-100 text-amber-700' },
  DOCUMENT: { icon: FileText, ring: 'bg-slate-200 text-slate-700' },
};

function dayKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: VN_TZ }).format(date);
}

function formatDay(iso: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
}

function formatTime(iso: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/** Dòng trên: giờ nếu là hôm nay, ngược lại là ngày. Dòng dưới: "Hôm nay" hoặc giờ. */
function whenLabel(event: TimelineEvent) {
  const isToday = dayKey(new Date(event.occurredAt)) === dayKey(new Date());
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
  busyId,
  onDownload,
  onDownloadAll,
  onViewImages,
}: {
  event: TimelineEvent;
  isLast: boolean;
  busyId: string;
  onDownload: (id: string, name: string) => void;
  onDownloadAll: (event: TimelineEvent) => void;
  onViewImages: (event: TimelineEvent) => void;
}) {
  const meta = EVENT_META[event.type];
  const Icon = meta.icon;
  const when = whenLabel(event);
  const files = event.attachments.filter((a) => a.downloadAvailable);
  const hasImages = files.some((a) => a.isImage);

  return (
    <li className="grid grid-cols-[4.5rem_2.5rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5.5rem_2.75rem_minmax(0,1fr)] sm:gap-x-4">
      <div className="pt-2 text-right text-sm tabular-nums">
        <p className="font-semibold text-slate-900">{when.primary}</p>
        {when.secondary && <p className="text-slate-500">{when.secondary}</p>}
      </div>

      <div className="flex flex-col items-center">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full sm:size-11',
            meta.ring,
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        {!isLast && <span aria-hidden className="w-px flex-1 bg-slate-200" />}
      </div>

      <div className={cn('pb-6', isLast && 'pb-0')}>
        <div className="relative rounded-xl bg-slate-100 p-4 sm:p-5">
          <span
            aria-hidden
            className="absolute -left-1.5 top-4 size-3 rotate-45 bg-slate-100"
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-base font-semibold text-slate-900">{event.title}</h3>
            {event.source === 'FAMILY_UPLOAD' && (
              <span className="text-xs text-slate-500">· Gia đình tự thêm</span>
            )}
          </div>
          {event.summary && (
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{event.summary}</p>
          )}
          {event.actorName && (
            <p className="mt-2 text-sm text-slate-700">
              Bác sĩ phụ trách: <span className="text-[#2E37A4]">{event.actorName}</span>
            </p>
          )}

          {files.length > 0 && (
            <>
              <div className="mt-4 flex flex-wrap gap-3">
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
                        'flex size-12 items-center justify-center rounded-lg border bg-white transition-colors disabled:opacity-50',
                        file.isImage
                          ? 'border-violet-200 text-violet-600 hover:bg-violet-50'
                          : 'border-rose-200 text-rose-500 hover:bg-rose-50',
                      )}
                    >
                      <FileIcon className="size-5" aria-hidden />
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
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

export function MemberEhrView({
  familyId,
  memberId,
}: {
  familyId: string;
  memberId: string;
}) {
  const patientId = memberId;
  const [family, setFamily] = useState<DoctorFamilyDetailDto | null>(null);
  const [items, setItems] = useState<TimelineEvent[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    doctorsApi
      .getMyFamilyDetail(familyId)
      .then((data) => {
        if (active) setFamily(data);
      })
      .catch(() => {
        // Thông tin hộ chỉ dùng cho phần tiêu đề; lỗi hồ sơ được báo ở dòng thời gian.
      });
    return () => {
      active = false;
    };
  }, [familyId]);

  const member = family?.members.find((m) => m.id === memberId) ?? null;

  useEffect(() => {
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
        setItems(page.items);
        setNextCursor(page.nextCursor);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(prescriptionErrorMessage(err, 'Không tải được hồ sơ sức khỏe.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [familyId, patientId, reloadTick]);

  async function loadMore() {
    if (!patientId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const page = await medicalBooksApi.timeline(
        familyId,
        patientId,
        nextCursor,
        new AbortController().signal,
      );
      setItems((prev) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(prescriptionErrorMessage(err, 'Không tải được hồ sơ sức khỏe.'));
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
      setActionError(prescriptionErrorMessage(err, 'Chưa tải được tệp. Vui lòng thử lại.'));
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
    // Mở tab trước khi chờ mạng để trình duyệt không chặn popup.
    const tabs = images.map(() => window.open('', '_blank'));
    void runAction(`img-${event.id}`, async () => {
      try {
        await Promise.all(
          images.map(async (image, index) => {
            const blob = await medicalBooksApi.downloadDocument(familyId, patientId, image.id);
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <Link
          href={`/doctor/families/${familyId}`}
          className="inline-flex items-center gap-1 text-sm text-slate-600 transition-colors hover:text-slate-900"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Quay lại thông tin gia đình
        </Link>

        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Hồ sơ sức khỏe điện tử
          </h1>
          <p className="text-sm text-slate-500">
            {member ? `${member.fullName} · ` : ''}Lịch sử khám, đơn thuốc và tài liệu y tế liên tục
          </p>
        </header>

        <section className="rounded-xl border border-slate-900/10 bg-white px-4 py-6 sm:px-6">
          <h2 className="mb-5 text-base font-semibold text-slate-900">Hồ sơ</h2>

          {actionError && (
            <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {actionError}
            </p>
          )}

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Đang tải hồ sơ sức khỏe</p>
          ) : error && items.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-slate-700">{error}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-lg"
                onClick={() => setReloadTick((t) => t + 1)}
              >
                Thử lại
              </Button>
            </div>
          ) : items.length === 0 ? (
            <ol className="space-y-0">
              <li className="grid grid-cols-[4.5rem_2.5rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5.5rem_2.75rem_minmax(0,1fr)] sm:gap-x-4">
                <div className="pt-2 text-right text-sm">
                  <p className="font-semibold tabular-nums text-slate-900">
                    {formatDay(new Date().toISOString())}
                  </p>
                  <p className="font-semibold text-slate-900">Hiện tại</p>
                </div>
                <span className="flex size-10 items-center justify-center rounded-full bg-slate-200 text-slate-600 sm:size-11">
                  <Stethoscope className="size-5" aria-hidden />
                </span>
                <div className="relative rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-500">
                  <span aria-hidden className="absolute -left-1.5 top-4 size-3 rotate-45 bg-slate-100" />
                  Chưa có hoạt động
                </div>
              </li>
            </ol>
          ) : (
            <>
              <ol aria-label="Dòng thời gian hồ sơ sức khỏe">
                {items.map((event, index) => (
                  <TimelineRow
                    key={`${event.type}-${event.id}`}
                    event={event}
                    isLast={index === items.length - 1}
                    busyId={busyId}
                    onDownload={download}
                    onDownloadAll={downloadAll}
                    onViewImages={viewImages}
                  />
                ))}
              </ol>
              {error && <p className="mt-4 text-center text-sm text-rose-700">{error}</p>}
              {nextCursor && (
                <div className="mt-6 flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-lg"
                    disabled={loadingMore}
                    onClick={loadMore}
                  >
                    {loadingMore ? 'Đang tải' : 'Xem thêm'}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
