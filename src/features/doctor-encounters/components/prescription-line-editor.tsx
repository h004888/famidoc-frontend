'use client';

import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  calcTotalQuantity,
  isNegativeDoseText,
  parseSessionsFromFrequency,
  SESSION_OPTIONS,
} from '../lib/prescription-quantity';
import { DrugSearchInput } from './drug-search-input';
import { FieldError } from './form-field';

export type MedicationType = 'SINGLE_INGREDIENT' | 'COMBINATION' | 'BIOLOGICAL';

export function inferMedicationType(activeIngredient: string): MedicationType {
  return /[,;+]/.test(activeIngredient) ? 'COMBINATION' : 'SINGLE_INGREDIENT';
}

export interface DraftDrugLine {
  drugCatalogItemId?: string;
  medicationCode?: string;
  medicationName: string;
  medicationType: MedicationType;
  activeIngredient: string;
  strength: string;
  administrationRoute: string;
  dosage: string;
  frequency: string;
  usageNote?: string;
  durationDays: string;
  quantity: string;
  unit: string;
  changeType: 'NEW' | 'KEEP' | 'DOSE_CHANGED';
  sourceDetailId?: string;
  sessions?: string[];
  quantityManual?: boolean;
}

const STANDARD_ROUTES = ['Uống', 'Tiêm', 'Bôi', 'Nhỏ'] as const;

