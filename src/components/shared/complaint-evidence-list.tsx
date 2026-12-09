'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
} from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin.api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import { cn } from '@/lib/utils';

export interface ComplaintEvidenceListProps {
  complaintId: string;
  attachments?: string[] | null;
  label?: string;
  className?: string;
}

function getRawEvidenceFileName(key: string): string {
  const parts = key.split('/');
  return parts[parts.length - 1] || key;
}

function isImageEvidenceKey(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp')
  );
}

function getFileFormatBadge(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith('.pdf')) return 'PDF';
  if (lower.endsWith('.png')) return 'Ảnh PNG';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'Ảnh JPG';
  if (lower.endsWith('.webp')) return 'Ảnh WebP';
  return 'Tệp đính kèm';
}

function formatEvidenceDisplayLabel(key: string, index: number): string {
  const rawName = getRawEvidenceFileName(key);
  const isImage = isImageEvidenceKey(key);
  // Tên file tự sinh dạng timestamp (vd: 1796712599071-556843188.png) -> đổi sang tiếng Việt dễ hiểu.
  if (/^\d{10,}-\d+\.[a-z0-9]+$/i.test(rawName)) {
    return isImage
      ? `Ảnh bằng chứng ${index + 1}`
      : `Tài liệu bằng chứng ${index + 1}`;
  }
  return rawName;
}

export function ComplaintEvidenceList({
  complaintId,
  attachments,
  label = 'Ảnh & tài liệu bằng chứng gia đình gửi kèm',
  className,
}: ComplaintEvidenceListProps) {
  const keys = Array.isArray(attachments)
    ? attachments.filter(
        (item): item is string =>
          typeof item === 'string' && item.trim().length > 0,
      )
    : [];

  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [failedKeys, setFailedKeys] = useState<Record<string, boolean>>({});
  const [loadingPreviews, setLoadingPreviews] = useState<boolean>(false);
  const [openingKey, setOpeningKey] = useState<string | null>(null);

  const keysSignature = keys.join('|');

  useEffect(() => {
    if (!complaintId || !keysSignature) return;
    if (
      typeof adminApi?.downloadComplaintEvidenceBlob !== 'function' ||
      typeof URL?.createObjectURL !== 'function'
    ) {
      return;
    }

    let cancelled = false;
    const createdUrls: string[] = [];
    const imageKeys = keysSignature.split('|').filter(isImageEvidenceKey);

    if (imageKeys.length === 0) return;

    setLoadingPreviews(true);
    setFailedKeys({});

    Promise.all(
      imageKeys.map(async (key) => {
        try {
          const blob = await adminApi.downloadComplaintEvidenceBlob(
            complaintId,
            key,
          );
          if (cancelled || !blob) return;
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          setPreviewUrls((prev) => ({ ...prev, [key]: url }));
        } catch {
          if (!cancelled) {
            setFailedKeys((prev) => ({ ...prev, [key]: true }));
          }
        }
      }),
    )
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingPreviews(false);
      });

    return () => {
      cancelled = true;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [complaintId, keysSignature]);

  if (keys.length === 0) return null;

  const handleOpenEvidence = async (key: string) => {
    if (openingKey) return;
    const existingPreview = previewUrls[key];
    if (existingPreview) {
      window.open(existingPreview, '_blank', 'noopener,noreferrer');
      return;
    }
    if (typeof adminApi?.downloadComplaintEvidenceBlob !== 'function') {
      toast.error('Không thể mở tệp bằng chứng lúc này.');
      return;
    }
    setOpeningKey(key);
    try {
      const blob = await adminApi.downloadComplaintEvidenceBlob(
        complaintId,
        key,
      );
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      toast.error(
        extractErrorMessage(
          cause,
          'Không thể mở tệp bằng chứng đính kèm. Vui lòng thử lại.',
        ),
      );
    } finally {
      setOpeningKey(null);
    }
  };

  return (
    <div className={cn('space-y-2.5 pt-2', className)}>
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
        <Paperclip
          className="size-3.5 text-primary shrink-0"
          aria-hidden="true"
        />
        <span>
          {label} ({keys.length} tệp)
        </span>
      </div>

      <div
        className={cn(
          'grid grid-cols-1 gap-3',
          keys.length > 1 && 'sm:grid-cols-2',
        )}
      >
        {keys.map((key, index) => {
          const displayLabel = formatEvidenceDisplayLabel(key, index);
          const formatBadge = getFileFormatBadge(key);
          const isImage = isImageEvidenceKey(key);
          const previewUrl = previewUrls[key];
          const previewFailed = Boolean(failedKeys[key]);
          const isOpening = openingKey === key;

          return (
            <div
              key={key}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
            >
              {isImage && (
                <div className="bg-slate-50 border-b border-slate-100">
                  {previewUrl ? (
                    <button
                      type="button"
                      onClick={() => void handleOpenEvidence(key)}
                      aria-label={`Xem phóng to ${displayLabel}`}
                      className="block w-full hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      <img
                        src={previewUrl}
                        alt={displayLabel}
                        className="h-52 sm:h-60 w-full object-contain bg-slate-50"
                      />
                    </button>
                  ) : loadingPreviews ? (
                    <div className="flex h-36 items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2
                        className="size-4 animate-spin text-primary"
                        aria-hidden="true"
                      />
                      <span>Đang tải xem trước ảnh bằng chứng…</span>
                    </div>
                  ) : previewFailed ? (
                    <div className="flex h-24 flex-col items-center justify-center gap-1 px-3 text-center text-xs text-slate-500">
                      <AlertCircle
                        className="size-4 text-amber-500"
                        aria-hidden="true"
                      />
                      <span>Chưa tải được ảnh xem trước. Bấm &ldquo;Xem ảnh&rdquo; để mở.</span>
                    </div>
                  ) : null}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2 text-slate-800">
                  {isImage ? (
                    <ImageIcon
                      className="size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  ) : (
                    <FileText
                      className="size-4 shrink-0 text-rose-600"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900">
                      {displayLabel}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatBadge}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isOpening}
                  onClick={() => void handleOpenEvidence(key)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-blue-50 hover:border-primary/40 disabled:opacity-50 cursor-pointer"
                >
                  {isOpening ? (
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  )}
                  <span>{isImage ? 'Xem ảnh lớn' : 'Mở tài liệu'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
