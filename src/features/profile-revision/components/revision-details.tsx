'use client';

import React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  profileApi,
  type ProfileRevisionDto,
  type ProfileRevisionStatus,
  type RevisionFileDto,
} from '@/lib/api/profile.api';

export const REVISION_STATUS_LABELS: Record<ProfileRevisionStatus, string> = {
  PENDING_FACILITY_REVIEW: 'Chờ CSYT duyệt cấp 1',
  PENDING_ADMIN_REVIEW: 'Chờ Admin duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã hủy',
};

const STATUS_CLASSES: Record<ProfileRevisionStatus, string> = {
  PENDING_FACILITY_REVIEW: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  PENDING_ADMIN_REVIEW: 'border-blue-200 bg-blue-50 text-blue-700',
  APPROVED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  REJECTED: 'border-rose-200 bg-rose-50 text-rose-700',
  CANCELLED: 'border-slate-200 bg-slate-100 text-slate-600',
};

export const isPendingRevision = (status: ProfileRevisionStatus) =>
  status === 'PENDING_FACILITY_REVIEW' || status === 'PENDING_ADMIN_REVIEW';

export function RevisionStatusBadge({ status }: { status: ProfileRevisionStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${STATUS_CLASSES[status]}`}
    >
      {REVISION_STATUS_LABELS[status]}
    </span>
  );
}

async function openRevisionFile(file: RevisionFileDto) {
  if (!file.fileUrl) return;
  try {
    const url = await profileApi.fetchFileBlobUrl(file.fileUrl);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    toast.error(extractErrorMessage(err, 'Không thể tải tệp từ máy chủ.'));
  }
}

function FileList({ files }: { files?: RevisionFileDto[] }) {
  if (!files?.length) return null;
  return (
    <ul className="mt-1 space-y-1">
      {files.map((file) => (
        <li key={file.id} className="flex items-center gap-2 text-[11px] text-slate-600">
          <span className="truncate">{file.fileName}</span>
          {file.fileUrl && (
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-[11px] font-semibold"
              aria-label={`Xem tệp ${file.fileName}`}
              onClick={() => void openRevisionFile(file)}
            >
              Xem
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Bảng đối chiếu giá trị đang hiệu lực với giá trị đề xuất. */
export function RevisionCompareTable({ revision }: { revision: ProfileRevisionDto }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-slate-500">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">Thông tin</th>
            <th scope="col" className="px-3 py-2 font-semibold">Hiện hành</th>
            <th scope="col" className="px-3 py-2 font-semibold">Đề xuất</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {revision.changes.map((change) => (
            <tr key={change.field} className="align-top">
              <th scope="row" className="px-3 py-2 font-semibold text-slate-700">{change.label}</th>
              <td className="px-3 py-2 text-slate-600 whitespace-pre-line">
                {change.currentValue || 'Chưa có'}
                <FileList files={change.currentFiles} />
              </td>
              <td className="px-3 py-2 font-medium text-slate-900 whitespace-pre-line">
                {change.proposedValue || 'Không đổi'}
                <FileList files={change.files} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
