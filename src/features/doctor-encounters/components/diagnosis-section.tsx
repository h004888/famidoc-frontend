'use client';

import React from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import type { Icd10Item } from '@/lib/api/icd10.api';
import { Icd10Picker } from './icd10-picker';

export interface SelectedDiagnosis {
  code: string;
  nameVi: string;
  longTermEligible: boolean;
}

export type DiagnosisProgression = 'STABLE' | 'IMPROVED' | 'WORSENED' | '';

export interface DiagnosisSectionProps {
  primaryDiagnosis: SelectedDiagnosis | null;
  secondaryDiagnoses: Array<SelectedDiagnosis | null>;
  progression: DiagnosisProgression;
  onSelectPrimary: (item: Icd10Item | null) => void;
  onChangeSecondary: (next: Array<SelectedDiagnosis | null>) => void;
  onChangeProgression: (value: DiagnosisProgression) => void;
}

export function DiagnosisSection({
  primaryDiagnosis,
  secondaryDiagnoses,
  progression,
  onSelectPrimary,
  onChangeSecondary,
  onChangeProgression,
}: DiagnosisSectionProps) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
        III. Chẩn đoán
      </h3>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label
            htmlFor="primary-icd10"
            className="text-xs font-medium text-slate-700"
          >
            Chẩn đoán / Bệnh chính (ICD-10)
          </Label>
          {primaryDiagnosis && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onSelectPrimary(null)}
              className="h-6 px-2 text-[11px] text-slate-500 hover:text-slate-900"
            >
              <X className="w-3 h-3 mr-1" />
              Bỏ chọn
            </Button>
          )}
        </div>
        <Icd10Picker
          id="primary-icd10"
          primaryOnly
          value={primaryDiagnosis}
          placeholder="Tìm mã hoặc tên chẩn đoán ICD-10 (không bắt buộc nếu người khám bình thường)..."
          excludeCodes={secondaryDiagnoses
            .filter((d): d is SelectedDiagnosis => Boolean(d))
            .map((d) => d.code)}
          onChange={onSelectPrimary}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-700">
            Bệnh kèm theo
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChangeSecondary([...secondaryDiagnoses, null])}
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Thêm bệnh kèm theo
          </Button>
        </div>
        {secondaryDiagnoses.map((sec, idx) => (
          <div key={idx} className="flex items-end gap-2">
            <div className="flex-1 space-y-1">
              <Label htmlFor={`secondary-icd10-${idx}`} className="text-xs">
                Bệnh kèm theo {idx + 1}
              </Label>
              <Icd10Picker
                id={`secondary-icd10-${idx}`}
                primaryOnly={false}
                value={sec}
                excludeCodes={[
                  ...(primaryDiagnosis ? [primaryDiagnosis.code] : []),
                  ...secondaryDiagnoses
                    .filter((d, i): d is SelectedDiagnosis => Boolean(d) && i !== idx)
                    .map((d) => d.code),
                ]}
                onChange={(item) =>
                  onChangeSecondary(
                    secondaryDiagnoses.map((d, i) =>
                      i === idx
                        ? {
                            code: item.code,
                            nameVi: item.nameVi,
                            longTermEligible: item.longTermEligible,
                          }
                        : d,
                    ),
                  )
                }
              />
            </div>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Xóa chẩn đoán phụ ${idx + 1}`}
              onClick={() =>
                onChangeSecondary(secondaryDiagnoses.filter((_, i) => i !== idx))
              }
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
            </Button>
          </div>
        ))}
      </div>

      <div className="space-y-1.5 max-w-xs">
        <Label htmlFor="progression">Diễn tiến</Label>
        <select
          id="progression"
          value={progression}
          onChange={(e) =>
            onChangeProgression(e.target.value as DiagnosisProgression)
          }
          className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 py-0 text-sm leading-9 text-slate-900"
        >
          <option value="">-- Chọn diễn tiến --</option>
          <option value="STABLE">Ổn định</option>
          <option value="IMPROVED">Cải thiện</option>
          <option value="WORSENED">Nặng hơn</option>
        </select>
      </div>
    </section>
  );
}
