import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export interface ComplaintPageShellProps {
  /** Đường dẫn quay lại danh sách phản ánh. */
  backHref: string;
  backLabel?: string;
  statusLabel?: string;
  code?: string;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}

/**
 * Khung trang chi tiết phản ánh (thay cho popup): nút quay lại, tiêu đề hồ sơ
 * và vùng nội dung rộng để viết giải trình, xem bằng chứng và kết quả xử lý.
 */
export function ComplaintPageShell({
  backHref,
  backLabel = 'Quay lại danh sách phản ánh',
  statusLabel,
  code,
  title,
  subtitle,
  children,
}: ComplaintPageShellProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>

      <header className="rounded-2xl bg-gradient-to-r from-[#09253b] to-[#0037c1] px-5 py-4 text-white shadow-xs sm:px-7 sm:py-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-blue-100">
          {statusLabel ? (
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {statusLabel}
            </span>
          ) : null}
          {code ? (
            <span className="tabular-nums text-[11px] text-blue-200/90">{code}</span>
          ) : null}
        </div>
        <h1 className="mt-1.5 text-lg font-semibold leading-snug text-white sm:text-xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-xs text-blue-100/90 sm:text-sm">{subtitle}</p>
        ) : null}
      </header>

      <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-xs sm:p-7">
        {children}
      </div>
    </div>
  );
}
