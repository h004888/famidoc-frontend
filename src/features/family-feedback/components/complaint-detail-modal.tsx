'use client';

import React from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Gavel,
  HelpCircle,
  Info,
  MessageSquarePlus,
  RefreshCw,
  RotateCcw,
  Stethoscope,
  Upload,
  UsersRound,
  X,
} from 'lucide-react';
import { ComplaintEvidenceList } from '@/components/shared';
import { SupportCaseThread } from '@/components/shared/support-case-thread';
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
  getSupportCaseStatusLabel,
  isOpenSupportCaseStatus,
  isValidSupportAttachmentFile,
  SUPPORT_CASE_TYPE_LABELS,
  type ComplaintItem,
  type SupportCaseDetail,
  type SupportCaseSummary,
} from '@/lib/api';
import {
  COMPLAINT_OUTCOME_DESCRIPTIONS,
  COMPLAINT_STATUS_LABELS,
  getComplaintCategoryLabel,
  resolveComplaintParties,
} from '@/lib/complaint-labels';
import { cn } from '@/lib/utils';
import {
  COMPLAINT_STATUS_STYLES,
  formatComplaintDate,
  isWithinAppealWindow,
} from './family-feedback.utils';

interface ComplaintDetailModalProps {
  selectedComplaintId: string | null;
  complaintDetail: ComplaintItem | null;
  detailLoading: boolean;
  detailError: string;
  detailCases: SupportCaseSummary[];
  activeCaseDetail: SupportCaseDetail | null;
  caseDetailLoading: boolean;
  composerMode: 'APPEAL' | 'QUESTION' | null;
  composerMessage: string;
  composerFiles: File[];
  composerError: string;
  composerSubmitting: boolean;
  closingComplaint?: boolean;
  familyExplainNotes?: string;
  familyExplainFiles?: File[];
  familyExplainError?: string;
  familyExplainSubmitting?: boolean;
  onClose: () => void;
  onConfirmCloseComplaint?: () => void;
  onFamilyExplainNotesChange?: (val: string) => void;
  onFamilyExplainFilesChange?: (files: File[]) => void;
  onFamilyExplainErrorChange?: (err: string) => void;
  onSubmitFamilyExplanation?: (e: React.FormEvent) => void;
  onComposerModeChange: (mode: 'APPEAL' | 'QUESTION' | null) => void;
  onComposerMessageChange: (msg: string) => void;
  onComposerFilesChange: (files: File[]) => void;
  onComposerErrorChange: (err: string) => void;
  onSubmitSupportCase: (e: React.FormEvent) => void;
  onLoadSupportCaseDetail: (caseId: string) => Promise<SupportCaseDetail | null>;
  onActiveCaseUpdated: (updated: SupportCaseDetail) => void;
}

