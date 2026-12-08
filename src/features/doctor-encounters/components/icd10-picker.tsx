'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { icd10Api, type Icd10Item } from '@/lib/api/icd10.api';
import { cn } from '@/lib/utils';

export interface Icd10PickerProps {
  value: Pick<Icd10Item, 'code' | 'nameVi'> | null;
  onChange: (item: Icd10Item) => void;
  primaryOnly?: boolean;
  excludeCodes?: string[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
}

function formatSelection(value: Pick<Icd10Item, 'code' | 'nameVi'> | null): string {
  return value ? `${value.code} — ${value.nameVi}` : '';
}

export function Icd10Picker({
  value,
  onChange,
  primaryOnly = false,
  excludeCodes,
  placeholder = 'Tìm mã hoặc tên bệnh ICD-10 (VD: I10, tăng huyết áp)...',
  disabled = false,
  id,
}: Icd10PickerProps) {
  const [query, setQuery] = useState(() => formatSelection(value));
  const [results, setResults] = useState<Icd10Item[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isUserEditingRef = useRef(false);
  const lastPropValueRef = useRef(value);

  useEffect(() => {
    if (value !== lastPropValueRef.current) {
      lastPropValueRef.current = value;
      isUserEditingRef.current = false;
      setQuery(formatSelection(value));
      setOpen(false);
    }
  }, [value]);

  useEffect(() => {
    if (!isUserEditingRef.current) {
      return;
    }

    const trimmed = query.trim();
    if (trimmed.length < 1) {
      setResults([]);
      setLoading(false);
      setError(null);
      setOpen(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const items = await icd10Api.search(
          { q: trimmed, primaryOnly, limit: 20 },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setResults(items);
          setOpen(true);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error && err.message
              ? err.message
              : 'Không thể tra cứu mã ICD-10.',
          );
          setResults([]);
          setOpen(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, primaryOnly]);

  const excludedSet = useMemo(
    () => new Set((excludeCodes ?? []).map((code) => code.trim().toUpperCase())),
    [excludeCodes],
  );

  const visibleResults = useMemo(
    () => results.filter((item) => !excludedSet.has(item.code.toUpperCase())),
    [results, excludedSet],
  );

  const handleSelect = (item: Icd10Item) => {
    if (primaryOnly && !item.allowedAsPrimary) {
      return;
    }
    isUserEditingRef.current = false;
    setQuery(formatSelection(item));
    setOpen(false);
    onChange(item);
  };

  return (
    <div className="relative w-full">
      <Input
        id={id}
        type="text"
        value={query}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(event) => {
          isUserEditingRef.current = true;
          setQuery(event.target.value);
        }}
        onFocus={() => {
          if (visibleResults.length > 0 && isUserEditingRef.current) {
            setOpen(true);
          }
        }}
      />

      {open && (
        <div
          role="listbox"
          className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {loading && (
            <div className="px-3 py-2 text-xs text-muted-foreground">
              Đang tìm mã ICD-10...
            </div>
          )}

          {!loading && error && (
            <div className="px-3 py-2 text-xs text-destructive">{error}</div>
          )}

          {!loading && !error && visibleResults.length === 0 && (
            <div className="px-3 py-2 text-xs text-muted-foreground">
              Không tìm thấy mã ICD-10 phù hợp.
            </div>
          )}

          {!loading &&
            !error &&
            visibleResults.map((item) => {
              const blockedAsPrimary = primaryOnly && !item.allowedAsPrimary;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={value?.code === item.code}
                  aria-disabled={blockedAsPrimary}
                  disabled={blockedAsPrimary}
                  onClick={() => handleSelect(item)}
                  className={cn(
                    'flex w-full items-start justify-between gap-2 rounded-sm px-3 py-2 text-left text-sm transition-colors',
                    blockedAsPrimary
                      ? 'cursor-not-allowed opacity-55 text-muted-foreground'
                      : 'hover:bg-accent hover:text-accent-foreground',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">
                      {item.code} — {item.nameVi}
                    </div>
                    {blockedAsPrimary && (
                      <div className="mt-0.5 text-xs text-amber-700">
                        Chỉ dùng làm bệnh kèm theo
                      </div>
                    )}
                  </div>
                  {item.longTermEligible && (
                    <Badge variant="secondary" className="shrink-0 text-[11px]">
                      Kê tới 90 ngày
                    </Badge>
                  )}
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}
