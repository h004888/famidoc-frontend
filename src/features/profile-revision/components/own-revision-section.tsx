'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  profileApi,
  type ProfileRevisionDto,
  type RevisionOwner,
} from '@/lib/api/profile.api';
import {
  formatRevisionDateTime,
  isPendingRevision,
  RevisionCompareTable,
  RevisionStatusBadge,
} from './revision-details';

export interface OwnRevisionSectionProps {
  owner: RevisionOwner;
  description: string;
  /** Mở biểu mẫu trong Slide-over Sheet thay vì xổ dọc trên trang. */
  useSheet?: boolean;
  sheetTitle?: string;
  renderForm: (
    onSubmitted: () => void,
    onCancel?: () => void,
    onDirtyChange?: (dirty: boolean) => void,
  ) => React.ReactNode;
}

/** Trạng thái bản chỉnh sửa của chính mình, nút rút lại và nút mở form. */
export function OwnRevisionSection({
  owner,
  description,
  useSheet = false,
  sheetTitle = 'Yêu cầu chỉnh sửa hồ sơ',
  renderForm,
}: OwnRevisionSectionProps) {
  const [revision, setRevision] = useState<ProfileRevisionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isFormOpen, setFormOpen] = useState(false);
  const [isFormDirty, setFormDirty] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [isCancelling, setCancelling] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [dismissedApprovedId, setDismissedApprovedId] = useState<string | null>(null);
  const [justCancelledId, setJustCancelledId] = useState<string | null>(null);

  const requestCloseForm = () => {
    if (isFormDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    setFormOpen(false);
    setFormDirty(false);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      setRevision(await profileApi.getCurrentRevision(owner));
    } catch (err) {
      setFetchError(extractErrorMessage(err, 'Không thể tải trạng thái yêu cầu chỉnh sửa.'));
    } finally {
      setLoading(false);
    }
  }, [owner]);

  useEffect(() => {
    void load();
  }, [load]);

  const pending = revision ? isPendingRevision(revision.status) : false;
  // Chỉ bác sĩ rút được trước cấp 1; CSYT sau khi gửi yêu cầu chỉnh sửa không thực hiện rút lại.
  const canCancel =
    owner === 'doctors' && revision?.status === 'PENDING_FACILITY_REVIEW';

  const cancel = async () => {
    if (!revision) return;
    setCancelling(true);
    try {
      setRevision(await profileApi.cancelRevision(owner, revision.id));
      setJustCancelledId(revision.id);
      setConfirmCancelOpen(false);
      toast.success('Đã rút lại bản chỉnh sửa.');
    } catch (err) {
      setConfirmCancelOpen(false);
      toast.error(extractErrorMessage(err, 'Không thể rút bản chỉnh sửa.'));
      await load();
    } finally {
      setCancelling(false);
    }
  };

  return (
    <section className="bg-background rounded-xl border border-border shadow-xs p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">Yêu cầu chỉnh sửa hồ sơ</h2>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {loading ? (
          <div className="h-9 w-36 rounded-md bg-muted animate-pulse" aria-hidden="true" />
        ) : (
          !pending && (
            <Button
              type="button"
              variant="outline"
              className="rounded-md text-xs font-bold"
              onClick={() => setFormOpen((open) => !open)}
            >
              {isFormOpen && !useSheet ? 'Đóng biểu mẫu' : 'Yêu cầu chỉnh sửa'}
            </Button>
          )
        )}
      </div>

      {fetchError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/20 bg-destructive-subtle px-3.5 py-2.5 text-xs text-destructive"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="size-4 shrink-0" />
            {fetchError}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            Thử lại
          </Button>
        </div>
      )}

      {loading && (
        <div className="space-y-2" aria-busy="true" aria-label="Đang tải trạng thái yêu cầu">
          <div className="h-5 w-40 rounded-md bg-muted animate-pulse" />
          <div className="h-12 w-full rounded-md bg-muted animate-pulse" />
        </div>
      )}

      {!loading && revision && revision.status === 'APPROVED' && dismissedApprovedId !== revision.id && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-success/20 bg-success-subtle px-3.5 py-2.5 text-xs text-foreground">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0 text-success" />
            <span>
              Yêu cầu chỉnh sửa gần nhất đã được duyệt vào{' '}
              <strong className="tabular-nums">{formatRevisionDateTime(revision.updatedAt)}</strong>.
            </span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground hover:text-foreground"
            aria-label="Đóng thông báo đã duyệt"
            onClick={() => setDismissedApprovedId(revision.id)}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {!loading &&
        revision &&
        (pending || revision.status === 'REJECTED' || (revision.status === 'CANCELLED' && justCancelledId === revision.id)) && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <RevisionStatusBadge status={revision.status} />
              {canCancel && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-xs font-semibold text-destructive hover:text-destructive"
                  disabled={isCancelling}
                  onClick={() => setConfirmCancelOpen(true)}
                >
                  {isCancelling ? 'Đang rút lại...' : 'Rút lại'}
                </Button>
              )}
            </div>
            {revision.status === 'REJECTED' && revision.rejectionReason && (
              <p role="alert" className="text-xs font-medium text-destructive">
                Lý do từ chối: {revision.rejectionReason}
              </p>
            )}
            {revision.status === 'CANCELLED' && revision.cancelReason && (
              <p className="text-xs text-muted-foreground">{revision.cancelReason}</p>
            )}
            {(pending || revision.status === 'REJECTED') && (
              <RevisionCompareTable revision={revision} />
            )}
          </div>
        )}

      {!useSheet &&
        isFormOpen &&
        !pending &&
        renderForm(
          () => {
            setFormOpen(false);
            setFormDirty(false);
            void load();
          },
          requestCloseForm,
          setFormDirty,
        )}

      {useSheet && (
        <Sheet
          open={isFormOpen && !pending}
          onOpenChange={(open) => {
            if (!open) {
              requestCloseForm();
            } else {
              setFormOpen(true);
            }
          }}
        >
          <SheetContent
            side="right"
            className="w-full sm:max-w-2xl overflow-y-auto p-6 gap-4"
          >
            <SheetHeader className="p-0">
              <SheetTitle>{sheetTitle}</SheetTitle>
              <SheetDescription>
                {description} Thời gian duyệt dự kiến: 24–48 giờ làm việc.
              </SheetDescription>
            </SheetHeader>
            {renderForm(
              () => {
                setFormOpen(false);
                setFormDirty(false);
                void load();
              },
              requestCloseForm,
              setFormDirty,
            )}
          </SheetContent>
        </Sheet>
      )}

      <AlertDialog open={confirmDiscardOpen} onOpenChange={setConfirmDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bỏ các thay đổi chưa lưu?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn đang có thông tin hoặc tệp đính kèm chưa gửi duyệt. Đóng biểu mẫu sẽ làm mất các thay đổi này.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Tiếp tục chỉnh sửa</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmDiscardOpen(false);
                setFormDirty(false);
                setFormOpen(false);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Đóng và bỏ thay đổi
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmCancelOpen} onOpenChange={setConfirmCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận rút lại yêu cầu chỉnh sửa?</AlertDialogTitle>
            <AlertDialogDescription>
              Yêu cầu đang chờ duyệt sẽ bị hủy. Hồ sơ hiện tại của bạn vẫn giữ nguyên hiệu lực và bạn có thể gửi yêu cầu mới sau.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>Giữ lại</AlertDialogCancel>
            <AlertDialogAction
              disabled={isCancelling}
              onClick={(event) => {
                event.preventDefault();
                void cancel();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isCancelling ? 'Đang rút lại...' : 'Xác nhận rút lại'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
