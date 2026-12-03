'use client';

import React from 'react';
import {
  AlertCircle,
  Building2,
  Gavel,
  HelpCircle,
  Info,
  MessageSquarePlus,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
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
  composerFile: File | null;
  composerError: string;
  composerSubmitting: boolean;
  onClose: () => void;
  onComposerModeChange: (mode: 'APPEAL' | 'QUESTION' | null) => void;
  onComposerMessageChange: (msg: string) => void;
  onComposerFileChange: (file: File | null) => void;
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
  composerFile,
  composerError,
  composerSubmitting,
  onClose,
  onComposerModeChange,
  onComposerMessageChange,
  onComposerFileChange,
  onComposerErrorChange,
  onSubmitSupportCase,
  onLoadSupportCaseDetail,
  onActiveCaseUpdated,
}: ComplaintDetailModalProps) {
  return (
    <Dialog
      open={Boolean(selectedComplaintId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-2xl sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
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
              Hợp đồng:{' '}
              {complaintDetail.contract?.contractNumber ||
                complaintDetail.contractId}
              {complaintDetail.contract?.facility?.facilityName
                ? ` • CSYT: ${complaintDetail.contract.facility.facilityName}`
                : ''}
              {complaintDetail.contract?.doctor?.doctorName
                ? ` • Bác sĩ: ${complaintDetail.contract.doctor.doctorName}`
                : ''}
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
                    <div>Chờ Admin thụ lý</div>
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
                    <div>CSYT xác minh</div>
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
                        ? 'Đã kết luận & Đóng hồ sơ'
                        : 'Admin ra phán quyết'}
                    </div>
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
                    <span>Nội dung phản ánh của gia đình</span>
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
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Thời điểm gửi:{' '}
                    <strong>
                      {formatComplaintDate(complaintDetail.createdAt)}
                    </strong>
                  </p>
                </div>
              </section>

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
                      {complaintDetail.status === 'SUBMITTED'
                        ? 'Hồ sơ đang chờ Ban quản trị FamiDoc thụ lý và chuyển sang Cơ sở y tế xác minh.'
                        : 'Ban quản trị đã yêu cầu Cơ sở y tế kiểm tra và gửi biên bản xác minh chuyên môn.'}
                    </span>
                  </div>
                )}
              </section>

              {/* Phán quyết của Admin */}
              <section className="space-y-2">
                <h4 className="flex items-center gap-1.5 border-b border-slate-100 pb-1.5 font-bold text-slate-900">
                  <Gavel
                    className="size-4 text-emerald-600 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Phán quyết &amp; Kết luận của Ban quản trị</span>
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
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                    Chưa có phán quyết cuối cùng. Ban quản trị sẽ công bố kết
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
                                ? 'Hệ thống giữ nguyên phán quyết đã trả và đính kèm phản hồi mới vào cùng hồ sơ để Ban quản trị xem lại toàn bộ quá trình.'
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
                                accept=".pdf,.png,.jpg,.jpeg"
                                disabled={composerSubmitting}
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0] ?? null;
                                  onComposerErrorChange('');
                                  if (
                                    file &&
                                    !isValidSupportAttachmentFile(file)
                                  ) {
                                    e.target.value = '';
                                    onComposerFileChange(null);
                                    onComposerErrorChange(
                                      'Chỉ chấp nhận tệp bằng chứng định dạng PDF, PNG hoặc JPEG.',
                                    );
                                    return;
                                  }
                                  if (
                                    file &&
                                    (file.size === 0 ||
                                      file.size > 5 * 1024 * 1024)
                                  ) {
                                    e.target.value = '';
                                    onComposerFileChange(null);
                                    onComposerErrorChange(
                                      'Tệp đính kèm phải có dung lượng từ 1 byte đến 5 MB.',
                                    );
                                    return;
                                  }
                                  onComposerFileChange(file);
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
                              {composerFile && (
                                <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800 max-w-48">
                                  <span className="truncate">
                                    {composerFile.name}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Xóa tệp đính kèm"
                                    onClick={() => onComposerFileChange(null)}
                                    className="text-blue-700 hover:text-blue-950 cursor-pointer"
                                  >
                                    <X className="size-3.5" />
                                  </button>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={composerSubmitting}
                                onClick={() => {
                                  onComposerModeChange(null);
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
