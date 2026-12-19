'use client';

import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/features/auth/context/auth-context';
import { extractInvalidParams, extractErrorMessage } from '@/lib/api/error-handler';
import { profileApi } from '@/lib/api/profile.api';

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Cùng quy tắc với backend: JPEG/PNG/WebP, tối đa 5 MB. */
export function validateAvatarFile(file: File): string | null {
  if (!AVATAR_MIME_TYPES.includes(file.type)) {
    return 'Ảnh đại diện chỉ chấp nhận định dạng JPG, PNG hoặc WebP.';
  }
  if (file.size === 0) return 'Tệp ảnh đang trống, vui lòng chọn ảnh khác.';
  if (file.size > AVATAR_MAX_BYTES) return 'Ảnh đại diện không được vượt quá 5 MB.';
  return null;
}

export interface AvatarUploadFieldProps {
  id?: string;
  label?: string;
  currentUrl?: string | null;
  /** Tên hiển thị để tạo chữ cái thay ảnh. */
  name?: string;
  file: File | null;
  onSelect: (file: File | null) => void;
  error?: string;
  required?: boolean;
  disabled?: boolean;
}

/** Ô chọn ảnh đại diện có xem trước; việc gửi ảnh do form cha quyết định. */
export function AvatarUploadField({
  id = 'avatar-input',
  label = 'Ảnh đại diện',
  currentUrl,
  name,
  file,
  onSelect,
  error,
  required,
  disabled,
}: AvatarUploadFieldProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== 'function') {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL?.(url);
  }, [file]);

  const src = preview || currentUrl || null;
  const message = localError || error;
  const initials = (name || '').trim().split(/\s+/).slice(-2).map((p) => p[0]).join('').toUpperCase() || 'FD';

  return (
    <div className="flex items-start gap-4">
      <Avatar className="size-20 border border-slate-200">
        {src && <AvatarImage src={src} alt="Xem trước ảnh đại diện" className="object-cover" />}
        <AvatarFallback className="text-lg font-semibold">{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 space-y-1.5">
        <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        <input
          id={id}
          type="file"
          accept={AVATAR_MIME_TYPES.join(',')}
          disabled={disabled}
          aria-invalid={Boolean(message)}
          aria-describedby={message ? `${id}-error` : undefined}
          onChange={(event) => {
            const selected = event.target.files?.[0] ?? null;
            event.target.value = '';
            if (!selected) return;
            const invalid = validateAvatarFile(selected);
            setLocalError(invalid);
            onSelect(invalid ? null : selected);
          }}
          className="sr-only"
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <label
            htmlFor={id}
            aria-disabled={disabled ? 'true' : undefined}
            className={`inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-primary shadow-2xs transition-colors ${
              disabled
                ? 'cursor-not-allowed opacity-60'
                : 'cursor-pointer hover:border-primary/40 hover:bg-slate-50'
            }`}
          >
            Chọn ảnh
          </label>
          <span className="truncate text-xs text-slate-600">
            {file ? `Đã chọn: ${file.name}` : 'Chưa chọn tệp'}
          </span>
        </div>
        <p className="text-[11px] text-slate-500">
          JPG, PNG hoặc WebP, tối đa 5 MB.
        </p>
        {message && (
          <p id={`${id}-error`} role="alert" className="text-xs font-medium text-rose-600">
            {message}
          </p>
        )}
      </div>
    </div>
  );
}

/** Đổi ảnh có hiệu lực ngay (hồ sơ đã hoạt động): tải lên và cập nhật phiên. */
export function ImmediateAvatarUpload({
  currentUrl,
  name,
  onUploaded,
}: {
  currentUrl?: string | null;
  name?: string;
  onUploaded?: (avatarUrl: string) => void;
}) {
  const { updateAvatar } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);

  const upload = async (selected: File | null) => {
    setFile(selected);
    setError(undefined);
    if (!selected) return;
    setUploading(true);
    try {
      const result = await profileApi.uploadAvatar(selected);
      setUrl(result.avatarUrl);
      updateAvatar?.(result.avatarThumbUrl || result.avatarUrl);
      onUploaded?.(result.avatarUrl);
      toast.success('Đã cập nhật ảnh đại diện.');
    } catch (err) {
      const message =
        extractInvalidParams(err).avatar ||
        extractErrorMessage(err, 'Không thể tải ảnh đại diện lên.');
      setError(message);
      toast.error(message);
    } finally {
      setFile(null);
      setUploading(false);
    }
  };

  return (
    <AvatarUploadField
      id="avatar-immediate-input"
      label={uploading ? 'Đang tải ảnh lên...' : 'Ảnh đại diện'}
      currentUrl={url || currentUrl}
      name={name}
      file={file}
      onSelect={upload}
      error={error}
      disabled={uploading}
    />
  );
}
