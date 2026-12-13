'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { extractErrorMessage } from '@/lib/api';

export interface IncidentActionDialogProps {
  title: string;
  description: string;
  inputLabel: string;
  confirmLabel: string;
  /** 0 = ghi chú không bắt buộc. */
  minLength: number;
  maxLength: number;
  destructive?: boolean;
  onConfirm: (text: string) => Promise<void>;
  onClose: () => void;
}

/** Hộp thoại nhập lý do/ghi chú cho thao tác trên hồ sơ sự cố bác sĩ. */
export function IncidentActionDialog({
  title,
  description,
  inputLabel,
  confirmLabel,
  minLength,
  maxLength,
  destructive = false,
  onConfirm,
  onClose,
}: IncidentActionDialogProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    const trimmed = text.trim();
    if (trimmed.length < minLength) {
      setError(`Vui lòng nhập tối thiểu ${minLength} ký tự.`);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(trimmed);
      onClose();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể thực hiện thao tác.');
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {error}
            </p>
          )}
          <Label htmlFor="incident-action-text" className="text-xs font-semibold">
            {inputLabel}
          </Label>
          <Textarea
            id="incident-action-text"
            rows={3}
            maxLength={maxLength}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={submitting}
            onClick={handleConfirm}
            data-testid="btn-incident-action-confirm"
          >
            {submitting ? 'Đang xử lý...' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
