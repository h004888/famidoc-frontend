'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  profileApi,
  type ProfileRevisionDto,
  type RevisionOwner,
} from '@/lib/api/profile.api';
import {
  isPendingRevision,
  RevisionCompareTable,
  RevisionStatusBadge,
} from './revision-details';

export interface OwnRevisionSectionProps {
  owner: RevisionOwner;
  description: string;
  renderForm: (onSubmitted: () => void) => React.ReactNode;
}

/** Trạng thái bản chỉnh sửa của chính mình, nút rút lại và nút mở form. */
export function OwnRevisionSection({ owner, description, renderForm }: OwnRevisionSectionProps) {
  const [revision, setRevision] = useState<ProfileRevisionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setFormOpen] = useState(false);
  const [isCancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    try {
      setRevision(await profileApi.getCurrentRevision(owner));
    } catch (err) {
      console.warn('Lỗi tải bản chỉnh sửa hồ sơ:', err);
    } finally {
      setLoading(false);
    }
  }, [owner]);

  useEffect(() => {
    void load();
  }, [load]);

  const pending = revision ? isPendingRevision(revision.status) : false;
  // Bác sĩ chỉ rút được trước cấp 1; CSYT rút được khi Admin chưa duyệt.
  const canCancel =
    revision?.status ===
    (owner === 'doctors' ? 'PENDING_FACILITY_REVIEW' : 'PENDING_ADMIN_REVIEW');

  const cancel = async () => {
    if (!revision) return;
    setCancelling(true);
    try {
      setRevision(await profileApi.cancelRevision(owner, revision.id));
      toast.success('Đã rút lại bản chỉnh sửa.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể rút bản chỉnh sửa.'));
      await load();
    } finally {
      setCancelling(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Yêu cầu chỉnh sửa hồ sơ</h2>
          <p className="text-xs text-slate-500">{description}</p>
        </div>
        {!loading && !pending && (
          <Button
            type="button"
            variant="outline"
            className="rounded-xl text-xs font-bold"
            onClick={() => setFormOpen((open) => !open)}
          >
            {isFormOpen ? 'Đóng biểu mẫu' : 'Yêu cầu chỉnh sửa'}
          </Button>
        )}
      </div>

      {revision && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <RevisionStatusBadge status={revision.status} />
            {canCancel && (
              <Button
                type="button"
                variant="ghost"
                className="text-xs font-semibold text-rose-600"
                disabled={isCancelling}
                onClick={() => void cancel()}
              >
                {isCancelling ? 'Đang rút lại...' : 'Rút lại'}
              </Button>
            )}
          </div>
          {revision.status === 'REJECTED' && revision.rejectionReason && (
            <p className="text-xs font-medium text-rose-700">
              Lý do từ chối: {revision.rejectionReason}
            </p>
          )}
          {revision.status === 'CANCELLED' && revision.cancelReason && (
            <p className="text-xs text-slate-600">{revision.cancelReason}</p>
          )}
          <RevisionCompareTable revision={revision} />
        </div>
      )}

      {isFormOpen &&
        !pending &&
        renderForm(() => {
          setFormOpen(false);
          void load();
        })}
    </section>
  );
}
