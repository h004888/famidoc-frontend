'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function getStorageKey(familyId?: string | null): string {
  return `famidoc:profile-reminder-dismissed:${familyId || 'default'}`;
}

function isDismissedRecently(familyId?: string | null): boolean {
  try {
    const raw = localStorage.getItem(getStorageKey(familyId));
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < SEVEN_DAYS_MS;
  } catch {
    return false;
  }
}

export interface ProfileReminderMember {
  id: string;
  name: string;
  profileCompleteness?: {
    isComplete: boolean;
    missing: Array<'dateOfBirth' | 'gender'>;
  };
}

interface ProfileReminderBannerProps<T extends ProfileReminderMember> {
  familyId?: string | null;
  incompleteMembers: T[];
  onCompleteNow: (member: T) => void;
}

export function ProfileReminderBanner<T extends ProfileReminderMember>({
  familyId,
  incompleteMembers,
  onCompleteNow,
}: ProfileReminderBannerProps<T>) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(isDismissedRecently(familyId));
  }, [familyId]);

  if (incompleteMembers.length === 0 || dismissed) {
    return null;
  }

  const firstMember = incompleteMembers[0];

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(getStorageKey(familyId), String(Date.now()));
    } catch {
      // Ignore storage errors (e.g. private mode)
    }
  };

  return (
    <div
      role="region"
      aria-label="Nhắc bổ sung hồ sơ"
      className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-amber-900">
          Bổ sung ngày sinh, giới tính
        </p>
        <p className="text-xs text-amber-800">
          {incompleteMembers.length === 1
            ? `Hồ sơ của ${firstMember.name} chưa có đủ ngày sinh hoặc giới tính để bác sĩ kê đơn thuận tiện hơn.`
            : `${incompleteMembers.length} thành viên chưa có đủ ngày sinh hoặc giới tính.`}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button
          type="button"
          size="sm"
          onClick={() => onCompleteNow(firstMember)}
          className="rounded-xl text-xs font-semibold"
        >
          Bổ sung ngay
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleDismiss}
          className="rounded-xl text-xs font-semibold bg-white"
        >
          Để sau
        </Button>
      </div>
    </div>
  );
}
