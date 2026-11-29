'use client';

import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type {
  HomeMedication,
  HomeMedicationAssessment,
  HomeMedicationSource,
} from '@/lib/api/medical-books.api';

export const HOME_MEDICATION_SOURCE_OPTIONS: ReadonlyArray<{
  value: HomeMedicationSource;
  label: string;
}> = [
  { value: 'SELF_PURCHASED', label: 'Tự mua không đơn' },
  { value: 'FAMIDOC_PRESCRIPTION', label: 'Đơn FamiDoc' },
  { value: 'OTHER_FACILITY', label: 'Đơn cơ sở khác' },
  { value: 'SUPPLEMENT', label: 'Thực phẩm chức năng' },
];

export const HOME_MEDICATION_ASSESSMENT_OPTIONS: ReadonlyArray<{
  value: HomeMedicationAssessment;
  label: string;
}> = [
  { value: 'CONTINUE', label: 'Tiếp tục' },
  { value: 'ADJUST', label: 'Điều chỉnh' },
  { value: 'STOP', label: 'Ngừng' },
  { value: 'CHECK', label: 'Cần kiểm tra' },
];

export interface HomeMedicationsTableProps {
  homeMedications: HomeMedication[];
  selfCareNotes: string;
  onChangeMedications: (next: HomeMedication[]) => void;
  onChangeSelfCareNotes: (value: string) => void;
}

const emptyHomeMed = (): HomeMedication => ({
  medicationName: '',
  source: 'SELF_PURCHASED',
  assessment: 'CONTINUE',
  notes: '',
});

export function HomeMedicationsTable({
  homeMedications,
  selfCareNotes,
  onChangeMedications,
  onChangeSelfCareNotes,
}: HomeMedicationsTableProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 pb-1">
        <h3 className="text-sm font-bold text-teal-900">IV. Tủ thuốc ở nhà</h3>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChangeMedications([...homeMedications, emptyHomeMed()])}
        >
          <Plus className="w-3.5 h-3.5 mr-1" />
          Thêm thuốc đang tự dùng
        </Button>
      </div>
      {homeMedications.length > 0 && (
        <div className="space-y-2">
          {homeMedications.map((med, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 sm:grid-cols-[1.4fr_1.2fr_1fr_1.4fr_auto] gap-2.5 rounded-lg border border-slate-200 p-2.5 items-end"
            >
              <div className="space-y-1">
                <Label htmlFor={`home-med-name-${idx}`} className="text-xs">
                  Tên thuốc / TPCN
                </Label>
                <Input
                  id={`home-med-name-${idx}`}
                  aria-label={`Tên thuốc ở nhà ${idx + 1}`}
                  placeholder="Tên thuốc / TPCN"
                  value={med.medicationName}
                  onChange={(e) =>
                    onChangeMedications(
                      homeMedications.map((m, i) =>
                        i === idx ? { ...m, medicationName: e.target.value } : m,
                      ),
                    )
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`home-med-source-${idx}`} className="text-xs">
                  Xuất phát đơn thuốc
                </Label>
                <select
                  id={`home-med-source-${idx}`}
                  className="h-9 w-full rounded-md border border-input bg-white px-2.5 py-0 text-sm leading-9 text-slate-900"
                  value={med.source || 'SELF_PURCHASED'}
                  onChange={(e) =>
                    onChangeMedications(
                      homeMedications.map((m, i) =>
                        i === idx
                          ? { ...m, source: e.target.value as HomeMedicationSource }
                          : m,
                      ),
                    )
                  }
                >
                  {HOME_MEDICATION_SOURCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`home-med-assessment-${idx}`} className="text-xs">
                  Đánh giá
                </Label>
                <select
                  id={`home-med-assessment-${idx}`}
                  aria-label={`Đánh giá ${idx + 1}`}
                  className="h-9 w-full rounded-md border border-input bg-white px-2.5 py-0 text-sm leading-9 text-slate-900"
                value={med.assessment || 'CONTINUE'}
                onChange={(e) =>
                  onChangeMedications(
                    homeMedications.map((m, i) =>
                      i === idx
                        ? { ...m, assessment: e.target.value as HomeMedicationAssessment }
                        : m,
                    ),
                  )
                }
              >
                {HOME_MEDICATION_ASSESSMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              </div>
              <div className="flex items-end gap-1">
                <div className="flex-1 space-y-1">
                  <Label htmlFor={`home-med-notes-${idx}`} className="text-xs">
                    Ghi chú
                  </Label>
                  <Input
                    id={`home-med-notes-${idx}`}
                    aria-label={`Ghi chú thuốc ở nhà ${idx + 1}`}
                    placeholder="Ghi chú"
                    value={med.notes ?? ''}
                    onChange={(e) =>
                      onChangeMedications(
                        homeMedications.map((m, i) =>
                          i === idx ? { ...m, notes: e.target.value } : m,
                        ),
                      )
                    }
                  />
                </div>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Xóa thuốc ở nhà ${idx + 1}`}
                  onClick={() =>
                    onChangeMedications(homeMedications.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="self-care-notes">Tự chăm sóc</Label>
        <Textarea
          id="self-care-notes"
          value={selfCareNotes}
          onChange={(e) => onChangeSelfCareNotes(e.target.value)}
          placeholder="Chế độ ăn, vận động, theo dõi tại nhà..."
          rows={2}
        />
      </div>
    </section>
  );
}
