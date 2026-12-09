'use client';

import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { reformatAmountInput } from '../lib/pricing-rules';

/** Form input phụ thu dưới dạng chuỗi đang hiển thị trên ô nhập. */
export type RateForm = { homeVisitVnd: string; videoVnd: string };

export interface RateRowProps {
  id: string;
  label: string;
  /** Danh mục hạng con (từ DB) hiển thị dưới nhãn; rỗng thì không render. */
  details?: string;
  value: RateForm;
  base?: boolean;
  /** Dòng mức cơ bản: khóa 0, không cho sửa. */
  locked?: boolean;
  /** Câu lỗi inline của từng ô; hợp lệ thì không render. */
  homeError?: string | null;
  videoError?: string | null;
  onChange: (next: RateForm) => void;
}

export function RateRow({
  id,
  label,
  details,
  value,
  base,
  locked,
  homeError,
  videoError,
  onChange,
}: RateRowProps) {
  const inputClassName = (hasError: boolean) =>
    hasError ? 'border-red-500 focus-visible:ring-red-200' : undefined;
  return (
    <div className="grid grid-cols-1 gap-3 border-b border-slate-100 py-3 last:border-0 sm:grid-cols-[1fr_140px_140px] sm:items-center">
      <div>
        <p className="text-sm font-medium text-slate-900">
          {label}
          {base && (
            <Badge variant="outline" className="ml-2 text-[11px] font-normal">
              Mức cơ bản
            </Badge>
          )}
        </p>
        {details && <p className="text-xs text-slate-500">{details}</p>}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-home`} className="text-xs text-slate-500 sm:sr-only">
          Mỗi lượt khám tại nhà (đ)
        </Label>
        <Input
          id={`${id}-home`}
          inputMode="numeric"
          aria-label={`${label} – phụ thu mỗi lượt khám tại nhà`}
          aria-invalid={homeError ? true : undefined}
          disabled={locked}
          className={inputClassName(!!homeError)}
          value={locked ? '0' : value.homeVisitVnd}
          onChange={(e) => onChange({ ...value, homeVisitVnd: reformatAmountInput(e.target.value) })}
        />
        {homeError && <p className="text-xs text-red-600">{homeError}</p>}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-video`} className="text-xs text-slate-500 sm:sr-only">
          Mỗi lượt video (đ)
        </Label>
        <Input
          id={`${id}-video`}
          inputMode="numeric"
          aria-label={`${label} – phụ thu mỗi lượt tư vấn video`}
          aria-invalid={videoError ? true : undefined}
          disabled={locked}
          className={inputClassName(!!videoError)}
          value={locked ? '0' : value.videoVnd}
          onChange={(e) => onChange({ ...value, videoVnd: reformatAmountInput(e.target.value) })}
        />
        {videoError && <p className="text-xs text-red-600">{videoError}</p>}
      </div>
    </div>
  );
}
