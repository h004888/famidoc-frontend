'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, PauseCircle, PlayCircle, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { AdminFacilityItem } from '@/lib/api/facilities.api';

export type FacilityRowActionMode =
  | 'REJECT'
  | 'SUSPEND'
  | 'RESTORE'
  | 'DELETE';

export interface FacilityRowActionState {
  mode: FacilityRowActionMode;
  facility: AdminFacilityItem;
}

interface FacilityActionModalsProps {
  actionState: FacilityRowActionState | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    mode: FacilityRowActionMode;
    facility: AdminFacilityItem;
    reason: string;
  }) => Promise<void> | void;
}

const REASON_MIN = 10;
const REASON_MAX = 500;

export function FacilityActionModals({
  actionState,
  isSubmitting,
  onClose,
  onConfirm,
}: FacilityActionModalsProps) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  useEffect(() => {
    if (actionState) {
      setReason('');
      setReasonError(null);
    }
  }, [actionState]);

  if (!actionState) return null;

  const { mode, facility } = actionState;
  const trimmedReason = reason.trim();
  const isDelete = mode === 'DELETE';
  const isSuspend = mode === 'SUSPEND';
  const isRestore = mode === 'RESTORE';
  const isReject = mode === 'REJECT';

  const needsReason = isReject || isSuspend || isDelete;

  const validateReason = (value: string): string | null => {
    if (!needsReason) return null;
    const cleaned = value.trim();
    if (!cleaned) return 'Vui lòng nhập lý do thực hiện.';
    if ([...cleaned].length < REASON_MIN) {
      return `Lý do tối thiểu ${REASON_MIN} ký tự.`;
    }
    if ([...cleaned].length > REASON_MAX) {
      return `Lý do tối đa ${REASON_MAX} ký tự.`;
    }
    return null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateReason(reason);
    if (err) {
      setReasonError(err);
      return;
    }
    void onConfirm({ mode, facility, reason: trimmedReason });
  };

  const title = isReject
    ? 'Từ chối / Yêu cầu bổ sung hồ sơ pháp lý'
    : isSuspend
      ? 'Tạm ngưng hoạt động Cơ sở Y tế'
      : isRestore
        ? 'Mở lại hoạt động Cơ sở Y tế'
        : 'Hủy / Xóa vĩnh viễn Cơ sở Y tế';

  const confirmLabel = isReject
    ? 'Xác nhận từ chối'
    : isSuspend
      ? 'Xác nhận tạm ngưng'
      : isRestore
        ? 'Xác nhận mở lại'
        : 'Xác nhận hủy vĩnh viễn';

  const submitDisabled =
    isSubmitting ||
    (needsReason && [...trimmedReason].length < REASON_MIN);

  return (
    <AlertDialog
      open={Boolean(actionState)}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <AlertDialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-slate-200 sm:max-w-lg">
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
              {isReject && (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              )}
              {isSuspend && (
                <PauseCircle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              )}
              {isRestore && (
                <PlayCircle className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              )}
              {isDelete && (
                <Trash2 className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              )}
              {title}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-600">
              Cơ sở:{' '}
              <span className="font-semibold text-slate-900">
                {facility.facilityName}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>

          {isSuspend && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
              <p className="font-bold">CẢNH BÁO TÁC ĐỘNG:</p>
              {facility.hasActiveStaffingContract && (
                <p>• Cơ sở đang có Hợp đồng B2B hiệu lực.</p>
              )}
              <p>• Tài khoản CSYT sẽ bị khóa đăng nhập ngay lập tức cho đến khi mở lại.</p>
            </div>
          )}

          {isRestore && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              Tài khoản cổng đối tác của cơ sở sẽ được mở khóa đăng nhập và hoạt động bình thường trở lại.
            </div>
          )}

          {isDelete && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 space-y-1">
              <p className="font-bold">Thao tác này KHÔNG THỂ HOÀN TÁC.</p>
              <p>
                Tài khoản đối tác sẽ bị xóa khỏi hệ thống (chỉ áp dụng khi chưa phát sinh bác sĩ, hợp đồng hay lịch khám).
              </p>
            </div>
          )}

          {needsReason && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="facility-action-reason" className="text-xs font-semibold">
                  {isReject
                    ? 'Lý do từ chối / nội dung cần bổ sung'
                    : isSuspend
                      ? 'Lý do tạm ngưng'
                      : 'Lý do hủy'}{' '}
                  <span className="text-rose-500">*</span>
                </Label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {[...reason].length} / {REASON_MAX}
                </span>
              </div>
              <Textarea
                id="facility-action-reason"
                rows={3}
                maxLength={REASON_MAX}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (reasonError) setReasonError(validateReason(e.target.value));
                }}
                onBlur={() => setReasonError(validateReason(reason))}
                placeholder={
                  isReject
                    ? 'Bản scan GPHĐ KBCB bị mờ số hiệu, vui lòng tải lại bản rõ nét.'
                    : isSuspend
                      ? 'Tạm ngưng theo yêu cầu rà soát hồ sơ chuyên khoa.'
                      : 'Tạo nhầm thông tin cơ sở đối tác.'
                }
                aria-invalid={Boolean(reasonError)}
                className="rounded-xl text-xs"
              />
              <p className="text-[11px] text-slate-500">
                Tối thiểu {REASON_MIN} ký tự.
                {isReject ? ' Lý do này sẽ được gửi email và hiển thị cho CSYT sửa hồ sơ.' : ''}
              </p>
              {reasonError && (
                <p role="alert" className="text-[11px] font-medium text-rose-600">
                  {reasonError}
                </p>
              )}
            </div>
          )}

          <AlertDialogFooter className="gap-2 pt-1">
            <AlertDialogCancel
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-xl text-xs font-semibold"
            >
              {isDelete ? 'Giữ lại' : 'Hủy'}
            </AlertDialogCancel>
            <Button
              type="submit"
              size="sm"
              disabled={submitDisabled}
              variant={isReject || isDelete ? 'destructive' : 'default'}
              className="rounded-xl text-xs font-bold"
            >
              {isSubmitting ? 'Đang xử lý...' : confirmLabel}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
