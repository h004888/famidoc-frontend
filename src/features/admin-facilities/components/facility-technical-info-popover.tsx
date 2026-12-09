'use client';

import React from 'react';
import { Check, Copy, MoreHorizontal, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

const VN_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/**
 * VAL-CREATEDAT-FE-01: `dd/MM/yyyy lúc HH:mm:ss` theo Asia/Ho_Chi_Minh.
 * ERR-CREATEDAT-FE-01: giá trị không hợp lệ → "Chưa rõ".
 */
export function formatCreatedAtDetail(value?: string | null): string {
  if (!value) return 'Chưa rõ';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa rõ';

  const parts = VN_FORMATTER.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  const day = pick('day');
  const month = pick('month');
  const year = pick('year');
  // en-GB + hour12:false có thể trả "24" cho 00 giờ, chuẩn hóa về "00".
  const rawHour = pick('hour');
  const hour = rawHour === '24' ? '00' : rawHour;
  if (!day || !month || !year || !hour) return 'Chưa rõ';
  return `${day}/${month}/${year} lúc ${hour}:${pick('minute')}:${pick('second')}`;
}

/** ERR-COPYUUID-FE-01: che lỗi Clipboard API thành toast hướng dẫn thủ công. */
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // rơi xuống fallback bên dưới
  }

  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export interface FacilityTechnicalInfoPopoverProps {
  facilityId: string;
  createdAt?: string | null;
}

/**
 * Popover P2 (BR-POPOVER-01): ẩn UUID đầy đủ + thời điểm tạo tới từng giây khỏi bảng chính.
 * Tối đa 2 tầng ẩn, đóng bằng [x] / Escape / bấm ra ngoài và trả focus về nút `[...]`.
 */
export function FacilityTechnicalInfoPopover({
  facilityId,
  createdAt,
}: FacilityTechnicalInfoPopoverProps) {
  const [copied, setCopied] = React.useState(false);
  const resetTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  const handleCopy = async () => {
    const ok = await copyToClipboard(facilityId);
    if (!ok) {
      toast.error(
        'Không thể tự động sao chép, vui lòng bôi đen để sao chép thủ công',
      );
      return;
    }
    setCopied(true);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Thông tin kỹ thuật & mã tham chiếu"
          title="Thông tin kỹ thuật & mã tham chiếu"
          className="min-h-11 min-w-11 shrink-0 cursor-pointer rounded-lg border-slate-200 bg-white px-2 text-slate-500 shadow-none hover:bg-slate-50 hover:text-slate-800 md:min-h-0 md:min-w-0 md:h-8 md:w-8"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(20rem,calc(100vw-2rem))] space-y-3 rounded-xl border-slate-200 p-4 shadow-lg"
      >
        <div className="flex items-start justify-between gap-2">
          <h4 className="text-xs font-bold text-slate-900">
            Thông tin kỹ thuật &amp; mã tham chiếu
          </h4>
          <PopoverClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Đóng thông tin kỹ thuật"
              className="cursor-pointer text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </PopoverClose>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-600">
            Mã định danh hệ thống (UUID)
          </p>
          <div className="flex items-center gap-2">
            <code
              className="min-w-0 flex-1 select-all overflow-x-auto rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] tracking-wide tabular-nums text-slate-800"
              title={facilityId}
            >
              {facilityId || 'Chưa rõ'}
            </code>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={handleCopy}
              aria-label="Sao chép mã định danh hệ thống"
              className="shrink-0 cursor-pointer rounded-md border-slate-200 text-[11px] font-semibold"
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              {copied ? 'Đã sao chép' : 'Sao chép'}
            </Button>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-slate-600">
            Thời điểm tạo tài khoản
          </p>
          <p className="text-xs tabular-nums text-slate-800">
            {formatCreatedAtDetail(createdAt)}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