export function ComplaintDetailModal({
  selectedComplaintId,
  complaintDetail,
  detailLoading,
  detailError,
  detailCases,
  activeCaseDetail,
  caseDetailLoading,
  composerMode,
  composerMessage,
  composerFiles,
  composerError,
  composerSubmitting,
  closingComplaint = false,
  familyExplainNotes = '',
  familyExplainFiles = [],
  familyExplainError = '',
  familyExplainSubmitting = false,
  onClose,
  onConfirmCloseComplaint,
  onFamilyExplainNotesChange,
  onFamilyExplainFilesChange,
  onFamilyExplainErrorChange,
  onSubmitFamilyExplanation,
  onComposerModeChange,
  onComposerMessageChange,
  onComposerFilesChange,
  onComposerErrorChange,
  onSubmitSupportCase,
  onLoadSupportCaseDetail,
  onActiveCaseUpdated,
}: ComplaintDetailModalProps) {
  const parties = resolveComplaintParties(complaintDetail);

  return (
    <Dialog
      open={Boolean(selectedComplaintId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="flex max-h-[90dvh] w-[95vw] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-3xl sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
        <DialogHeader className="shrink-0 bg-gradient-to-r from-[#09253b] to-[#0037c1] p-4 text-left text-white sm:p-6">
          <div className="flex flex-wrap items-center gap-2 pr-8 text-xs text-blue-100">
            <span>Chi tiết hồ sơ khiếu nại</span>
            {complaintDetail && (
              <>
                <span aria-hidden="true">•</span>
                <span className="rounded bg-white/15 px-1.5 py-0.5 tabular-nums text-[11px] text-white">
                  {complaintDetail.complaintCode}
                </span>
              </>
            )}
          </div>
          <DialogTitle className="mt-1 text-base font-bold text-white sm:text-xl">
            {getComplaintCategoryLabel(complaintDetail?.complaintCategory)}
          </DialogTitle>
          {complaintDetail && (
            <DialogDescription className="text-xs text-blue-100/90">
              {parties.isDoctorFiled ? 'Gia đình bị phản ánh' : 'Gia đình khiếu nại'}:{' '}
              <strong className="text-white">{parties.familyName}</strong>
              {' • '}Bác sĩ: <strong className="text-white">{parties.doctorName}</strong>{' '}
              (thuộc <strong className="text-white">{parties.facilityName}</strong>)
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:p-6 sm:text-sm">
          {detailLoading && (
            <div className="flex items-center justify-center gap-2 py-4 text-slate-500">
              <RefreshCw
                className="size-4 animate-spin text-primary"
                aria-hidden="true"
              />
              <span>Đang cập nhật thông tin mới nhất…</span>
            </div>
          )}
          {detailError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800"
            >
              {detailError}
            </div>
          )}
          {complaintDetail && (
            <>
              {/* Tiến trình xử lý */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2 text-[11px] font-bold uppercase text-slate-500">
                  Tiến trình xử lý
                </div>
                <div className="grid grid-cols-1 gap-2 text-center text-xs sm:grid-cols-3">
                  <div
                    className={cn(
                      'rounded-xl border p-2',
                      complaintDetail.status === 'SUBMITTED'
                        ? 'border-amber-300 bg-amber-50 font-bold text-amber-900'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800',
                    )}
                  >
                    <div className="text-[10px] text-slate-500">Bước 1</div>
                    <div>Chờ Admin xác nhận</div>
                  </div>
                  <div
                    className={cn(
                      'rounded-xl border p-2',
                      complaintDetail.status === 'INVESTIGATING'
                        ? 'border-blue-300 bg-blue-50 font-bold text-blue-900'
                        : complaintDetail.status === 'RESOLVED' ||
                            complaintDetail.status === 'CLOSED'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-500',
                    )}
                  >
                    <div className="text-[10px] text-slate-500">Bước 2</div>
                    <div>
                      {complaintDetail.complaintCategory === 'PLATFORM_SYSTEM_ERROR'
                        ? 'Admin kiểm tra lỗi hệ thống'
                        : complaintDetail.complainantUser?.role === 'DOCTOR'
                          ? 'Gia đình giải trình & Admin xem xét'
                          : 'CSYT & Bác sĩ xác minh'}
                    </div>
                  </div>
                  <div
                    className={cn(
                      'rounded-xl border p-2',
                      complaintDetail.status === 'RESOLVED' ||
                        complaintDetail.status === 'CLOSED'
                        ? 'border-emerald-300 bg-emerald-50 font-bold text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-500',
                    )}
                  >
                    <div className="text-[10px] text-slate-500">Bước 3</div>
                    <div>
                      {complaintDetail.status === 'CLOSED'
                        ? 'Đã giải quyết & Đóng hồ sơ'
                        : 'Admin giải quyết'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Thông tin các bên liên quan */}
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 sm:grid-cols-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    {parties.isDoctorFiled ? 'Gia đình bị phản ánh' : 'Gia đình khiếu nại'}
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {parties.familyName}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    Bác sĩ phụ trách (thuộc CSYT)
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {parties.doctorName}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Thuộc: {parties.facilityName}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    Hợp đồng dịch vụ
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {complaintDetail.contract?.contractNumber || complaintDetail.contractId}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Gửi lúc: {formatComplaintDate(complaintDetail.createdAt)}
                  </div>
                </div>
              </div>

              {/* Nội dung gia đình đã gửi */}
              <section className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                  <h4 className="flex items-center gap-1.5 font-bold text-slate-900">
                    <AlertCircle
                      className="size-4 text-amber-600 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {complaintDetail.complainantUser?.role === 'DOCTOR'
                        ? 'Nội dung phản ánh từ Bác sĩ'
                        : 'Nội dung phản ánh của gia đình'}
                    </span>
                  </h4>
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-xs font-semibold',
                      COMPLAINT_STATUS_STYLES[complaintDetail.status],
                    )}
                  >
                    {COMPLAINT_STATUS_LABELS[complaintDetail.status]}
                  </Badge>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                  <p className="whitespace-pre-wrap break-words leading-relaxed text-slate-800">
                    {complaintDetail.description}
                  </p>
                  <ComplaintEvidenceList
                    complaintId={complaintDetail.id}
                    attachments={complaintDetail.evidenceAttachments}
                  />
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Thời điểm gửi:{' '}
                    <strong>
                      {formatComplaintDate(complaintDetail.createdAt)}
                    </strong>
                  </p>
                </div>
              </section>

              {/* Nhánh phản ánh từ Bác sĩ -> Gia đình gửi giải trình trực tiếp cho Admin */}
              {complaintDetail.complainantUser?.role === 'DOCTOR' ? (
                <section className="space-y-2">
                  <h4 className="flex items-center gap-1.5 border-b border-slate-100 pb-1.5 font-bold text-slate-900">
                    <UsersRound
                      className="size-4 text-primary shrink-0"
                      aria-hidden="true"
                    />
                    <span>Giải trình &amp; Bằng chứng của Gia đình</span>
                  </h4>

                  {complaintDetail.familyResponse ? (
                    <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950">
                        <span className="font-semibold">Gia đình đã gửi giải trình</span>
                        {complaintDetail.familyRespondedAt && (
                          <span className="tabular-nums text-[11px] text-blue-700">
                            {formatComplaintDate(complaintDetail.familyRespondedAt)}
                          </span>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap break-words rounded-xl border border-blue-100 bg-white/95 p-3 text-slate-800">
                        {complaintDetail.familyResponse}
                      </p>
                      <ComplaintEvidenceList
                        complaintId={complaintDetail.id}
                        attachments={complaintDetail.familyEvidenceAttachments}
                        label="Ảnh & tài liệu giải trình gia đình đã gửi"
                      />
                    </div>
                  ) : complaintDetail.status === 'INVESTIGATING' &&
                    onSubmitFamilyExplanation ? (
                    <form
                      noValidate
                      onSubmit={onSubmitFamilyExplanation}
                      className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/40 p-3.5 sm:p-4"
                    >
                      <div className="space-y-1">
                        <Label
                          htmlFor="family-complaint-explanation"
                          className="text-xs font-bold text-slate-900"
                        >
                          Nội dung giải trình gửi Ban quản trị{' '}
                          <span className="text-rose-500">*</span>
                        </Label>
                        <Textarea
                          id="family-complaint-explanation"
                          rows={3}
                          maxLength={4000}
                          disabled={familyExplainSubmitting}
                          value={familyExplainNotes}
                          onChange={(e) =>
                            onFamilyExplainNotesChange?.(e.target.value)
                          }
                          placeholder="Trình bày rõ lý do khách quan hoặc tình huống thực tế từ phía gia đình để Ban quản trị xem xét công bằng (tối thiểu 10 ký tự)..."
                          className="rounded-xl bg-white text-xs sm:text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <input
                            id="family-explanation-attachment"
                            type="file"
                            multiple
                            accept=".pdf,.png,.jpg,.jpeg"
                            disabled={
                              familyExplainSubmitting ||
                              familyExplainFiles.length >= 5
                            }
                            className="hidden"
                            onChange={(e) => {
                              const picked = Array.from(
                                e.currentTarget.files ?? [],
                              );
                              e.currentTarget.value = '';
                              onFamilyExplainErrorChange?.('');
                              if (!picked.length) return;
                              if (familyExplainFiles.length + picked.length > 5) {
                                onFamilyExplainErrorChange?.(
                                  'Chỉ được đính kèm tối đa 5 ảnh/tệp bằng chứng.',
                                );
                                return;
                              }
                              if (
                                picked.some(
                                  (file) => !isValidSupportAttachmentFile(file),
                                )
                              ) {
                                onFamilyExplainErrorChange?.(
                                  'Chỉ chấp nhận tệp bằng chứng định dạng PDF, PNG hoặc JPEG.',
                                );
                                return;
                              }
                              if (
                                picked.some(
                                  (file) =>
                                    file.size === 0 ||
                                    file.size > 5 * 1024 * 1024,
                                )
                              ) {
                                onFamilyExplainErrorChange?.(
                                  'Tệp đính kèm phải có dung lượng từ 1 byte đến 5 MB.',
                                );
                                return;
                              }
                              onFamilyExplainFilesChange?.([
                                ...familyExplainFiles,
                                ...picked,
                              ]);
                            }}
                          />
                          <label
                            htmlFor="family-explanation-attachment"
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Upload className="size-3.5" aria-hidden="true" />
                            <span>
                              Đính kèm ảnh giải trình ({familyExplainFiles.length}/5)
                            </span>
                          </label>
                          {familyExplainFiles.map((file, idx) => (
                            <span
                              key={`${file.name}:${file.size}:${idx}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800 max-w-48"
                            >
                              <span className="truncate">{file.name}</span>
                              <button
                                type="button"
                                aria-label={`Xóa tệp giải trình ${file.name}`}
                                onClick={() =>
                                  onFamilyExplainFilesChange?.(
                                    familyExplainFiles.filter(
                                      (_, pos) => pos !== idx,
                                    ),
                                  )
                                }
                                className="text-blue-700 hover:text-blue-950 cursor-pointer"
                              >
                                <X className="size-3.5" />
                              </button>
                            </span>
                          ))}
                        </div>

                        <Button
                          type="submit"
                          size="sm"
                          disabled={
                            familyExplainSubmitting ||
                            familyExplainNotes.trim().length < 10
                          }
                          className="rounded-xl bg-primary text-white hover:bg-primary/90 text-xs font-semibold cursor-pointer"
                        >
                          {familyExplainSubmitting
                            ? 'Đang gửi…'
                            : 'Gửi giải trình cho Ban quản trị'}
                        </Button>
                      </div>

                      {familyExplainError && (
                        <p
                          role="alert"
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                        >
                          {familyExplainError}
                        </p>
                      )}
                    </form>
                  ) : (
                    <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                      <Info
                        className="mt-0.5 size-4 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>
                        {complaintDetail.status === 'SUBMITTED'
                          ? 'Hồ sơ đang chờ Admin xác nhận khiếu nại. Khi chuyển sang bước xem xét, gia đình có thể gửi giải trình trực tiếp tại đây.'
                          : 'Hồ sơ đã hoàn tất giai đoạn giải trình.'}
                      </span>
                    </div>
                  )}
                </section>
              ) : (
                <>
                  {/* Giải trình từ Bác sĩ (nếu có) */}
                  {complaintDetail.doctorResponse && (
                    <section className="space-y-2">
                      <h4 className="flex items-center gap-1.5 border-b border-slate-100 pb-1.5 font-bold text-slate-900">
                        <Stethoscope
                          className="size-4 text-primary shrink-0"
                          aria-hidden="true"
                        />
                        <span>Giải trình từ Bác sĩ phụ trách</span>
                      </h4>
                      <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950">
                          <span className="font-semibold">
                            {complaintDetail.contract?.doctor?.doctorName || 'Bác sĩ phụ trách'}
                          </span>
                          {complaintDetail.doctorRespondedAt && (
                            <span className="tabular-nums text-[11px] text-blue-700">
                              {formatComplaintDate(complaintDetail.doctorRespondedAt)}
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap break-words rounded-xl border border-blue-100 bg-white/95 p-3 text-slate-800">
                          {complaintDetail.doctorResponse}
                        </p>
                        <ComplaintEvidenceList
                          complaintId={complaintDetail.id}
                          attachments={complaintDetail.doctorEvidenceAttachments}
                          label="Ảnh & tài liệu giải trình từ bác sĩ"
                        />
                      </div>
                    </section>
                  )}

                  {/* Biên bản xác minh từ CSYT */}
                  <section className="space-y-2">
                    <h4 className="flex items-center gap-1.5 border-b border-slate-100 pb-1.5 font-bold text-slate-900">
                      <Building2
                        className="size-4 text-indigo-600 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Xác minh chuyên môn từ Cơ sở y tế</span>
                    </h4>
                    {complaintDetail.facilityResponse ? (
                      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-900">
                          <span className="font-semibold">
                            {complaintDetail.contract?.facility?.facilityName ||
                              'Cơ sở y tế phụ trách'}
                          </span>
                          {complaintDetail.facilityReviewedAt && (
                            <span className="tabular-nums text-[11px] text-indigo-700">
                              {formatComplaintDate(
                                complaintDetail.facilityReviewedAt,
                              )}
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap break-words rounded-xl border border-indigo-100 bg-white/90 p-3 text-slate-800">
                          {complaintDetail.facilityResponse}
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
                        <Info
                          className="mt-0.5 size-4 shrink-0 text-blue-600"
                          aria-hidden="true"
                        />
                        <span>
                          {complaintDetail.complaintCategory === 'PLATFORM_SYSTEM_ERROR'
                            ? 'Khiếu nại lỗi hệ thống/nền tảng do Admin kiểm tra và gửi kết quả giải quyết trực tiếp cho gia đình.'
                            : complaintDetail.status === 'SUBMITTED'
                              ? 'Hồ sơ đang chờ Admin xác nhận khiếu nại và chuyển tiếp cho Cơ sở y tế & Bác sĩ xác minh.'
                              : 'Admin đã xác nhận và chuyển tiếp cho Cơ sở y tế kiểm tra, gửi biên bản xác minh chuyên môn.'}
                        </span>
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* Kết quả giải quyết của Admin */}
              <section className="space-y-2">
                <h4 className="flex items-center gap-1.5 border-b border-slate-100 pb-1.5 font-bold text-slate-900">
                  <Gavel
                    className="size-4 text-emerald-600 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Kết quả giải quyết của Admin</span>
                </h4>
                {complaintDetail.resolutionNotes ? (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge className="bg-emerald-600 text-white text-xs font-bold">
                        {complaintDetail.resolutionOutcome
                          ? COMPLAINT_OUTCOME_DESCRIPTIONS[
                              complaintDetail.resolutionOutcome
                            ]?.label
                          : 'Kết luận chính thức'}
                      </Badge>
                      {complaintDetail.resolvedAt && (
                        <span className="text-[11px] text-emerald-800 tabular-nums">
                          {formatComplaintDate(complaintDetail.resolvedAt)}
                        </span>
                      )}
                    </div>
                    {complaintDetail.resolutionOutcome && (
                      <p className="text-xs italic text-emerald-900/90">
                        {
                          COMPLAINT_OUTCOME_DESCRIPTIONS[
                            complaintDetail.resolutionOutcome
                          ]?.desc
                        }
                      </p>
                    )}
                    <p className="whitespace-pre-wrap break-words rounded-xl border border-emerald-100 bg-white/95 p-3 text-slate-800">
                      {complaintDetail.resolutionNotes}
                    </p>
                    {complaintDetail.status === 'RESOLVED' &&
                      complaintDetail.complainantUser?.role !== 'DOCTOR' &&
                      onConfirmCloseComplaint && (
                      <div className="flex flex-col gap-2.5 rounded-xl border border-emerald-200/90 bg-white/90 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-700 leading-relaxed">
                          Nếu gia đình đồng ý với kết luận xử lý, hãy bấm xác nhận để hoàn tất &amp; đóng hồ sơ. Nếu không phản hồi sau 7 ngày, hệ thống sẽ đóng hồ sơ theo kết luận trên.
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          disabled={closingComplaint}
                          onClick={onConfirmCloseComplaint}
                          className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="size-3.5 mr-1.5" aria-hidden="true" />
                          {closingComplaint
                            ? 'Đang đóng hồ sơ…'
                            : 'Đồng ý kết quả & Đóng hồ sơ'}
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                    Chưa có kết quả giải quyết cuối cùng. Admin sẽ gửi kết
                    luận ngay sau khi Cơ sở y tế hoàn tất xác minh.
                  </div>
                )}
              </section>

              {/* Yêu cầu xem xét lại & Gửi câu hỏi */}
              {(complaintDetail.status === 'RESOLVED' ||
                complaintDetail.status === 'CLOSED') &&
                (() => {
                  const hasAppeal = detailCases.some(
                    (c) => c.caseType === 'COMPLAINT_APPEAL',
                  );
                  const hasOpenQuestion = detailCases.some(
                    (c) =>
                      c.caseType === 'COMPLAINT_QUESTION' &&
                      isOpenSupportCaseStatus(c.status),
                  );
                  const canRequestAppeal =
                    complaintDetail.status === 'RESOLVED' &&
                    !hasAppeal &&
                    isWithinAppealWindow(complaintDetail.resolvedAt);
                  const canAskQuestion = !hasOpenQuestion;

                  return (
                    <section className="space-y-3 border-t border-slate-200 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="flex items-center gap-1.5 font-bold text-slate-900">
                          <MessageSquarePlus
                            className="size-4 text-primary shrink-0"
                            aria-hidden="true"
                          />
                          <span>Xem xét lại &amp; Trao đổi với Ban quản trị</span>
                        </h4>
                        <div className="flex flex-wrap items-center gap-2">
                          {canRequestAppeal && (
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                composerMode === 'APPEAL'
                                  ? 'default'
                                  : 'outline'
                              }
                              className={cn(
                                'rounded-xl text-xs font-semibold cursor-pointer',
                                composerMode === 'APPEAL'
                                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                  : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100',
                              )}
                              onClick={() => {
                                onComposerModeChange('APPEAL');
                                onComposerErrorChange('');
                              }}
                            >
                              <RotateCcw
                                className="size-3.5 mr-1.5"
                                aria-hidden="true"
                              />
                              Yêu cầu xem xét lại
                            </Button>
                          )}
                          {canAskQuestion && (
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                composerMode === 'QUESTION'
                                  ? 'default'
                                  : 'outline'
                              }
                              className="rounded-xl text-xs font-semibold cursor-pointer"
                              onClick={() => {
                                onComposerModeChange('QUESTION');
                                onComposerErrorChange('');
                              }}
                            >
                              <HelpCircle
                                className="size-3.5 mr-1.5"
                                aria-hidden="true"
                              />
                              Gửi câu hỏi
                            </Button>
                          )}
                        </div>
                      </div>

                      {!canRequestAppeal &&
                        !hasAppeal &&
                        complaintDetail.status === 'RESOLVED' && (
                          <p className="text-xs text-slate-500">
                            Đã quá thời hạn 7 ngày kể từ khi có kết quả để gửi
                            yêu cầu xem xét lại. Gia đình vẫn có thể bấm{' '}
                            <strong>Gửi câu hỏi</strong> nếu cần Admin giải đáp
                            thêm.
                          </p>
                        )}

                      {composerMode && (
                        <form
                          noValidate
                          onSubmit={onSubmitSupportCase}
                          className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 sm:p-4"
                        >
                          <div className="space-y-0.5">
                            <div className="text-xs font-bold text-indigo-950">
                              {composerMode === 'APPEAL'
                                ? 'Yêu cầu xem xét lại kết quả khiếu nại'
                                : 'Gửi câu hỏi trong hồ sơ khiếu nại'}
                            </div>
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {composerMode === 'APPEAL'
                                ? 'Hệ thống giữ nguyên kết quả giải quyết đã trả và đính kèm phản hồi mới vào cùng hồ sơ để Admin xem lại toàn bộ quá trình.'
                                : 'Đặt câu hỏi làm rõ về quyết định mà không cần mở lại hồ sơ khiếu nại.'}
                            </p>
                          </div>

                          <div className="space-y-1.5">
                            <Label
                              htmlFor="complaint-support-message"
                              className="text-xs font-semibold text-slate-800"
                            >
                              {composerMode === 'APPEAL'
                                ? 'Lý do chưa đồng ý với kết quả xử lý'
                                : 'Câu hỏi gửi Ban quản trị'}{' '}
                              <span className="text-rose-500">*</span>
                            </Label>
                            <Textarea
                              id="complaint-support-message"
                              rows={3}
                              maxLength={2000}
                              disabled={composerSubmitting}
                              value={composerMessage}
                              onChange={(e) =>
                                onComposerMessageChange(e.target.value)
                              }
                              placeholder={
                                composerMode === 'APPEAL'
                                  ? 'Nêu rõ điểm bạn chưa đồng ý và thông tin/bằng chứng mới cần Admin xem lại (tối thiểu 10 ký tự)...'
                                  : 'Nhập câu hỏi cần làm rõ về kết luận khiếu nại (tối thiểu 10 ký tự)...'
                              }
                              className="rounded-xl bg-white text-xs sm:text-sm"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <input
                                id="complaint-support-attachment"
                                type="file"
                                multiple
                                accept=".pdf,.png,.jpg,.jpeg"
                                disabled={composerSubmitting}
                                className="hidden"
                                onChange={(e) => {
                                  const selected = Array.from(
                                    e.currentTarget.files ?? [],
                                  );
                                  e.currentTarget.value = '';
                                  onComposerErrorChange('');
                                  if (!selected.length) return;
                                  if (composerFiles.length + selected.length > 5) {
                                    onComposerErrorChange(
                                      'Chỉ được đính kèm tối đa 5 tệp trong một lượt gửi.',
                                    );
                                    return;
                                  }
                                  if (
                                    selected.some(
                                      (file) => !isValidSupportAttachmentFile(file),
                                    )
                                  ) {
                                    onComposerErrorChange(
                                      'Chỉ chấp nhận tệp bằng chứng định dạng PDF, PNG hoặc JPEG.',
                                    );
                                    return;
                                  }
                                  if (
                                    selected.some(
                                      (file) =>
                                        file.size === 0 ||
                                        file.size > 5 * 1024 * 1024,
                                    )
                                  ) {
                                    onComposerErrorChange(
                                      'Tệp đính kèm phải có dung lượng từ 1 byte đến 5 MB.',
                                    );
                                    return;
                                  }
                                  onComposerFilesChange([
                                    ...composerFiles,
                                    ...selected,
                                  ]);
                                }}
                              />
                              <label
                                htmlFor="complaint-support-attachment"
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <Upload
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <span>Đính kèm bằng chứng bổ sung</span>
                              </label>
                              {composerFiles.map((file, index) => (
                                <span
                                  key={`${file.name}:${file.size}:${index}`}
                                  className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800 max-w-48"
                                >
                                  <span className="truncate">{file.name}</span>
                                  <button
                                    type="button"
                                    aria-label={`Xóa tệp đính kèm ${file.name}`}
                                    onClick={() =>
                                      onComposerFilesChange(
                                        composerFiles.filter(
                                          (_, pos) => pos !== index,
                                        ),
                                      )
                                    }
                                    className="text-blue-700 hover:text-blue-950 cursor-pointer"
                                  >
                                    <X className="size-3.5" />
                                  </button>
                                </span>
                              ))}
                            </div>

                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={composerSubmitting}
                                onClick={() => {
                                  onComposerModeChange(null);
                                  onComposerMessageChange('');
                                  onComposerFilesChange([]);
                                  onComposerErrorChange('');
                                }}
                              >
                                Hủy
                              </Button>
                              <Button
                                type="submit"
                                size="sm"
                                disabled={composerSubmitting}
                                className="bg-primary text-white hover:bg-primary/90"
                              >
                                {composerSubmitting
                                  ? 'Đang gửi…'
                                  : composerMode === 'APPEAL'
                                    ? 'Gửi yêu cầu xem xét lại'
                                    : 'Gửi câu hỏi'}
                              </Button>
                            </div>
                          </div>

                          {composerError && (
                            <p
                              role="alert"
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                            >
                              {composerError}
                            </p>
                          )}
                        </form>
                      )}

                      {detailCases.length > 1 && (
                        <div className="flex flex-wrap gap-2">
                          {detailCases.map((sc) => (
                            <button
                              key={sc.id}
                              type="button"
                              onClick={() => void onLoadSupportCaseDetail(sc.id)}
                              className={cn(
                                'rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                                activeCaseDetail?.id === sc.id
                                  ? 'border-primary bg-primary text-white'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                              )}
                            >
                              {SUPPORT_CASE_TYPE_LABELS[sc.caseType]} (
                              {getSupportCaseStatusLabel(sc.status, sc.caseType)})
                            </button>
                          ))}
                        </div>
                      )}

                      {caseDetailLoading && !activeCaseDetail && (
                        <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
                          <RefreshCw
                            className="size-3.5 animate-spin text-primary"
                            aria-hidden="true"
                          />
                          <span>Đang tải luồng trao đổi với Ban quản trị…</span>
                        </div>
                      )}

                      {activeCaseDetail && (
                        <SupportCaseThread
                          caseDetail={activeCaseDetail}
                          viewerRole="FAMILY_REP"
                          onUpdated={onActiveCaseUpdated}
                          onRefresh={async () => {
                            await onLoadSupportCaseDetail(activeCaseDetail.id);
                          }}
                          refreshing={caseDetailLoading}
                        />
                      )}
                    </section>
                  );
                })()}
            </>
          )}
        </div>

        <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
