'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const NOTIFICATION_CATEGORY_OPTIONS = [
  { value: '', label: 'Tất cả loại' },
  { value: 'CONTRACT_', label: 'Hợp đồng' },
  { value: 'ENCOUNTER_', label: 'Ca khám' },
  { value: 'PAYMENT_', label: 'Thanh toán & Đối soát' },
  { value: 'COMPLAINT_', label: 'Khiếu nại' },
  { value: 'SYSTEM', label: 'Hệ thống' },
] as const;

export interface NotificationFilterValues {
  type: string;
  from: string;
  to: string;
}

interface NotificationFiltersBarProps {
  values: NotificationFilterValues;
  onChange: (next: Partial<NotificationFilterValues>) => void;
  onReset: () => void;
  hideCategorySelect?: boolean;
}

export function NotificationFiltersBar({
  values,
  onChange,
  onReset,
  hideCategorySelect = false,
}: NotificationFiltersBarProps) {
  const hasActiveFilter = Boolean(
    (!hideCategorySelect && values.type) || values.from || values.to,
  );

  return (
    <div className="flex flex-wrap items-end gap-2.5 border-b border-slate-100 bg-slate-50/50 px-4 py-3">
      {!hideCategorySelect && (
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          <span>Loại thông báo</span>
          <select
            aria-label="Loại thông báo"
            value={values.type}
            onChange={(e) => onChange({ type: e.target.value })}
            className="h-9 min-w-[170px] rounded-md border border-slate-200 bg-white px-2.5 text-sm font-normal text-slate-900 shadow-xs outline-hidden focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {NOTIFICATION_CATEGORY_OPTIONS.map((option) => (
              <option key={option.value || 'all'} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
        <span>Từ ngày</span>
        <Input
          type="date"
          aria-label="Từ ngày"
          value={values.from}
          max={values.to || undefined}
          onChange={(e) => onChange({ from: e.target.value })}
          className="h-9 w-[155px] bg-white text-sm font-normal tabular-nums"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
        <span>Đến ngày</span>
        <Input
          type="date"
          aria-label="Đến ngày"
          value={values.to}
          min={values.from || undefined}
          onChange={(e) => onChange({ to: e.target.value })}
          className="h-9 w-[155px] bg-white text-sm font-normal tabular-nums"
        />
      </label>
      {hasActiveFilter && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-9 text-xs text-slate-600 hover:text-slate-900"
          onClick={onReset}
        >
          Xóa bộ lọc
        </Button>
      )}
    </div>
  );
}
