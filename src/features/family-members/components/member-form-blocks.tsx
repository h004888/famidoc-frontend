'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AllergenType, AllergySeverity } from '@/lib/api';
import {
  ALLERGEN_TYPE_OPTIONS,
  ALLERGY_SEVERITY_OPTIONS,
  type DraftAllergyItem,
} from './family-members.utils';

const COMMON_CHRONIC_CONDITIONS = [
  'Tăng huyết áp',
  'Tiểu đường',
  'Tim mạch',
  'Mỡ máu',
  'Dạ dày',
  'Hen suyễn',
] as const;

function parseChronicInput(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function isChronicChipSelected(raw: string, condition: string): boolean {
  const target = condition.toLowerCase();
  return parseChronicInput(raw).some((item) => item.toLowerCase() === target);
}

function toggleChronicInputCondition(raw: string, condition: string): string {
  const current = parseChronicInput(raw);
  const target = condition.toLowerCase();
  const exists = current.some((item) => item.toLowerCase() === target);
  const next = exists
    ? current.filter((item) => item.toLowerCase() !== target)
    : [...current, condition];
  return next.join(', ');
}

export function ChronicQuickChips({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextValue: string) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5 pt-2"
      role="group"
      aria-label="Chọn nhanh bệnh nền phổ biến"
    >
      <span className="text-[11px] font-medium text-slate-500 mr-0.5">
        Chọn nhanh:
      </span>
      {COMMON_CHRONIC_CONDITIONS.map((condition) => {
        const selected = isChronicChipSelected(value, condition);
        return (
          <button
            key={condition}
            type="button"
            aria-pressed={selected}
            onClick={() =>
              onChange(toggleChronicInputCondition(value, condition))
            }
            className={`inline-flex items-center gap-1 min-h-8 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              selected
                ? 'bg-primary/10 border-primary text-primary font-semibold'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            {selected && (
              <span
                className="material-symbols-outlined text-[14px]"
                aria-hidden="true"
              >
                check
              </span>
            )}
            <span>{condition}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface AllergyRowValidationErrors {
  allergenName?: string;
  clinicalManifestation?: string;
}

export function AllergyEditorBlock({
  rows,
  onAdd,
  onUpdate,
  onRemove,
  optionalHint = true,
  rowErrors,
  onRowBlur,
}: {
  rows: DraftAllergyItem[];
  onAdd: () => void;
  onUpdate: (
    id: string,
    patch: Partial<Omit<DraftAllergyItem, 'id' | 'persistedId'>>,
  ) => void;
  onRemove: (id: string) => void;
  optionalHint?: boolean;
  rowErrors?: Record<string, AllergyRowValidationErrors>;
  onRowBlur?: (
    rowId: string,
    field: 'allergenName' | 'clinicalManifestation',
  ) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-800 text-xs">
          Tiền sử dị ứng{' '}
          {optionalHint && (
            <span className="font-normal text-slate-500">(tùy chọn)</span>
          )}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onAdd}
          className="min-h-9 rounded-lg px-3 text-xs font-semibold bg-white"
        >
          + Thêm dị ứng
        </Button>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-slate-600">
          {optionalHint
            ? 'Để trống nếu chưa ghi nhận dị ứng thuốc, thực phẩm hoặc môi trường.'
            : 'Thêm các dị ứng đã biết hoặc tích xác nhận chưa ghi nhận dị ứng ở bên dưới.'}
        </p>
      ) : (
        <div className="space-y-2">
          {rows.map((row, idx) => (
            <div
              key={row.id}
              className="p-2.5 rounded-lg bg-white border border-slate-200/80 space-y-2"
            >
              <div className="flex items-center gap-2">
                <Input
                  type="text"
                  maxLength={150}
                  aria-label={`Chất hoặc thuốc gây dị ứng ${idx + 1}`}
                  aria-invalid={Boolean(rowErrors?.[row.id]?.allergenName)}
                  value={row.allergenName}
                  onChange={(e) =>
                    onUpdate(row.id, { allergenName: e.target.value })
                  }
                  onBlur={() => onRowBlur?.(row.id, 'allergenName')}
                  placeholder="Chất hoặc thuốc gây dị ứng (VD: Penicillin, Tôm cua)"
                  className="min-h-11 sm:h-9 rounded-lg bg-slate-50/50 text-slate-900 text-base sm:text-xs flex-1"
                />
                <button
                  type="button"
                  onClick={() => onRemove(row.id)}
                  aria-label={`Xóa dị ứng ${idx + 1}`}
                  className="h-11 w-11 sm:h-9 sm:w-9 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-[16px]"
                    aria-hidden="true"
                  >
                    close
                  </span>
                </button>
              </div>
              {rowErrors?.[row.id]?.allergenName && (
                <p className="text-[11px] font-medium text-rose-600">
                  {rowErrors[row.id].allergenName}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label={`Nhóm dị ứng ${idx + 1}`}
                  value={row.allergenType}
                  onChange={(e) =>
                    onUpdate(row.id, {
                      allergenType: e.target.value as AllergenType,
                    })
                  }
                  className="min-h-11 sm:h-9 px-2.5 rounded-lg border border-input bg-slate-50/50 text-slate-900 text-base sm:text-xs outline-none focus:border-primary"
                >
                  {ALLERGEN_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={`Mức độ dị ứng ${idx + 1}`}
                  value={row.severity}
                  onChange={(e) =>
                    onUpdate(row.id, {
                      severity: e.target.value as AllergySeverity,
                    })
                  }
                  className="min-h-11 sm:h-9 px-2.5 rounded-lg border border-input bg-slate-50/50 text-slate-900 text-base sm:text-xs outline-none focus:border-primary"
                >
                  {ALLERGY_SEVERITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                type="text"
                maxLength={500}
                aria-label={`Triệu chứng gặp phải ${idx + 1}`}
                aria-invalid={Boolean(rowErrors?.[row.id]?.clinicalManifestation)}
                value={row.clinicalManifestation}
                onChange={(e) =>
                  onUpdate(row.id, { clinicalManifestation: e.target.value })
                }
                onBlur={() => onRowBlur?.(row.id, 'clinicalManifestation')}
                placeholder="Triệu chứng gặp phải (VD: Nổi mề đay, khó thở...)"
                className="min-h-11 sm:h-9 rounded-lg bg-slate-50/50 text-slate-900 text-base sm:text-xs"
              />
              {rowErrors?.[row.id]?.clinicalManifestation && (
                <p className="text-[11px] font-medium text-rose-600">
                  {rowErrors[row.id].clinicalManifestation}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface MemberMedicalDetailsSectionProps {
  inputId: string;
  detailsKey?: string;
  defaultOpen?: boolean;
  collapsedHint: string;
  chronicValue: string;
  onChronicChange: (val: string) => void;
  allergyRows: DraftAllergyItem[];
  onAddAllergy: () => void;
  onUpdateAllergy: (
    id: string,
    patch: Partial<Omit<DraftAllergyItem, 'id' | 'persistedId'>>,
  ) => void;
  onRemoveAllergy: (id: string) => void;
}

export function MemberMedicalDetailsSection({
  inputId,
  detailsKey,
  defaultOpen,
  collapsedHint,
  chronicValue,
  onChronicChange,
  allergyRows,
  onAddAllergy,
  onUpdateAllergy,
  onRemoveAllergy,
}: MemberMedicalDetailsSectionProps) {
  return (
    <details
      key={detailsKey}
      open={defaultOpen || undefined}
      className="group rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold text-slate-800">
        <span className="flex items-center gap-2">
          <span
            className="material-symbols-outlined text-[17px] text-primary"
            aria-hidden="true"
          >
            medical_information
          </span>
          <span>Thông tin y tế · Bệnh nền &amp; Dị ứng (Tùy chọn)</span>
        </span>
        <span className="text-[11px] font-medium text-slate-500 group-open:hidden">
          {collapsedHint}
        </span>
      </summary>

      <div className="mt-3.5 space-y-4 border-t border-slate-200/70 pt-3.5">
        <div>
          <Label
            htmlFor={inputId}
            className="block font-semibold text-slate-700 mb-1.5"
          >
            Bệnh nền đang theo dõi
          </Label>
          <Input
            id={inputId}
            type="text"
            maxLength={250}
            value={chronicValue}
            onChange={(e) => onChronicChange(e.target.value)}
            placeholder="Để trống nếu không có (VD: Tăng huyết áp, Dạ dày)"
            className="min-h-11 sm:h-10 rounded-xl bg-white text-slate-900 text-base sm:text-sm"
          />
          <ChronicQuickChips value={chronicValue} onChange={onChronicChange} />
        </div>

        <AllergyEditorBlock
          rows={allergyRows}
          onAdd={onAddAllergy}
          onUpdate={onUpdateAllergy}
          onRemove={onRemoveAllergy}
        />
      </div>
    </details>
  );
}
