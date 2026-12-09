'use client';

import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { drugCatalogApi, type DrugCatalogItem } from '@/lib/api/drug-catalog.api';
import { notifyApiError } from '@/lib/api/error-handler';
import { FieldError, RequiredLabel } from './form-field';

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
  const [manualTouched, setManualTouched] = useState<Record<string, boolean>>({});
  const [manualSubmitted, setManualSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const manualFields = [
    {
      key: 'brandName',
      inputId: `${id}-manual-name`,
      label: 'Tên thuốc mới',
      value: manualName,
      setValue: setManualName,
      requiredMessage: 'Vui lòng nhập tên thuốc.',
    },
    {
      key: 'activeIngredient',
      inputId: `${id}-manual-ing`,
      label: 'Hoạt chất',
      value: manualIngredient,
      setValue: setManualIngredient,
      requiredMessage: 'Vui lòng nhập hoạt chất.',
    },
    {
      key: 'strength',
      inputId: `${id}-manual-str`,
      label: 'Hàm lượng',
      value: manualStrength,
      setValue: setManualStrength,
      requiredMessage: 'Vui lòng nhập hàm lượng.',
    },
    {
      key: 'dosageForm',
      inputId: `${id}-manual-form`,
      label: 'Dạng bào chế',
      value: manualForm,
      setValue: setManualForm,
      requiredMessage: 'Vui lòng nhập dạng bào chế.',
    },
    {
      key: 'unit',
      inputId: `${id}-manual-unit`,
      label: 'Đơn vị',
      value: manualUnit,
      setValue: setManualUnit,
      requiredMessage: 'Vui lòng nhập đơn vị.',
    },
  ] as const;

  type ManualFieldKey = (typeof manualFields)[number]['key'];

  const markManualTouched = (field: ManualFieldKey) =>
    setManualTouched((prev) => ({ ...prev, [field]: true }));

  const getManualError = (
    field: (typeof manualFields)[number],
  ): string | undefined => {
    if (!manualTouched[field.key] && !manualSubmitted) return undefined;
    return !field.value.trim() ? field.requiredMessage : undefined;
  };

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
    setManualSubmitted(true);
    const hasError = manualFields.some((f) => !f.value.trim());
    if (hasError) return;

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
                  setManualTouched({});
                  setManualSubmitted(false);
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
            {manualFields.map((field) => {
              const err = getManualError(field);
              return (
                <div key={field.key} className="space-y-1">
                  <RequiredLabel htmlFor={field.inputId} className="text-xs">
                    {field.label}
                  </RequiredLabel>
                  <Input
                    id={field.inputId}
                    aria-invalid={Boolean(err)}
                    value={field.value}
                    onChange={(e) => field.setValue(e.target.value)}
                    onBlur={() => markManualTouched(field.key)}
                  />
                  <FieldError message={err} />
                </div>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setShowManualForm(false);
                setManualTouched({});
                setManualSubmitted(false);
              }}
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
