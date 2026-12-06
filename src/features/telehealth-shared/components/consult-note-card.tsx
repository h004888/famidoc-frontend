'use client';

import {
  AlertTriangle,
  CalendarClock,
  Dumbbell,
  Pill,
  Salad,
  Stethoscope,
} from 'lucide-react';
import type { ConsultNoteDto } from '@/lib/api/telehealth.api';
import { CONSULT_NOTE_FIELDS, type ConsultNoteField } from './consult-note-fields';

const FIELD_ICON: Record<ConsultNoteField, typeof Pill> = {
  conditionSummary: Stethoscope,
  medicationAdvice: Pill,
  dietAdvice: Salad,
  exerciseAdvice: Dumbbell,
  warningSigns: AlertTriangle,
  followUpAdvice: CalendarClock,
};

function formatVnDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
}

export interface ConsultNoteCardProps {
  note: ConsultNoteDto;
  showHeader?: boolean;
}

/** Thẻ "Lời dặn của bác sĩ" — gia đình xem sau buổi Tư vấn Video. */
export function ConsultNoteCard({ note, showHeader = true }: ConsultNoteCardProps) {
  const visitDate = formatVnDate(note.encounterDate);

  return (
    <article className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      {showHeader && (
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
          <div>
            <p className="text-sm font-bold text-slate-900">{note.patientName}</p>
            <p className="text-xs text-slate-500">
              {note.doctorName ? `BS. ${note.doctorName}` : 'Bác sĩ phụ trách'}
              {visitDate ? ` · Tư vấn Video ngày ${visitDate}` : ''}
            </p>
          </div>
        </header>
      )}

      <dl className="space-y-3">
        {CONSULT_NOTE_FIELDS.map((field) => {
          const value = note[field.key];
          if (!value || !value.trim()) return null;
          const Icon = FIELD_ICON[field.key];
          const isWarning = field.key === 'warningSigns';
          return (
            <div
              key={field.key}
              className={
                isWarning
                  ? 'rounded-xl border border-rose-200 bg-rose-50 p-3'
                  : 'rounded-xl bg-slate-50 p-3'
              }
            >
              <dt
                className={`mb-1 flex items-center gap-1.5 text-xs font-semibold ${
                  isWarning ? 'text-rose-700' : 'text-slate-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {field.familyLabel}
              </dt>
              <dd className="whitespace-pre-line text-sm leading-relaxed text-slate-800">{value}</dd>
            </div>
          );
        })}
      </dl>

      {note.medicationAdvice && (
        <p className="text-[11px] leading-snug text-slate-500">
          Gợi ý thuốc ở trên là lời dặn tư vấn, không thay thế đơn thuốc chính thức. Hỏi dược sĩ
          nếu bạn đang dùng thuốc khác hoặc có tiền sử dị ứng.
        </p>
      )}
    </article>
  );
}
