'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  profileApi,
  type ProfileRevisionDto,
  type ReviewRevisionPayload,
} from '@/lib/api/profile.api';
import { RevisionCompareTable, RevisionStatusBadge } from './revision-details';

export type ReviewScope =
  | { reviewer: 'facility' }
  | { reviewer: 'admin'; subjectType: 'DOCTOR' | 'FACILITY' };

function ReviewItem({
  revision,
  onReview,
}: {
  revision: ProfileRevisionDto;
  onReview: (payload: ReviewRevisionPayload) => Promise<void>;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reasonId = `reject-reason-${revision.id}`;

  const send = async (payload: ReviewRevisionPayload) => {
    setBusy(true);
    await onReview(payload);
    setBusy(false);
  };

  return (
    <article className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{revision.subjectName}</h3>
          <p className="text-xs text-slate-500">
            {revision.facilityName ? `${revision.facilityName} • ` : ''}
            Gửi ngày {new Date(revision.createdAt).toLocaleDateString('vi-VN')}
          </p>
        </div>
        <RevisionStatusBadge status={revision.status} />
      </div>

      <RevisionCompareTable revision={revision} />

      {rejecting && (
        <div className="space-y-1.5">
          <label htmlFor={reasonId} className="block text-xs font-semibold text-slate-700">
            Lý do từ chối
          </label>
          <textarea
            id={reasonId}
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError('');
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          {error && <p role="alert" className="text-xs font-medium text-rose-600">{error}</p>}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {rejecting ? (
          <>
            <Button type="button" variant="ghost" className="text-xs" onClick={() => setRejecting(false)}>
              Quay lại
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl text-xs font-bold"
              disabled={busy}
              onClick={() => {
                if (!reason.trim()) {
                  setError('Vui lòng nhập lý do từ chối.');
                  return;
                }
                void send({ approved: false, rejectionReason: reason.trim() });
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
              className="rounded-xl text-xs font-bold text-rose-600"
              disabled={busy}
              onClick={() => setRejecting(true)}
            >
              Từ chối
            </Button>
            <Button
              type="button"
              className="rounded-xl text-xs font-bold"
              disabled={busy}
              onClick={() => void send({ approved: true })}
            >
              Duyệt
            </Button>
          </>
        )}
      </div>
    </article>
  );
}

/** Hàng chờ bản chỉnh sửa hồ sơ cho CSYT (cấp 1) hoặc Admin (cấp cuối). */
export function RevisionReviewPanel(scope: ReviewScope) {
  const { reviewer } = scope;
  const subjectType = scope.reviewer === 'admin' ? scope.subjectType : 'DOCTOR';
  const [items, setItems] = useState<ProfileRevisionDto[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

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
    } catch (err) {
      setLoadError(extractErrorMessage(err, 'Không thể tải danh sách bản chỉnh sửa.'));
    } finally {
      setLoading(false);
    }
  }, [reviewer, subjectType, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const review = async (id: string, payload: ReviewRevisionPayload) => {
    try {
      await (reviewer === 'facility'
        ? profileApi.reviewDoctorRevision(id, payload)
        : profileApi.reviewAdminRevision(id, payload));
      toast.success(payload.approved ? 'Đã duyệt bản chỉnh sửa.' : 'Đã từ chối bản chỉnh sửa.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể xử lý bản chỉnh sửa.'));
    }
    await load();
  };

  if (loading) {
    return <p role="status" className="p-6 text-sm text-slate-500">Đang tải bản chỉnh sửa...</p>;
  }
  if (loadError) {
    return (
      <div role="alert" className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        <p>{loadError}</p>
        <Button type="button" variant="outline" className="text-xs" onClick={() => void load()}>
          Thử lại
        </Button>
      </div>
    );
  }
  if (!items.length) {
    return (
      <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Không có bản chỉnh sửa nào đang chờ duyệt.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((item) => (
        <ReviewItem key={item.id} revision={item} onReview={(payload) => review(item.id, payload)} />
      ))}
      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-slate-600">
          <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Trước
          </Button>
          <span>Trang {page}/{totalPages}</span>
          <Button type="button" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            Sau
          </Button>
        </div>
      )}
    </div>
  );
}
