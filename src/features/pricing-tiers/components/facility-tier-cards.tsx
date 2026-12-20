'use client';

import React, { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';

const TECHNICAL_LEVEL_LABELS: Record<string, string> = {
  SPECIALIZED: 'Cấp Chuyên sâu',
  BASIC: 'Cấp Cơ bản',
  INITIAL: 'Cấp Ban đầu',
};

export interface FacilityTierOptionItem {
  id: string;
  nameVi: string;
}

export interface FacilityTierAdminCardProps {
  facilityTierName?: string | null;
  technicalLevel?: string | null;
  selectedTierId?: string | null;
  tierOptions?: FacilityTierOptionItem[];
  isSaving?: boolean;
  onChangeTier?: (facilityTierId: string) => Promise<void> | void;
}

/** Admin: hiển thị và cho phép cập nhật phân hạng CSYT. */
export function FacilityTierAdminCard({
  facilityTierName,
  technicalLevel,
  selectedTierId,
  tierOptions = [],
  isSaving = false,
  onChangeTier,
}: FacilityTierAdminCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTierId, setDraftTierId] = useState<string>(
    selectedTierId ?? tierOptions[0]?.id ?? '',
  );

  useEffect(() => {
    setDraftTierId(selectedTierId ?? tierOptions[0]?.id ?? '');
  }, [selectedTierId, tierOptions]);

  const displayTierName = facilityTierName?.trim() || 'Chưa phân hạng';
  const displayTechnicalLevel = technicalLevel
    ? TECHNICAL_LEVEL_LABELS[technicalLevel] ?? null
    : null;

  const canEdit = Boolean(onChangeTier) && tierOptions.length > 0;

  const handleSave = async () => {
    if (!onChangeTier || !draftTierId) return;
    await onChangeTier(draftTierId);
    setIsEditing(false);
  };

  return (
    <div
      data-testid="facility-tier-admin-card"
      className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Phân hạng Cơ sở Y tế
        </p>
        {isEditing ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <select
              aria-label="Chọn phân hạng Cơ sở Y tế"
              value={draftTierId}
              disabled={isSaving}
              onChange={(e) => setDraftTierId(e.target.value)}
              className="h-9 min-w-[240px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-primary focus:outline-none"
            >
              {tierOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.nameVi}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              disabled={isSaving || !draftTierId}
              onClick={() => void handleSave()}
            >
              {isSaving ? 'Đang lưu...' : 'Lưu'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving}
              onClick={() => {
                setDraftTierId(selectedTierId ?? tierOptions[0]?.id ?? '');
                setIsEditing(false);
              }}
            >
              Hủy
            </Button>
          </div>
        ) : (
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
        )}
      </div>
      {canEdit && !isEditing && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-fit shrink-0 gap-1.5"
          onClick={() => setIsEditing(true)}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Đổi phân hạng
        </Button>
      )}
    </div>
  );
}
