'use client';

import React, { useEffect, useId, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ConfirmDialog } from './confirm-dialog';

export interface SubmissionSummaryItem {
  label: string;
  value: string;
}

export interface SubmissionConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  warningText?: React.ReactNode;
  summaryItems?: SubmissionSummaryItem[];
  attestationLabel: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  isSubmitting?: boolean;
  onConfirm: () => void;
}

/**
 * Confirmation modal with a submission summary, lock/review notice, and a
 * mandatory attestation checkbox before sending verification data for review.
 */
export function SubmissionConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  warningText,
  summaryItems = [],
  attestationLabel,
  confirmLabel = 'Xác nhận gửi',
  cancelLabel = 'Kiểm tra lại',
  isSubmitting = false,
  onConfirm,
}: SubmissionConfirmDialogProps) {
  const [confirmed, setConfirmed] = useState(false);
  const checkboxId = useId();

  useEffect(() => {
    setConfirmed(false);
  }, [open]);

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isSubmitting) return;
        onOpenChange(nextOpen);
      }}
      headerIcon={<ShieldCheck className="size-6 text-primary" strokeWidth={2} />}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      isLoading={isSubmitting}
      confirmDisabled={!confirmed}
      onConfirm={onConfirm}
      contentClassName="space-y-3"
    >
      {summaryItems.length > 0 && (
        <dl className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-xs">
          {summaryItems.map((item) => (
            <div key={item.label} className="flex items-start justify-between gap-3 py-1.5">
              <dt className="shrink-0 font-medium text-slate-500">{item.label}</dt>
              <dd className="text-right font-semibold text-slate-900 break-words">{item.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {warningText && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
          {warningText}
        </div>
      )}

      <label
        htmlFor={checkboxId}
        className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-800 hover:bg-slate-50"
      >
        <input
          id={checkboxId}
          type="checkbox"
          checked={confirmed}
          disabled={isSubmitting}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 rounded border-slate-300 text-primary focus:ring-primary"
        />
        <span className="font-medium">{attestationLabel}</span>
      </label>
    </ConfirmDialog>
  );
}
