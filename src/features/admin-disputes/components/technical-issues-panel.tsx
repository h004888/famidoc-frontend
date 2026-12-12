'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  technicalIssuesApi,
  type TechnicalIssueItem,
  type TechnicalIssueStatus,
} from '@/lib/api/technical-issues.api';
import {
  TECHNICAL_ISSUE_AREA_LABELS,
  TECHNICAL_ISSUE_STATUS_LABELS,
  technicalIssueTypeLabel,
} from '@/features/technical-issues/technical-issue-labels';

const ROLE_LABELS: Record<string, string> = {
  FAMILY_REP: 'Gia đình',
  DOCTOR: 'Bác sĩ',
  HEALTHCARE_FACILITY: 'Cơ sở y tế',
};

const STATUS_STYLE: Record<TechnicalIssueStatus, string> = {
  OPEN: 'bg-rose-100 text-rose-800',
  IN_REVIEW: 'bg-amber-100 text-amber-800',
  RESOLVED: 'bg-emerald-100 text-emerald-800',
  CLOSED: 'bg-slate-100 text-slate-700',
};

function IssueDetail({
  issue,
  onChanged,
}: {
  issue: TechnicalIssueItem;
  onChanged: () => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const finished = issue.status === 'RESOLVED' || issue.status === 'CLOSED';

  async function update(status: 'IN_REVIEW' | 'RESOLVED' | 'CLOSED') {
    if (status !== 'IN_REVIEW' && note.trim().length < 10) {
      setError('Vui lòng nhập nội dung đã xử lý (tối thiểu 10 ký tự) để gửi lại cho người báo lỗi.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await technicalIssuesApi.updateStatus(issue.id, {
        status,
        ...(status !== 'IN_REVIEW' ? { note: note.trim() } : {}),
      });
      toast.success(
        status === 'IN_REVIEW'
          ? 'Đã tiếp nhận. Người báo lỗi được thông báo nền tảng đang xử lý.'
          : 'Đã gửi kết quả xử lý cho người báo lỗi.',
      );
      setNote('');
      onChanged();
    } catch (err) {
      setError(extractErrorMessage(err, 'Không cập nhật được trạng thái.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-4 text-sm">
      <p className="whitespace-pre-wrap break-words text-slate-800">{issue.description}</p>
      <dl className="grid gap-x-6 gap-y-1 text-xs text-slate-600 sm:grid-cols-2">
        {Object.entries(issue.context ?? {}).map(([key, value]) => (
          <div key={key} className="flex gap-2">
            <dt className="font-semibold">{key}:</dt>
            <dd className="break-all">{String(value)}</dd>
          </div>
        ))}
      </dl>
      {issue.resolutionNote && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          Đã xử lý: {issue.resolutionNote}
        </p>
      )}
      {issue.status !== 'CLOSED' && (
        <div className="space-y-2">
          {!finished && (
            <>
              <Label htmlFor={`issue-note-${issue.id}`} className="text-xs font-bold">
                Nội dung đã xử lý (gửi lại cho người báo lỗi)
              </Label>
              <Textarea
                id={`issue-note-${issue.id}`}
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </>
          )}
          {error && (
            <p role="alert" className="text-xs text-rose-600">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {issue.status === 'OPEN' && (
              <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void update('IN_REVIEW')}>
                Tiếp nhận xử lý
              </Button>
            )}
            {!finished && (
              <Button type="button" size="sm" disabled={busy} onClick={() => void update('RESOLVED')}>
                Đã khắc phục
              </Button>
            )}
            {issue.status === 'RESOLVED' && (
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void update('CLOSED')}>
                Đóng báo lỗi
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function TechnicalIssuesPanel({ initialIssueId }: { initialIssueId?: string | null }) {
  const [status, setStatus] = useState<TechnicalIssueStatus | ''>('');
  const [items, setItems] = useState<TechnicalIssueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(initialIssueId ?? null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const page = await technicalIssuesApi.list({ status: status || undefined, limit: 50 });
      setItems(page.items);
    } catch (err) {
      setLoadError(extractErrorMessage(err, 'Không tải được danh sách báo lỗi kỹ thuật.'));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="space-y-3" aria-label="Báo lỗi kỹ thuật">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">
          Lỗi gọi video, nhắn tin, lưu hồ sơ do gia đình, bác sĩ, cơ sở y tế báo trực tiếp.
        </p>
        <select
          aria-label="Trạng thái báo lỗi"
          className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold"
          value={status}
          onChange={(event) => setStatus(event.target.value as TechnicalIssueStatus | '')}
        >
          <option value="">Tất cả trạng thái</option>
          {(Object.keys(TECHNICAL_ISSUE_STATUS_LABELS) as TechnicalIssueStatus[]).map((s) => (
            <option key={s} value={s}>
              {TECHNICAL_ISSUE_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          <span>{loadError}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
            Thử lại
          </Button>
        </div>
      )}
      {loading && <p className="text-xs text-slate-500">Đang tải...</p>}
      {!loading && !loadError && items.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          Chưa có báo lỗi kỹ thuật nào.
        </p>
      )}

      <ul className="space-y-2">
        {items.map((issue) => (
          <li key={issue.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <button
              type="button"
              className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left"
              aria-expanded={expanded === issue.id}
              onClick={() => setExpanded(expanded === issue.id ? null : issue.id)}
            >
              <span className="min-w-0 space-y-0.5">
                <span className="block text-sm font-semibold text-slate-900">
                  {issue.reportCode} · {TECHNICAL_ISSUE_AREA_LABELS[issue.area]} ·{' '}
                  {technicalIssueTypeLabel(issue.area, issue.issueType)}
                </span>
                <span className="block text-xs text-slate-500">
                  {issue.reporter?.fullName ?? 'Người dùng'} ({ROLE_LABELS[issue.reporterRole] ?? issue.reporterRole}) ·{' '}
                  {new Date(issue.createdAt).toLocaleString('vi-VN')}
                </span>
              </span>
              <Badge className={STATUS_STYLE[issue.status]}>{TECHNICAL_ISSUE_STATUS_LABELS[issue.status]}</Badge>
            </button>
            {expanded === issue.id && <IssueDetail issue={issue} onChanged={() => void load()} />}
          </li>
        ))}
      </ul>
    </section>
  );
}
