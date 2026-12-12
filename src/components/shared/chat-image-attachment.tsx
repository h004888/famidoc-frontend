'use client';

import React, { useEffect, useRef, useState } from 'react';
import { FileText, ImageIcon } from 'lucide-react';

const IMAGE_EXTENSION_REGEX = /\.(png|jpe?g|webp|gif)$/i;

export function isImageAttachment(
  fileName?: string | null,
  mimeType?: string | null,
): boolean {
  if (mimeType && mimeType.toLowerCase().startsWith('image/')) {
    return true;
  }
  if (fileName && IMAGE_EXTENSION_REGEX.test(fileName.trim())) {
    return true;
  }
  return false;
}

export interface ChatAttachmentPreviewProps {
  cacheKey: string;
  fileName: string;
  mimeType?: string | null;
  fetchBlob: () => Promise<Blob>;
  onOpenFallback: () => void;
}

/**
 * Hiển thị ảnh xem trực tiếp trong bong bóng tin nhắn qua Blob URL (giữ nguyên xác thực JWT),
 * và giữ nguyên nút tải tệp cho các định dạng không phải ảnh (như PDF).
 */
export function ChatAttachmentPreview({
  cacheKey,
  fileName,
  mimeType,
  fetchBlob,
  onOpenFallback,
}: ChatAttachmentPreviewProps) {
  const isImage = isImageAttachment(fileName, mimeType);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const fetchBlobRef = useRef(fetchBlob);
  useEffect(() => {
    fetchBlobRef.current = fetchBlob;
  }, [fetchBlob]);

  useEffect(() => {
    if (!isImage) {
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    fetchBlobRef
      .current()
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setFailed(false);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isImage, cacheKey]);

  if (!isImage || failed) {
    return (
      <button
        type="button"
        onClick={onOpenFallback}
        className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-current/20 px-2.5 py-1 text-xs underline-offset-2 hover:underline"
      >
        <FileText className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{fileName}</span>
      </button>
    );
  }

  if (!objectUrl) {
    return (
      <div className="mt-1.5 flex h-32 w-48 items-center justify-center gap-1.5 rounded-xl border border-current/15 bg-black/5 px-3 text-xs opacity-80 animate-pulse">
        <ImageIcon className="h-4 w-4 shrink-0" />
        <span className="truncate">Đang tải ảnh...</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => window.open(objectUrl, '_blank', 'noopener,noreferrer')}
      aria-label={`Xem ảnh ${fileName}`}
      className="mt-1.5 block overflow-hidden rounded-xl border border-current/15 bg-black/5 transition-opacity hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-primary/40"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={objectUrl}
        alt={fileName}
        className="max-h-60 max-w-full rounded-xl object-contain"
      />
    </button>
  );
}
