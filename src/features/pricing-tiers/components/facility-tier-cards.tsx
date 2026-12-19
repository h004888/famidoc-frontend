'use client';

import React from 'react';
import { Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const TECHNICAL_LEVEL_LABELS: Record<string, string> = {
  SPECIALIZED: 'Cấp Chuyên sâu',
  BASIC: 'Cấp Cơ bản',
  INITIAL: 'Cấp Ban đầu',
};

export interface FacilityTierAdminCardProps {
  facilityTierName?: string | null;
  technicalLevel?: string | null;
}

/** Admin: chỉ hiển thị phân hạng CSYT đã chốt khi khởi tạo hồ sơ (không cho sửa đổi). */
export function FacilityTierAdminCard({
  facilityTierName,
  technicalLevel,
}: FacilityTierAdminCardProps) {
  const displayTierName = facilityTierName?.trim() || 'Chưa phân hạng';
  const displayTechnicalLevel = technicalLevel
    ? TECHNICAL_LEVEL_LABELS[technicalLevel] ?? null
    : null;

  return (
    <div
      data-testid="facility-tier-admin-card"
      className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Phân hạng Cơ sở Y tế
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm font-semibold text-slate-900">
            {displayTierName}
          </span>
          {displayTechnicalLevel && (
            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
              {displayTechnicalLevel}
            </span>
          )}
        </div>
      </div>
      <Badge
        variant="outline"
        className="w-fit shrink-0 gap-1.5 border-slate-200 bg-slate-50 text-xs font-medium text-slate-600"
      >
        <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        Cố định từ khi khởi tạo
      </Badge>
    </div>
  );
}
