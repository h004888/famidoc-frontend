'use client';

import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Archive,
  Building2,
  CheckCircle2,
  FileText,
  Gavel,
  Info,
  MessageSquare,
  Paperclip,
  PlayCircle,
  RefreshCw,
  Send,
  Stethoscope,
  UsersRound,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ComplaintEvidenceList } from '@/components/shared';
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
} from '@/lib/api/admin.api';
import {
  COMPLAINT_OUTCOME_DESCRIPTIONS,
  getComplaintCategoryLabel,
  isFacilityB2bComplaint,
  isPlatformSystemComplaint,
  resolveComplaintParties,
} from '@/lib/complaint-labels';
import { extractErrorMessage } from '@/lib/api/error-handler';
import { useAdminQuery } from '@/hooks/use-admin-query';
import { cn } from '@/lib/utils';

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
  layout = 'dialog',
}: {
  item: AdminComplaint;
  facility: boolean;
  close: () => void;
  onChange: () => void;
  /** 'page': hiển thị như một trang riêng (không popup) để có chỗ viết biên bản rõ ràng. */
  layout?: 'dialog' | 'page';
}) {
  const { data, error, loading, refresh } = useAdminQuery(
    useCallback(() => adminApi.complaint(item.id), [item.id])
  );
  const [outcome, setOutcome] = useState<ComplaintOutcome>('NO_VIOLATION');
  const [recoveryMode, setRecoveryMode] = useState<
    'NONE' | 'REFUND_ONLY' | 'RESCHEDULE_MAKEUP'
  >('NONE');
  const [notes, setNotes] = useState('');
  const [makeupGraceDays, setMakeupGraceDays] = useState(0);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [messageBody, setMessageBody] = useState('');
  const [messageFiles, setMessageFiles] = useState<File[]>([]);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [messageError, setMessageError] = useState('');

  const isDoctorFiled =
    (data?.complainantUser?.role ?? item.complainantUser?.role) === 'DOCTOR';
  const isFacilityB2b = isFacilityB2bComplaint(data ?? item);
  const isPlatformComplaint = isPlatformSystemComplaint(
    data?.complaintCategory ?? item.complaintCategory,
  );
  const canRespond =
    facility &&
    !isDoctorFiled &&
    !isFacilityB2b &&
    !isPlatformComplaint &&
    data?.status === 'INVESTIGATING' &&
    !data.facilityReviewedAt;
  const needsFacilityReview =
    !facility &&
    data?.status === 'INVESTIGATING' &&
    !isDoctorFiled &&
    !isFacilityB2b &&
    !isPlatformComplaint &&
    !data.facilityReviewedAt;
  const facilityReviewDueMs = data?.facilityReviewDueAt
    ? Date.parse(data.facilityReviewDueAt)
    : null;
  // Quá 24 giờ mà CSYT chưa gửi biên bản: Admin được giải quyết theo hồ sơ hiện có.
  const facilityOverdue =
    needsFacilityReview &&
    facilityReviewDueMs !== null &&
    Date.now() >= facilityReviewDueMs;
  const canResolve =
    !facility &&
    data?.status === 'INVESTIGATING' &&
    (isDoctorFiled ||
      isFacilityB2b ||
      isPlatformComplaint ||
      Boolean(data.facilityReviewedAt) ||
      facilityOverdue);
  const canGrantMakeupGrace =
    canResolve &&
    data?.complaintCategory === 'DOCTOR_ABSENT' &&
    (outcome === 'SERVICE_CORRECTION' ||
      outcome === 'WARNING' ||
      outcome === 'ACCEPTED_REASON');
  const canInvestigate = !facility && data?.status === 'SUBMITTED';
  const canClose =
    data?.status === 'RESOLVED' && (!facility || isFacilityB2b);
  const canPostB2bMessage =
    isFacilityB2b && Boolean(data) && data?.status !== 'CLOSED';

  const handleMessageFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (incoming.length === 0) return;
    for (const file of incoming) {
      if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) {
        setMessageError('Chỉ chấp nhận tệp PDF, PNG hoặc JPEG.');
        return;
      }
      if (file.size === 0 || file.size > 5 * 1024 * 1024) {
        setMessageError('Mỗi tệp đính kèm tối đa 5 MB.');
        return;
      }
    }
    setMessageFiles((prev) => [...prev, ...incoming].slice(0, 5));
    setMessageError('');
  };

  const handleSendMessage = async () => {
    if (!data || sendingMessage) return;
    const clean = messageBody.trim();
    if (clean.length < 2) {
      setMessageError('Vui lòng nhập nội dung trao đổi (tối thiểu 2 ký tự).');
      return;
    }
    setSendingMessage(true);
    setMessageError('');
    try {
      const uploadedKeys: string[] = [];
      for (const file of messageFiles) {
        const res = await adminApi.uploadComplaintEvidence(file);
        uploadedKeys.push(res.evidenceKey);
      }
      await adminApi.postComplaintMessage(data.id, {
        body: clean,
        ...(uploadedKeys.length > 0 ? { evidenceKeys: uploadedKeys } : {}),
      });
      toast.success('Đã gửi phản hồi trao đổi thành công.');
      setMessageBody('');
      setMessageFiles([]);
      onChange();
      refresh();
    } catch (err) {
      setMessageError(
        extractErrorMessage(err, 'Không gửi được phản hồi trao đổi.'),
      );
    } finally {
      setSendingMessage(false);
    }
  };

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
      const effectiveRecovery =
        recoveryMode !== 'NONE' ? recoveryMode : undefined;
      await adminApi.updateComplaint(
        item.id,
        action === 'RESOLVE'
          ? {
              action,
              outcome,
              notes: notes.trim(),
              ...(effectiveRecovery ? { recoveryMode: effectiveRecovery } : {}),
              ...(facilityOverdue ? { skipFacilityReview: true } : {}),
              ...(canGrantMakeupGrace && makeupGraceDays > 0 ? { makeupGraceDays } : {}),
            }
          : action === 'FACILITY_RESPONSE'
            ? { action, notes: notes.trim() }
            : { action }
      );
      toast.success(
        action === 'INVESTIGATE'
          ? isFacilityB2b
            ? 'Admin đã xác nhận phản ánh HĐ 2 bên và mở trao đổi 2 chiều với CSYT.'
            : isPlatformComplaint
              ? 'Admin đã xác nhận phản ánh lỗi hệ thống. Bạn có thể gửi kết quả giải quyết trực tiếp cho gia đình.'
              : isDoctorFiled
                ? 'Admin đã xác nhận phản ánh từ bác sĩ và chuyển sang bước xem xét.'
                : 'Admin đã xác nhận phản ánh và chuyển tiếp cho CSYT & Bác sĩ xác minh.'
          : action === 'RESOLVE'
            ? (outcome === 'SERVICE_CORRECTION' ||
              outcome === 'WARNING' ||
              outcome === 'ACCEPTED_REASON') &&
              (data.complaintCategory ?? item.complaintCategory) === 'DOCTOR_ABSENT'
              ? 'Đã giải quyết phản ánh: hệ thống đã hoàn lượt / tự động xếp lịch khám bù (nếu áp dụng) và gửi thông báo cho Gia đình & Bác sĩ.'
              : 'Đã gửi kết quả giải quyết phản ánh thành công.'
            : action === 'CLOSE'
              ? facility && isFacilityB2b
                ? 'CSYT đã xác nhận đồng ý phương án thống nhất và đóng hồ sơ.'
                : 'Đã đóng hồ sơ phản ánh và lưu trữ kiểm toán.'
              : 'Đã gửi biên bản xác minh chuyên môn thành công.'
      );
      setNotes('');
      onChange();
      refresh();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Không cập nhật được phản ánh.');
    } finally {
      setBusy(false);
    }
  }

  const { doctorName, facilityName } = resolveComplaintParties(
    data,
    item,
  );
  const categoryLabel = getComplaintCategoryLabel(
    data?.complaintCategory || item.complaintCategory,
  );
  const evidenceList = data?.evidenceAttachments ?? item.evidenceAttachments ?? [];

  const isPage = layout === 'page';
  const headerInner = (
    <>
      <div className="flex flex-wrap items-center gap-2 pr-8 text-xs text-blue-100">
        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
          {complaintStatusLabel[data?.status ?? item.status]}
        </span>
        <span className="tabular-nums text-[11px] text-blue-200/90">{item.complaintCode}</span>
      </div>
      {isPage ? (
        <h1 className="mt-1 text-lg font-semibold leading-snug text-white sm:text-xl">
          {categoryLabel}
        </h1>
      ) : (
        <DialogTitle className="mt-1 text-base font-semibold leading-snug text-white">
          {categoryLabel}
        </DialogTitle>
      )}
      {(() => {
        const subtitle = (
          <>
            CSYT: <strong className="text-white">{facilityName}</strong>
            {!isFacilityB2b && !isPlatformComplaint && doctorName ? (
              <>
                {' · '}Bác sĩ: <strong className="text-white">{doctorName}</strong>
              </>
            ) : null}
          </>
        );
        return isPage ? (
          <p className="mt-1 text-xs text-blue-100/90 sm:text-sm">{subtitle}</p>
        ) : (
          <DialogDescription className="mt-0.5 text-xs text-blue-100/90">
            {subtitle}
          </DialogDescription>
        );
      })()}
    </>
  );

  const body = (
    <>
      {/* Header gọn: chỉ hiển thị CSYT, loại lỗi, trạng thái */}
      <DialogHeader className="shrink-0 bg-gradient-to-r from-[#09253b] to-[#0037c1] px-5 py-3.5 text-left text-white sm:px-6 sm:py-4">
        {headerInner}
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
          <form
            onSubmit={submit}
            className={cn('flex flex-col', !isPage && 'min-h-0 flex-1 overflow-hidden')}
          >
            <div
              className={cn(
                'space-y-4 p-5 text-sm sm:p-6',
                !isPage && 'min-h-0 flex-1 overflow-y-auto',
              )}
            >
              {/* CSYT xác minh y khoa: mở thẳng ca khám liên quan */}
              {facility && data.encounterId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-700">Ca khám liên quan</span>
                  <Button asChild size="sm" variant="outline" className="h-8 bg-white text-xs">
                    <Link href={`/facility/encounters/${encodeURIComponent(data.encounterId)}`}>
                      Xem ca khám
                    </Link>
                  </Button>
                </div>
              )}

              {/* Thông tin ca khám & nhật ký vào phòng Video (đặc biệt hữu ích cho Admin/CSYT đối chiếu) */}
              {data.encounter && (
                <div className="rounded-2xl border border-sky-200/80 bg-sky-50/50 p-3.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-sky-950">
                      Ca khám liên quan ·{' '}
                      {data.encounter.encounterType === 'TELEHEALTH'
                        ? 'Tư vấn Video'
                        : 'Khám tại nhà'}
                    </span>
                    <span className="rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-sky-900">
                      {data.encounter.encounterStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-slate-700">
                    <div>
                      <span className="block text-[11px] text-slate-500">Ngày &amp; giờ hẹn</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {String(data.encounter.scheduledDate).slice(0, 10)} ·{' '}
                        {String(data.encounter.scheduledTime).slice(0, 5)}
                      </span>
                    </div>
                    {data.encounter.encounterType === 'TELEHEALTH' && (
                      <>
                        <div>
                          <span className="block text-[11px] text-slate-500">
                            Giờ Bác sĩ vào phòng
                          </span>
                          <span className="font-semibold tabular-nums text-slate-900">
                            {data.encounter.telehealthSession?.doctorJoinedAt
                              ? dateFormat.format(
                                  new Date(data.encounter.telehealthSession.doctorJoinedAt),
                                )
                              : 'Chưa vào phòng'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-500">
                            Giờ Gia đình vào phòng
                          </span>
                          <span className="font-semibold tabular-nums text-slate-900">
                            {data.encounter.telehealthSession?.familyJoinedAt
                              ? dateFormat.format(
                                  new Date(data.encounter.telehealthSession.familyJoinedAt),
                                )
                              : 'Chưa vào phòng'}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* KHỐI 1: NỘI DUNG LỖI */}
              <section className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>Nội dung lỗi</span>
                  </h4>
                  <span className="text-xs text-slate-500">
                    {dateFormat.format(new Date(data.createdAt))}
                  </span>
                </div>
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                    {data.description || item.description}
                  </p>
                  {evidenceList.length > 0 && (
                    <ComplaintEvidenceList
                      complaintId={data.id}
                      attachments={evidenceList}
                    />
                  )}
                </div>
              </section>

              {/* KHỐI 1B & 2: PHÂN NHÁNH THEO CHIỀU PHẢN ÁNH */}
              {isFacilityB2b ? (
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <h4 className="flex items-center gap-1.5 font-bold text-slate-900 text-sm">
                      <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span>Trao đổi &amp; Thương lượng 2 chiều (CSYT ↔ Nền tảng)</span>
                    </h4>
                    <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                      {(data.messages ?? []).length} lượt trao đổi
                    </span>
                  </div>

                  {(data.messages ?? []).length === 0 ? (
                    <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                      <Info className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Chưa có tin nhắn trao đổi nào. Hai bên có thể nhắn tin trao đổi trực tiếp bên dưới
                        để thống nhất phân hạng CSYT, mức giá / phụ thu và điều khoản hợp đồng 2 bên.
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {(data.messages ?? []).map((msg) => {
                        const isAdminMsg = msg.senderRole === 'ADMIN';
                        return (
                          <div
                            key={msg.id}
                            className={cn(
                              'rounded-2xl border p-3.5 space-y-2',
                              isAdminMsg
                                ? 'border-blue-200 bg-blue-50/50'
                                : 'border-indigo-200 bg-indigo-50/40',
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    'text-[11px] font-bold',
                                    isAdminMsg
                                      ? 'border-blue-300 bg-blue-100 text-blue-900'
                                      : 'border-indigo-300 bg-indigo-100 text-indigo-900',
                                  )}
                                >
                                  {isAdminMsg ? 'Nền tảng FamiDoc (Admin)' : 'Cơ sở y tế'}
                                </Badge>
                                <span className="font-semibold text-slate-900">
                                  {msg.senderUser?.fullName || (isAdminMsg ? 'Quản trị viên' : facilityName)}
                                </span>
                              </div>
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                {dateFormat.format(new Date(msg.createdAt))}
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap rounded-xl border border-white/80 bg-white p-3 text-xs sm:text-sm leading-relaxed text-slate-900 break-words">
                              {msg.body}
                            </p>
                            {Array.isArray(msg.attachmentKeys) && msg.attachmentKeys.length > 0 && (
                              <ComplaintEvidenceList
                                complaintId={data.id}
                                attachments={msg.attachmentKeys}
                                label="Tài liệu đính kèm trong phản hồi"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {canPostB2bMessage && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                      <Label htmlFor="b2b-negotiation-message" className="text-xs font-bold text-slate-800">
                        {facility
                          ? 'Gửi phản hồi / đề xuất tới Admin FamiDoc:'
                          : 'Gửi phản hồi thương lượng tới Cơ sở y tế:'}
                      </Label>
                      <Textarea
                        id="b2b-negotiation-message"
                        rows={3}
                        value={messageBody}
                        onChange={(e) => setMessageBody(e.target.value)}
                        placeholder={
                          facility
                            ? 'Nhập đề xuất về hạng CSYT, mức giá/phụ thu hoặc điều khoản sửa đổi hợp đồng 2 bên...'
                            : 'Nhập phản hồi thẩm định hạng CSYT, phương án mức giá chung hoặc đề xuất sửa đổi hợp đồng...'
                        }
                        className="rounded-xl border-slate-200 text-xs sm:text-sm"
                        maxLength={4000}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                          <Paperclip className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>Đính kèm tệp ({messageFiles.length}/5)</span>
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                            multiple
                            disabled={sendingMessage || messageFiles.length >= 5}
                            onChange={handleMessageFileChange}
                            className="sr-only"
                          />
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          disabled={sendingMessage || messageBody.trim().length < 2}
                          onClick={() => void handleSendMessage()}
                          className="rounded-xl text-xs font-bold cursor-pointer"
                        >
                          <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          {sendingMessage ? 'Đang gửi...' : 'Gửi phản hồi trao đổi'}
                        </Button>
                      </div>
                      {messageFiles.length > 0 && (
                        <ul className="space-y-1">
                          {messageFiles.map((file, idx) => (
                            <li
                              key={`${file.name}-${idx}`}
                              className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <FileText className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                                <span className="truncate">{file.name}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setMessageFiles((prev) => prev.filter((_, i) => i !== idx))}
                                className="ml-2 text-slate-400 hover:text-slate-700"
                                aria-label={`Gỡ ${file.name}`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      {messageError && (
                        <p role="alert" className="text-xs font-medium text-rose-600">
                          {messageError}
                        </p>
                      )}
                    </div>
                  )}
                </section>
              ) : isDoctorFiled ? (
                data.familyResponse ? (
                  <section className="space-y-2">
                    <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <UsersRound className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span>Giải trình từ Hộ gia đình</span>
                    </h4>
                    <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                        {data.familyResponse}
                      </p>
                      <ComplaintEvidenceList
                        complaintId={data.id}
                        attachments={data.familyEvidenceAttachments}
                        label="Tài liệu giải trình"
                      />
                    </div>
                  </section>
                ) : null
              ) : isPlatformComplaint ? null : (
                <>
                  {/* Giải trình từ Bác sĩ (nếu có) */}
                  {data.doctorResponse && (
                    <section className="space-y-2">
                      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <Stethoscope className="h-4 w-4 text-primary" aria-hidden="true" />
                        <span>Giải trình từ Bác sĩ</span>
                      </h4>
                      <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                          {data.doctorResponse}
                        </p>
                        <ComplaintEvidenceList
                          complaintId={data.id}
                          attachments={data.doctorEvidenceAttachments}
                          label="Tài liệu giải trình"
                        />
                      </div>
                    </section>
                  )}

                  {/* Xác minh của CSYT (chỉ hiện khi đã có nội dung xác minh) */}
                  {data.facilityResponse && (
                    <section className="space-y-2">
                      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <Building2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                        <span>Xác minh từ Cơ sở Y tế</span>
                      </h4>
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
                          {data.facilityResponse}
                        </p>
                      </div>
                    </section>
                  )}
                </>
              )}

              {/* KHỐI 3: PHƯƠNG ÁN & NỘI DUNG GIẢI QUYẾT CỦA ADMIN */}
              {(data.resolutionNotes || canResolve || needsFacilityReview) && (
                <section className="space-y-2.5">
                  <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Gavel className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>Phương án &amp; nội dung giải quyết của Admin</span>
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

                  {needsFacilityReview && !facilityOverdue && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Đang chờ Cơ sở y tế gửi biên bản xác minh
                      {facilityReviewDueMs !== null
                        ? ` (hạn ${new Date(facilityReviewDueMs).toLocaleString('vi-VN')})`
                        : ''}
                      . Quá hạn mà chưa có biên bản, Admin có thể giải quyết theo hồ sơ hiện có.
                    </p>
                  )}
                  {facilityOverdue && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Cơ sở y tế chưa gửi biên bản xác minh sau 24 giờ. Bạn có thể giải quyết theo
                      hồ sơ hiện có; kết luận sẽ ghi rõ lý do này.
                    </p>
                  )}

                  {/* Admin đang gửi kết quả giải quyết */}
                  {canResolve && (
                    <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="complaint-outcome" className="text-xs font-bold text-slate-800">
                          Kết quả giải quyết: <span className="text-rose-500">*</span>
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

                      {(isPlatformComplaint ||
                        (data.complaintCategory ?? item.complaintCategory) ===
                          'DOCTOR_ABSENT') &&
                        Boolean(data.encounterId || data.encounter?.id) && (
                          <div className="space-y-1.5">
                            <Label
                              htmlFor="complaint-recovery-mode"
                              className="text-xs font-bold text-slate-800"
                            >
                              Bồi hoàn buổi khám cho gia đình:
                            </Label>
                            <select
                              id="complaint-recovery-mode"
                              className="block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 shadow-2xs cursor-pointer"
                              value={recoveryMode}
                              onChange={(event) =>
                                setRecoveryMode(
                                  event.target.value as
                                    | 'NONE'
                                    | 'REFUND_ONLY'
                                    | 'RESCHEDULE_MAKEUP',
                                )
                              }
                            >
                              <option value="NONE">
                                Mặc định theo kết quả phân định ở trên
                              </option>
                              <option value="RESCHEDULE_MAKEUP">
                                Hồi buổi khám mới (đóng ca cũ &amp; tự động xếp lịch bù)
                              </option>
                              <option value="REFUND_ONLY">
                                Chỉ hoàn +1 lượt khám vào hợp đồng (không tự xếp lịch bù)
                              </option>
                            </select>
                          </div>
                        )}
                      {canGrantMakeupGrace && (
                        <div className="space-y-1.5">
                          <Label htmlFor="complaint-makeup-grace" className="text-xs font-bold text-slate-800">
                            Gia hạn thời gian khám bù (tùy chọn)
                          </Label>
                          <select
                            id="complaint-makeup-grace"
                            className="block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-800 shadow-2xs cursor-pointer focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                            value={makeupGraceDays}
                            onChange={(event) => setMakeupGraceDays(Number(event.target.value))}
                          >
                            <option value={0}>Không gia hạn</option>
                            {[1, 2, 3, 4, 5, 6, 7].map((days) => (
                              <option key={days} value={days}>
                                Cho phép khám bù thêm {days} ngày sau khi hợp đồng kết thúc
                              </option>
                            ))}
                          </select>
                          <p className="text-[11px] text-slate-500 italic">
                            Chỉ áp dụng cho buổi khám bù của khiếu nại này; ngày kết thúc hợp đồng và các quyền lợi khác không thay đổi.
                          </p>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <Label htmlFor="complaint-notes" className="text-xs font-bold text-slate-800">
                          Nội dung giải quyết &amp; Hướng khắc phục: <span className="text-rose-500">*</span>
                        </Label>
                        <Textarea
                          id="complaint-notes"
                          required
                          minLength={10}
                          maxLength={4000}
                          rows={isPage ? 10 : 4}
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
                    rows={isPage ? 10 : 4}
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
                {isPage ? 'Quay lại danh sách' : 'Đóng cửa sổ'}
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
                      <span>
                        {isFacilityB2b
                          ? 'Admin xác nhận & mở trao đổi'
                          : isPlatformComplaint
                            ? 'Admin xác nhận phản ánh'
                            : isDoctorFiled
                              ? 'Admin xác nhận phản ánh'
                              : 'Admin xác nhận & chuyển CSYT / BS'}
                      </span>
                    </>
                  ) : canClose ? (
                    <>
                      <Archive className="h-4 w-4 mr-1.5" aria-hidden="true" />
                      <span>
                        {facility && isFacilityB2b
                          ? 'Đồng ý & Đóng hồ sơ'
                          : 'Hoàn tất & Lưu trữ hồ sơ'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Gavel className="h-4 w-4 mr-1.5" aria-hidden="true" />
                      <span>Gửi kết quả giải quyết</span>
                    </>
                  )}
                </Button>
              )}
            </DialogFooter>
          </form>
        )}
    </>
  );

  if (isPage) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          {body}
        </div>
      </div>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="flex max-h-[92dvh] w-[95vw] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-4xl sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
        {body}
      </DialogContent>
    </Dialog>
  );
}