export function PrescriptionLineEditor({
  index,
  drug,
  canRemove,
  conflicts,
  onChange,
  onRemove,
  renderNameInput,
  showRequiredMarks = false,
  fieldErrors,
  onFieldBlur,
}: {
  index: number;
  drug: DraftDrugLine;
  canRemove: boolean;
  conflicts: Array<{ allergenName: string; severity: string }>;
  onChange: (updater: (prev: DraftDrugLine) => DraftDrugLine) => void;
  onRemove: () => void;
  renderNameInput?: (props: {
    id: string;
    disabled: boolean;
    value: string;
  }) => React.ReactNode;
  showRequiredMarks?: boolean;
  fieldErrors?: Partial<
    Record<
      | 'medicationName'
      | 'activeIngredient'
      | 'strength'
      | 'administrationRoute'
      | 'dosage'
      | 'frequency'
      | 'durationDays'
      | 'quantity'
      | 'unit',
      string
    >
  >;
  onFieldBlur?: (
    field:
      | 'medicationName'
      | 'activeIngredient'
      | 'strength'
      | 'administrationRoute'
      | 'dosage'
      | 'frequency'
      | 'durationDays'
      | 'quantity'
      | 'unit',
  ) => void;
}) {
  const [customRouteMode, setCustomRouteMode] = useState(
    () =>
      Boolean(drug.administrationRoute) &&
      !STANDARD_ROUTES.includes(
        drug.administrationRoute as (typeof STANDARD_ROUTES)[number],
      ),
  );
  const selectRouteValue = customRouteMode
    ? 'Khác'
    : STANDARD_ROUTES.includes(
          drug.administrationRoute as (typeof STANDARD_ROUTES)[number],
        )
      ? drug.administrationRoute
      : '';
  const isKeep = drug.changeType === 'KEEP';
  const isFromOngoing =
    drug.changeType === 'KEEP' || drug.changeType === 'DOSE_CHANGED';
  const sessions = drug.sessions ?? parseSessionsFromFrequency(drug.frequency);

  const dosageNegativeError = isNegativeDoseText(drug.dosage)
    ? 'Liều mỗi lần không được nhập số âm.'
    : null;
  const daysRaw = drug.durationDays.trim();
  const daysNum = Number(daysRaw);
  const daysError =
    daysRaw !== '' &&
    (!Number.isFinite(daysNum) || !Number.isInteger(daysNum) || daysNum < 1 || daysNum > 90)
      ? 'Số ngày phải là số nguyên dương từ 1 đến 90.'
      : null;
  const qtyRaw = drug.quantity.trim();
  const qtyNum = Number(qtyRaw);
  const qtyError =
    qtyRaw !== '' &&
    (!Number.isFinite(qtyNum) || !Number.isInteger(qtyNum) || qtyNum < 1)
      ? 'Tổng số lượng phải là số nguyên dương (≥ 1).'
      : null;

  const blockNegativeKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['-', '+', 'e', 'E'].includes(e.key)) {
      e.preventDefault();
    }
  };

  const computeAutoQuantity = (
    nextDosage: string,
    nextSessions: string[],
    nextFrequency: string,
    nextDays: string,
  ): number | null => {
    const timesFromSessions = nextSessions.length;
    const freqMatch = nextFrequency.match(/(\d+)/);
    const timesPerDay =
      timesFromSessions > 0 ? timesFromSessions : freqMatch ? Number(freqMatch[1]) : 0;
    const days = Number(nextDays);
    return calcTotalQuantity({
      dosage: nextDosage,
      timesPerDay,
      durationDays: days,
    });
  };

  const applyAutoQuantity = (
    nextDosage: string,
    nextSessions: string[],
    nextFrequency: string,
    nextDays: string,
  ): { quantity?: string; quantityManual: boolean } => {
    const calc = computeAutoQuantity(
      nextDosage,
      nextSessions,
      nextFrequency,
      nextDays,
    );
    if (calc !== null) return { quantity: String(calc), quantityManual: false };
    if (!nextDosage.trim() || !nextFrequency.trim() || !nextDays.trim()) {
      return { quantity: '', quantityManual: false };
    }
    return { quantityManual: false };
  };

  const autoQuantity = computeAutoQuantity(
    drug.dosage,
    sessions,
    drug.frequency,
    drug.durationDays,
  );

  const toggleSession = (session: string) => {
    if (isKeep) return;
    onChange((prev) => {
      const current = prev.sessions ?? parseSessionsFromFrequency(prev.frequency);
      const nextSessions = current.includes(session)
        ? current.filter((s) => s !== session)
        : SESSION_OPTIONS.filter((s) => s === session || current.includes(s));
      const nextFrequency =
        nextSessions.length > 0
          ? `${nextSessions.length} lần/ngày (${nextSessions.join(', ')})`
          : '';
      return {
        ...prev,
        sessions: nextSessions,
        frequency: nextFrequency,
        ...applyAutoQuantity(
          prev.dosage,
          nextSessions,
          nextFrequency,
          prev.durationDays,
        ),
      };
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-700">
          Thuốc #{index + 1}
          {drug.changeType === 'KEEP' && ' · Giữ nguyên'}
          {drug.changeType === 'DOSE_CHANGED' && ' · Đổi liều'}
        </span>
        {canRemove && (
          <Button type="button" size="icon-sm" variant="ghost" onClick={onRemove}>
            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
          </Button>
        )}
      </div>

      <fieldset className="space-y-3">
        {/* Dòng 1: Thuốc */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Thuốc
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className="space-y-1"
              onBlur={() => onFieldBlur?.('medicationName')}
            >
              <div className="flex items-center gap-0.5">
                <Label htmlFor={`rx-${index}-name`} className="text-xs">
                  Tên thuốc
                </Label>
                {showRequiredMarks && (
                  <span aria-hidden="true" className="text-rose-600 text-xs font-bold">*</span>
                )}
              </div>
              {renderNameInput ? (
                renderNameInput({
                  id: `rx-${index}-name`,
                  disabled: isFromOngoing,
                  value: drug.medicationName,
                })
              ) : (
                <DrugSearchInput
                  id={`rx-${index}-name`}
                  disabled={isFromOngoing}
                  value={drug.medicationName}
                  onChangeText={(val) =>
                    onChange((d) => ({ ...d, medicationName: val }))
                  }
                  onSelect={(selected) =>
                    onChange((d) => ({
                      ...d,
                      drugCatalogItemId: selected.drugCatalogItemId,
                      medicationCode: selected.medicationCode,
                      medicationName: selected.medicationName,
                      activeIngredient: selected.activeIngredient,
                      medicationType:
                        d.changeType === 'NEW'
                          ? inferMedicationType(selected.activeIngredient)
                          : d.medicationType,
                      strength: selected.strength,
                      unit: selected.unit,
                    }))
                  }
                />
              )}
              {fieldErrors?.medicationName && (
                <p className="text-[11px] font-medium text-rose-600">
                  {fieldErrors.medicationName}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor={`rx-${index}-ingredient`} className="text-xs">
                Hoạt chất
              </Label>
              <Input
                id={`rx-${index}-ingredient`}
                disabled={isFromOngoing}
                placeholder="Hoạt chất (INN)"
                value={drug.activeIngredient}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange((d) => ({
                    ...d,
                    activeIngredient: val,
                    medicationType:
                      d.changeType === 'NEW'
                        ? inferMedicationType(val)
                        : d.medicationType,
                  }));
                }}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor={`rx-${index}-strength`} className="text-xs">
                Hàm lượng
              </Label>
              <Input
                id={`rx-${index}-strength`}
                disabled={isFromOngoing}
                placeholder="Hàm lượng (500mg)"
                value={drug.strength}
                onChange={(e) => onChange((d) => ({ ...d, strength: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-0.5">
                <Label htmlFor={`rx-${index}-route`} className="text-xs">
                  Đường dùng
                </Label>
                {showRequiredMarks && (
                  <span aria-hidden="true" className="text-rose-600 text-xs font-bold">*</span>
                )}
              </div>
              <select
                id={`rx-${index}-route`}
                aria-label={`Đường dùng ${index + 1}`}
                disabled={isFromOngoing}
                value={selectRouteValue}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'Khác') {
                    setCustomRouteMode(true);
                    onChange((d) => ({
                      ...d,
                      administrationRoute: STANDARD_ROUTES.includes(
                        d.administrationRoute as (typeof STANDARD_ROUTES)[number],
                      )
                        ? ''
                        : d.administrationRoute,
                    }));
                  } else {
                    setCustomRouteMode(false);
                    onChange((d) => ({ ...d, administrationRoute: val }));
                  }
                }}
                onBlur={() => {
                  if (!customRouteMode) onFieldBlur?.('administrationRoute');
                }}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 py-0 text-sm leading-9 disabled:opacity-60"
              >
                <option value="">-- Đường dùng --</option>
                <option value="Uống">Uống</option>
                <option value="Tiêm">Tiêm</option>
                <option value="Bôi">Bôi</option>
                <option value="Nhỏ">Nhỏ</option>
                <option value="Khác">Khác</option>
              </select>
              {customRouteMode && (
                <Input
                  id={`rx-${index}-route-custom`}
                  disabled={isFromOngoing}
                  maxLength={50}
                  placeholder="Nhập đường dùng (VD: Khí dung, Đặt...)"
                  value={drug.administrationRoute}
                  onChange={(e) =>
                    onChange((d) => ({
                      ...d,
                      administrationRoute: e.target.value,
                    }))
                  }
                  onBlur={() => onFieldBlur?.('administrationRoute')}
                  className="mt-1.5"
                />
              )}
              {fieldErrors?.administrationRoute && (
                <p className="text-[11px] font-medium text-rose-600">
                  {fieldErrors.administrationRoute}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor={`rx-${index}-unit`} className="text-xs">
                Đơn vị
              </Label>
              <Input
                id={`rx-${index}-unit`}
                disabled={isFromOngoing}
                placeholder="Đơn vị (viên)"
                value={drug.unit}
                onChange={(e) => onChange((d) => ({ ...d, unit: e.target.value }))}
              />
            </div>
          </div>
        </div>

        {/* Dòng 2: Cách dùng */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Cách dùng
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor={`rx-${index}-dosage`} className="text-xs whitespace-nowrap">
                Liều mỗi lần
              </Label>
              <Input
                id={`rx-${index}-dosage`}
                disabled={isKeep}
                aria-invalid={Boolean(dosageNegativeError)}
                placeholder="Liều dùng (1 viên, 1/2 viên)"
                value={drug.dosage}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange((d) => {
                    const currentSessions =
                      d.sessions ?? parseSessionsFromFrequency(d.frequency);
                    return {
                      ...d,
                      dosage: val,
                      ...applyAutoQuantity(
                        val,
                        currentSessions,
                        d.frequency,
                        d.durationDays,
                      ),
                    };
                  });
                }}
              />
              <FieldError message={dosageNegativeError} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`rx-${index}-days`} className="text-xs whitespace-nowrap">
                Số ngày
              </Label>
              <Input
                id={`rx-${index}-days`}
                type="number"
                min={1}
                max={90}
                aria-invalid={Boolean(daysError)}
                placeholder="Số ngày (1–90)"
                value={drug.durationDays}
                onKeyDown={blockNegativeKeys}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('-')) return;
                  onChange((d) => {
                    const currentSessions =
                      d.sessions ?? parseSessionsFromFrequency(d.frequency);
                    return {
                      ...d,
                      durationDays: val,
                      ...applyAutoQuantity(
                        d.dosage,
                        currentSessions,
                        d.frequency,
                        val,
                      ),
                    };
                  });
                }}
              />
              <FieldError message={daysError} />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`rx-${index}-quantity`} className="text-xs whitespace-nowrap">
                  Tổng số lượng
                </Label>
                {drug.quantityManual &&
                  autoQuantity !== null &&
                  String(autoQuantity) !== drug.quantity && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange((d) => ({
                          ...d,
                          quantity: String(autoQuantity),
                          quantityManual: false,
                        }))
                      }
                      className="text-[11px] font-medium text-teal-700 hover:underline whitespace-nowrap"
                    >
                      Tự tính ({autoQuantity})
                    </button>
                  )}
              </div>
              <Input
                id={`rx-${index}-quantity`}
                type="number"
                min={1}
                aria-invalid={Boolean(qtyError)}
                placeholder="Tổng số lượng"
                value={drug.quantity}
                onKeyDown={blockNegativeKeys}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('-')) return;
                  onChange((d) => ({
                    ...d,
                    quantity: val,
                    quantityManual: val.trim() !== '',
                  }));
                }}
              />
              <FieldError message={qtyError} />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor={`rx-${index}-frequency`} className="text-xs whitespace-nowrap">
                Số lần/ngày
              </Label>
              <div className="flex flex-wrap gap-1">
                {SESSION_OPTIONS.map((session) => {
                  const active = sessions.includes(session);
                  return (
                    <Button
                      key={session}
                      type="button"
                      size="sm"
                      variant={active ? 'default' : 'outline'}
                      disabled={isKeep}
                      aria-pressed={active}
                      className="h-6 px-2.5 text-[11px]"
                      onClick={() => toggleSession(session)}
                    >
                      {session}
                    </Button>
                  );
                })}
              </div>
            </div>
            <Input
              id={`rx-${index}-frequency`}
              readOnly
              disabled={isKeep}
              className="bg-slate-50 cursor-default"
              placeholder="Chọn các buổi uống ở nút bên trên (Sáng / Trưa / Chiều / Tối)"
              value={drug.frequency}
            />
          </div>
        </div>
      </fieldset>

      {conflicts.length > 0 && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-800 font-medium">
          Cảnh báo xung đột dị ứng:{' '}
          {conflicts.map((c) => `${c.allergenName} (${c.severity})`).join(', ')}
        </div>
      )}
    </div>
  );
}
