'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const DEFAULT_LIMIT_OPTIONS = [10, 20, 50];

export interface NotificationPaginationProps {
  page: number;
  limit: number;
  total: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  limitOptions?: number[];
  className?: string;
}

export function getVisiblePageNumbers(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) {
    pages.push('ellipsis');
  }

  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }

  if (end < totalPages - 1) {
    pages.push('ellipsis');
  }

  pages.push(totalPages);
  return pages;
}

export function NotificationPagination({
  page,
  limit,
  total,
  onPageChange,
  onLimitChange,
  limitOptions = DEFAULT_LIMIT_OPTIONS,
  className,
}: NotificationPaginationProps) {
  if (total <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = (safePage - 1) * limit + 1;
  const endItem = Math.min(total, safePage * limit);
  const visiblePages = getVisiblePageNumbers(safePage, totalPages);

  return (
    <nav
      aria-label="Phân trang thông báo"
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-slate-600">
        <span className="tabular-nums">
          Hiển thị{' '}
          <strong className="font-semibold text-slate-900">
            {startItem}–{endItem}
          </strong>{' '}
          / <strong className="font-semibold text-slate-900">{total}</strong> thông báo
        </span>

        {onLimitChange && (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <span>Mỗi trang:</span>
            <select
              aria-label="Số thông báo mỗi trang"
              value={limit}
              onChange={(event) => onLimitChange(Number(event.target.value))}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 tabular-nums focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              {limitOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, Math.min(page - 1, totalPages)))}
          aria-label="Trang trước"
          className="h-8 rounded-lg px-2.5 text-xs"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span>Trang trước</span>
        </Button>

        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Danh sách số trang thông báo"
        >
          {visiblePages.map((entry, index) =>
            entry === 'ellipsis' ? (
              <span
                key={`ellipsis-${index}`}
                aria-hidden="true"
                className="px-1.5 text-xs text-slate-400 select-none"
              >
                …
              </span>
            ) : (
              <Button
                key={entry}
                type="button"
                variant={entry === safePage ? 'default' : 'outline'}
                size="sm"
                aria-current={entry === safePage ? 'page' : undefined}
                aria-label={`Trang ${entry}`}
                onClick={() => onPageChange(entry)}
                className="h-8 min-w-8 rounded-lg px-2 text-xs tabular-nums"
              >
                {entry}
              </Button>
            ),
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Trang sau"
          className="h-8 rounded-lg px-2.5 text-xs"
        >
          <span>Trang sau</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
