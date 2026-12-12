'use client';

import { useEffect, useState } from 'react';
import { matchingApi } from '@/lib/api/matching.api';

interface AreaOption {
  city: string;
  districts: string[];
}

interface FacilityAreaFieldsProps {
  idPrefix: string;
  provinceName: string;
  wardName: string;
  onChange: (next: { provinceName: string; wardName: string }) => void;
  errors?: { provinceName?: string; wardName?: string };
  disabled?: boolean;
}

/** Hai ô chọn Tỉnh/Thành phố và Phường/Xã theo danh mục hành chính của backend. */
export function FacilityAreaFields({
  idPrefix,
  provinceName,
  wardName,
  onChange,
  errors,
  disabled,
}: FacilityAreaFieldsProps) {
  const [areas, setAreas] = useState<AreaOption[]>([]);

  useEffect(() => {
    let cancelled = false;
    matchingApi
      .getMatchingOptions()
      .then((res) => {
        if (!cancelled && Array.isArray(res?.areas)) setAreas(res.areas);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Giữ giá trị đang lưu trong danh sách kể cả khi danh mục chưa tải xong.
  const withCurrent = (options: string[], current: string) =>
    current && !options.includes(current) ? [current, ...options] : options;
  const provinces = withCurrent(areas.map((area) => area.city), provinceName);
  const wards = withCurrent(areas.find((area) => area.city === provinceName)?.districts ?? [], wardName);

  const select = (
    key: 'provinceName' | 'wardName',
    label: string,
    value: string,
    options: string[],
    placeholder: string,
    onSelect: (next: string) => void,
    isDisabled?: boolean,
  ) => (
    <div className="space-y-1.5">
      <label htmlFor={`${idPrefix}-${key}`} className="block text-xs font-semibold text-slate-700">
        {label}
      </label>
      <select
        id={`${idPrefix}-${key}`}
        value={value}
        disabled={isDisabled}
        aria-invalid={Boolean(errors?.[key])}
        onChange={(e) => onSelect(e.target.value)}
        className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-xs text-slate-800 disabled:cursor-not-allowed disabled:bg-slate-100 sm:text-sm ${errors?.[key] ? 'border-rose-400' : 'border-slate-200'}`}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      {errors?.[key] && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {errors[key]}
        </p>
      )}
    </div>
  );

  return (
    <>
      {select(
        'provinceName',
        'Tỉnh / Thành phố',
        provinceName,
        provinces,
        '-- Chọn Tỉnh / Thành phố --',
        (next) => onChange({ provinceName: next, wardName: '' }),
        disabled,
      )}
      {select(
        'wardName',
        'Phường / Xã',
        wardName,
        wards,
        provinceName ? '-- Chọn Phường / Xã --' : 'Chọn Tỉnh/Thành trước',
        (next) => onChange({ provinceName, wardName: next }),
        disabled || !provinceName,
      )}
    </>
  );
}
