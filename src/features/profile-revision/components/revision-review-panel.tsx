'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Inbox,
  ShieldAlert,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  profileApi,
  type ProfileRevisionDto,
  type ReviewRevisionPayload,
} from '@/lib/api/profile.api';
import {
  formatRevisionDateTime,
  isHighRiskField,
  RevisionCompareTable,
  RevisionStatusBadge,
} from './revision-details';

export type ReviewScope =
  | { reviewer: 'facility' }
  | { reviewer: 'admin'; subjectType: 'DOCTOR' | 'FACILITY' };

const REJECTION_PRESETS = [
  'Ảnh chụp mờ, thiếu nét',
  'Tên chủ TK không khớp GPKD',
  'Thiếu dấu mộc đỏ / chữ ký',
  'Giấy phép hết hạn hiệu lực',
];

function classifyRevision(revision: ProfileRevisionDto): 'bank' | 'legal' | 'other' {
  const fields = revision.changes.map((c) => c.field.toLowerCase());
  if (fields.some((f) => f.includes('bank'))) return 'bank';
  if (
    fields.some(
      (f) =>
        f.includes('license') ||
        f.includes('tax') ||
        f.includes('credential') ||
        f.includes('operating') ||
        f.includes('business') ||
        f.includes('representative'),
    )
  ) {
    return 'legal';
  }
  return 'other';
}

