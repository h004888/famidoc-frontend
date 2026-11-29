'use client';

import { Button } from '@/components/ui/button';
import type { VisitStep } from '../lib/visit-flow';

const STEPS: Array<{ key: VisitStep; label: string }> = [
  { key: 'start', label: 'Bắt đầu buổi' },
  { key: 'exam', label: 'Khám từng thành viên' },
  { key: 'prescription', label: 'Kê đơn' },
  { key: 'finalize', label: 'Chốt hồ sơ' },
  { key: 'complete', label: 'Hoàn tất ca' },
];

export function VisitStepper({
  current,
  onContinue,
}: {
  current: VisitStep;
  onContinue?: () => void;
}) {
  const currentIdx = STEPS.findIndex((s) => s.key === current);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <ol className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
        {STEPS.map((step, idx) => {
          const isDone = idx < currentIdx;
          const isCurrent = idx === currentIdx;
          return (
            <li
              key={step.key}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex items-center gap-1.5"
            >
              <span
                className={
                  isDone
                    ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white'
                    : isCurrent
                      ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white'
                      : 'inline-flex h-5 w-5 items-center justify-center rounded-full border border-slate-300 bg-slate-50 text-[11px] font-semibold text-slate-500'
                }
              >
                {isDone ? '✓' : idx + 1}
              </span>
              <span
                className={
                  isCurrent
                    ? 'font-bold text-teal-900'
                    : isDone
                      ? 'font-medium text-emerald-800'
                      : 'text-slate-500'
                }
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
      {onContinue && (
        <Button type="button" size="sm" onClick={onContinue}>
          Tiếp tục
        </Button>
      )}
    </div>
  );
}
