'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { ImmediateAvatarUpload } from '@/components/shared/avatar-upload-field';
import { Button } from '@/components/ui/button';
import { extractErrorMessage, extractInvalidParams } from '@/lib/api/error-handler';
import { profileApi } from '@/lib/api/profile.api';

const BIO_MAX = 2000;
const EXPERIENCE_MAX = 60;

const inputClass = (invalid: boolean) =>
  `w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary ${
    invalid ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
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
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
        {label}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

function PanelShell({
  onSubmit,
  saving,
  avatar,
  children,
}: {
  onSubmit: (event: React.FormEvent) => void;
  saving: boolean;
  avatar: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">Thông tin cơ bản</h2>
        <p className="text-xs text-slate-500">Thay đổi có hiệu lực ngay, không cần chờ duyệt.</p>
      </div>
      {avatar}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {children}
        <div className="flex justify-end">
          <Button type="submit" disabled={saving} className="rounded-xl text-xs font-bold">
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

  const save = async (request: () => Promise<unknown>, onDone?: () => void) => {
    setSaving(true);
    setErrors({});
    try {
      await request();
      toast.success('Đã lưu thông tin cơ bản.');
      onDone?.();
    } catch (err) {
      setErrors(extractInvalidParams(err));
      toast.error(extractErrorMessage(err, 'Không thể lưu thông tin cơ bản.'));
    } finally {
      setSaving(false);
    }
  };

  return { errors, setErrors, saving, save };
}

export function DoctorBasicProfilePanel({
  doctorName,
  avatarUrl,
  bio,
  experienceYears,
  onChanged,
}: {
  doctorName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  experienceYears?: number;
  onChanged?: (patch: { bio?: string; experienceYears?: number; avatarUrl?: string }) => void;
}) {
  const [bioValue, setBioValue] = useState(bio || '');
  const [years, setYears] = useState(String(experienceYears ?? 0));
  const { errors, setErrors, saving, save } = useImmediateSave();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = Number(years);
    if (!years.trim() || !Number.isInteger(parsed) || parsed < 0 || parsed > EXPERIENCE_MAX) {
      setErrors({ experienceYears: `Số năm kinh nghiệm phải là số nguyên từ 0 đến ${EXPERIENCE_MAX}.` });
      return;
    }
    const payload = { bio: bioValue.trim(), experienceYears: parsed };
    void save(
      () => profileApi.updateDoctorBasic(payload),
      () => onChanged?.(payload),
    );
  };

  return (
    <PanelShell
      onSubmit={submit}
      saving={saving}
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
          value={bioValue}
          onChange={(e) => setBioValue(e.target.value)}
          className={inputClass(Boolean(errors.bio))}
        />
      </Field>
      <Field id="basic-experience" label="Số năm kinh nghiệm" error={errors.experienceYears}>
        <input
          id="basic-experience"
          type="number"
          min={0}
          max={EXPERIENCE_MAX}
          value={years}
          onChange={(e) => setYears(e.target.value)}
          className={inputClass(Boolean(errors.experienceYears))}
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
  const { errors, setErrors, saving, save } = useImmediateSave();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const payload = {
      ...(hotlineValue.trim() ? { hotline: hotlineValue.trim() } : {}),
      ...(email.trim() ? { contactEmail: email.trim() } : {}),
    };
    if (Object.keys(payload).length === 0) {
      setErrors({ hotline: 'Vui lòng nhập hotline hoặc email liên hệ.' });
      return;
    }
    void save(
      () => profileApi.updateFacilityBasic(payload),
      () => onChanged?.(payload),
    );
  };

  return (
    <PanelShell
      onSubmit={submit}
      saving={saving}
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
          value={hotlineValue}
          onChange={(e) => setHotline(e.target.value)}
          className={inputClass(Boolean(errors.hotline))}
        />
      </Field>
      <Field id="basic-email" label="Email liên hệ" error={errors.contactEmail}>
        <input
          id="basic-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass(Boolean(errors.contactEmail))}
        />
      </Field>
    </PanelShell>
  );
}
