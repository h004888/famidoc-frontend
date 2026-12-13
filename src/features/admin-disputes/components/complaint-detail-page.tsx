'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/api/admin.api';
import { useAdminQuery } from '@/hooks/use-admin-query';
import { ComplaintDialog } from './complaint-dialog';

/**
 * Trang chi tiết phản ánh dùng chung cho Cơ sở y tế (và Admin nếu cần):
 * thay cho popup để có chỗ rộng viết biên bản xác minh / kết quả giải quyết.
 */
export function ComplaintDetailPage({
  complaintId,
  facility,
  backHref,
}: {
  complaintId: string;
  facility: boolean;
  backHref: string;
}) {
  const router = useRouter();
  const { data, error, loading, refresh } = useAdminQuery(
    useCallback(() => adminApi.complaint(complaintId), [complaintId]),
  );

  const backLink = (
    <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6 lg:px-8">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>Quay lại danh sách phản ánh</span>
      </Link>
    </div>
  );

  if (!data) {
    return (
      <>
        {backLink}
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <RefreshCw className="size-4 animate-spin text-primary" aria-hidden="true" />
              <span>Đang tải hồ sơ phản ánh…</span>
            </div>
          ) : (
            <div className="space-y-3">
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
              >
                {error || 'Không tìm thấy hồ sơ phản ánh.'}
              </div>
              <Button type="button" size="sm" variant="outline" onClick={refresh}>
                Thử lại
              </Button>
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      {backLink}
      <ComplaintDialog
        item={data}
        facility={facility}
        layout="page"
        close={() => router.push(backHref)}
        onChange={refresh}
      />
    </>
  );
}
