'use client';

import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Archive,
  Building2,
  CheckCircle2,
  FileCheck2,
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
  type ComplaintStatus,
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

function getDialogStatusBadgeStyle(
  status: ComplaintStatus,
  facilityReviewedAt?: string | null,
  isDoctorFiled = false,
): string {
  if (status === 'RESOLVED' || status === 'CLOSED') {
    return 'border-slate-300 bg-slate-200/80 text-slate-700';
  }
  if (status === 'INVESTIGATING' && (isDoctorFiled || Boolean(facilityReviewedAt))) {
    return 'border-emerald-300 bg-emerald-100 text-emerald-800';
  }
  return 'border-rose-300 bg-rose-100 text-rose-800';
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function senderRoleLabel(role?: string | null): string {
  if (role === 'FAMILY_REP') return 'Đại diện Hộ gia đình';
  if (role === 'DOCTOR') return 'Bác sĩ phụ trách';
  if (role === 'HEALTHCARE_FACILITY') return 'Cơ sở y tế';
  if (role === 'ADMIN') return 'Quản trị viên';
  return '';
}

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
  const [recoveryMode, setRecoveryMode] = useState<
    'NONE' | 'REFUND_ONLY' | 'RESCHEDULE_MAKEUP'
  >('NONE');
  const [notes, setNotes] = useState('');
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
  const canResolve =
    !facility &&
    data?.status === 'INVESTIGATING' &&
    (isDoctorFiled || isFacilityB2b || isPlatformComplaint || Boolean(data.facilityReviewedAt));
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
            }
          : action === 'FACILITY_RESPONSE'
            ? { action, notes: notes.trim() }
            : { action }
      );
      toast.success(
        action === 'INVESTIGATE'
          ? isFacilityB2b
            ? 'Admin đã xác nhận khiếu nại HĐ 2 bên và mở trao đổi 2 chiều với CSYT.'
            : isPlatformComplaint
              ? 'Admin đã xác nhận khiếu nại lỗi hệ thống. Bạn có thể gửi kết quả giải quyết trực tiếp cho gia đình.'
              : isDoctorFiled
                ? 'Admin đã xác nhận phản ánh từ bác sĩ và chuyển sang bước xem xét.'
                : 'Admin đã xác nhận khiếu nại và chuyển tiếp cho CSYT & Bác sĩ xác minh.'
          : action === 'RESOLVE'
            ? (outcome === 'SERVICE_CORRECTION' || outcome === 'WARNING') &&
              (data.complaintCategory ?? item.complaintCategory) === 'DOCTOR_ABSENT'
              ? 'Đã giải quyết khiếu nại: hệ thống đã hoàn lượt / tự động xếp lịch khám bù (nếu áp dụng) và gửi thông báo cho Gia đình & Bác sĩ.'
              : 'Đã gửi kết quả giải quyết khiếu nại thành công.'
            : action === 'CLOSE'
              ? facility && isFacilityB2b
                ? 'CSYT đã xác nhận đồng ý phương án thống nhất và đóng hồ sơ.'
                : 'Đã đóng hồ sơ khiếu nại và lưu trữ kiểm toán.'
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

  const { familyName, doctorName, facilityName } = resolveComplaintParties(
    data,
    item,
  );
  const complainantName =
    data?.complainantUser?.fullName || item.complainantUser?.fullName || 'Người gửi phản ánh';
  const complainantRoleText = senderRoleLabel(
    data?.complainantUser?.role || item.complainantUser?.role,
  );
  const b2bContract = data?.b2bContract ?? item.b2bContract ?? null;
  const contractLabel = isFacilityB2b
    ? b2bContract?.contractCode
      ? `HĐ 2 bên #${b2bContract.contractCode}`
      : 'Hợp đồng hợp tác 2 bên B2B'
    : data?.contract?.careGroupName ||
      item.contract?.careGroupName ||
      data?.contract?.contractNumber ||
      item.contract?.contractNumber ||
      'Hợp đồng chăm sóc gia đình';
  const categoryLabel = getComplaintCategoryLabel(
    data?.complaintCategory || item.complaintCategory,
  );
  const evidenceList = data?.evidenceAttachments ?? item.evidenceAttachments ?? [];

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="flex max-h-[92dvh] w-[95vw] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-4xl sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
        {/* Header Gradient */}
        <DialogHeader className="shrink-0 bg-gradient-to-r from-[#09253b] to-[#0037c1] p-5 text-left text-white sm:px-7 sm:py-6">
          <div className="flex flex-wrap items-center gap-2 pr-8 text-xs font-medium text-blue-100">
            <span>{facility ? 'Hồ sơ xác minh khiếu nại (Cơ sở y tế)' : 'Hồ sơ xử lý khiếu nại'}</span>
            <span aria-hidden="true">•</span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {complaintStatusLabel[data?.status ?? item.status]}
            </span>
            <span className="text-[11px] text-blue-200/80">({item.complaintCode})</span>
          </div>
          <DialogTitle className="mt-1.5 text-lg font-bold leading-snug text-white sm:text-2xl">
            {categoryLabel}
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs sm:text-sm text-blue-100/95">
            {isFacilityB2b ? (
              <>
                Cơ sở y tế: <strong className="text-white">{facilityName}</strong>
                {' • '}Đối tác: <strong className="text-white">Nền tảng FamiDoc</strong>
                {b2bContract?.contractCode && (
                  <>
                    {' • '}HĐ 2 bên: <strong className="text-white">#{b2bContract.contractCode}</strong>
                  </>
                )}
              </>
            ) : (
              <>
                {isDoctorFiled ? 'Gia đình bị phản ánh' : 'Gia đình khiếu nại'}:{' '}
                <strong className="text-white">{familyName}</strong>
                {' • '}Bác sĩ: <strong className="text-white">{doctorName}</strong>{' '}
                <span>(thuộc <strong className="text-white">{facilityName}</strong>)</span>
              </>
            )}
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
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 text-xs sm:p-7 sm:text-sm">
              {/* Stepper Timeline Visualizer */}
              <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Tiến trình giải quyết
                </div>
                <div className="grid grid-cols-1 gap-2.5 text-center text-xs sm:grid-cols-3">
                  {/* Step 1: SUBMITTED */}
                  <div
                    className={cn(
                      'rounded-xl p-2.5 border transition-all',
                      data.status === 'SUBMITTED'
                        ? 'border-amber-300 bg-amber-50 text-amber-900 font-bold shadow-2xs'
                        : 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                    )}
                  >
                    <div className="text-[10px] font-semibold text-slate-500">Bước 1</div>
                    <div>Admin xác nhận khiếu nại</div>
                  </div>

                  {/* Step 2: INVESTIGATING */}
                  <div
                    className={cn(
                      'rounded-xl p-2.5 border transition-all',
                      data.status === 'INVESTIGATING'
                        ? 'border-blue-300 bg-blue-50 text-blue-900 font-bold shadow-2xs'
                        : data.status === 'RESOLVED' || data.status === 'CLOSED'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-500'
                    )}
                  >
                    <div className="text-[10px] font-semibold text-slate-500">Bước 2</div>
                    <div>
                      {isFacilityB2b
                        ? 'Trao đổi & Thống nhất giá / HĐ 2 bên'
                        : isPlatformComplaint
                          ? 'Admin kiểm tra lỗi hệ thống'
                          : isDoctorFiled
                            ? 'Gia đình giải trình & Admin xem xét'
                            : 'CSYT & Bác sĩ xác minh'}
                    </div>
                  </div>

                  {/* Step 3: RESOLVED / CLOSED */}
                  <div
                    className={cn(
                      'rounded-xl p-2.5 border transition-all',
                      data.status === 'RESOLVED' || data.status === 'CLOSED'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-bold shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-500'
                    )}
                  >
                    <div className="text-[10px] font-semibold text-slate-500">Bước 3</div>
                    <div>Admin giải quyết</div>
                  </div>
                </div>
              </div>

              {/* Tóm tắt thông tin bằng chữ dễ đọc */}
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
                {isFacilityB2b ? (
                  <>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Cơ sở y tế khiếu nại</div>
                      <div className="mt-0.5 font-semibold text-slate-900">{facilityName}</div>
                      {b2bContract?.facility?.facilityTier && (
                        <div className="text-[11px] text-slate-500">
                          Hạng hiện tại: {b2bContract.facility.facilityTier}
                          {b2bContract.facility.hospitalGrade ? ` · ${b2bContract.facility.hospitalGrade}` : ''}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Hợp đồng 2 bên (B2B)</div>
                      <div className="mt-0.5 font-semibold text-slate-900">{contractLabel}</div>
                      {b2bContract?.platformCommissionRate != null && (
                        <div className="text-[11px] text-slate-600 tabular-nums">
                          Phí nền tảng {Number(b2bContract.platformCommissionRate)}% / CSYT{' '}
                          {Number(b2bContract.facilityRevenueRate ?? 85)}%
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Người gửi hồ sơ</div>
                      <div className="mt-0.5 font-semibold text-slate-900">{complainantName}</div>
                      {complainantRoleText && (
                        <div className="text-[11px] text-slate-500">{complainantRoleText}</div>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">
                        {isDoctorFiled ? 'Gia đình bị phản ánh' : 'Gia đình khiếu nại'}
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">{familyName}</div>
                      {!isDoctorFiled && complainantRoleText && (
                        <div className="text-[11px] text-slate-500">{complainantRoleText}</div>
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">
                        Bác sĩ phụ trách (thuộc CSYT)
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">{doctorName}</div>
                      <div className="text-[11px] text-slate-600">Thuộc: {facilityName}</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Người gửi hồ sơ</div>
                      <div className="mt-0.5 font-semibold text-slate-900">{complainantName}</div>
                      {complainantRoleText && (
                        <div className="text-[11px] text-slate-500">{complainantRoleText}</div>
                      )}
                    </div>
                  </>
                )}
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Loại sự cố</div>
                  <div className="mt-0.5 font-semibold text-slate-900">{categoryLabel}</div>
                </div>
                {!isFacilityB2b && (
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Hợp đồng dịch vụ</div>
                    <div className="mt-0.5 font-semibold text-slate-900">{contractLabel}</div>
                  </div>
                )}
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Thời điểm gửi</div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {dateFormat.format(new Date(data.createdAt))}
                  </div>
                </div>
              </div>

              {/* Liên kết nhanh mở Hợp đồng 2 bên B2B để xem điều khoản & chỉnh sửa */}
              {isFacilityB2b && b2bContract?.id && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-xs sm:text-sm">
                  <div className="text-slate-700 space-y-0.5">
                    <p className="font-semibold text-indigo-950">
                      Hợp đồng 2 bên #{b2bContract.contractCode}
                    </p>
                    {b2bContract.revisionReason && (
                      <p className="text-xs text-slate-600">
                        Ghi chú yêu cầu sửa đổi: {b2bContract.revisionReason}
                      </p>
                    )}
                  </div>
                  <Button asChild size="sm" variant="outline" className="bg-white rounded-xl">
                    <Link
                      href={
                        facility
                          ? `/facility/contracts/${encodeURIComponent(b2bContract.id)}`
                          : `/admin/contracts/staffing/${encodeURIComponent(b2bContract.id)}`
                      }
                    >
                      Mở Hợp đồng 2 bên
                    </Link>
                  </Button>
                </div>
              )}

              {/* CSYT xác minh y khoa: mở thẳng ca khám liên quan (hồ sơ chuyên môn mở không cần lý do khi khiếu nại đang mở). */}
              {facility && data.encounterId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs sm:text-sm">
                  <p className="text-slate-700">
                    Khiếu nại gắn với một ca khám cụ thể. Mở bệnh án và đơn thuốc của ca để đối chiếu chuyên môn.
                  </p>
                  <Button asChild size="sm" variant="outline" className="bg-white">
                    <Link href={`/facility/encounters/${encodeURIComponent(data.encounterId)}`}>
                      Xem ca khám liên quan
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

              {/* KHỐI 1: NỘI DUNG KHIẾU NẠI TỪ NGƯỜI GỬI */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h4 className="flex items-center gap-1.5 font-bold text-slate-900 text-sm">
                    <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>Nội dung phản ánh từ {complainantName}</span>
                  </h4>
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-xs font-semibold',
                      getDialogStatusBadgeStyle(
                        data.status,
                        data.facilityReviewedAt,
                        isDoctorFiled,
                      ),
                    )}
                  >
                    {complaintStatusLabel[data.status]}
                  </Badge>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:p-5 text-xs sm:text-sm space-y-3.5">
                  <div className="rounded-xl border border-slate-200/70 bg-white p-4">
                    <p className="whitespace-pre-wrap leading-relaxed text-slate-900 break-words text-sm">
                      {data.description || item.description}
                    </p>
                  </div>
                  {evidenceList.length > 0 ? (
                    <ComplaintEvidenceList
                      complaintId={data.id}
                      attachments={evidenceList}
                    />
                  ) : (
                    <p className="text-xs italic text-slate-500">
                      Người gửi không đính kèm ảnh hoặc tài liệu bằng chứng.
                    </p>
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
                <>
                  {/* Chiều Bác sĩ -> Gia đình: Gia đình giải trình trực tiếp + CSYT chỉ theo dõi nắm bắt */}
                  <section className="space-y-2.5">
                    <h4 className="flex items-center gap-1.5 font-bold text-slate-900 text-sm border-b border-slate-100 pb-2">
                      <UsersRound className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span>Giải trình &amp; Bằng chứng từ Hộ gia đình</span>
                    </h4>
                    {data.familyResponse ? (
                      <div className="rounded-2xl border border-blue-200 bg-blue-50/45 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950">
                          <span className="font-bold">Đại diện hộ gia đình đã phản hồi</span>
                          {data.familyRespondedAt && (
                            <span className="text-[11px] text-blue-700 tabular-nums">
                              {dateFormat.format(new Date(data.familyRespondedAt))}
                            </span>
                          )}
                        </div>
                        <div className="rounded-xl border border-blue-100 bg-white p-4">
                          <p className="whitespace-pre-wrap leading-relaxed text-slate-900 text-sm break-words">
                            {data.familyResponse}
                          </p>
                        </div>
                        <ComplaintEvidenceList
                          complaintId={data.id}
                          attachments={data.familyEvidenceAttachments}
                          label="Ảnh & tài liệu giải trình từ hộ gia đình"
                        />
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                        <Info className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          Hộ gia đình chưa gửi giải trình bổ sung. Admin có thể làm việc trực tiếp và gửi kết quả giải quyết mà không cần chờ xác minh từ Cơ sở y tế.
                        </span>
                      </div>
                    )}
                  </section>

                  <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-sky-950 leading-relaxed">
                    <Building2 className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <strong>Vai trò của Cơ sở y tế (Chỉ nắm bắt thông tin):</strong> Hồ sơ này do Bác sĩ phản ánh sự cố từ phía hộ gia đình, được Ban quản trị FamiDoc xử lý trực tiếp. Cơ sở y tế theo dõi để nắm tình hình và hỗ trợ bác sĩ, không cần nộp biên bản xác minh chuyên môn.
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* KHỐI 1B: GIẢI TRÌNH & BẰNG CHỨNG TỪ BÁC SĨ */}
                  {(data.doctorResponse || data.status === 'INVESTIGATING') && (
                    <section className="space-y-2.5">
                      <h4 className="flex items-center gap-1.5 font-bold text-slate-900 text-sm border-b border-slate-100 pb-2">
                        <Stethoscope className="h-4 w-4 text-primary" aria-hidden="true" />
                        <span>Giải trình &amp; Bằng chứng từ Bác sĩ phụ trách</span>
                      </h4>

                      {data.doctorResponse ? (
                        <div className="rounded-2xl border border-blue-200 bg-blue-50/45 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950">
                            <span className="font-bold">{doctorName}</span>
                            {data.doctorRespondedAt && (
                              <span className="text-[11px] text-blue-700 tabular-nums">
                                {dateFormat.format(new Date(data.doctorRespondedAt))}
                              </span>
                            )}
                          </div>
                          <div className="rounded-xl border border-blue-100 bg-white p-4">
                            <p className="whitespace-pre-wrap leading-relaxed text-slate-900 text-sm break-words">
                              {data.doctorResponse}
                            </p>
                          </div>
                          <ComplaintEvidenceList
                            complaintId={data.id}
                            attachments={data.doctorEvidenceAttachments}
                            label="Ảnh & tài liệu giải trình từ bác sĩ"
                          />
                        </div>
                      ) : (
                        <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                          <Info className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            Bác sĩ chưa gửi giải trình bổ sung. Cơ sở y tế vẫn có thể kiểm tra hồ sơ bệnh án và nộp biên bản xác minh chuyên môn độc lập.
                          </span>
                        </div>
                      )}
                    </section>
                  )}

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
                              Hồ sơ đang ở trạng thái <strong>Chờ Admin xác nhận</strong>. Quản trị viên vui lòng bấm nút{' '}
                              <em>&ldquo;Admin xác nhận khiếu nại&rdquo;</em> phía dưới để{' '}
                              {isPlatformComplaint
                                ? 'tiếp nhận và gửi kết quả giải quyết trực tiếp cho gia đình.'
                                : 'chuyển tiếp cho CSYT và Bác sĩ xác minh, giải trình.'}
                            </span>
                          ) : isPlatformComplaint ? (
                            <span>
                              Đây là khiếu nại <strong>lỗi hệ thống / nền tảng</strong> — Admin xử lý và gửi kết quả giải quyết trực tiếp cho gia đình (không cần CSYT xác minh).
                            </span>
                          ) : (
                            <span>
                              Đang chờ Cơ sở Y tế <strong>{data.contract?.facility?.facilityName || 'bảo trợ'}</strong> kiểm tra bệnh án lâm sàng và gửi biên bản xác minh. Admin sẽ gửi kết quả giải quyết ngay khi CSYT hoàn tất phản hồi.
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* KHỐI 3: KẾT QUẢ GIẢI QUYẾT CỦA ADMIN */}
              {(data.resolutionNotes || canResolve) && (
                <section className="space-y-3">
                  <h4 className="flex items-center gap-1.5 font-bold text-slate-900 text-xs sm:text-sm border-b border-slate-100 pb-1.5">
                    <Gavel className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>Kết quả giải quyết của Quản trị viên (Admin)</span>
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

                      <div className="space-y-1.5">
                        <Label htmlFor="complaint-notes" className="text-xs font-bold text-slate-800">
                          Nội dung giải quyết &amp; Hướng khắc phục: <span className="text-rose-500">*</span>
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
                Đóng cửa sổ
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
                            ? 'Admin xác nhận khiếu nại'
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
      </DialogContent>
    </Dialog>
  );
}
