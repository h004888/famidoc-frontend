'use client';

import React from 'react';
import Link from 'next/link';
import { Video } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TelehealthQuotaCalloutProps {
  contractId?: string | null;
  videoPolicy?: string | null;
  remainingTelehealth?: number | null;
  totalTelehealth?: number | null;
  doctorName?: string | null;
  canBook?: boolean;
  variant?: 'card' | 'inline';
  className?: string;
}

export function formatTelehealthQuotaSummary(
  videoPolicy?: string | null,
  remainingTelehealth?: number | null,
  totalTelehealth?: number | null,
): string {
  const normalizedPolicy = String(videoPolicy ?? 'FIXED').toUpperCase();
  if (normalizedPolicy === 'UNLIMITED') return 'Không giới hạn lượt';
  if (normalizedPolicy === 'CONTRACT') return 'Theo hợp đồng';
  const remaining = Math.max(0, Number(remainingTelehealth ?? 0));
  const total = Math.max(0, Number(totalTelehealth ?? 0));
  if (total > 0) return `${remaining}/${total} lượt còn lại`;
  return `${remaining} lượt còn lại`;
}

export function formatDoctorDisplayName(doctorName?: string | null): string {
  const trimmed = doctorName?.trim();
  if (!trimmed) return 'bác sĩ phụ trách';
  if (/^(BS\.?|Bác sĩ)\s/i.test(trimmed)) return trimmed;
  return `BS. ${trimmed}`;
}

export function TelehealthQuotaCallout({
  contractId,
  videoPolicy = 'FIXED',
  remainingTelehealth = 0,
  totalTelehealth = 0,
  doctorName,
  canBook = true,
  variant = 'card',
  className,
}: TelehealthQuotaCalloutProps) {
  const bookVideoHref = contractId
    ? `/family/appointments/book-video?contractId=${encodeURIComponent(contractId)}`
    : '/family/appointments/book-video';
  const normalizedPolicy = String(videoPolicy ?? 'FIXED').toUpperCase();
  const remaining = Math.max(0, Number(remainingTelehealth ?? 0));
  const total = Math.max(0, Number(totalTelehealth ?? 0));

  if (normalizedPolicy === 'FIXED' && total === 0 && remaining === 0) {
    return null;
  }

  const hasQuota =
    normalizedPolicy === 'UNLIMITED' ||
    normalizedPolicy === 'CONTRACT' ||
    remaining > 0;
  const quotaLabel = formatTelehealthQuotaSummary(
    normalizedPolicy,
    remaining,
    total,
  );
  const doctorLabel = formatDoctorDisplayName(doctorName);

  if (variant === 'inline') {
    return (
      <div
        data-testid="telehealth-quota-callout"
        className={cn(
          'rounded-xl border border-sky-200/80 bg-sky-50/70 p-3 text-xs text-sky-950 space-y-2',
          className,
        )}
      >
        <p className="leading-relaxed">
          Không tự xếp lịch sẵn — chủ động đặt lịch với {doctorLabel} khi gia đình có nhu cầu.
        </p>
        {canBook && hasQuota ? (
          <Link
            href={bookVideoHref}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
          >
            <Video className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Đặt lịch Tư vấn Video</span>
          </Link>
        ) : !hasQuota ? (
          <p className="text-[11px] font-medium text-amber-800">
            Gia đình đã sử dụng hết lượt Tư vấn Video trong kỳ gói hiện tại.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      data-testid="telehealth-quota-callout"
      className={cn(
        'rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-left space-y-2.5',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-900">
          <Video className="h-4 w-4 text-sky-700" aria-hidden="true" />
          <span>Tư vấn Video (Telehealth)</span>
        </div>
        <span className="rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-sky-900">
          {quotaLabel}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-sky-950 sm:whitespace-nowrap">
        Không tự xếp lịch sẵn — gia đình chủ động đặt lịch khi cần với {doctorLabel}.
      </p>

      {canBook && hasQuota ? (
        <div>
          <Link
            href={bookVideoHref}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
          >
            <Video className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Đặt lịch Tư vấn Video</span>
          </Link>
        </div>
      ) : !hasQuota ? (
        <p className="text-xs font-medium text-amber-800">
          Gia đình đã sử dụng hết lượt Tư vấn Video trong gói hiện tại.
        </p>
      ) : null}
    </div>
  );
}
