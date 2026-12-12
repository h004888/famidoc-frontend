'use client';

import { useState } from 'react';
import { CheckCircle2, LifeBuoy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  technicalIssuesApi,
  type TechnicalIssueArea,
  type TechnicalIssueItem,
} from '@/lib/api/technical-issues.api';
import {
  TECHNICAL_ISSUE_AREA_LABELS,
  TECHNICAL_ISSUE_TYPE_OPTIONS,
} from '../technical-issue-labels';

export interface ReportIssueButtonProps {
  area: TechnicalIssueArea;
  encounterId?: string | null;
  /** Loại lỗi chọn sẵn (ví dụ SAVE_FAILED khi lưu hồ sơ thất bại). */
  defaultIssueType?: string;
  /** Mô tả điền sẵn (ví dụ thông báo lỗi người dùng vừa gặp). */
  defaultDescription?: string;
  /** Thu thập ngữ cảnh kỹ thuật tại thời điểm bấm gửi. Không đưa nội dung bệnh án vào đây. */
  getContext?: () => Record<string, string | number | boolean | null>;
  label?: string;
  compact?: boolean;
  className?: string;
}

function browserContext(): Record<string, string> {
  if (typeof navigator === 'undefined') return {};
  return {
    userAgent: navigator.userAgent.slice(0, 200),
    online: String(navigator.onLine),
    page: typeof window !== 'undefined' ? window.location.pathname.slice(0, 120) : '',
  };
}

/**
 * Nút "Báo lỗi kỹ thuật" gắn ngay tại nơi gặp lỗi (gọi video, chat, lưu hồ sơ).
 * Gửi thẳng cho Admin; sau khi gửi hiển thị trạng thái "đang chờ nền tảng xử lý".
 */
export function ReportIssueButton({
  area,
  encounterId,
  defaultIssueType,
  defaultDescription = '',
  getContext,
  label = 'Báo lỗi kỹ thuật',
  compact = false,
  className,
}: ReportIssueButtonProps) {
  const options = TECHNICAL_ISSUE_TYPE_OPTIONS[area];
  const [open, setOpen] = useState(false);
  const [issueType, setIssueType] = useState(defaultIssueType ?? options[0].value);
  const [description, setDescription] = useState(defaultDescription);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<TechnicalIssueItem | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setError('');
      if (!sent) {
        setIssueType(defaultIssueType ?? options[0].value);
        setDescription(defaultDescription);
      }
    }
  }

  async function submit() {
    const text = description.trim();
    if (text.length < 10) {
      setError('Vui lòng mô tả lỗi tối thiểu 10 ký tự để nền tảng xử lý nhanh hơn.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const created = await technicalIssuesApi.create({
        area,
        issueType,
        description: text,
        ...(encounterId ? { encounterId } : {}),
        context: { ...browserContext(), ...(getContext?.() ?? {}) },
      });
      setSent(created);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không gửi được báo lỗi. Vui lòng thử lại.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {sent ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={className}
          onClick={() => handleOpenChange(true)}
          title={`Mã báo lỗi ${sent.reportCode}`}
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600 sm:mr-1.5" />
          <span className={compact ? 'sr-only' : 'hidden sm:inline'}>
            Đã báo lỗi, chờ nền tảng xử lý
          </span>
        </Button>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={className}
          onClick={() => handleOpenChange(true)}
          aria-label={label}
          title={label}
        >
          <LifeBuoy className="h-4 w-4 sm:mr-1.5" />
          <span className={compact ? 'sr-only' : 'hidden sm:inline'}>{label}</span>
        </Button>
      )}

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {sent ? 'Đã gửi báo lỗi cho nền tảng' : `Báo lỗi kỹ thuật – ${TECHNICAL_ISSUE_AREA_LABELS[area]}`}
            </DialogTitle>
            <DialogDescription>
              {sent
                ? 'Ban quản trị FamiDoc đã nhận thông báo.'
                : 'Báo cáo được gửi thẳng cho Ban quản trị FamiDoc để khắc phục.'}
            </DialogDescription>
          </DialogHeader>

          {sent ? (
            <div className="space-y-3 text-sm" role="status">
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                {sent.duplicate
                  ? `Bạn đã báo lỗi này gần đây (mã ${sent.reportCode}). Nền tảng đang tiếp nhận, không cần gửi lại.`
                  : `Mã báo lỗi ${sent.reportCode}. Nền tảng đang chờ xử lý và khắc phục lỗi này.`}
              </p>
              <p className="text-slate-600">
                Bạn sẽ nhận thông báo trên FamiDoc khi nền tảng bắt đầu xử lý và khi đã khắc phục
                xong. Trong lúc chờ, bạn có thể thử kết nối lại hoặc dùng cách liên lạc khác với
                người còn lại.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="issue-type">Bạn gặp lỗi gì?</Label>
                <select
                  id="issue-type"
                  className="block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                  value={issueType}
                  onChange={(event) => setIssueType(event.target.value)}
                >
                  {options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="issue-description">Mô tả ngắn</Label>
                <Textarea
                  id="issue-description"
                  rows={4}
                  maxLength={1000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Ví dụ: Tôi bật micro nhưng bác sĩ không nghe được từ đầu buổi."
                />
                <p className="text-[11px] text-slate-500">
                  Hệ thống tự đính kèm thông tin kỹ thuật (trình duyệt, trạng thái kết nối). Không
                  gửi nội dung bệnh án.
                </p>
              </div>
              {error && (
                <p role="alert" className="text-xs text-rose-600">
                  {error}
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            {sent ? (
              <Button type="button" onClick={() => setOpen(false)}>
                Đóng
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
                  Hủy
                </Button>
                <Button type="button" onClick={() => void submit()} disabled={busy}>
                  {busy ? 'Đang gửi...' : 'Gửi cho Admin'}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
