'use client';

import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useOptionalCareChatUnread } from '@/features/care-chat/context/care-chat-unread-context';
import { useFamilySubscriptionGateState } from './family-subscription-gate';

export interface FamilyPackageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export function FamilyPackageSwitcher({ compact = false, className }: FamilyPackageSwitcherProps) {
  const { activeContracts, selectedContract, selectedContractId, setSelectedContractId } =
    useFamilySubscriptionGateState();
  const { unreadByContractId } = useOptionalCareChatUnread();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  if (activeContracts.length <= 1 || !selectedContract) {
    return null;
  }

  const primaryLabel =
    selectedContract.careGroupName?.trim() ||
    selectedContract.packageName?.trim() ||
    selectedContract.contractNumber;
  const doctorLabel = selectedContract.doctor?.fullName?.trim() || 'Đang điều phối bác sĩ';
  const memberCount = selectedContract.enrolledMemberCount ?? selectedContract.memberCount;

  return (
    <div
      ref={containerRef}
      className={cn('relative', className)}
      data-testid={compact ? 'mobile-package-switcher' : 'sidebar-package-switcher'}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Chuyển đổi gói chăm sóc"
        className={cn(
          'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 text-left transition-colors hover:border-primary/40 hover:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20',
          compact ? 'px-3 py-2' : 'px-3 py-2.5',
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-bold text-slate-900">{primaryLabel}</span>
            <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
              Đang hiệu lực
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-slate-500">
            {[doctorLabel, selectedContract.contractNumber].filter(Boolean).join(' · ')} · {memberCount} thành viên
          </p>
        </div>
        <span className="material-symbols-outlined shrink-0 text-[18px] text-slate-500">
          {open ? 'expand_less' : 'unfold_more'}
        </span>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Danh sách gói chăm sóc đang hiệu lực"
          className="absolute left-0 right-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
        >
          {activeContracts.map((contract) => {
            const label =
              contract.careGroupName?.trim() ||
              contract.packageName?.trim() ||
              contract.contractNumber;
            const docName = contract.doctor?.fullName?.trim() || 'Đang điều phối bác sĩ';
            const count = contract.enrolledMemberCount ?? contract.memberCount;
            const isSelected = contract.id === selectedContractId;
            const unreadCount = unreadByContractId[contract.id] ?? 0;

            return (
              <li key={contract.id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedContractId(contract.id);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors',
                    isSelected
                      ? 'bg-primary/10 text-primary'
                      : 'text-slate-700 hover:bg-slate-50',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold">{label}</span>
                      <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                        ACTIVE
                      </span>
                      {unreadCount > 0 && (
                        <span className="inline-flex shrink-0 items-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {[docName, contract.contractNumber].filter(Boolean).join(' · ')} · {count} thành viên
                    </p>
                  </div>
                  {isSelected && (
                    <span className="material-symbols-outlined shrink-0 text-[16px] text-primary">
                      check
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
