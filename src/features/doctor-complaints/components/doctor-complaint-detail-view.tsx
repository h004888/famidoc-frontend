'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Gavel,
  Info,
  RefreshCw,
  Stethoscope,
  Upload,
  UsersRound,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ComplaintEvidenceList, ComplaintPageShell } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { extractErrorMessage, reviewsApi, type ComplaintItem } from '@/lib/api';
import {
  COMPLAINT_OUTCOME_DESCRIPTIONS,
  COMPLAINT_STATUS_LABELS,
  getComplaintCategoryLabel,
  resolveComplaintParties,
} from '@/lib/complaint-labels';
import { cn } from '@/lib/utils';

const BACK_HREF = '/doctor/complaints';
const MAX_EVIDENCE_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function isAllowedEvidenceFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return (
    mime === 'application/pdf' ||
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    name.endsWith('.pdf') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg')
  );
}

/**
 * Trang chi tiết phản ánh của Bác sĩ: xem nội dung, viết giải trình kèm bằng chứng
 * (khi gia đình phản ánh) hoặc xác nhận đóng hồ sơ (khi bác sĩ là người gửi).
 */
export function DoctorComplaintDetailView({ complaintId }: { complaintId: string }) {
  const [detail, setDetail] = useState<ComplaintItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [closingComplaint, setClosingComplaint] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setDetail(await reviewsApi.getComplaintById(complaintId));
    } catch (cause) {
      setLoadError(
        extractErrorMessage(cause, 'Không tải được hồ sơ phản ánh. Vui lòng thử lại.'),
      );
    } finally {
      setLoading(false);
    }
  }, [complaintId]);

  useEffect(() => {
    void load();
  }, [load]);

  const isDoctorFiled = detail?.complainantUser?.role === 'DOCTOR';
  const canExplain =
    !!detail &&
    !isDoctorFiled &&
    detail.status === 'INVESTIGATING' &&
    !detail.doctorRespondedAt;
  const canDoctorConfirmClose = !!detail && isDoctorFiled && detail.status === 'RESOLVED';

  const handlePickFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    setSubmitError('');
    if (!picked.length) return;
    if (files.length + picked.length > MAX_EVIDENCE_FILES) {
      setSubmitError(`Chỉ được đính kèm tối đa ${MAX_EVIDENCE_FILES} ảnh/tệp bằng chứng.`);
      return;
    }
    if (picked.some((f) => !isAllowedEvidenceFile(f))) {
      setSubmitError('Chỉ chấp nhận tệp định dạng PDF, PNG hoặc JPEG.');
      return;
    }
    if (picked.some((f) => f.size === 0 || f.size > MAX_FILE_BYTES)) {
      setSubmitError('Mỗi tệp phải có dung lượng từ 1 byte đến 5 MB.');
      return;
    }
    setFiles([...files, ...picked]);
  };

  const handleSubmitExplanation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail || submitting) return;
    setSubmitError('');

    const trimmed = notes.trim();
    if (trimmed.length < 10 || trimmed.length > 4000) {
      setSubmitError('Nội dung giải trình phải từ 10 đến 4.000 ký tự.');
      return;
    }

    setSubmitting(true);
    try {
      let evidenceKeys: string[] | undefined;
      if (files.length > 0) {
        const uploaded = await Promise.all(
          files.map((file) => reviewsApi.uploadComplaintEvidence(file)),
        );
        evidenceKeys = uploaded.map((u) => u.evidenceKey);
      }
      const updated = await reviewsApi.submitDoctorExplanation(detail.id, {
        notes: trimmed,
        evidenceKeys,
      });
      setDetail((prev) => (prev ? { ...prev, ...updated } : updated));
      setNotes('');
      setFiles([]);
      toast.success('Đã gửi giải trình và bằng chứng tới Cơ sở y tế và Ban quản trị.');
    } catch (cause) {
      setSubmitError(
        extractErrorMessage(cause, 'Không gửi được giải trình. Vui lòng thử lại.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmClose = async () => {
    if (!detail || closingComplaint) return;
    setClosingComplaint(true);
    try {
      const closed = await reviewsApi.confirmCloseComplaint(detail.id);
      setDetail((prev) => (prev ? { ...prev, ...closed, status: 'CLOSED' } : closed));
      toast.success('Đã xác nhận đồng ý kết quả và đóng hồ sơ phản ánh.');
    } catch (cause) {
      toast.error(
        extractErrorMessage(cause, 'Không thể đóng hồ sơ phản ánh lúc này. Vui lòng thử lại.'),
      );
    } finally {
      setClosingComplaint(false);
    }
  };

  if (loading && !detail) {
    return (
      <ComplaintPageShell backHref={BACK_HREF} title="Đang tải hồ sơ phản ánh…">
        <div className="flex items-center gap-2 py-6 text-slate-500">
          <RefreshCw className="size-4 animate-spin text-primary" aria-hidden="true" />
          <span>Đang tải thông tin hồ sơ…</span>
        </div>
      </ComplaintPageShell>
    );
  }

  if (!detail) {
    return (
      <ComplaintPageShell backHref={BACK_HREF} title="Không mở được hồ sơ phản ánh">
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {loadError || 'Không tìm thấy hồ sơ phản ánh.'}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            Thử lại
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={BACK_HREF}>Về danh sách phản ánh</Link>
          </Button>
        </div>
      </ComplaintPageShell>
    );
  }

  const parties = resolveComplaintParties(detail);

  return (
    <ComplaintPageShell
      backHref={BACK_HREF}
      statusLabel={COMPLAINT_STATUS_LABELS[detail.status]}
      code={detail.complaintCode}
      title={getComplaintCategoryLabel(detail.complaintCategory)}
      subtitle={
        <>
          Gia đình: <strong className="text-white">{parties.familyName}</strong>
          {' · '}CSYT: <strong className="text-white">{parties.facilityName}</strong>
        </>
      }
    >
      {/* 1. Nội dung phản ánh */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span>{isDoctorFiled ? 'Nội dung phản ánh bạn đã gửi' : 'Nội dung gia đình phản ánh'}</span>
          </h2>
          <span className="text-xs text-slate-500">
            {dateFormat.format(new Date(detail.createdAt))}
          </span>
        </div>
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
            {detail.description}
          </p>
          <ComplaintEvidenceList
            complaintId={detail.id}
            attachments={detail.evidenceAttachments}
            label="Tài liệu đính kèm"
          />
        </div>
      </section>

      {/* 2A. Bác sĩ là người gửi: hiển thị giải trình của gia đình */}
      {isDoctorFiled ? (
        <section className="space-y-2.5">
          <h2 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
            <UsersRound className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Giải trình từ Hộ gia đình</span>
          </h2>
          {detail.familyResponse ? (
            <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/45 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950">
                <span className="font-bold">Đại diện hộ gia đình đã phản hồi</span>
                {detail.familyRespondedAt && (
                  <span className="text-[11px] text-blue-700">
                    {dateFormat.format(new Date(detail.familyRespondedAt))}
                  </span>
                )}
              </div>
              <div className="rounded-xl border border-blue-100 bg-white p-4">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                  {detail.familyResponse}
                </p>
              </div>
              <ComplaintEvidenceList
                complaintId={detail.id}
                attachments={detail.familyEvidenceAttachments}
                label="Ảnh & tài liệu giải trình từ hộ gia đình"
              />
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span>
                Hộ gia đình chưa gửi giải trình bổ sung. Ban quản trị FamiDoc sẽ xử lý trực tiếp
                (Cơ sở y tế chỉ nắm bắt thông tin để theo dõi hỗ trợ bác sĩ).
              </span>
            </div>
          )}
        </section>
      ) : (
        /* 2B. Gia đình là người gửi: giải trình & bằng chứng của bác sĩ */
        <section className="space-y-2.5">
          <h2 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
            <Stethoscope className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Giải trình &amp; Bằng chứng của Bác sĩ</span>
          </h2>

          {detail.doctorResponse ? (
            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                <span className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Bác sĩ đã gửi giải trình
                </span>
                {detail.doctorRespondedAt && (
                  <span className="text-[11px] text-emerald-700">
                    {dateFormat.format(new Date(detail.doctorRespondedAt))}
                  </span>
                )}
              </div>
              <div className="rounded-xl border border-emerald-100 bg-white p-4">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                  {detail.doctorResponse}
                </p>
              </div>
              <ComplaintEvidenceList
                complaintId={detail.id}
                attachments={detail.doctorEvidenceAttachments}
                label="Ảnh & tài liệu giải trình bác sĩ đã gửi"
              />
            </div>
          ) : canExplain ? (
            <form
              noValidate
              onSubmit={handleSubmitExplanation}
              className="space-y-5 rounded-2xl border border-blue-200 bg-blue-50/40 p-4 sm:p-6"
            >
              <div className="rounded-xl border border-blue-100 bg-white/80 p-3.5 text-xs leading-relaxed text-slate-700">
                <p className="mb-1 font-semibold text-slate-900">Nên trình bày gì trong giải trình?</p>
                <ul className="list-disc space-y-0.5 pl-4">
                  <li>Diễn biến ca khám: thời gian, địa điểm, bạn đã làm gì.</li>
                  <li>Các lần liên hệ với gia đình (giờ gọi, tin nhắn) nếu có.</li>
                  <li>Lý do khách quan khiến sự việc xảy ra, kèm ảnh/tài liệu chứng minh.</li>
                </ul>
                <p className="mt-1.5 text-slate-500">
                  Nội dung được gửi tới Cơ sở y tế và Ban quản trị. Mỗi hồ sơ chỉ gửi giải trình một
                  lần nên hãy kiểm tra kỹ trước khi gửi.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="doctor-complaint-explanation"
                  className="text-sm font-bold text-slate-900"
                >
                  Nội dung giải trình <span className="text-rose-500">*</span>
                </Label>
                <Textarea
                  id="doctor-complaint-explanation"
                  rows={10}
                  maxLength={4000}
                  disabled={submitting}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Trình bày rõ diễn biến ca khám, thời gian liên hệ với gia đình, lý do khách quan (nếu có) để CSYT và Ban quản trị có đầy đủ căn cứ..."
                  className="min-h-56 rounded-xl bg-white text-sm leading-relaxed"
                />
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Tối thiểu 10 ký tự</span>
                  <span className="tabular-nums">{notes.trim().length}/4000</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    Đính kèm ảnh/tài liệu chứng minh (tối đa {MAX_EVIDENCE_FILES} tệp, mỗi tệp tối đa
                    5 MB; PDF, PNG, JPEG)
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-slate-500">
                    {files.length}/{MAX_EVIDENCE_FILES}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="doctor-explanation-files"
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg"
                    disabled={submitting || files.length >= MAX_EVIDENCE_FILES}
                    className="hidden"
                    onChange={handlePickFiles}
                  />
                  <label
                    htmlFor="doctor-explanation-files"
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700',
                      submitting || files.length >= MAX_EVIDENCE_FILES
                        ? 'cursor-not-allowed opacity-50'
                        : 'cursor-pointer hover:bg-slate-100',
                    )}
                  >
                    <Upload className="size-3.5" aria-hidden="true" />
                    <span>Chọn ảnh / tài liệu giải trình</span>
                  </label>
                </div>
                {files.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {files.map((file, index) => (
                      <span
                        key={`${file.name}:${file.size}:${index}`}
                        className="inline-flex max-w-60 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-900"
                      >
                        <span className="truncate">{file.name}</span>
                        <button
                          type="button"
                          disabled={submitting}
                          aria-label={`Xóa tệp ${file.name}`}
                          onClick={() => setFiles(files.filter((_, pos) => pos !== index))}
                          className="cursor-pointer text-blue-700 hover:text-blue-950"
                        >
                          <X className="size-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {submitError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-blue-100 pt-4">
                <Button asChild type="button" variant="outline" disabled={submitting}>
                  <Link href={BACK_HREF}>Để sau</Link>
                </Button>
                <Button
                  type="submit"
                  disabled={submitting || notes.trim().length < 10}
                  className="cursor-pointer rounded-xl bg-primary text-sm font-semibold text-white hover:bg-primary/90"
                >
                  {submitting ? 'Đang gửi giải trình…' : 'Gửi giải trình'}
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span>
                {detail.status === 'SUBMITTED'
                  ? 'Hồ sơ đang chờ Admin xác nhận phản ánh. Khi chuyển sang bước xác minh, bạn có thể gửi giải trình trực tiếp tại đây.'
                  : 'Hồ sơ đã hoàn tất giai đoạn xác minh.'}
              </span>
            </div>
          )}
        </section>
      )}

      {/* 3. Biên bản CSYT (phản ánh từ gia đình, khi đã có) */}
      {!isDoctorFiled && detail.facilityResponse && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
            <Building2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>Biên bản xác minh từ Cơ sở y tế</span>
          </h2>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
            <p className="whitespace-pre-wrap break-words rounded-xl border border-indigo-100 bg-white p-3.5 text-sm text-slate-800">
              {detail.facilityResponse}
            </p>
          </div>
        </section>
      )}

      {/* 4. Kết quả giải quyết của Admin */}
      {detail.resolutionNotes && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
            <Gavel className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>Kết quả giải quyết của Admin</span>
          </h2>
          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
            {detail.resolutionOutcome && (
              <Badge className="bg-emerald-600 text-xs font-bold text-white">
                {COMPLAINT_OUTCOME_DESCRIPTIONS[detail.resolutionOutcome]?.label ||
                  detail.resolutionOutcome}
              </Badge>
            )}
            <p className="whitespace-pre-wrap break-words rounded-xl border border-emerald-100 bg-white p-3.5 text-sm text-slate-800">
              {detail.resolutionNotes}
            </p>

            {canDoctorConfirmClose && (
              <div className="flex flex-col gap-2.5 rounded-xl border border-emerald-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-slate-700">
                  Nếu bạn đồng ý với kết luận xử lý của Ban quản trị, bấm xác nhận để hoàn tất và
                  đóng hồ sơ phản ánh này.
                </p>
                <Button
                  type="button"
                  size="sm"
                  disabled={closingComplaint}
                  onClick={() => void handleConfirmClose()}
                  className="shrink-0 cursor-pointer rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {closingComplaint ? 'Đang đóng hồ sơ…' : 'Đồng ý kết quả & Đóng hồ sơ'}
                </Button>
              </div>
            )}
          </div>
        </section>
      )}
    </ComplaintPageShell>
  );
}
