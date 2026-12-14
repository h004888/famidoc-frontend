'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  reviewsApi,
  type PaginationMeta,
  type PublicDoctorReviewDto,
  type PublicDoctorReviewsSummaryDto,
} from '@/lib/api';

export interface DoctorReviewsSectionProps {
  doctorId: string;
  initialSummary?: PublicDoctorReviewsSummaryDto | null;
  ratingAvg?: number | null;
  totalReviews?: number | null;
  title?: string;
  subtitle?: string;
  emptyMessage?: string;
  autoFetch?: boolean;
  pageSize?: number;
  className?: string;
  /** Chỉ hiện điểm trung bình và tổng số đánh giá (mặc định khi không bật `detailed`). */
  summaryOnly?: boolean;
  /** Admin / CSYT: gọi endpoint có phân quyền và hiện họ tên đầy đủ của gia đình. */
  detailed?: boolean;
}

const STAR_FILTERS: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: 'Tất cả' },
  { value: 5, label: '5 sao' },
  { value: 4, label: '4 sao' },
  { value: 3, label: '3 sao' },
  { value: 2, label: '2 sao' },
  { value: 1, label: '1 sao' },
];

function formatReviewDate(value?: string | Date | null): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getInitials(name?: string | null): string {
  if (!name) return 'GD';
  const cleaned = name.replace(/\./g, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function StarRow({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const clamped = Math.max(0, Math.min(5, Math.round(rating)));
  const iconClass = size === 'md' ? 'text-[18px]' : 'text-[15px]';

  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${clamped} trên 5 sao`}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= clamped;
        return (
          <span
            key={star}
            className={`material-symbols-outlined ${iconClass} leading-none ${
              filled ? 'text-amber-400' : 'text-slate-200'
            }`}
            style={filled ? { fontVariationSettings: "'FILL' 1" } : undefined}
          >
            star
          </span>
        );
      })}
    </span>
  );
}

export function DoctorReviewsSection({
  doctorId,
  initialSummary,
  ratingAvg,
  totalReviews,
  title = 'Đánh Giá Đã Xác Thực',
  subtitle = 'Phản hồi ẩn danh từ các hộ gia đình đã hoàn thành ca khám cùng bác sĩ.',
  emptyMessage = 'Bác sĩ chưa có đánh giá nào.',
  autoFetch = false,
  pageSize = 5,
  className = '',
  summaryOnly = false,
  detailed = false,
}: DoctorReviewsSectionProps) {
  const initialItems = initialSummary?.items ?? [];
  const resolvedTotal =
    typeof initialSummary?.totalReviews === 'number'
      ? initialSummary.totalReviews
      : typeof totalReviews === 'number'
        ? totalReviews
        : initialItems.length;
  const resolvedAvg =
    typeof initialSummary?.ratingAvg === 'number'
      ? initialSummary.ratingAvg
      : typeof ratingAvg === 'number'
        ? ratingAvg
        : null;

  const [items, setItems] = useState<PublicDoctorReviewDto[]>(initialItems);
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [page, setPage] = useState<number>(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(() => {
    if (resolvedTotal <= 0) return null;
    const totalPages = Math.ceil(resolvedTotal / pageSize) || 1;
    return {
      page: 1,
      pageSize,
      totalRecords: resolvedTotal,
      totalPages,
      hasNextPage: totalPages > 1,
      hasPreviousPage: false,
    };
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const fetchReviews = useCallback(
    async (targetPage: number, ratingFilter: number | null) => {
      if (!doctorId || !detailed) {
        return;
      }

      setIsLoading(true);
      try {
        const query = {
          page: targetPage,
          limit: pageSize,
          ...(ratingFilter ? { rating: ratingFilter } : {}),
        };
        const page = await reviewsApi.listDoctorReviewsDetail(doctorId, query);
        const res: {
          items: PublicDoctorReviewDto[];
          pagination: PaginationMeta;
        } = {
          items: page.items.map((item) => ({
            id: item.id,
            patientDisplayName: item.familyRepresentativeName,
            ratingStars: item.ratingStars,
            comment: item.comment,
            packageName: item.packageName,
            district: item.contractNumber ? `HĐ ${item.contractNumber}` : null,
            createdAt: item.createdAt,
          })),
          pagination: {
            page: page.meta.page,
            pageSize: page.meta.limit,
            totalRecords: page.meta.total,
            totalPages: page.meta.totalPages,
            hasNextPage: page.meta.page < page.meta.totalPages,
            hasPreviousPage: page.meta.page > 1,
          },
        };
        setItems(res.items ?? []);
        if (res.pagination) {
          setPagination(res.pagination);
        } else {
          const count = res.items?.length ?? 0;
          setPagination({
            page: targetPage,
            pageSize,
            totalRecords: count,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: targetPage > 1,
          });
        }
      } catch {
        // Gracefully handle doctors who are not yet ACTIVE on the public endpoint
        if (ratingFilter !== null || targetPage > 1 || autoFetch) {
          setItems([]);
          setPagination(null);
        }
      } finally {
        setIsLoading(false);
      }
    },
    [autoFetch, detailed, doctorId, pageSize]
  );

  useEffect(() => {
    if (summaryOnly || !detailed) return;
    const shouldFetchOnMount =
      autoFetch || (initialItems.length === 0 && resolvedTotal > 0);
    if (!shouldFetchOnMount) return;
    void fetchReviews(1, null);
  }, [autoFetch, detailed, fetchReviews, initialItems.length, resolvedTotal, summaryOnly]);

  const handleSelectRating = (rating: number | null) => {
    setSelectedRating(rating);
    setPage(1);
    void fetchReviews(1, rating);
  };

  const handleChangePage = (nextPage: number) => {
    setPage(nextPage);
    void fetchReviews(nextPage, selectedRating);
  };

  const effectiveTotalReviews =
    selectedRating === null
      ? Math.max(resolvedTotal, pagination?.totalRecords ?? 0, items.length)
      : (pagination?.totalRecords ?? items.length);

  const computedAvg =
    resolvedAvg !== null && resolvedAvg > 0
      ? resolvedAvg
      : items.length > 0 && selectedRating === null
        ? items.reduce((acc, item) => acc + (item.ratingStars || 0), 0) / items.length
        : null;

  const totalPages = pagination?.totalPages ?? 1;

  if (summaryOnly || !detailed) {
    const summaryAvg = resolvedAvg !== null && resolvedAvg > 0 ? resolvedAvg : null;
    return (
      <section
        data-testid="doctor-reviews-section"
        className={`bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4 ${className}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <span
                className="material-symbols-outlined text-amber-500 text-xl"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                star
              </span>
              <span>{title}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">{subtitle}</p>
          </div>
          <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70 shrink-0 self-start sm:self-auto">
            {summaryAvg !== null ? (
              <>
                <div className="flex items-baseline gap-1 text-base tabular-nums">
                  <span className="font-bold text-slate-900">{summaryAvg.toFixed(1)}</span>
                  <span className="font-medium text-slate-500">/ 5.0</span>
                </div>
                <div className="h-7 w-px bg-amber-200/80" />
                <div className="space-y-0.5">
                  <StarRow rating={summaryAvg} size="sm" />
                  <p className="text-xs font-medium text-slate-600 tabular-nums">
                    {resolvedTotal} đánh giá
                  </p>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <span className="material-symbols-outlined text-slate-400 text-lg">rate_review</span>
                <span>{emptyMessage}</span>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="doctor-reviews-section"
      className={`bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-5 ${className}`}
    >
      {/* Header + Rating Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <span
              className="material-symbols-outlined text-amber-500 text-xl"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              star
            </span>
            <span>{title}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70 shrink-0 self-start sm:self-auto">
          {computedAvg !== null ? (
            <>
              <div className="flex items-baseline gap-1 text-base tabular-nums">
                <span className="font-bold text-slate-900">
                  {computedAvg.toFixed(1)}
                </span>
                <span className="font-medium text-slate-500">/ 5.0</span>
              </div>
              <div className="h-7 w-px bg-amber-200/80" />
              <div className="space-y-0.5">
                <StarRow rating={computedAvg} size="sm" />
                <p className="text-xs font-medium text-slate-600 tabular-nums">
                  {Math.max(resolvedTotal, items.length)} đánh giá
                </p>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <span className="material-symbols-outlined text-slate-400 text-lg">
                rate_review
              </span>
              <span>Chưa có đánh giá</span>
            </div>
          )}
        </div>
      </div>

      {/* Star Filter Chips (no <form> tag) */}
      {(resolvedTotal > 0 || items.length > 0 || selectedRating !== null) && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Lọc đánh giá theo số sao"
        >
          {STAR_FILTERS.map((filter) => {
            const isActive = selectedRating === filter.value;
            return (
              <button
                key={filter.label}
                type="button"
                onClick={() => handleSelectRating(filter.value)}
                aria-pressed={isActive}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                  isActive
                    ? 'bg-[#0046c0] text-white border-[#0046c0] shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {filter.value !== null && (
                  <span
                    className={`material-symbols-outlined text-[13px] ${
                      isActive ? 'text-amber-300' : 'text-amber-400'
                    }`}
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    star
                  </span>
                )}
                <span>{filter.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      {isLoading ? (
        <div className="space-y-3 py-2" aria-busy="true">
          {[1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className="p-4 rounded-xl border border-slate-100 bg-slate-50/60 animate-pulse space-y-2.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="h-4 w-36 bg-slate-200 rounded" />
                <div className="h-3.5 w-20 bg-slate-200 rounded" />
              </div>
              <div className="h-3.5 w-full bg-slate-200 rounded" />
              <div className="h-3.5 w-2/3 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-8 text-center space-y-2">
          <div className="w-10 h-10 rounded-full bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-xl">reviews</span>
          </div>
          <p className="text-sm font-medium text-slate-700">
            {selectedRating !== null
              ? `Chưa có đánh giá ${selectedRating} sao nào.`
              : emptyMessage}
          </p>
          {selectedRating !== null && (
            <button
              type="button"
              onClick={() => handleSelectRating(null)}
              className="text-xs font-semibold text-[#0046c0] hover:underline"
            >
              Xem tất cả đánh giá
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((review) => {
            const dateStr = formatReviewDate(review.reviewedAt ?? review.createdAt);
            const metaParts = [review.packageName, review.district].filter(Boolean);

            return (
              <article
                key={review.id}
                className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-slate-50 transition-colors space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-blue-50 border border-blue-100 text-[#0046c0] text-xs font-bold flex items-center justify-center shrink-0">
                      {getInitials(review.patientDisplayName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {review.patientDisplayName || 'Hộ gia đình FamiDoc'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <StarRow rating={review.ratingStars} size="sm" />
                        {dateStr && (
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {dateStr}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {metaParts.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-medium text-slate-600">
                      <span className="material-symbols-outlined text-[13px] text-emerald-600">
                        verified
                      </span>
                      <span>{metaParts.join(' · ')}</span>
                    </span>
                  )}
                </div>

                {review.comment ? (
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed pl-12">
                    &ldquo;{review.comment}&rdquo;
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 italic pl-12">
                    Gia đình đã gửi đánh giá hài lòng sau ca khám.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-600">
          <span className="tabular-nums">
            Trang {page} / {totalPages}
            {effectiveTotalReviews > 0 ? ` (${effectiveTotalReviews} đánh giá)` : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => handleChangePage(page - 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => handleChangePage(page + 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Sau
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
