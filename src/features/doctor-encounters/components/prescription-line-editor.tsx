'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { calcTotalQuantity } from '../lib/prescription-quantity';
import { DrugSearchInput } from './drug-search-input';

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
  durationDays: string;
  quantity: string;
  unit: string;
  changeType: 'NEW' | 'KEEP' | 'DOSE_CHANGED';
  sourceDetailId?: string;
  sessions?: string[];
  quantityManual?: boolean;
}

const SESSION_OPTIONS = ['Sáng', 'Trưa', 'Chiều', 'Tối'] as const;

export function PrescriptionLineEditor({
  index,
  drug,
  canRemove,
  conflicts,
  onChange,
  onRemove,
  renderNameInput,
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
}) {
  const isKeep = drug.changeType === 'KEEP';
  const sessions = drug.sessions ?? [];

  const recomputeQuantity = (
    nextDosage: string,
    nextSessions: string[],
    nextFrequency: string,
    nextDays: string,
    manual?: boolean,
  ): string | undefined => {
    if (manual) return undefined;
    const timesFromSessions = nextSessions.length;
    const freqMatch = nextFrequency.match(/(\d+)/);
    const timesPerDay =
      timesFromSessions > 0 ? timesFromSessions : freqMatch ? Number(freqMatch[1]) : 0;
    const days = Number(nextDays);
    const calc = calcTotalQuantity({
      dosage: nextDosage,
      timesPerDay,
      durationDays: days,
    });
    return calc !== null ? String(calc) : undefined;
  };

  const toggleSession = (session: string) => {
    if (isKeep) return;
    onChange((prev) => {
      const current = prev.sessions ?? [];
      const nextSessions = current.includes(session)
        ? current.filter((s) => s !== session)
        : SESSION_OPTIONS.filter((s) => s === session || current.includes(s));
      const nextFrequency =
        nextSessions.length > 0
          ? `${nextSessions.length} lần/ngày (${nextSessions.join(', ')})`
          : '';
      const nextQty = recomputeQuantity(
        prev.dosage,
        nextSessions,
        nextFrequency,
        prev.durationDays,
        prev.quantityManual,
      );
      return {
        ...prev,
        sessions: nextSessions,
        frequency: nextFrequency,
        ...(nextQty !== undefined ? { quantity: nextQty } : {}),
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
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Thuốc
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="space-y-1 sm:col-span-4">
              <Label htmlFor={`rx-${index}-name`} className="text-xs">
                Tên thuốc
              </Label>
              {renderNameInput ? (
                renderNameInput({
                  id: `rx-${index}-name`,
                  disabled: isKeep,
                  value: drug.medicationName,
                })
              ) : (
                <DrugSearchInput
                  id={`rx-${index}-name`}
                  disabled={isKeep}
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
            </div>
            <div className="space-y-1 sm:col-span-3">
              <Label htmlFor={`rx-${index}-ingredient`} className="text-xs">
                Hoạt chất
              </Label>
              <Input
                id={`rx-${index}-ingredient`}
                disabled={isKeep}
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
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={`rx-${index}-strength`} className="text-xs">
                Hàm lượng
              </Label>
              <Input
                id={`rx-${index}-strength`}
                disabled={isKeep}
                placeholder="Hàm lượng (500mg)"
                value={drug.strength}
                onChange={(e) => onChange((d) => ({ ...d, strength: e.target.value }))}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={`rx-${index}-route`} className="text-xs">
                Đường dùng
              </Label>
              <select
                id={`rx-${index}-route`}
                aria-label={`Đường dùng ${index + 1}`}
                disabled={isKeep}
                value={drug.administrationRoute}
                onChange={(e) =>
                  onChange((d) => ({ ...d, administrationRoute: e.target.value }))
                }
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 py-0 text-sm leading-9 disabled:opacity-60"
              >
                <option value="">-- Đường dùng --</option>
                <option value="Uống">Uống</option>
                <option value="Tiêm">Tiêm</option>
                <option value="Bôi">Bôi</option>
                <option value="Nhỏ">Nhỏ</option>
                <option value="Khác">Khác</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-1">
              <Label htmlFor={`rx-${index}-unit`} className="text-xs">
                Đơn vị
              </Label>
              <Input
                id={`rx-${index}-unit`}
                disabled={isKeep}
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
                placeholder="Liều dùng (1 viên)"
                value={drug.dosage}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange((d) => {
                    const nextQty = recomputeQuantity(
                      val,
                      d.sessions ?? [],
                      d.frequency,
                      d.durationDays,
                      d.quantityManual,
                    );
                    return {
                      ...d,
                      dosage: val,
                      ...(nextQty !== undefined ? { quantity: nextQty } : {}),
                    };
                  });
                }}
              />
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
                placeholder="Số ngày (1–90)"
                value={drug.durationDays}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange((d) => {
                    const nextQty = recomputeQuantity(
                      d.dosage,
                      d.sessions ?? [],
                      d.frequency,
                      val,
                      d.quantityManual,
                    );
                    return {
                      ...d,
                      durationDays: val,
                      ...(nextQty !== undefined ? { quantity: nextQty } : {}),
                    };
                  });
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`rx-${index}-quantity`} className="text-xs whitespace-nowrap">
                Tổng số lượng
              </Label>
              <Input
                id={`rx-${index}-quantity`}
                type="number"
                min={1}
                placeholder="Tổng số lượng"
                value={drug.quantity}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange((d) => ({
                    ...d,
                    quantity: val,
                    quantityManual: true,
                  }));
                }}
              />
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
              disabled={isKeep}
              placeholder="Tần suất (2 lần/ngày)"
              value={drug.frequency}
              onChange={(e) => {
                const val = e.target.value;
                onChange((d) => {
                  const nextQty = recomputeQuantity(
                    d.dosage,
                    d.sessions ?? [],
                    val,
                    d.durationDays,
                    d.quantityManual,
                  );
                  return {
                    ...d,
                    frequency: val,
                    ...(nextQty !== undefined ? { quantity: nextQty } : {}),
                  };
                });
              }}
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
