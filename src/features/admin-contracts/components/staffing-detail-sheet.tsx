'use client';

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { StaffingContractItem } from '@/lib/api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatShortDate } from './contract-status-helpers';
import { B2bDocumensoSignPanel } from './b2b-documenso-sign-panel';

export interface StaffingSignConfirmDialogProps {
  item: StaffingContractItem | null;
  signerRole?: 'FACILITY' | 'ADMIN';
  isSigning?: boolean;
  onClose: () => void;
  onConfirm?: (contractId: string) => Promise<void>;
  onSynced?: () => void;
}

export function StaffingSignConfirmDialog({
  item,
  signerRole = 'ADMIN',
  onClose,
  onSynced,
}: StaffingSignConfirmDialogProps) {
  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-slate-200 sm:max-w-3xl">
        {item && (
          <>
            <DialogHeader className="border-b border-slate-100 pb-3">
              <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                <span>
                  {signerRole === 'FACILITY'
                    ? 'Ký Hợp Đồng B2B Trên Documenso — Cơ sở Y tế (Bước 1)'
                    : 'Ký Hợp Đồng B2B Trên Documenso — Quản trị viên Nền tảng (Bước 2)'}
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 tabular-nums">
                Mã HĐ: <strong className="text-primary">{item.contractNumber}</strong> · Đối tác:{' '}
                <strong>{item.facilityName}</strong> ({item.facilitySharePercent}% CSYT /{' '}
                {item.platformSharePercent}% FamiDoc · {formatShortDate(item.validFrom)} –{' '}
                {formatShortDate(item.validTo)})
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div
                className={`rounded-xl border p-2.5 ${
                  item.facilitySigned
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <strong className="block">Bước 1: Cơ sở Y tế đối tác</strong>
                <div className="mt-0.5">
                  {item.facilitySigned ? 'Đã ký số' : 'Chờ CSYT ký trước'}
                </div>
              </div>
              <div
                className={`rounded-xl border p-2.5 ${
                  item.adminSigned
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : item.facilitySigned
                      ? 'border-blue-200 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <strong className="block">Bước 2: Quản trị viên FamiDoc</strong>
                <div className="mt-0.5">
                  {item.adminSigned ? 'Đã ký số' : item.facilitySigned ? 'Tới lượt Admin ký' : 'Chờ CSYT ký trước'}
                </div>
              </div>
            </div>

            <B2bDocumensoSignPanel
              contractId={item.id}
              onSyncCompleted={() => {
                onSynced?.();
                onClose();
              }}
            />

            <DialogFooter className="border-t border-slate-100 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Đóng
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
