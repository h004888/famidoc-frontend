'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import {
  contractsApi,
  extractErrorMessage,
  type StaffingTerminationImpactDto,
} from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import type { CreateB2BContractInitialValues } from './create-b2b-contract-dialog';

export interface TerminateStaffingTarget {
  id: string;
  contractNumber: string;
  facilityId?: string;
  facilityName: string;
  status: string;
  rawStatus?: string;
  platformSharePercent: number;
  facilitySharePercent: number;
  validFrom?: string;
  validTo?: string;
  contractTerms?: string;
}

export function buildReplacementInitialValues(
  target: TerminateStaffingTarget
): CreateB2BContractInitialValues {
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  const fallbackEnd = nextYear.toISOString().slice(0, 10);
  const rawEnd = target.validTo ? target.validTo.slice(0, 10) : '';
  const validToDate = rawEnd && rawEnd > today ? rawEnd : fallbackEnd;

  return {
    facilityId: target.facilityId,
    platformCommissionRate: target.platformSharePercent,
    validFromDate: today,
    validToDate,
    contractTerms: target.contractTerms ?? '',
  };
}

export interface TerminateStaffingContractDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contract: TerminateStaffingTarget | null;
  defaultMode?: 'REPLACE' | 'TERMINATE';
  onTerminated: (mode: 'REPLACE' | 'TERMINATE', contract: TerminateStaffingTarget) => void;
}

