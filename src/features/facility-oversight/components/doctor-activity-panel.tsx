'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { useAdminQuery } from '@/hooks/use-admin-query';
import { facilityOversightApi } from '@/lib/api/facility-oversight.api';
import {
  encounterStatusClass,
  encounterStatusLabel,
  encounterTypeLabel,
  formatDate,
  recordStateMeta,
} from '../oversight-labels';

const RANGES = [
  { id: '30', label: '30 ngày qua', days: 30 },
  { id: '90', label: '90 ngày qua', days: 90 },
  { id: 'all', label: 'Toàn bộ', days: null },
] as const;
type RangeId = (typeof RANGES)[number]['id'];

/** Ngày (giờ Việt Nam) cách hôm nay `days` ngày, dạng YYYY-MM-DD. */
function vnDateDaysAgo(days: number) {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  now.setUTCDate(now.getUTCDate() - days);
  return now.toISOString().slice(0, 10);
}

function Stat({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'warn' | 'bad';
}) {
  const toneClass =
    tone === 'bad' ? 'text-rose-700' : tone === 'warn' ? 'text-amber-700' : 'text-slate-900';
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`mt-1 text-xl font-bold tabular-nums ${toneClass}`}>{value}</dd>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

export function DoctorActivityPanel({ doctorId }: { doctorId: string }) {
  const [range, setRange] = useState<RangeId>('90');
  const days = RANGES.find((r) => r.id === range)?.days ?? null;
  const { data, error, loading } = useAdminQuery(
    useCallback(
      () => facilityOversightApi.doctorActivity(doctorId, days ? { from: vnDateDaysAgo(days) } : {}),
      [doctorId, days],
    ),
  );
  const s = data?.summary;
  const historyHref = `/facility/encounters?doctorId=${encodeURIComponent(doctorId)}`;

  return (
    <section
      aria-labelledby="doctor-activity-title"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <h3 id="doctor-activity-title" className="text-sm font-semibold uppercase tracking-wider text-slate-700">
          Hoạt động khám
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Khoảng thời gian" className="flex rounded-xl bg-slate-100 p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={range === r.id}
                onClick={() => setRange(r.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  range === r.id ? 'bg-white text-primary shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Link href={historyHref} className="text-xs font-semibold text-primary hover:underline">
            Xem toàn bộ lịch sử →
          </Link>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      ) : loading || !s ? (
        <p role="status" className="text-sm text-slate-500">
          Đang tải hoạt động khám…
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat
              label="Ca đã hoàn tất"
              value={s.completed}
              hint={`${s.completedHomeVisit} tại nhà · ${s.completedTelehealth} video`}
            />
            <Stat
              label="Hồ sơ đúng hạn"
              value={s.onTimeRecordRate === null ? '—' : `${Math.round(s.onTimeRecordRate * 100)}%`}
              hint={`${s.lateRecords} nộp trễ · ${s.overdueRecords} đang quá hạn`}
              tone={s.overdueRecords > 0 ? 'bad' : s.lateRecords > 0 ? 'warn' : 'default'}
            />
            <Stat
              label="Đánh giá trung bình"
              value={s.ratingAverage === null ? '—' : `${s.ratingAverage.toFixed(1)} ★`}
              hint={`${s.ratingCount} lượt đánh giá`}
              tone={s.ratingAverage !== null && s.ratingAverage < 3.5 ? 'warn' : 'default'}
            />
            <Stat
              label="Khiếu nại"
              value={s.complaintsTotal}
              hint={`${s.complaintsOpen} đang mở`}
              tone={s.complaintsOpen > 0 ? 'bad' : 'default'}
            />
            <Stat label="Đơn thuốc đã kê" value={s.prescriptions} />
            <Stat label="Sắp tới / đang diễn ra" value={s.upcoming} />
            <Stat label="Đã hủy" value={s.cancelled} />
            <Stat label="Vắng mặt" value={s.noShow} tone={s.noShow > 0 ? 'warn' : 'default'} />
          </dl>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ca gần nhất</h4>
            {data.recent.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
                Chưa có ca khám trong khoảng thời gian này.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {data.recent.map((item) => {
                  const record = item.recordState ? recordStateMeta[item.recordState] : null;
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/facility/encounters/${encodeURIComponent(item.id)}?doctorId=${encodeURIComponent(doctorId)}`}
                        className="flex flex-col gap-1.5 p-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold tabular-nums text-slate-900">
                            {formatDate(item.scheduledDate)} · {item.scheduledTime} ·{' '}
                            {encounterTypeLabel[item.encounterType]}
                          </span>
                          <span className="block truncate text-xs text-slate-500">
                            {item.familyRepresentative}
                            {item.patients.length > 0 && ` · ${item.patients.map((p) => p.fullName).join(', ')}`}
                          </span>
                        </span>
                        <span className="flex flex-wrap gap-1">
                          <Badge variant="outline" className={encounterStatusClass[item.encounterStatus]}>
                            {encounterStatusLabel[item.encounterStatus]}
                          </Badge>
                          {record && (
                            <Badge variant="outline" className={record.className}>
                              {record.label}
                            </Badge>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
