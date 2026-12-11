'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BookVisit } from '@/lib/api/medical-books.api';
import { prescriptionErrorMessage } from '@/lib/api/prescriptions.api';

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

export const confirmationFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export const visitTypes: Record<string, string> = {
  HOME_VISIT: 'Tại nhà',
  TELEHEALTH: 'Từ xa',
  FACILITY_VISIT: 'Tại cơ sở y tế',
};

export const relations: Record<string, string> = {
  SELF: 'Đại diện',
  SPOUSE: 'Vợ / chồng',
  CHILD: 'Con',
  PARENT: 'Cha / mẹ',
  RELATIVE: 'Người thân',
  OTHER: 'Thành viên',
};

export const progressionConfig: Record<
  string,
  { label: string; className: string }
> = {
  IMPROVED: {
    label: 'Cải thiện',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  STABLE: {
    label: 'Ổn định',
    className: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  WORSENED: {
    label: 'Nặng hơn',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
};

export const homeMedSources: Record<string, string> = {
  FAMIDOC_PRESCRIPTION: 'Đơn Famidoc',
  OTHER_FACILITY: 'Cơ sở khác',
  SELF_PURCHASED: 'Tự mua',
  SUPPLEMENT: 'Thực phẩm bổ sung',
};

export const homeMedAssessments: Record<
  string,
  { label: string; className: string }
> = {
  CONTINUE: {
    label: 'Tiếp tục',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  ADJUST: {
    label: 'Điều chỉnh',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  STOP: {
    label: 'Ngưng',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  CHECK: {
    label: 'Kiểm tra',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
  },
};

export const paper =
  'min-w-0 rounded-2xl border border-slate-200/80 bg-white shadow-xs';

export const choice =
  'w-full rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:bg-slate-50 aria-pressed:border-blue-200 aria-pressed:bg-blue-50/70 aria-pressed:text-primary disabled:opacity-60';

export function dateLabel(date: string | null) {
  if (!date) return 'Chưa cập nhật';
  const value = new Date(date);
  return Number.isNaN(value.getTime())
    ? 'Chưa có ngày'
    : dateFormat.format(value);
}

export function visitLabel(
  visit: Pick<BookVisit, 'scheduledDate' | 'scheduledTime'>,
) {
  const time = /(?:^|T)(\d{2}:\d{2})/.exec(visit.scheduledTime)?.[1];
  return [dateLabel(visit.scheduledDate), time].filter(Boolean).join(' · ');
}

export function useBookQuery<T>(
  request: ((signal: AbortSignal) => Promise<T>) | null,
) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{
    request: typeof request;
    attempt: number;
    data?: T;
    error?: string;
  }>();

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    request(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ request, attempt, data });
      },
      (error) => {
        if (!controller.signal.aborted) {
          setResult({
            request,
            attempt,
            error: prescriptionErrorMessage(
              error,
              'Không tải được dữ liệu. Vui lòng thử lại.',
            ),
          });
        }
      },
    );
    return () => controller.abort();
  }, [request, attempt]);

  const reload = () => retry((value) => value + 1);
  const isSameRequest = result?.request === request;
  const isCurrentAttempt = isSameRequest && result?.attempt === attempt;
  return {
    data: isSameRequest ? result?.data : undefined,
    error: isCurrentAttempt ? result?.error : undefined,
    reload,
  };
}

export function QueryStatus({
  error,
  retry,
  label,
}: {
  error?: string;
  retry: () => void;
  label: string;
}) {
  return error ? (
    <div className="space-y-3 text-sm">
      <p role="alert" className="text-red-800">
        {error}
      </p>
      <Button type="button" size="sm" variant="outline" onClick={retry}>
        Tải lại
      </Button>
    </div>
  ) : (
    <p role="status" className="text-sm text-slate-600">
      {label}
    </p>
  );
}

export function Pager({
  page,
  next,
  disabled,
  change,
  label,
}: {
  page: number;
  next?: boolean;
  disabled: boolean;
  change: (page: number) => void;
  label: string;
}) {
  if (page === 1 && !next) return null;
  return (
    <nav
      aria-label={label}
      className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3"
    >
      <Button
        type="button"
        size="icon"
        variant="outline"
        aria-label="Trang trước"
        disabled={disabled || page === 1}
        onClick={() => change(page - 1)}
      >
        <ChevronLeft size={16} />
      </Button>
      <span className="text-xs tabular-nums text-slate-600">Trang {page}</span>
      <Button
        type="button"
        size="icon"
        variant="outline"
        aria-label="Trang sau"
        disabled={disabled || !next}
        onClick={() => change(page + 1)}
      >
        <ChevronRight size={16} />
      </Button>
    </nav>
  );
}