export function TerminateStaffingContractDialog({
  open,
  onOpenChange,
  contract,
  defaultMode = 'REPLACE',
  onTerminated,
}: TerminateStaffingContractDialogProps) {
  const [mode, setMode] = useState<'REPLACE' | 'TERMINATE'>(defaultMode);
  const [reason, setReason] = useState('');
  const [force, setForce] = useState(false);
  const [handoverNotes, setHandoverNotes] = useState('');
  const [impact, setImpact] = useState<StaffingTerminationImpactDto | null>(null);
  const [isLoadingImpact, setIsLoadingImpact] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isActiveContract = contract?.status === 'ACTIVE';

  useEffect(() => {
    if (!open || !contract) return;
    setMode(defaultMode);
    setReason('');
    setForce(false);
    setHandoverNotes('');
    setError(null);
    setImpact(null);

    if (contract.status === 'ACTIVE') {
      let active = true;
      setIsLoadingImpact(true);
      contractsApi
        .getStaffingTerminationImpact(contract.id)
        .then((res) => {
          if (active) setImpact(res);
        })
        .catch(() => {
          if (active) setImpact(null);
        })
        .finally(() => {
          if (active) setIsLoadingImpact(false);
        });
      return () => {
        active = false;
      };
    }
  }, [open, contract, defaultMode]);

  if (!contract) return null;

  const trimmedReason = reason.trim();
  const trimmedHandover = handoverNotes.trim();
  const needsHandover =
    isActiveContract &&
    mode === 'TERMINATE' &&
    Boolean(impact?.hasBlockingDependencies) &&
    force;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (trimmedReason.length < 5 || trimmedReason.length > 200) {
      setError('Lý do chấm dứt phải có từ 5 đến 200 ký tự.');
      return;
    }

    if (
      isActiveContract &&
      mode === 'TERMINATE' &&
      impact?.hasBlockingDependencies &&
      !force
    ) {
      setError(
        'Cơ sở y tế vẫn còn hợp đồng 4 bên hoặc lịch khám đang mở. Hãy chọn "Cưỡng chế chấm dứt" và nhập phương án bàn giao, hoặc chọn chế độ thay thế hợp đồng.'
      );
      return;
    }

    if (needsHandover && (trimmedHandover.length < 5 || trimmedHandover.length > 200)) {
      setError('Phương án bàn giao phải có từ 5 đến 200 ký tự.');
      return;
    }

    setIsSubmitting(true);
    try {
      await contractsApi.terminateStaffingContract(contract.id, {
        reason: trimmedReason,
        ...(mode === 'REPLACE'
          ? { forReplacement: true }
          : {
              force: force || undefined,
              ...(trimmedHandover ? { handoverNotes: trimmedHandover } : {}),
            }),
      });
      toast.success(
        mode === 'REPLACE'
          ? `Đã chấm dứt hợp đồng ${contract.contractNumber}. Tiếp tục tạo hợp đồng mới cho ${contract.facilityName}.`
          : `Đã chấm dứt hợp đồng ${contract.contractNumber}.`
      );
      onOpenChange(false);
      onTerminated(mode, contract);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể chấm dứt hợp đồng B2B.');
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <RefreshCw className="size-4 text-primary" />
            <span>
              {mode === 'REPLACE'
                ? 'Chấm dứt hợp đồng cũ & Tạo hợp đồng mới'
                : 'Chấm dứt hợp đồng B2B'}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Hợp đồng <strong>{contract.contractNumber}</strong> · {contract.facilityName} (Hiện tại:{' '}
            {contract.facilitySharePercent}% CSYT / {contract.platformSharePercent}% FamiDoc)
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="space-y-4">
          {error && (
            <Alert variant="destructive" className="rounded-xl">
              <AlertTriangle className="size-4" />
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}

          {isActiveContract && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('REPLACE')}
                className={`rounded-xl border p-3 text-left text-xs transition-all ${
                  mode === 'REPLACE'
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                    : 'border-border hover:bg-muted/40'
                }`}
              >
                <p className="font-semibold text-foreground">Thay thế hợp đồng mới</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Đổi tỷ lệ ăn chia / điều khoản, CSYT vẫn tiếp tục vận hành.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setMode('TERMINATE')}
                className={`rounded-xl border p-3 text-left text-xs transition-all ${
                  mode === 'TERMINATE'
                    ? 'border-destructive bg-destructive/5 ring-1 ring-destructive/20'
                    : 'border-border hover:bg-muted/40'
                }`}
              >
                <p className="font-semibold text-foreground">Chấm dứt hoàn toàn</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Ngừng hợp tác, kiểm tra ràng buộc bàn giao 4 bên.
                </p>
              </button>
            </div>
          )}

          {isLoadingImpact && (
            <div className="flex items-center gap-2 rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              <span>Đang kiểm tra hợp đồng 4 bên và lịch khám liên quan...</span>
            </div>
          )}

          {impact && impact.warnings.length > 0 && (
            <Alert className="rounded-xl border-amber-200 bg-amber-50 text-amber-900">
              <AlertTriangle className="size-4 text-amber-700" />
              <AlertDescription className="space-y-1 text-xs">
                <p className="font-semibold">Tác động hiện tại của cơ sở y tế:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {impact.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {mode === 'REPLACE' && (
            <Alert className="rounded-xl border-blue-200 bg-blue-50 text-blue-900">
              <AlertTriangle className="size-4 text-blue-700" />
              <AlertDescription className="text-xs">
                Lưu ý khoảng trống hiệu lực: Sau khi chấm dứt hợp đồng cũ, việc tạo hợp đồng 4 bên mới hoặc chuyển tiếp bác sĩ sẽ tạm khóa cho đến khi cả hai bên ký xong hợp đồng mới.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="terminate-b2b-reason" className="text-xs font-semibold">
              Lý do chấm dứt (5–200 ký tự)
            </Label>
            <Textarea
              id="terminate-b2b-reason"
              rows={3}
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="text-xs"
            />
          </div>

          {isActiveContract && mode === 'TERMINATE' && impact?.hasBlockingDependencies && (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <label className="flex items-start gap-2 text-xs font-medium text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={force}
                  onChange={(e) => setForce(e.target.checked)}
                  className="mt-0.5"
                />
                <span>Xác nhận cưỡng chế chấm dứt khi vẫn còn hợp đồng 4 bên / lịch khám đang mở</span>
              </label>

              {force && (
                <div className="space-y-1.5">
                  <Label htmlFor="terminate-b2b-handover" className="text-xs font-semibold">
                    Phương án bàn giao hộ gia đình / bác sĩ (5–200 ký tự)
                  </Label>
                  <Textarea
                    id="terminate-b2b-handover"
                    rows={2}
                    maxLength={200}
                    value={handoverNotes}
                    onChange={(e) => setHandoverNotes(e.target.value)}
                    placeholder="Ghi rõ kế hoạch bàn giao..."
                    className="bg-white text-xs"
                  />
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="rounded-xl text-xs"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant={mode === 'TERMINATE' ? 'destructive' : 'default'}
              disabled={isSubmitting}
              className="rounded-xl text-xs"
            >
              {isSubmitting && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {mode === 'REPLACE' ? 'Chấm dứt & Tiếp tục tạo mới' : 'Xác nhận chấm dứt'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
