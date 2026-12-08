'use client';

import {
  AlertTriangle,
  CalendarClock,
  Dumbbell,
  Info,
  Pill,
  Salad,
  Stethoscope,
  User,
  Video,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { ConsultNoteDto } from '@/lib/api/telehealth.api';
import { CONSULT_NOTE_FIELDS, type ConsultNoteField } from './consult-note-fields';

const FIELD_STYLE: Record<
  ConsultNoteField,
  {
    icon: typeof Pill;
    container: string;
    label: string;
    iconBox: string;
    fullWidth?: boolean;
  }
> = {
  conditionSummary: {
    icon: Stethoscope,
    container: 'border-teal-200/80 bg-teal-50/45 sm:col-span-2',
    label: 'text-teal-900',
    iconBox: 'bg-teal-100/80 text-teal-700',
    fullWidth: true,
  },
  medicationAdvice: {
    icon: Pill,
    container: 'border-sky-200/70 bg-sky-50/35',
    label: 'text-sky-900',
    iconBox: 'bg-sky-100/80 text-sky-700',
  },
  dietAdvice: {
    icon: Salad,
    container: 'border-emerald-200/70 bg-emerald-50/35',
    label: 'text-emerald-900',
    iconBox: 'bg-emerald-100/80 text-emerald-700',
  },
  exerciseAdvice: {
    icon: Dumbbell,
    container: 'border-indigo-200/70 bg-indigo-50/35',
    label: 'text-indigo-900',
    iconBox: 'bg-indigo-100/80 text-indigo-700',
  },
  followUpAdvice: {
    icon: CalendarClock,
    container: 'border-amber-200/70 bg-amber-50/35',
    label: 'text-amber-900',
    iconBox: 'bg-amber-100/80 text-amber-700',
  },
  warningSigns: {
    icon: AlertTriangle,
    container: 'border-rose-200 bg-rose-50/80 sm:col-span-2',
    label: 'text-rose-800',
    iconBox: 'bg-rose-100 text-rose-700',
    fullWidth: true,
  },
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
    <article className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs transition-colors hover:border-slate-300/90">
      {showHeader && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/50 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-teal-200/70 bg-teal-50 text-teal-700">
              <User className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{note.patientName}</p>
              <p className="truncate text-xs text-slate-600">
                {note.doctorName ? `BS. ${note.doctorName}` : 'Bác sĩ phụ trách'}
              </p>
            </div>
          </div>
          {visitDate && (
            <Badge
              variant="outline"
              className="gap-1.5 rounded-full border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 tabular-nums"
            >
              <Video className="h-3 w-3" aria-hidden="true" />
              Tư vấn Video ngày {visitDate}
            </Badge>
          )}
        </header>
      )}

      <div className="space-y-3 p-4 sm:p-5">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CONSULT_NOTE_FIELDS.map((field) => {
            const value = note[field.key];
            if (!value || !value.trim()) return null;
            const style = FIELD_STYLE[field.key];
            const Icon = style.icon;
            return (
              <div
                key={field.key}
                className={`rounded-xl border p-3.5 ${style.container}`}
              >
                <dt className={`mb-1.5 flex items-center gap-2 text-xs font-bold ${style.label}`}>
                  <span
                    className={`inline-flex size-6 shrink-0 items-center justify-center rounded-lg ${style.iconBox}`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <span>{field.familyLabel}</span>
                </dt>
                <dd className="whitespace-pre-line text-sm leading-relaxed text-slate-800">
                  {value}
                </dd>
              </div>
            );
          })}
        </dl>

        {note.medicationAdvice && (
          <p className="flex items-start gap-1.5 border-t border-slate-100 pt-2.5 text-[11px] leading-snug text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span>
              Gợi ý thuốc ở trên là lời dặn tư vấn, không thay thế đơn thuốc chính thức. Hỏi dược
              sĩ nếu bạn đang dùng thuốc khác hoặc có tiền sử dị ứng.
            </span>
          </p>
        )}
      </div>
    </article>
  );
}
