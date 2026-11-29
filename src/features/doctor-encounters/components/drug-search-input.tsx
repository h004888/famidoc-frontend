'use client';

import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { drugCatalogApi, type DrugCatalogItem } from '@/lib/api/drug-catalog.api';
import { notifyApiError } from '@/lib/api/error-handler';
import { FieldError } from './form-field';

export interface SelectedCatalogDrug {
  drugCatalogItemId: string;
  medicationCode: string;
  medicationName: string;
  activeIngredient: string;
  strength: string;
  unit: string;
}

export function DrugSearchInput({
  id,
  disabled,
  value,
  placeholder = 'Tên thuốc',
  onChangeText,
  onSelect,
}: {
  id?: string;
  disabled?: boolean;
  value: string;
  placeholder?: string;
  onChangeText: (text: string) => void;
  onSelect: (drug: SelectedCatalogDrug) => void;
}) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<DrugCatalogItem[]>([]);
  const [searched, setSearched] = useState(false);
  const [open, setOpen] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  const [manualName, setManualName] = useState('');
  const [manualIngredient, setManualIngredient] = useState('');
  const [manualStrength, setManualStrength] = useState('');
  const [manualForm, setManualForm] = useState('');
  const [manualUnit, setManualUnit] = useState('');
  const [manualErrors, setManualErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const triggerSearch = (q: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const trimmed = q.trim();
    if (!trimmed) {
      setResults([]);
      setSearched(false);
      setOpen(false);
      return;
    }
    timerRef.current = setTimeout(async () => {
      try {
        const list = await drugCatalogApi.search(trimmed);
        setResults(list);
        setSearched(true);
        setOpen(true);
      } catch {
        setResults([]);
        setSearched(false);
      }
    }, 300);
  };

  const handleSelectItem = (item: DrugCatalogItem) => {
    const selected: SelectedCatalogDrug = {
      drugCatalogItemId: item.id,
      medicationCode: item.status === 'ACTIVE' ? item.registrationNumber ?? '' : '',
      medicationName: item.brandName,
      activeIngredient: item.activeIngredient,
      strength: item.strength,
      unit: item.unit,
    };
    setQuery(item.brandName);
    setOpen(false);
    onSelect(selected);
  };

  const handleSaveManual = async () => {
    const errs: Record<string, string> = {};
    if (!manualName.trim()) errs.brandName = 'Vui lòng nhập tên thuốc.';
    if (!manualIngredient.trim()) errs.activeIngredient = 'Vui lòng nhập hoạt chất.';
    if (!manualStrength.trim()) errs.strength = 'Vui lòng nhập hàm lượng.';
    if (!manualForm.trim()) errs.dosageForm = 'Vui lòng nhập dạng bào chế.';
    if (!manualUnit.trim()) errs.unit = 'Vui lòng nhập đơn vị.';
    setManualErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const created = await drugCatalogApi.submitManual({
        brandName: manualName.trim(),
        activeIngredient: manualIngredient.trim(),
        strength: manualStrength.trim(),
        dosageForm: manualForm.trim(),
        unit: manualUnit.trim(),
      });
      toast.success('Đã thêm thuốc, đang chờ duyệt.');
      setShowManualForm(false);
      handleSelectItem(created);
    } catch (err) {
      notifyApiError(err, 'Không thể thêm thuốc mới.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-2">
      <Input
        id={id}
        disabled={disabled}
        placeholder={placeholder}
        value={query}
        onChange={(e) => {
          const val = e.target.value;
          setQuery(val);
          onChangeText(val);
          triggerSearch(val);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
      />

      {open && !disabled && (
        <div className="absolute z-30 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg max-h-60 overflow-auto">
          {results.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {results.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 flex items-center justify-between gap-2"
                    onClick={() => handleSelectItem(item)}
                  >
                    <span>
                      <strong className="text-slate-900">{item.brandName}</strong>{' '}
                      <span className="text-slate-600">
                        {item.strength} · {item.dosageForm}
                      </span>
                    </span>
                    {item.status === 'PENDING_REVIEW' && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Chờ duyệt
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            searched && (
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-xs font-medium text-teal-800 hover:bg-teal-50"
                onClick={() => {
                  setOpen(false);
                  setManualName(query.trim());
                  setShowManualForm(true);
                }}
              >
                Không tìm thấy &quot;{query.trim()}&quot; — Thêm thuốc ngoài danh mục
              </button>
            )
          )}
        </div>
      )}

      {showManualForm && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
          <p className="text-xs font-bold text-slate-900">Thêm thuốc ngoài danh mục</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor={`${id}-manual-name`} className="text-xs">
                Tên thuốc mới *
              </Label>
              <Input
                id={`${id}-manual-name`}
                aria-invalid={Boolean(manualErrors.brandName)}
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
              />
              <FieldError message={manualErrors.brandName} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-manual-ing`} className="text-xs">
                Hoạt chất *
              </Label>
              <Input
                id={`${id}-manual-ing`}
                aria-invalid={Boolean(manualErrors.activeIngredient)}
                value={manualIngredient}
                onChange={(e) => setManualIngredient(e.target.value)}
              />
              <FieldError message={manualErrors.activeIngredient} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-manual-str`} className="text-xs">
                Hàm lượng *
              </Label>
              <Input
                id={`${id}-manual-str`}
                aria-invalid={Boolean(manualErrors.strength)}
                value={manualStrength}
                onChange={(e) => setManualStrength(e.target.value)}
              />
              <FieldError message={manualErrors.strength} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-manual-form`} className="text-xs">
                Dạng bào chế *
              </Label>
              <Input
                id={`${id}-manual-form`}
                aria-invalid={Boolean(manualErrors.dosageForm)}
                value={manualForm}
                onChange={(e) => setManualForm(e.target.value)}
              />
              <FieldError message={manualErrors.dosageForm} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-manual-unit`} className="text-xs">
                Đơn vị *
              </Label>
              <Input
                id={`${id}-manual-unit`}
                aria-invalid={Boolean(manualErrors.unit)}
                value={manualUnit}
                onChange={(e) => setManualUnit(e.target.value)}
              />
              <FieldError message={manualErrors.unit} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowManualForm(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={() => void handleSaveManual()}
            >
              Lưu thuốc mới
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
