'use client';

import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export interface VnDateCalendarPickerProps {
  valueIso: string | null;
  maxIso: string;
  minYear?: number;
  disabled?: boolean;
  ariaLabel?: string;
  onSelectDate: (dmy: string) => void;
}

export function VnDateCalendarPicker({
  valueIso,
  maxIso,
  minYear = 1950,
  disabled = false,
  ariaLabel = 'Chọn ngày trên lịch',
  onSelectDate,
}: VnDateCalendarPickerProps) {
  const [open, setOpen] = useState(false);
  const anchorIso = valueIso && valueIso <= maxIso ? valueIso : maxIso;
  const [anchorYear, anchorMonth] = anchorIso.split('-').map(Number);
  const [viewYear, setViewYear] = useState(anchorYear);
  const [viewMonth, setViewMonth] = useState(anchorMonth); // 1..12

  const maxYear = Number(maxIso.slice(0, 4));
  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = maxYear; y >= minYear; y -= 1) {
      list.push(y);
    }
    return list;
  }, [maxYear, minYear]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      const targetIso = valueIso && valueIso <= maxIso ? valueIso : maxIso;
      const [y, m] = targetIso.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m);
    }
    setOpen(nextOpen);
  };

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      if (viewYear > minYear) {
        setViewYear((y) => y - 1);
        setViewMonth(12);
      }
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      if (viewYear < maxYear) {
        setViewYear((y) => y + 1);
        setViewMonth(1);
      }
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
  const firstDayJs = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const leadingEmpty = (firstDayJs + 6) % 7; // Monday-first offset

  const cells: Array<number | null> = [
    ...Array.from({ length: leadingEmpty }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <CalendarIcon className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 rounded-2xl border-slate-200 p-3 shadow-lg">
        <div className="mb-2.5 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Tháng trước"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-1">
            <select
              aria-label="Chọn tháng"
              value={viewMonth}
              onChange={(e) => setViewMonth(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs font-semibold text-slate-800"
            >
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                <option key={m} value={m}>
                  Tháng {m}
                </option>
              ))}
            </select>
            <select
              aria-label="Chọn năm"
              value={viewYear}
              onChange={(e) => setViewYear(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs font-semibold text-slate-800 tabular-nums"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Tháng sau"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400">
          {WEEKDAY_LABELS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
          {cells.map((day, idx) => {
            if (day === null) {
              return <div key={`empty-${idx}`} />;
            }
            const mm = String(viewMonth).padStart(2, '0');
            const dd = String(day).padStart(2, '0');
            const iso = `${viewYear}-${mm}-${dd}`;
            const isFuture = iso > maxIso;
            const isSelected = valueIso === iso;
            return (
              <button
                key={iso}
                type="button"
                disabled={isFuture}
                onClick={() => {
                  onSelectDate(`${dd}/${mm}/${viewYear}`);
                  setOpen(false);
                }}
                className={`h-8 w-full rounded-lg text-xs font-medium tabular-nums transition-colors ${
                  isSelected
                    ? 'bg-primary font-bold text-white'
                    : isFuture
                      ? 'cursor-not-allowed text-slate-300'
                      : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
