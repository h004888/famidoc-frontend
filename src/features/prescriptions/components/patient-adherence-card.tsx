'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  medicalBooksApi,
  type PatientAdherenceStatus,
} from '@/lib/api/medical-books.api';
import { prescriptionErrorMessage } from '@/lib/api/prescriptions.api';

const dateTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const ADHERENCE_OPTIONS: Array<{
  value: PatientAdherenceStatus;
  label: string;
  description: string;
  badgeClass: string;
}> = [
  {
    value: 'FULL',
    label: 'Tuân thủ đầy đủ',
    description: 'Uống thuốc đúng liều, đúng giờ và làm theo lời dặn bác sĩ.',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  {
    value: 'PARTIAL',
    label: 'Tuân thủ một phần',
    description: 'Đôi lúc quên liều hoặc chưa thực hiện đủ một số hướng dẫn.',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  {
    value: 'NOT_FOLLOWED',
    label: 'Chưa thực hiện',
    description: 'Chưa dùng thuốc hoặc chưa thực hiện được theo chỉ định.',
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-800',
  },
  {
    value: 'SIDE_EFFECTS',
    label: 'Có tác dụng phụ / Bất thường',
    description: 'Gặp phản ứng khó chịu hoặc triệu chứng bất thường khi dùng thuốc.',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
  },
];

function formatDateTime(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : dateTimeFormat.format(d);
}

export function PatientAdherenceCard({
  encounterId,
  patientId,
  initialStatus,
  initialNote,
  initialUpdatedAt,
  onSaved,
}: {
  encounterId: string;
  patientId: string;
  initialStatus?: PatientAdherenceStatus | null;
  initialNote?: string | null;
  initialUpdatedAt?: string | null;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState<PatientAdherenceStatus>(
    initialStatus ?? 'FULL',
  );
  const [note, setNote] = useState(initialNote ?? '');
  const [savedStatus, setSavedStatus] = useState<PatientAdherenceStatus | null>(
    initialStatus ?? null,
  );
  const [savedUpdatedAt, setSavedUpdatedAt] = useState<string | null>(
    initialUpdatedAt ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setStatus(initialStatus ?? 'FULL');
    setNote(initialNote ?? '');
    setSavedStatus(initialStatus ?? null);
    setSavedUpdatedAt(initialUpdatedAt ?? null);
  }, [encounterId, patientId, initialStatus, initialNote, initialUpdatedAt]);

  const savedMeta = savedStatus
    ? ADHERENCE_OPTIONS.find((opt) => opt.value === savedStatus)
    : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      const updated = await medicalBooksApi.updatePatientAdherence(
        encounterId,
        patientId,
        {
          patientAdherenceStatus: status,
          ...(note.trim() ? { patientAdherenceNote: note.trim() } : {}),
        },
      );
      setSavedStatus(updated.patientAdherenceStatus);
      setSavedUpdatedAt(updated.patientAdherenceUpdatedAt);
      setFeedback('Đã lưu xác nhận tuân thủ để bác sĩ theo dõi ở lần tái khám.');
      onSaved();
    } catch (failure) {
      setError(
        prescriptionErrorMessage(
          failure,
          'Chưa lưu được xác nhận tuân thủ. Vui lòng thử lại.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Xác nhận tuân thủ đơn thuốc và lời dặn bác sĩ"
      className="min-w-0 space-y-3.5 rounded-2xl border border-teal-200/90 bg-teal-50/40 p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-200/70 pb-3">
        <div className="min-w-0 space-y-0.5">
          <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ClipboardCheck
              size={16}
              className="shrink-0 text-teal-700"
              aria-hidden="true"
            />
            Xác nhận tuân thủ đơn thuốc &amp; lời dặn bác sĩ
          </h4>
          <p className="text-xs text-slate-600">
            Phản hồi của gia đình sẽ hiển thị trực tiếp cho bác sĩ ở lần tái khám kế tiếp.
          </p>
        </div>
        {savedMeta && (
          <div className="flex flex-col items-end gap-0.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${savedMeta.badgeClass}`}
            >
              <CheckCircle2 size={13} aria-hidden="true" />
              {savedMeta.label}
            </span>
            {savedUpdatedAt && (
              <span className="text-[11px] text-slate-500 tabular-nums">
                Cập nhật {formatDateTime(savedUpdatedAt)}
              </span>
            )}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <fieldset disabled={submitting} className="space-y-3.5">
          <div
            role="radiogroup"
            aria-label="Mức độ tuân thủ điều trị"
            className="grid gap-2 sm:grid-cols-2"
          >
            {ADHERENCE_OPTIONS.map((option) => {
              const checked = status === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                    checked
                      ? 'border-teal-500 bg-white shadow-2xs ring-1 ring-teal-500/20'
                      : 'border-slate-200/80 bg-white/80 hover:border-teal-300'
                  }`}
                >
                  <input
                    type="radio"
                    name={`adherence-${encounterId}-${patientId}`}
                    value={option.value}
                    checked={checked}
                    onChange={() => setStatus(option.value)}
                    className="mt-0.5 accent-teal-700"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-600">
                      {option.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`adherence-note-${encounterId}-${patientId}`}>
              Ghi chú thêm cho bác sĩ (không bắt buộc)
            </Label>
            <Textarea
              id={`adherence-note-${encounterId}-${patientId}`}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
              placeholder="VD: Uống thuốc đúng giờ, giảm ho rõ nhưng hơi chóng mặt buổi sáng..."
              className="bg-white"
            />
          </div>
        </fieldset>

        {feedback && (
          <p role="status" className="text-xs font-medium text-emerald-800">
            {feedback}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs text-red-700">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            disabled={submitting}
            className="bg-teal-700 text-xs font-semibold hover:bg-teal-800"
          >
            {submitting ? 'Đang lưu…' : 'Lưu xác nhận tuân thủ'}
          </Button>
        </div>
      </form>
    </section>
  );
}