function CategoryTag({ kind }: { kind: 'bank' | 'legal' | 'other' }) {
  if (kind === 'bank') {
    return (
      <span className="inline-flex items-center rounded-full bg-warning-subtle px-2 py-0.5 text-xs font-semibold text-warning-text">
        Ngân hàng
      </span>
    );
  }
  if (kind === 'legal') {
    return (
      <span className="inline-flex items-center rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">
        Pháp lý
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
      Thông tin
    </span>
  );
}

/** Hàng chờ bản chỉnh sửa hồ sơ theo bố cục Master-Detail. */
export function RevisionReviewPanel(
  scope: ReviewScope & { onCountChange?: (count: number) => void },
) {
  const { reviewer, onCountChange } = scope;
  const subjectType = scope.reviewer === 'admin' ? scope.subjectType : 'DOCTOR';
  const [items, setItems] = useState<ProfileRevisionDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);

  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);

  const [loadedOnce, setLoadedOnce] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const result =
        reviewer === 'facility'
          ? await profileApi.listDoctorRevisions({ page })
          : await profileApi.listAdminRevisions({ subjectType, page });
      setItems(result.items);
      setTotalPages(result.meta.totalPages);
      setLoadedOnce(true);
      setSelectedId((prev) =>
        prev && result.items.some((it) => it.id === prev)
          ? prev
          : (result.items[0]?.id ?? null),
      );
    } catch (err) {
      setLoadError(extractErrorMessage(err, 'Không thể tải danh sách bản chỉnh sửa.'));
    } finally {
      setLoading(false);
    }
  }, [reviewer, subjectType, page]);

  useEffect(() => {
    if (loadedOnce) {
      onCountChange?.(items.length);
    }
  }, [loadedOnce, items.length, onCountChange]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeItem = useMemo(
    () =>
      items.find((item) => item.id === selectedId) ??
      items[0] ??
      null,
    [items, selectedId],
  );

  // Reset trạng thái từ chối khi chuyển sang hồ sơ khác
  useEffect(() => {
    setRejecting(false);
    setReason('');
    setReasonError('');
    setConfirmApproveOpen(false);
  }, [activeItem?.id]);

  const submitReview = async (id: string, payload: ReviewRevisionPayload) => {
    setReviewingId(id);
    try {
      await (reviewer === 'facility'
        ? profileApi.reviewDoctorRevision(id, payload)
        : profileApi.reviewAdminRevision(id, payload));
      toast.success(payload.approved ? 'Đã duyệt bản chỉnh sửa.' : 'Đã từ chối bản chỉnh sửa.');
      setConfirmApproveOpen(false);
      setRejecting(false);
      setReason('');
      setReasonError('');

      // Xóa cục bộ để không reload trắng toàn danh sách, tự chuyển sang hồ sơ kế tiếp.
      setItems((prev) => {
        const idx = prev.findIndex((it) => it.id === id);
        const next = prev.filter((it) => it.id !== id);
        const nextSelected = next[Math.min(idx, next.length - 1)]?.id ?? null;
        setSelectedId(nextSelected);
        if (!nextSelected) setMobileShowDetail(false);
        return next;
      });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể xử lý bản chỉnh sửa.'));
    } finally {
      setReviewingId(null);
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Đang tải bản chỉnh sửa"
        className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]"
      >
        <div className="space-y-2 rounded-xl border border-border bg-background p-4">
          <div className="h-9 w-full rounded-md bg-muted animate-pulse" />
          <div className="h-16 w-full rounded-md bg-muted animate-pulse" />
          <div className="h-16 w-full rounded-md bg-muted animate-pulse" />
          <div className="h-16 w-full rounded-md bg-muted animate-pulse" />
        </div>
        <div className="space-y-4 rounded-xl border border-border bg-background p-6">
          <div className="h-6 w-64 rounded-md bg-muted animate-pulse" />
          <div className="h-32 w-full rounded-md bg-muted animate-pulse" />
          <div className="h-10 w-48 ml-auto rounded-md bg-muted animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/20 bg-destructive-subtle p-4 text-sm text-destructive"
      >
        <span className="inline-flex items-center gap-2 font-medium">
          <AlertCircle className="size-4 shrink-0" />
          {loadError}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
          Thử lại
        </Button>
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-12 text-center">
        <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-surface-subtle text-muted-foreground">
          <Inbox className="size-6" />
        </div>
        <p className="text-sm font-semibold text-foreground">Không có bản chỉnh sửa nào đang chờ duyệt</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Khi cơ sở y tế hoặc bác sĩ gửi yêu cầu thay đổi mới, hồ sơ sẽ xuất hiện tại đây.
        </p>
      </div>
    );
  }

  const hasHighRisk = activeItem
    ? activeItem.changes.some((c) => isHighRiskField(c.field))
    : false;
  const isBusy = activeItem ? reviewingId === activeItem.id : false;
  const reasonId = activeItem ? `reject-reason-${activeItem.id}` : 'reject-reason';

  return (
    <div className="space-y-4">
      {/* Bố cục Master-Detail */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        {/* Hàng chờ bên trái */}
        <aside
          aria-label="Hàng chờ bản chỉnh sửa"
          className={`space-y-2 lg:block ${mobileShowDetail ? 'hidden' : 'block'}`}
        >
          <div className="flex items-center justify-between px-1 text-xs font-semibold text-muted-foreground">
            <span>Hàng chờ ({items.length})</span>
            <span>Ưu tiên xử lý sớm</span>
          </div>
          <div className="space-y-2 lg:max-h-[70vh] lg:overflow-y-auto lg:pr-1">
            {items.map((item) => {
              const isSelected = activeItem?.id === item.id;
              const kind = classifyRevision(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setMobileShowDetail(true);
                  }}
                  className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
                    isSelected
                      ? 'border-primary bg-primary-soft/60 shadow-2xs'
                      : 'border-border bg-background hover:bg-surface-subtle'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate text-sm font-bold text-foreground">
                      {item.subjectName}
                    </span>
                    <CategoryTag kind={kind} />
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {item.facilityName ? `${item.facilityName} · ` : ''}
                    {item.changes.length} thay đổi
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {formatRevisionDateTime(item.createdAt)}
                  </p>
                </button>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Trước
              </Button>
              <span className="tabular-nums">
                Trang {page}/{totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                Sau
              </Button>
            </div>
          )}
        </aside>

        {/* Không gian chi tiết bên phải */}
        <section
          aria-label="Chi tiết bản chỉnh sửa"
          className={`space-y-4 rounded-xl border border-border bg-background p-5 shadow-xs lg:block ${
            mobileShowDetail ? 'block' : 'hidden'
          }`}
        >
          {!activeItem ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Chọn một hồ sơ ở hàng chờ bên trái để xem chi tiết.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                <div className="space-y-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mb-1 -ml-2 gap-1 text-xs lg:hidden"
                    onClick={() => setMobileShowDetail(false)}
                  >
                    <ArrowLeft className="size-3.5" />
                    Quay lại hàng chờ
                  </Button>
                  <h3 className="text-base font-bold text-foreground">{activeItem.subjectName}</h3>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {activeItem.facilityName ? `${activeItem.facilityName} · ` : ''}
                    Gửi lúc {formatRevisionDateTime(activeItem.createdAt)}
                  </p>
                </div>
                <RevisionStatusBadge status={activeItem.status} />
              </div>

              {hasHighRisk && (
                <div className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning-subtle px-3.5 py-2.5 text-xs text-warning-text">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  <span>
                    <strong>Kiểm tra nhanh trước khi duyệt:</strong> đối chiếu tên chủ tài khoản ngân hàng với giấy phép kinh doanh, kiểm tra dấu mộc đỏ và chữ ký trên tệp scan mới.
                  </span>
                </div>
              )}

              <RevisionCompareTable revision={activeItem} />

              {rejecting && (
                <div className="space-y-2.5 rounded-lg border border-border bg-surface-subtle p-4">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-muted-foreground">
                      Gợi ý lý do nhanh
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {REJECTION_PRESETS.map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-auto rounded-full px-2.5 py-1 text-xs"
                          onClick={() => {
                            setReason(preset);
                            setReasonError('');
                          }}
                        >
                          {preset}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor={reasonId} className="block text-xs font-semibold text-foreground">
                        Lý do từ chối
                      </label>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {reason.length}/500
                      </span>
                    </div>
                    <textarea
                      ref={reasonRef}
                      id={reasonId}
                      rows={3}
                      maxLength={500}
                      aria-invalid={Boolean(reasonError)}
                      aria-describedby={reasonError ? `${reasonId}-error` : undefined}
                      value={reason}
                      onChange={(e) => {
                        setReason(e.target.value);
                        setReasonError('');
                      }}
                      placeholder="Nhập lý do cụ thể để cơ sở y tế / bác sĩ bổ sung lại..."
                      className={`w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring ${
                        reasonError ? 'border-destructive' : 'border-border'
                      }`}
                    />
                    {reasonError && (
                      <p
                        id={`${reasonId}-error`}
                        role="alert"
                        className="text-xs font-medium text-destructive"
                      >
                        {reasonError}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-border bg-background pt-3">
                {rejecting ? (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-xs"
                      onClick={() => {
                        setRejecting(false);
                        setReasonError('');
                      }}
                    >
                      Quay lại
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      className="rounded-md text-xs font-bold"
                      disabled={isBusy}
                      onClick={() => {
                        if (!reason.trim()) {
                          setReasonError('Vui lòng nhập lý do từ chối.');
                          reasonRef.current?.focus();
                          return;
                        }
                        void submitReview(activeItem.id, {
                          approved: false,
                          rejectionReason: reason.trim(),
                        });
                      }}
                    >
                      Xác nhận từ chối
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-md text-xs font-bold text-destructive hover:text-destructive"
                      disabled={isBusy}
                      onClick={() => setRejecting(true)}
                    >
                      Từ chối
                    </Button>
                    <Button
                      type="button"
                      className="gap-1.5 rounded-md text-xs font-bold"
                      disabled={isBusy}
                      onClick={() => setConfirmApproveOpen(true)}
                    >
                      <CheckCircle2 className="size-4" />
                      <span>Duyệt</span>
                    </Button>
                  </>
                )}
              </div>

              <AlertDialog open={confirmApproveOpen} onOpenChange={setConfirmApproveOpen}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Xác nhận duyệt bản chỉnh sửa?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Các thay đổi dưới đây của <strong>{activeItem.subjectName}</strong> sẽ được áp dụng ngay vào hồ sơ chính thức (không ảnh hưởng hợp đồng PDF đã ký và kỳ quyết toán cũ):
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <ul className="max-h-52 space-y-1.5 overflow-y-auto rounded-md border border-border bg-surface-subtle p-3 text-xs">
                    {activeItem.changes.map((c) => (
                      <li key={c.field} className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-semibold text-foreground">{c.label}:</span>
                        <span className="text-muted-foreground tabular-nums">
                          {c.proposedValue || (c.files?.length ? `${c.files.length} tệp mới` : 'Đã xóa')}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={isBusy}>Hủy</AlertDialogCancel>
                    <AlertDialogAction
                      disabled={isBusy}
                      onClick={(event) => {
                        event.preventDefault();
                        void submitReview(activeItem.id, { approved: true });
                      }}
                    >
                      {isBusy ? 'Đang duyệt...' : 'Xác nhận duyệt'}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
