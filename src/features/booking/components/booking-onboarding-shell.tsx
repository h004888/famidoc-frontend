'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LandingHeader } from '@/features/landing/components/landing-header';
import { LandingFooter } from '@/features/landing/components/landing-footer';
import {
  BookingNavigationProvider,
  useBookingNavigation,
} from './booking-navigation-context';

export interface BookingStepDefinition {
  index: number;
  label: string;
  shortLabel: string;
  href: string;
}

export const BOOKING_STEPS: BookingStepDefinition[] = [
  {
    index: 1,
    label: 'Hồ sơ & Gói',
    shortLabel: 'Hồ sơ & Gói',
    href: '/booking',
  },
  {
    index: 2,
    label: 'Bác sĩ thẩm định',
    shortLabel: 'Thẩm định',
    href: '/booking/tracking',
  },
  {
    index: 3,
    label: 'Ký hợp đồng',
    shortLabel: 'Ký hợp đồng',
    href: '/booking/sign',
  },
  {
    index: 4,
    label: 'Thanh toán',
    shortLabel: 'Thanh toán',
    href: '/booking/payment',
  },
  {
    index: 5,
    label: 'Kích hoạt',
    shortLabel: 'Kích hoạt',
    href: '/booking/status',
  },
];

/**
 * Xác định bước hiện tại (0-based) từ pathname và trạng thái hợp đồng của luồng đặt gói.
 */
export function resolveBookingStepIndex(
  pathname: string | null | undefined,
  contractStatus?: string
): number {
  const normalized = (pathname ?? '').split('?')[0].replace(/\/+$/, '') || '/booking';
  if (normalized === '/booking/status' || normalized.startsWith('/booking/status/')) {
    return 4;
  }
  if (normalized === '/booking/payment' || normalized.startsWith('/booking/payment/')) {
    return 3;
  }
  if (normalized === '/booking/sign' || normalized.startsWith('/booking/sign/')) {
    return 2;
  }
  if (normalized === '/booking/tracking' || normalized.startsWith('/booking/tracking/')) {
    if (
      !contractStatus ||
      contractStatus === 'PENDING_DOCTOR_REVIEW' ||
      contractStatus === 'APPROVAL_REJECTED' ||
      contractStatus === 'APPROVAL_EXPIRED'
    ) {
      return 1;
    }
    return 2;
  }
  return 0;
}

function withContractId(path: string, contractId?: string): string {
  if (!contractId) return path;
  return `${path}?contractId=${encodeURIComponent(contractId)}`;
}

/**
 * Khung luồng đặt gói dùng chung header/footer công khai và khung `max-w-7xl`,
 * tách thanh tiến trình thành dải riêng có điều hướng lùi theo ngữ cảnh.
 */
export function BookingOnboardingShell({ children }: { children: React.ReactNode }) {
  return (
    <BookingNavigationProvider>
      <BookingOnboardingFrame>{children}</BookingOnboardingFrame>
    </BookingNavigationProvider>
  );
}

function BookingOnboardingFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state } = useBookingNavigation();
  const { doctorId, contractId, contractStatus } = state;
  const currentStepIndex = resolveBookingStepIndex(pathname, contractStatus);
  const isContractActive = contractStatus === 'ACTIVE';
  const isReviewStopped =
    contractStatus === 'APPROVAL_REJECTED' || contractStatus === 'APPROVAL_EXPIRED';
  const isTerminalClosed =
    isReviewStopped ||
    contractStatus === 'TERMINATED' ||
    contractStatus === 'CANCELLED' ||
    contractStatus === 'EXPIRED';

  const stepTwoHref = withContractId('/booking/tracking', contractId);
  const stepOneHref = isTerminalClosed
    ? '/booking'
    : withContractId('/booking', contractId);

  /** Đích quay lại của nút `Quay lại` theo bước hiện tại (null = bị khóa). */
  const backTarget: { href: string; label: string } | null = (() => {
    if (currentStepIndex === 0) {
      return {
        href: doctorId ? `/doctors/${encodeURIComponent(doctorId)}` : '/doctors',
        label: doctorId ? 'Quay lại hồ sơ bác sĩ' : 'Quay lại danh mục bác sĩ',
      };
    }
    if (currentStepIndex === 1 || currentStepIndex === 2) {
      if (isContractActive) return null;
      if (isTerminalClosed) {
        return { href: '/doctors', label: 'Chọn bác sĩ khác' };
      }
      return { href: stepOneHref, label: 'Quay lại bước xác nhận gói' };
    }
    if (currentStepIndex === 4) {
      if (isContractActive) return null;
      if (isTerminalClosed) {
        return { href: '/doctors', label: 'Chọn bác sĩ khác' };
      }
      return { href: stepTwoHref, label: 'Quay lại theo dõi ký hợp đồng' };
    }
    if (isTerminalClosed) {
      return { href: '/doctors', label: 'Chọn bác sĩ khác' };
    }
    return { href: stepTwoHref, label: 'Quay lại theo dõi ký hợp đồng' };
  })();

  const resolveStepHref = (index: number): string | null => {
    if (index >= currentStepIndex) return null;
    if (index === 0) {
      if (isContractActive || isTerminalClosed) return null;
      return stepOneHref;
    }
    if (index === 2) {
      if (isTerminalClosed) return null;
      return stepTwoHref;
    }
    return null;
  };

  const currentStep = BOOKING_STEPS[currentStepIndex];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 font-sans text-slate-900 antialiased">
      <LandingHeader hideMobileBottomNav />

      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:px-8">
          {/* Chỉ màn hình hẹp (< md): desktop đã có stepper 1 hàng bấm lùi trực tiếp. */}
          <div
            data-testid="booking-compact-back-row"
            className="flex items-center justify-between gap-3 md:hidden"
          >
            {backTarget ? (
              <Link
                href={backTarget.href}
                aria-label={backTarget.label}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                <span>Quay lại</span>
              </Link>
            ) : (
              <button
                type="button"
                disabled
                aria-label="Hợp đồng đã kích hoạt, không thể quay lại bước trước"
                className="inline-flex min-h-9 cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-400 opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                <span>Quay lại</span>
              </button>
            )}

            {/* Bản gọn cho màn hình nhỏ: chỉ báo Bước N/4 kèm tên bước hiện tại */}
            <span
              data-testid="booking-step-compact"
              aria-live="polite"
              className="text-xs font-semibold text-slate-700 md:hidden"
            >
              Bước {currentStep.index}/{BOOKING_STEPS.length}: {currentStep.shortLabel}
            </span>
          </div>

          <nav aria-label="Tiến trình đặt gói" className="hidden md:block">
            <ol className="grid grid-cols-5 gap-2">
              {BOOKING_STEPS.map((step, index) => {
                const isCurrent = index === currentStepIndex;
                const isStoppedAtStep = isCurrent && isReviewStopped && index === 1;
                const isDone = index < currentStepIndex;
                const href = resolveStepHref(index);
                const stateLabel = isStoppedAtStep
                  ? 'error'
                  : isDone
                    ? 'done'
                    : isCurrent
                      ? 'current'
                      : 'pending';
                const content = (
                  <>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        isStoppedAtStep
                          ? 'bg-rose-600 text-white'
                          : isDone
                            ? 'bg-emerald-600 text-white'
                            : isCurrent
                              ? 'bg-primary text-white'
                              : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {isStoppedAtStep ? '!' : isDone ? '✓' : step.index}
                    </span>
                    <span className="truncate">
                      <span className="hidden sm:inline">{step.index}. </span>
                      {step.label}
                    </span>
                  </>
                );
                const itemClass = `flex items-center gap-2 px-2.5 py-2 text-xs ${
                  isStoppedAtStep
                    ? 'font-semibold text-rose-700'
                    : isCurrent
                      ? 'font-semibold text-primary'
                      : isDone
                        ? 'font-medium text-slate-600'
                        : 'text-slate-500'
                }`;

                return (
                  <li
                    key={step.href}
                    data-testid={`booking-step-${step.index}`}
                    data-step-state={stateLabel}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={itemClass}
                  >
                    {href ? (
                      <Link
                        href={href}
                        aria-label={`Quay lại bước ${step.index}: ${step.label}`}
                        className={`${itemClass} w-full rounded-lg transition-colors hover:bg-slate-100`}
                      >
                        {content}
                      </Link>
                    ) : (
                      <span
                        aria-disabled={!isCurrent && !isDone ? true : undefined}
                        className="flex w-full items-center gap-2"
                      >
                        {content}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      </div>

      <main className="w-full flex-1">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
