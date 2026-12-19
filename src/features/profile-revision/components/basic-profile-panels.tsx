'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { ImmediateAvatarUpload } from '@/components/shared/avatar-upload-field';
import { Button } from '@/components/ui/button';
import { extractErrorMessage, extractInvalidParams } from '@/lib/api/error-handler';
import { profileApi } from '@/lib/api/profile.api';

const BIO_MAX = 2000;
const HOTLINE_CLIENT_REGEX = /^(?:0\d{9}|02\d{9}|1[89]00\d{4,6})$/;
const EMAIL_CLIENT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputClass = (invalid: boolean) =>
  `w-full px-3.5 py-2.5 rounded-md border text-sm text-foreground bg-background focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring ${
    invalid ? 'border-destructive bg-destructive-subtle/30' : 'border-border'
  }`;

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-foreground">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function PanelShell({
  title = 'Thông tin cơ bản',
  onSubmit,
  saving,
  savedAt,
  avatar,
  children,
}: {
  title?: string;
  onSubmit: (event: React.FormEvent) => void;
  saving: boolean;
  savedAt?: string | null;
  avatar: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-background rounded-xl border border-border shadow-xs p-6 space-y-4">
      <div>
        <h2 className="text-base font-bold text-foreground">{title}</h2>
        <p className="text-xs text-muted-foreground">Cập nhật tức thì, không cần chờ duyệt.</p>
      </div>
      {avatar}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {children}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span aria-live="polite" className="text-xs font-medium text-success tabular-nums">
            {savedAt ? `Đã lưu lúc ${savedAt}` : ''}
          </span>
          <Button type="submit" disabled={saving} className="rounded-md text-xs font-bold">
            {saving ? 'Đang lưu...' : 'Lưu thông tin cơ bản'}
          </Button>
        </div>
      </form>
    </section>
  );
}

/** Gom xử lý lưu chung: lỗi theo trường và thông báo kết quả. */
function useImmediateSave() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const save = async (request: () => Promise<unknown>, onDone?: () => void) => {
    setSaving(true);
    setErrors({});
    try {
      await request();
      const now = new Date();
      setSavedAt(
        now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      );
      toast.success('Đã lưu thông tin cơ bản.');
      onDone?.();
    } catch (err) {
      setErrors(extractInvalidParams(err));
      toast.error(extractErrorMessage(err, 'Không thể lưu thông tin cơ bản.'));
    } finally {
      setSaving(false);
    }
  };

  return { errors, setErrors, saving, savedAt, save };
}

export function DoctorBasicProfilePanel({
  doctorName,
  avatarUrl,
  bio,
  onChanged,
}: {
  doctorName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  onChanged?: (patch: { bio?: string; avatarUrl?: string }) => void;
}) {
  const [bioValue, setBioValue] = useState(bio || '');
  const { errors, saving, savedAt, save } = useImmediateSave();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const payload = { bio: bioValue.trim() };
    void save(
      () => profileApi.updateDoctorBasic(payload),
      () => onChanged?.(payload),
    );
  };

  return (
    <PanelShell
      onSubmit={submit}
      saving={saving}
      savedAt={savedAt}
      avatar={
        <ImmediateAvatarUpload
          currentUrl={avatarUrl}
          name={doctorName}
          onUploaded={(url) => onChanged?.({ avatarUrl: url })}
        />
      }
    >
      <Field id="basic-bio" label="Giới thiệu" error={errors.bio}>
        <textarea
          id="basic-bio"
          rows={4}
          maxLength={BIO_MAX}
          aria-invalid={Boolean(errors.bio)}
          aria-describedby={errors.bio ? 'basic-bio-error' : undefined}
          value={bioValue}
          onChange={(e) => setBioValue(e.target.value)}
          className={inputClass(Boolean(errors.bio))}
        />
      </Field>
    </PanelShell>
  );
}

export function FacilityBasicProfilePanel({
  facilityName,
  avatarUrl,
  hotline,
  contactEmail,
  onChanged,
}: {
  facilityName: string;
  avatarUrl?: string | null;
  hotline?: string | null;
  contactEmail?: string | null;
  onChanged?: (patch: { hotline?: string; contactEmail?: string; avatarUrl?: string }) => void;
}) {
  const [hotlineValue, setHotline] = useState(hotline || '');
  const [email, setEmail] = useState(contactEmail || '');
  const { errors, setErrors, saving, savedAt, save } = useImmediateSave();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanHotline = hotlineValue.replace(/[\s.-]+/g, '').trim();
    const cleanEmail = email.trim();
    const nextErrors: Record<string, string> = {};
    if (!cleanHotline && !cleanEmail) {
      setErrors({ hotline: 'Vui lòng nhập hotline hoặc email liên hệ.' });
      return;
    }
    if (cleanHotline && !HOTLINE_CLIENT_REGEX.test(cleanHotline)) {
      nextErrors.hotline =
        'Hotline phải là số di động (10 số), cố định (11 số, đầu 02) hoặc tổng đài 1800/1900.';
    }
    if (cleanEmail && !EMAIL_CLIENT_REGEX.test(cleanEmail)) {
      nextErrors.contactEmail = 'Email liên hệ không đúng định dạng.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    const payload = {
      ...(cleanHotline ? { hotline: hotlineValue.trim() } : {}),
      ...(cleanEmail ? { contactEmail: cleanEmail } : {}),
    };
    void save(
      () => profileApi.updateFacilityBasic(payload),
      () => onChanged?.(payload),
    );
  };

  return (
    <PanelShell
      title="Thông tin liên hệ & nhận diện"
      onSubmit={submit}
      saving={saving}
      savedAt={savedAt}
      avatar={
        <ImmediateAvatarUpload
          currentUrl={avatarUrl}
          name={facilityName}
          onUploaded={(url) => onChanged?.({ avatarUrl: url })}
        />
      }
    >
      <Field id="basic-hotline" label="Hotline" error={errors.hotline}>
        <input
          id="basic-hotline"
          inputMode="tel"
          aria-invalid={Boolean(errors.hotline)}
          aria-describedby={errors.hotline ? 'basic-hotline-error' : undefined}
          value={hotlineValue}
          onChange={(e) => setHotline(e.target.value)}
          className={`${inputClass(Boolean(errors.hotline))} tabular-nums`}
        />
      </Field>
      <Field id="basic-email" label="Email liên hệ" error={errors.contactEmail}>
        <input
          id="basic-email"
          type="email"
          aria-invalid={Boolean(errors.contactEmail)}
          aria-describedby={errors.contactEmail ? 'basic-email-error' : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass(Boolean(errors.contactEmail))}
        />
      </Field>
    </PanelShell>
  );
}
