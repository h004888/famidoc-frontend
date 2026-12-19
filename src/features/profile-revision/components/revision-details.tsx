'use client';

import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowRight,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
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
  PENDING_FACILITY_REVIEW: 'border-warning/30 bg-warning-subtle text-warning-text',
  PENDING_ADMIN_REVIEW: 'border-primary/20 bg-primary-soft text-primary',
  APPROVED: 'border-success/20 bg-success-subtle text-success',
  REJECTED: 'border-destructive/20 bg-destructive-subtle text-destructive',
  CANCELLED: 'border-border bg-muted text-muted-foreground',
};

export const isPendingRevision = (status: ProfileRevisionStatus) =>
  status === 'PENDING_FACILITY_REVIEW' || status === 'PENDING_ADMIN_REVIEW';

export const isHighRiskField = (field: string) =>
  /(bank|license|tax|representative|credential|operating|business)/i.test(field);

export const formatRevisionDateTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const time = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const day = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${time} · ${day}`;
};

export function RevisionStatusBadge({ status }: { status: ProfileRevisionStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLASSES[status]}`}
    >
      {REVISION_STATUS_LABELS[status]}
    </span>
  );
}

function FileList({
  files,
  scopeLabel,
  loadingFileId,
  onPreview,
}: {
  files?: RevisionFileDto[];
  scopeLabel: 'hiện hành' | 'đề xuất';
  loadingFileId: string | null;
  onPreview: (file: RevisionFileDto, scopeLabel: 'hiện hành' | 'đề xuất') => void;
}) {
  if (!files?.length) return null;
  return (
    <ul className="mt-1.5 space-y-1">
      {files.map((file) => {
        const isImage =
          file.mimeType?.startsWith('image/') || /\.(png|jpe?g)$/i.test(file.fileName);
        return (
          <li key={file.id} className="flex items-center gap-2 text-xs text-muted-foreground">
            {isImage ? (
              <ImageIcon className="size-3.5 shrink-0 text-primary" />
            ) : (
              <FileText className="size-3.5 shrink-0 text-primary" />
            )}
            <span className="truncate" title={file.fileName}>
              {file.fileName}
            </span>
            {file.fileUrl && (
              <Button
                type="button"
                variant="link"
                className="h-auto shrink-0 p-0 text-xs font-semibold"
                disabled={loadingFileId === file.id}
                aria-label={`Xem tệp ${scopeLabel}: ${file.fileName}`}
                onClick={() => onPreview(file, scopeLabel)}
              >
                {loadingFileId === file.id ? 'Đang mở...' : 'Xem'}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Bảng đối chiếu giá trị đang hiệu lực với giá trị đề xuất, kèm modal xem tệp trực tiếp. */
export function RevisionCompareTable({ revision }: { revision: ProfileRevisionDto }) {
  const [loadingFileId, setLoadingFileId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    url: string;
    isImage: boolean;
  } | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const closePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewDoc(null);
  };

  const handlePreview = async (file: RevisionFileDto, scopeLabel: 'hiện hành' | 'đề xuất') => {
    if (!file.fileUrl) return;
    setLoadingFileId(file.id);
    try {
      const url = await profileApi.fetchFileBlobUrl(file.fileUrl);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = url;
      const isImage =
        file.mimeType?.startsWith('image/') || /\.(png|jpe?g)$/i.test(file.fileName);
      setPreviewDoc({
        title: `Tệp ${scopeLabel}`,
        fileName: file.fileName,
        url,
        isImage,
      });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải tệp từ máy chủ.'));
    } finally {
      setLoadingFileId(null);
    }
  };

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-border bg-background">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">So sánh thay đổi của {revision.subjectName}</caption>
          <thead className="bg-surface-subtle text-muted-foreground">
            <tr>
              <th scope="col" className="px-3.5 py-2.5 font-semibold">
                Thông tin
              </th>
              <th scope="col" className="px-3.5 py-2.5 font-semibold">
                Hiện hành
              </th>
              <th scope="col" className="px-3.5 py-2.5 font-semibold text-primary">
                <span className="inline-flex items-center gap-1">
                  <ArrowRight className="size-3.5" />
                  Đề xuất
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {revision.changes.map((change) => {
              const highRisk = isHighRiskField(change.field);
              const proposedText = change.proposedValue
                ? change.proposedValue
                : change.files?.length
                  ? 'Đính kèm tệp mới'
                  : 'Đã xóa giá trị';
              return (
                <tr key={change.field} className="align-top">
                  <th scope="row" className="px-3.5 py-2.5 font-semibold text-foreground">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{change.label}</span>
                      {highRisk && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-warning-subtle px-2 py-0.5 text-xs font-medium text-warning-text">
                          <ShieldAlert className="size-3" />
                          Nhạy cảm
                        </span>
                      )}
                    </div>
                  </th>
                  <td className="px-3.5 py-2.5 text-muted-foreground whitespace-pre-line tabular-nums">
                    {change.currentValue || 'Chưa có'}
                    <FileList
                      files={change.currentFiles}
                      scopeLabel="hiện hành"
                      loadingFileId={loadingFileId}
                      onPreview={(f, s) => void handlePreview(f, s)}
                    />
                  </td>
                  <td className="bg-primary-soft/40 px-3.5 py-2.5 font-medium text-foreground whitespace-pre-line tabular-nums">
                    {proposedText}
                    <FileList
                      files={change.files}
                      scopeLabel="đề xuất"
                      loadingFileId={loadingFileId}
                      onPreview={(f, s) => void handlePreview(f, s)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog
        open={previewDoc !== null}
        onOpenChange={(open) => {
          if (!open) closePreview();
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex w-full max-w-4xl sm:max-w-4xl flex-col gap-0 overflow-hidden rounded-xl border border-border bg-background p-0 shadow-2xl"
        >
          {previewDoc && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                <div className="min-w-0">
                  <DialogTitle className="truncate text-sm font-bold text-foreground">
                    {previewDoc.title}
                  </DialogTitle>
                  <p className="truncate text-xs text-muted-foreground">{previewDoc.fileName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm" className="gap-1">
                    <a href={previewDoc.url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-3.5" />
                      <span>Mở tab mới</span>
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="gap-1">
                    <a href={previewDoc.url} download={previewDoc.fileName}>
                      <Download className="size-3.5" />
                      <span>Tải xuống</span>
                    </a>
                  </Button>
                  <Button type="button" size="sm" onClick={closePreview}>
                    Đóng
                  </Button>
                </div>
              </div>
              <div className="bg-muted p-4">
                {previewDoc.isImage ? (
                  <div className="flex max-h-[75vh] items-center justify-center overflow-auto">
                    <img
                      src={previewDoc.url}
                      alt={previewDoc.fileName}
                      className="max-h-[72vh] w-auto rounded-lg object-contain shadow-xs"
                    />
                  </div>
                ) : (
                  <iframe
                    src={previewDoc.url}
                    title={previewDoc.fileName}
                    className="h-[75vh] w-full rounded-xl border border-border bg-background"
                  />
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
