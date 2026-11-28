'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { medicalBooksApi } from '@/lib/api/medical-books.api';
import type { PatientGender } from '@/lib/api/patients.api';

interface MissingProfileFieldsProps {
  encounterId: string;
  patientId: string;
  initialGender?: string | null;
  onSaved: (dateOfBirth: string, gender?: PatientGender | null) => void;
}

export function MissingProfileFields({
  encounterId,
  patientId,
  initialGender,
  onSaved,
}: MissingProfileFieldsProps) {
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<PatientGender | ''>(
    initialGender === 'MALE' ||
      initialGender === 'FEMALE' ||
      initialGender === 'OTHER'
      ? initialGender
      : '',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!dob.trim()) {
      setError('Vui lòng nhập ngày sinh.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await medicalBooksApi.updateVisitPatientProfile(encounterId, {
        patientId,
        dateOfBirth: dob,
        ...(gender ? { gender } : {}),
      });
      onSaved(dob, gender || null);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể lưu hồ sơ người bệnh.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3 space-y-3">
      <div className="space-y-0.5">
        <p className="text-xs font-bold text-amber-900">Thiếu ngày sinh</p>
        <p className="text-xs text-amber-800">
          Cần bổ sung ngày sinh người bệnh trước khi kê đơn thuốc. Giới tính không bắt buộc.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
        <div className="space-y-1">
          <Label htmlFor="missing-profile-dob" className="text-xs">
            Ngày sinh bổ sung
          </Label>
          <Input
            id="missing-profile-dob"
            aria-label="Ngày sinh bổ sung"
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            className="bg-white"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="missing-profile-gender" className="text-xs">
            Giới tính (tùy chọn)
          </Label>
          <select
            id="missing-profile-gender"
            aria-label="Giới tính bổ sung"
            value={gender}
            onChange={(e) => setGender(e.target.value as PatientGender | '')}
            className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs"
          >
            <option value="">Chưa chọn</option>
            <option value="MALE">Nam</option>
            <option value="FEMALE">Nữ</option>
            <option value="OTHER">Khác</option>
          </select>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={saving}
          onClick={handleSave}
          className="h-9"
        >
          {saving ? 'Đang lưu...' : 'Lưu hồ sơ'}
        </Button>
      </div>
    </div>
  );
}
