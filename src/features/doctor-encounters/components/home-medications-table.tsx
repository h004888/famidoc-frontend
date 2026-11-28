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
  { value: 'SELF_PURCHASED', label: 'Tự mua' },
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
              className="grid grid-cols-1 sm:grid-cols-4 gap-2 rounded-lg border border-slate-200 p-2.5 items-center"
            >
              <Input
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
              <select
                aria-label={`Nguồn gốc ${idx + 1}`}
                className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm text-slate-900"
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
              <select
                aria-label={`Đánh giá ${idx + 1}`}
                className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm text-slate-900"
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
              <div className="flex items-center gap-1">
                <Input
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
