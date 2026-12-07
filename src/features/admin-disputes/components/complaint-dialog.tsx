'use client';

import { useCallback, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Archive,
  Building2,
  CheckCircle2,
  FileCheck2,
  Gavel,
  Info,
  PlayCircle,
  RefreshCw,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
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
import {
  adminApi,
  complaintStatusLabel,
  type AdminComplaint,
  type ComplaintOutcome,
  type ComplaintStatus,
} from '@/lib/api/admin.api';
import {
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_OUTCOME_DESCRIPTIONS,
  getComplaintCategoryLabel,
} from '@/lib/complaint-labels';
import { useAdminQuery } from '@/hooks/use-admin-query';
import { cn } from '@/lib/utils';

const statusStyles: Record<ComplaintStatus, string> = {
  SUBMITTED: 'border-amber-300 bg-amber-50 text-amber-900',
  INVESTIGATING: 'border-blue-300 bg-blue-50 text-blue-900',
  RESOLVED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  CLOSED: 'border-slate-300 bg-slate-100 text-slate-700',
};

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function ComplaintDialog({
  item,
  facility,
  close,
  onChange,
}: {
  item: AdminComplaint;
  facility: boolean;
  close: () => void;
  onChange: () => void;
}) {
  const { data, error, loading, refresh } = useAdminQuery(
    useCallback(() => adminApi.complaint(item.id), [item.id])
  );
  const [outcome, setOutcome] = useState<ComplaintOutcome>('NO_VIOLATION');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const canRespond = facility && data?.status === 'INVESTIGATING' && !data.facilityReviewedAt;
  const canResolve = !facility && data?.status === 'INVESTIGATING' && Boolean(data.facilityReviewedAt);
  const canInvestigate = !facility && data?.status === 'SUBMITTED';
  const canClose = !facility && data?.status === 'RESOLVED';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || busy) return;
    const action = canRespond
      ? 'FACILITY_RESPONSE'
      : canInvestigate
        ? 'INVESTIGATE'
        : canClose
          ? 'CLOSE'
          : canResolve
            ? 'RESOLVE'
            : null;

    if (!action || ((canRespond || canResolve) && notes.trim().length < 10)) return;
    setBusy(true);
    setSubmitError('');
    try {
      await adminApi.updateComplaint(
        item.id,
        action === 'RESOLVE'
          ? { action, outcome, notes: notes.trim() }
          : action === 'FACILITY_RESPONSE'
            ? { action, notes: notes.trim() }
            : { action }
      );
      toast.success(
        action === 'INVESTIGATE'
          ? 'Đã thụ lý hồ sơ và gửi thông báo yêu cầu CSYT xác minh.'
          : action === 'RESOLVE'
            ? 'Đã ban hành phán quyết giải quyết khiếu nại thành công.'
            : action === 'CLOSE'
              ? 'Đã đóng hồ sơ khiếu nại và lưu trữ kiểm toán.'
              : 'Đã gửi biên bản xác minh chuyên môn thành công.'
      );
      setNotes('');
      onChange();
      refresh();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Không cập nhật được khiếu nại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-2xl sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
        {/* Header Gradient */}
        <DialogHeader className="shrink-0 bg-gradient-to-r from-[#09253b] to-[#0037c1] p-4 text-left text-white sm:p-6">
          <div className="flex flex-wrap items-center gap-2 pr-8 text-xs font-medium text-blue-100">
            <span>Hồ sơ xử lý khiếu nại</span>
            <span aria-hidden="true">•</span>
            <span className="rounded bg-white/15 px-1.5 py-0.5 tabular-nums text-[11px] text-white">
              {item.complaintCode}
            </span>
          </div>
          <DialogTitle className="mt-1 text-lg font-bold leading-snug text-white sm:text-xl">
            {getComplaintCategoryLabel(item.complaintCategory)}
          </DialogTitle>
          <DialogDescription className="text-xs text-blue-100/90">
            Hợp đồng: {data?.contract?.contractNumber ?? item.contract?.contractNumber ?? item.contractId}
            {(data?.contract?.careGroupName ?? item.contract?.careGroupName)
              ? ` (${data?.contract?.careGroupName ?? item.contract?.careGroupName})`
              : ''}{' '}
            • CSYT:{' '}
            {data?.contract?.facility?.facilityName || item.contract?.facility?.facilityName || 'Cơ sở Y tế'}
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex flex-col items-center justify-center gap-2 p-10 text-slate-500 text-sm">
            <RefreshCw className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
            <span>Đang tải thông tin chi tiết hồ sơ…</span>
          </div>
        )}

        {error && (
          <div role="alert" className="m-6 p-4 text-xs sm:text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
            {error}
          </div>
        )}

        {data && (
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:p-6 sm:text-sm">
              {/* Stepper Timeline Visualizer */}
              <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 sm:p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Tiến trình giải quyết
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  {/* Step 1: SUBMITTED */}
                  <div
                    className={cn(
                      'rounded-xl p-2 border transition-all',
                      data.status === 'SUBMITTED'
                        ? 'border-amber-300 bg-amber-50 text-amber-900 font-bold shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-500'
                    )}
                  >
                    <div className="text-[10px] font-semibold text-slate-400">Bước 1</div>
                    <div>Chờ Admin thụ lý</div>
                  </div>

                  {/* Step 2: INVESTIGATING */}
                  <div
                    className={cn(
                      'rounded-xl p-2 border transition-all',
                      data.status === 'INVESTIGATING'
                        ? 'border-blue-300 bg-blue-50 text-blue-900 font-bold shadow-2xs'
                        : data.status === 'RESOLVED' || data.status === 'CLOSED'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-500'
                    )}
                  >
                    <div className="text-[10px] font-semibold text-slate-400">Bước 2</div>
                    <div>CSYT xác minh y khoa</div>
                  </div>

                  {/* Step 3: RESOLVED / CLOSED */}
                  <div
                    className={cn(
                      'rounded-xl p-2 border transition-all',
                      data.status === 'RESOLVED' || data.status === 'CLOSED'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-bold shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-500'
                    )}
                  >
                    <div className="text-[10px] font-semibold text-slate-400">Bước 3</div>
                    <div>Admin Phán Quyết</div>
                  </div>
                </div>
              </div>

              {/* CSYT xác minh y khoa: mở thẳng ca khám liên quan (hồ sơ chuyên môn mở không cần lý do khi khiếu nại đang mở). */}
              {facility && data.encounterId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-100 bg-blue-50/60 p-3 text-xs sm:text-sm">
                  <p className="text-slate-700">
                    Khiếu nại gắn với một ca khám cụ thể. Xem bệnh án và đơn thuốc của ca để xác minh y khoa.
                  </p>
                  <Button asChild size="sm" variant="outline" className="bg-white">
                    <Link href={`/facility/encounters?encounterId=${encodeURIComponent(data.encounterId)}`}>
                      Xem ca khám liên quan
                    </Link>
                  </Button>
                </div>
              )}

              {/* KHỐI 1: NỘI DUNG KHIẾU NẠI TỪ NGƯỜI GỬI */}
              <section className="space-y-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <h4 className="flex items-center gap-1.5 font-bold text-slate-900 text-xs sm:text-sm">
                    <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>Nội dung phản ánh từ {item.complainantUser?.fullName || 'Người gửi'}</span>
                  </h4>
                  <Badge variant="outline" className={cn('text-xs font-semibold', statusStyles[data.status])}>
                    {complaintStatusLabel[data.status]}
                  </Badge>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:p-4 text-xs sm:text-sm">
                  <p className="whitespace-pre-wrap leading-relaxed text-slate-800 break-words">
                    {data.description}
                  </p>
                  <div className="mt-3 pt-2 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      Thời điểm gửi:{' '}
                      <strong className="text-slate-700">{dateFormat.format(new Date(data.createdAt))}</strong>
                    </span>
                    <span>
                      Danh mục: <strong>{COMPLAINT_CATEGORY_LABELS[data.complaintCategory] || data.complaintCategory}</strong>
                    </span>
                  </div>
                </div>
              </section>

              {/* KHỐI 2: BIÊN BẢN XÁC MINH CỦA CƠ SỞ Y TẾ */}
              <section className="space-y-2">
                <h4 className="flex items-center gap-1.5 font-bold text-slate-900 text-xs sm:text-sm border-b border-slate-100 pb-1.5">
                  <Building2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <span>Biên bản xác minh chuyên môn từ Cơ sở Y tế</span>
                </h4>

                {data.facilityResponse ? (
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs text-indigo-900">
                      <span className="font-bold flex items-center gap-1">
                        <FileCheck2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                        Giải trình chuyên môn từ {data.contract?.facility?.facilityName || 'CSYT'}:
                      </span>
                      {data.facilityReviewedAt && (
                        <span className="text-[11px] text-indigo-700 tabular-nums">
                          {dateFormat.format(new Date(data.facilityReviewedAt))}
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed text-slate-800 text-xs sm:text-sm break-words bg-white/80 p-3 rounded-xl border border-indigo-100">
                      {data.facilityResponse}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900 leading-relaxed">
                    <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      {data.status === 'SUBMITTED' ? (
                        <span>
                          Hồ sơ đang ở trạng thái <strong>Chờ thụ lý</strong>. Quản trị viên vui lòng bấm nút{' '}
                          <em>&ldquo;Thụ lý hồ sơ&rdquo;</em> phía dưới để chính thức yêu cầu Cơ sở Y tế vào cuộc xác minh.
                        </span>
                      ) : (
                        <span>
                          Đang chờ Cơ sở Y tế <strong>{data.contract?.facility?.facilityName || 'bảo trợ'}</strong> kiểm tra bệnh án lâm sàng và gửi biên bản xác minh. Admin sẽ ra phán quyết ngay khi CSYT hoàn tất phản hồi.
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* KHỐI 3: PHÁN QUYẾT & KẾT LUẬN CỦA ADMIN */}
              {(data.resolutionNotes || canResolve) && (
                <section className="space-y-3">
                  <h4 className="flex items-center gap-1.5 font-bold text-slate-900 text-xs sm:text-sm border-b border-slate-100 pb-1.5">
                    <Gavel className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>Phán quyết &amp; Kết luận của Quản trị viên (Super Admin)</span>
                  </h4>

                  {/* Đã có kết luận */}
                  {data.resolutionNotes && (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <Badge className="bg-emerald-600 text-white font-bold text-xs gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {data.resolutionOutcome ? COMPLAINT_OUTCOME_DESCRIPTIONS[data.resolutionOutcome]?.label : 'Kết luận chính thức'}
                        </Badge>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed text-slate-800 text-xs sm:text-sm break-words bg-white/90 p-3 rounded-xl border border-emerald-100">
                        {data.resolutionNotes}
                      </p>
                    </div>
                  )}

                  {/* Admin đang ra phán quyết */}
                  {canResolve && (
                    <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="complaint-outcome" className="text-xs font-bold text-slate-800">
                          Hình thức xử lý kết luận: <span className="text-rose-500">*</span>
                        </Label>
                        <select
                          id="complaint-outcome"
                          className="block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-800 shadow-2xs cursor-pointer focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          value={outcome}
                          onChange={(event) => setOutcome(event.target.value as ComplaintOutcome)}
                        >
                          {Object.entries(COMPLAINT_OUTCOME_DESCRIPTIONS).map(([value, { label }]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <p className="text-[11px] text-slate-500 italic">
                          {COMPLAINT_OUTCOME_DESCRIPTIONS[outcome]?.desc}
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="complaint-notes" className="text-xs font-bold text-slate-800">
                          Nội dung phán quyết &amp; Hướng khắc phục: <span className="text-rose-500">*</span>
                        </Label>
                        <Textarea
                          id="complaint-notes"
                          required
                          minLength={10}
                          maxLength={4000}
                          rows={4}
                          value={notes}
                          onChange={(event) => setNotes(event.target.value)}
                          placeholder="Ghi rõ căn cứ giải quyết, biện pháp chấn chỉnh, phân công bác sĩ thay thế hoặc bồi hoàn dịch vụ cho gia đình..."
                          className="rounded-xl bg-white text-xs sm:text-sm border-slate-200 focus-visible:ring-emerald-500"
                        />
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>Tối thiểu 10 ký tự</span>
                          <span className="tabular-nums">{notes.length}/4000</span>
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Form phản hồi của CSYT (khi role là CSYT) */}
              {canRespond && (
                <section className="space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
                  <Label htmlFor="complaint-notes" className="text-xs font-bold text-indigo-950">
                    Báo cáo kết quả xác minh lâm sàng: <span className="text-rose-500">*</span>
                  </Label>
                  <Textarea
                    id="complaint-notes"
                    required
                    minLength={10}
                    maxLength={4000}
                    rows={4}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Nhập chi tiết quá trình kiểm tra hồ sơ bệnh án, ý kiến giải trình của bác sĩ và phương án đề xuất của CSYT..."
                    className="rounded-xl bg-white text-xs sm:text-sm"
                  />
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Tối thiểu 10 ký tự</span>
                    <span className="tabular-nums">{notes.length}/4000</span>
                  </div>
                </section>
              )}

              {submitError && (
                <div role="alert" className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
                  {submitError}
                </div>
              )}
            </div>

            {/* Footer hành động */}
            <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-6">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={close}
                disabled={busy}
                className="rounded-xl bg-white text-xs font-semibold cursor-pointer"
              >
                Đóng
              </Button>

              {(canInvestigate || canClose || canResolve || canRespond) && (
                <Button
                  type="submit"
                  size="sm"
                  disabled={busy || ((canResolve || canRespond) && notes.trim().length < 10)}
                  className={cn(
                    'rounded-xl text-xs font-bold shadow-xs cursor-pointer',
                    canInvestigate && 'bg-primary text-white hover:bg-primary/90',
                    canResolve && 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20',
                    canClose && 'bg-slate-700 hover:bg-slate-800 text-white',
                    canRespond && 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  )}
                >
                  {busy ? (
                    'Đang lưu…'
                  ) : canRespond ? (
                    'Gửi kết quả xác minh'
                  ) : canInvestigate ? (
                    <>
                      <PlayCircle className="h-4 w-4 mr-1.5" aria-hidden="true" />
                      <span>Tiếp nhận &amp; Thụ lý hồ sơ</span>
                    </>
                  ) : canClose ? (
                    <>
                      <Archive className="h-4 w-4 mr-1.5" aria-hidden="true" />
                      <span>Đóng &amp; Lưu trữ hồ sơ</span>
                    </>
                  ) : (
                    <>
                      <Gavel className="h-4 w-4 mr-1.5" aria-hidden="true" />
                      <span>Ban hành Phán Quyết</span>
                    </>
                  )}
                </Button>
              )}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
