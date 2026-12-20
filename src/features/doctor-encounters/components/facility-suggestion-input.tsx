'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown, MapPin } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { publicApi, type PublicFacilityDto } from '@/lib/api/public.api';

const FACILITY_FETCH_LIMIT = 50;
const REAL_FACILITY_PREFIX = /^(bệnh viện|phòng khám|trung tâm|viện|hospital|clinic)\b/i;
const TEST_OR_JUNK_PATTERN = /(\bqa\b|\bautotest\b|\bdemo\b|@|^[a-z0-9]{1,5}$)/i;

function normalizeVietnamese(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function getFacilityDisplayName(facility: PublicFacilityDto): string {
  return (facility.facilityName || facility.name || facility.facility_name || '').trim();
}

function scoreFacilitySuggestion(facility: PublicFacilityDto): number {
  const name = getFacilityDisplayName(facility);
  if (!name) return -100;
  if (TEST_OR_JUNK_PATTERN.test(name)) return -10;
  if (REAL_FACILITY_PREFIX.test(name)) return 10;
  return 0;
}

/**
 * Ô nhập có gợi ý danh sách bệnh viện / cơ sở y tế đang hoạt động từ CSDL,
 * đồng thời vẫn cho phép bác sĩ gõ tự do (ví dụ thêm chuyên khoa hoặc cơ sở ngoài hệ thống).
 */
export function FacilitySuggestionInput({
  id,
  inputRef,
  value,
  ariaInvalid,
  placeholder,
  disabled,
  onChange,
  onBlur,
}: {
  id?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  value: string;
  ariaInvalid?: boolean;
  placeholder?: string;
  disabled?: boolean;
  onChange: (nextValue: string) => void;
  onBlur?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [facilities, setFacilities] = useState<PublicFacilityDto[]>([]);
  const [hasLoadedInitial, setHasLoadedInitial] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadFacilities = useCallback(async (search?: string) => {
    setLoading(true);
    try {
      const list = await publicApi.getFacilities({
        limit: FACILITY_FETCH_LIMIT,
        ...(search?.trim() ? { search: search.trim() } : {}),
      });
      setFacilities(Array.isArray(list) ? list : []);
      if (!search?.trim()) {
        setHasLoadedInitial(true);
      }
    } catch {
      if (!search?.trim()) {
        setFacilities([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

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

  const suggestions = useMemo(() => {
    const seen = new Set<string>();
    const deduped: PublicFacilityDto[] = [];
    for (const item of facilities) {
      const name = getFacilityDisplayName(item);
      if (!name || TEST_OR_JUNK_PATTERN.test(name)) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(item);
    }

    const sorted = [...deduped].sort((a, b) => {
      const diff = scoreFacilitySuggestion(b) - scoreFacilitySuggestion(a);
      if (diff !== 0) return diff;
      return getFacilityDisplayName(a).localeCompare(
        getFacilityDisplayName(b),
        'vi',
      );
    });

    const queryNorm = normalizeVietnamese(value);
    const filtered = queryNorm
      ? sorted.filter((item) => {
          const nameNorm = normalizeVietnamese(getFacilityDisplayName(item));
          const addrNorm = normalizeVietnamese(item.address || '');
          return nameNorm.includes(queryNorm) || addrNorm.includes(queryNorm);
        })
      : sorted;

    return filtered.slice(0, 12);
  }, [facilities, value]);

  const handleOpen = () => {
    if (disabled) return;
    setOpen(true);
    setHighlightIndex(-1);
    if (!hasLoadedInitial) {
      void loadFacilities();
    }
  };

  const handleSelect = (facility: PublicFacilityDto) => {
    const name = getFacilityDisplayName(facility);
    if (!name) return;
    onChange(name);
    setOpen(false);
    setHighlightIndex(-1);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    onChange(next);
    setOpen(true);
    setHighlightIndex(-1);

    if (facilities.length >= FACILITY_FETCH_LIMIT) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        void loadFacilities(next);
      }, 250);
    } else if (!hasLoadedInitial) {
      void loadFacilities();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        prev < suggestions.length - 1 ? prev + 1 : 0,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        prev > 0 ? prev - 1 : suggestions.length - 1,
      );
    } else if (e.key === 'Enter' && highlightIndex >= 0) {
      e.preventDefault();
      const target = suggestions[highlightIndex];
      if (target) handleSelect(target);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-invalid={ariaInvalid}
          autoComplete="off"
          disabled={disabled}
          value={value}
          onFocus={handleOpen}
          onChange={handleInputChange}
          onBlur={() => {
            setOpen(false);
            onBlur?.();
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="pr-8"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label="Hiện gợi ý cơ sở y tế"
          onMouseDown={(e) => {
            e.preventDefault();
            if (open) {
              setOpen(false);
            } else {
              inputRef?.current?.focus();
              handleOpen();
            }
          }}
          className="absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400 hover:text-slate-600 disabled:pointer-events-none"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {open &&
        !disabled &&
        (loading || suggestions.length > 0 || value.trim().length > 0) && (
        <div
          role="listbox"
          aria-label="Danh sách bệnh viện và cơ sở y tế gợi ý"
          className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {loading && suggestions.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-500">
              Đang tải danh sách bệnh viện...
            </div>
          ) : (
            suggestions.map((facility, idx) => {
              const name = getFacilityDisplayName(facility);
              const isHighlighted = idx === highlightIndex;
              return (
                <button
                  key={facility.id || `${name}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(facility);
                  }}
                  className={`flex w-full items-start gap-2 px-3 py-2 text-left text-xs transition-colors ${
                    isHighlighted
                      ? 'bg-teal-50 text-teal-950'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Building2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate">
                      {name}
                    </div>
                    {facility.address && (
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 truncate">
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{facility.address}</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
          {value.trim().length > 0 &&
            !suggestions.some(
              (f) =>
                getFacilityDisplayName(f).toLowerCase() ===
                value.trim().toLowerCase(),
            ) && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(value.trim());
                  setOpen(false);
                  setHighlightIndex(-1);
                }}
                className="flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-xs font-medium text-teal-800 hover:bg-teal-50"
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Sử dụng: &ldquo;{value.trim()}&rdquo;
                </span>
              </button>
            )}
        </div>
      )}
    </div>
  );
}
