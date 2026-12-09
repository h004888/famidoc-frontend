'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Check,
  Copy,
  FileCheck2,
  Mail,
  MapPin,
  Phone,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AdminFacilityItem } from '@/lib/api/facilities.api';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { getFacilityStatusMeta } from './facility-status-meta';
import { formatCreatedAtDetail } from './facility-technical-info-popover';

async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function getB2bContractSummary(facility: AdminFacilityItem): {
  label: string;
  className: string;
} {
  if (facility.hasActiveStaffingContract) {
    return {
      label: 'Đang có HĐ B2B hiệu lực',
      className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    };
  }
  if (facility.hasHistoricalStaffingContract) {
    return {
      label: 'Đã từng có HĐ B2B',
      className: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }
  return {
    label: 'Chưa có HĐ B2B',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  };
}

export interface FacilityQuickViewSheetProps {
  facility: AdminFacilityItem | null;
  onOpenChange: (open: boolean) => void;
  onTriggerAction?: (
    mode: 'SUSPEND' | 'RESTORE' | 'DELETE',
    facility: AdminFacilityItem,
  ) => void;
}

export function FacilityQuickViewSheet({
  facility,
  onOpenChange,
  onTriggerAction,
}: FacilityQuickViewSheetProps) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setCopied(false);
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, [facility?.id]);

  const handleCopyId = async () => {
    if (!facility?.id) return;
    const ok = await copyText(facility.id);
    if (!ok) {
      toast.error('Không thể tự động sao chép, vui lòng bôi đen để sao chép thủ công');
      return;
    }
    setCopied(true);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  const statusMeta = facility ? getFacilityStatusMeta(facility) : null;
  const b2bSummary = facility ? getB2bContractSummary(facility) : null;

  return (
    <Sheet open={Boolean(facility)} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-md p-0 gap-0 overflow-hidden bg-white"
      >
        {facility && statusMeta && b2bSummary && (
          <>
            <SheetHeader className="border-b border-slate-100 px-5 py-4 pr-12 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
                    statusMeta.pillClass,
                  )}
                >
                  <span
                    className={cn('h-1.5 w-1.5 rounded-full shrink-0', statusMeta.dotClass)}
                    aria-hidden="true"
                  />
                  {statusMeta.label}
                </span>
                {facility.onboardingStatus === 'ACTIVE' && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
                      b2bSummary.className,
                    )}
                  >
                    <FileCheck2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {b2bSummary.label}
                  </span>
                )}
              </div>
              <SheetTitle className="text-base font-bold text-slate-900 leading-snug break-words">
                {facility.facilityName}
              </SheetTitle>
              <SheetDescription className="text-xs text-slate-500 flex items-start gap-1.5 break-words">
                <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
                <span>{facility.address || 'Chưa cập nhật địa chỉ'}</span>
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
              <section className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Người đại diện &amp; Liên hệ
                </h3>
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="break-words">{facility.representativeName}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 tabular-nums">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>{facility.phone || 'Chưa cập nhật'}</span>
                </div>
                <div className="flex items-start gap-2 text-slate-700">
                  <Mail className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
                  <span className="break-all">{facility.email || 'Chưa cập nhật'}</span>
                </div>
              </section>

              {facility.onboardingStatus === 'REJECTED' && (
                <section className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-1.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                    Lý do từ chối / Cần bổ sung
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-800 break-words">
                    {facility.legalRejectionReason?.trim() || 'Chưa ghi chú lý do cụ thể'}
                  </p>
                </section>
              )}

              <section className="rounded-xl border border-slate-200/90 bg-white p-3.5 space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Tình trạng hợp đồng B2B
                </h3>
                <div className="flex items-center gap-2 text-slate-800">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="font-semibold">{b2bSummary.label}</span>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 space-y-2.5">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Thông tin kỹ thuật &amp; mã tham chiếu
                </h3>
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-slate-600">
                    Mã định danh hệ thống (UUID)
                  </p>
                  <div className="flex items-center gap-2">
                    <code
                      className="min-w-0 flex-1 select-all overflow-x-auto rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] tracking-wide tabular-nums text-slate-800"
                      title={facility.id}
                    >
                      {facility.id}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={handleCopyId}
                      aria-label="Sao chép mã định danh hệ thống"
                      className="min-h-9 shrink-0 cursor-pointer rounded-lg border-slate-200 bg-white px-2.5 text-[11px] font-semibold"
                    >
                      {copied ? (
                        <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      )}
                      {copied ? 'Đã sao chép' : 'Sao chép'}
                    </Button>
                  </div>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] font-medium text-slate-600">
                    Thời điểm tạo tài khoản
                  </p>
                  <p className="text-xs tabular-nums text-slate-800">
                    {formatCreatedAtDetail(facility.createdAt)}
                  </p>
                </div>
              </section>
            </div>

            <SheetFooter className="flex-col gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:flex-row">
              {onTriggerAction && facility.onboardingStatus === 'ACTIVE' && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onTriggerAction('SUSPEND', facility)}
                  className="min-h-11 flex-1 cursor-pointer rounded-xl border-amber-300 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                >
                  Tạm ngưng hoạt động
                </Button>
              )}
              {onTriggerAction && facility.onboardingStatus === 'SUSPENDED' && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onTriggerAction('RESTORE', facility)}
                  className="min-h-11 flex-1 cursor-pointer rounded-xl border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Mở lại hoạt động
                </Button>
              )}
              {onTriggerAction &&
                (facility.onboardingStatus === 'PENDING_LEGAL' ||
                  facility.onboardingStatus === 'REJECTED') && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onTriggerAction('DELETE', facility)}
                    className="min-h-11 flex-1 cursor-pointer rounded-xl border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Hủy / Xóa cơ sở y tế
                  </Button>
                )}
              <Button asChild className="min-h-11 flex-1 rounded-xl text-xs font-bold">
                <Link href={`/admin/facilities/${facility.id}`}>
                  {facility.onboardingStatus === 'LEGAL_SUBMITTED'
                    ? 'Mở thẩm định hồ sơ đầy đủ'
                    : 'Xem hồ sơ chi tiết'}
                </Link>
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
