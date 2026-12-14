import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

type PageToken = number | 'ellipsis-left' | 'ellipsis-right';

function buildCompactPages(currentPage: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const clamped = Math.min(Math.max(1, currentPage), totalPages);
  const tokens: PageToken[] = [1];

  const leftEdge = Math.max(2, clamped - 1);
  const rightEdge = Math.min(totalPages - 1, clamped + 1);

  if (clamped <= 3) {
    for (let p = 2; p <= 4; p++) tokens.push(p);
    tokens.push('ellipsis-right');
  } else if (clamped >= totalPages - 2) {
    tokens.push('ellipsis-left');
    for (let p = totalPages - 3; p <= totalPages - 1; p++) tokens.push(p);
  } else {
    if (leftEdge > 2) tokens.push('ellipsis-left');
    for (let p = leftEdge; p <= rightEdge; p++) tokens.push(p);
    if (rightEdge < totalPages - 1) tokens.push('ellipsis-right');
  }

  tokens.push(totalPages);
  return tokens;
}

export function Pagination({ currentPage, totalPages, onPageChange }: PaginationProps) {
  if (totalPages <= 0) return null;

  if (totalPages === 1) {
    return (
      <nav role="navigation" aria-label="Phân trang" className="flex items-center justify-center">
        <button
          type="button"
          aria-current="page"
          aria-label="Chuyển đến trang 1"
          disabled
          className="flex h-9 min-w-[36px] items-center justify-center rounded-xl bg-primary px-3 text-xs font-bold text-white opacity-50 cursor-not-allowed"
        >
          1
        </button>
      </nav>
    );
  }

  const tokens = buildCompactPages(currentPage, totalPages);
  const showJumpButtons = totalPages > 7;

  const navBtnClass = (disabled: boolean) =>
    cn(
      'inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:h-9 sm:min-w-[36px] items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition-colors',
      'focus:outline-none focus:ring-2 focus:ring-primary/25',
      disabled
        ? 'border-border bg-surface-subtle text-muted-foreground cursor-not-allowed opacity-60'
        : 'border-border bg-white text-foreground-secondary hover:border-primary/40 hover:bg-primary/5 hover:text-primary cursor-pointer',
    );

  return (
    <nav
      role="navigation"
      aria-label="Phân trang"
      className="flex flex-wrap items-center justify-center gap-1.5"
    >
      {showJumpButtons && (
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          aria-label="Chuyển đến trang đầu"
          title="Trang đầu"
          className={navBtnClass(currentPage === 1)}
        >
          <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}

      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        aria-label="Chuyển đến trang trước"
        className={navBtnClass(currentPage === 1)}
      >
        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Trước
      </button>

      <div className="flex items-center gap-1" role="group" aria-label="Danh sách số trang">
        {tokens.map((token) => {
          if (token === 'ellipsis-left' || token === 'ellipsis-right') {
            return (
              <span
                key={token}
                aria-hidden="true"
                className="flex min-h-[44px] sm:min-h-0 sm:h-9 w-7 items-center justify-center text-xs font-semibold text-muted-foreground select-none"
              >
                ...
              </span>
            );
          }

          const isCurrent = token === currentPage;
          return (
            <button
              key={token}
              type="button"
              onClick={() => onPageChange(token)}
              aria-current={isCurrent ? 'page' : undefined}
              aria-label={`Chuyển đến trang ${token}`}
              className={cn(
                'flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:h-9 sm:min-w-[36px] items-center justify-center rounded-xl px-2.5 text-xs font-semibold tabular-nums transition-colors',
                'focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer',
                isCurrent
                  ? 'bg-primary text-white font-bold shadow-2xs'
                  : 'border border-border bg-white text-foreground-secondary hover:border-primary/40 hover:bg-primary/5 hover:text-primary',
              )}
            >
              {token}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        aria-label="Chuyển đến trang sau"
        className={navBtnClass(currentPage === totalPages)}
      >
        Sau
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {showJumpButtons && (
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages}
          aria-label="Chuyển đến trang cuối"
          title="Trang cuối"
          className={navBtnClass(currentPage === totalPages)}
        >
          <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </nav>
  );
}
