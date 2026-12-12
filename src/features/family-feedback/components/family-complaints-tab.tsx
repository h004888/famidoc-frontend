'use client';

import { CheckCircle2, FileCheck2, Paperclip, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  getSupportCaseStatusLabel,
  SUPPORT_CASE_STATUS_STYLES,
  type ComplaintItem,
  type ComplaintStatus,
  type SupportCaseSummary,
} from '@/lib/api';
import {
  COMPLAINT_OUTCOME_DESCRIPTIONS,
  COMPLAINT_STATUS_LABELS,
  getComplaintCategoryLabel,
  getComplaintStatusVisual,
} from '@/lib/complaint-labels';
import { cn } from '@/lib/utils';
import {
  COMPLAINT_STATUS_STYLES,
  evidenceFileNameFromKey,
  formatComplaintDate,
} from './family-feedback.utils';

interface FamilyComplaintsTabProps {
  complaints: ComplaintItem[];
  complaintsTotal: number;
  complaintsPage: number;
  complaintsStatus: ComplaintStatus | '';
  complaintsLoading: boolean;
  complaintsError: string;
  complaintSupportCases: SupportCaseSummary[];
  mode?: 'all' | 'doctor_reports';
  onStatusChange: (status: ComplaintStatus | '') => void;
  onPageChange: (page: number) => void;
  onRefresh: () => void;
  onOpenCreateModal: () => void;
  onOpenDetail: (complaintId: string, item: ComplaintItem) => void;
}

export function FamilyComplaintsTab({
  complaints,
  complaintsTotal,
  complaintsPage,
  complaintsStatus,
  complaintsLoading,
  complaintsError,
  complaintSupportCases,
  mode = 'all',
  onStatusChange,
  onPageChange,
  onRefresh,
  onOpenCreateModal,
  onOpenDetail,
}: FamilyComplaintsTabProps) {
  const totalPages = Math.max(1, Math.ceil(complaintsTotal / 20));
  const isDoctorReportsMode = mode === 'doctor_reports';
  const firstPendingExplanation = complaints.find(
    (item) =>
      item.complainantUser?.role === 'DOCTOR' &&
      item.status === 'INVESTIGATING' &&
      !item.familyRespondedAt,
  );

  return (
    <div className="space-y-4">
      {/* Thanh lọc trạng thái + Làm mới gọn 1 hàng */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
        <select
          aria-label="Lọc trạng thái phản ánh"
          className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 sm:w-52"
          value={complaintsStatus}
          onChange={(event) => {
            onPageChange(1);
            onStatusChange(event.target.value as ComplaintStatus | '');
          }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="SUBMITTED">Chờ Admin xác nhận</option>
          <option value="INVESTIGATING">Đang xác minh</option>
          <option value="RESOLVED">Đã giải quyết</option>
          <option value="CLOSED">Đã đóng</option>
        </select>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={complaintsLoading}
            onClick={onRefresh}
          >
            <RefreshCw
              className={cn(
                'mr-1.5 size-3.5',
                complaintsLoading && 'animate-spin',
              )}
              aria-hidden="true"
            />
            Làm mới
          </Button>
          {isDoctorReportsMode ? (
            <Button
              type="button"
              size="sm"
              className="bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              onClick={() => {
                if (firstPendingExplanation) {
                  onOpenDetail(firstPendingExplanation.id, firstPendingExplanation);
                } else if (complaints.length > 0) {
                  onOpenDetail(complaints[0].id, complaints[0]);
                } else {
                  toast.info(
                    'Hiện chưa có phản ánh nào từ Bác sĩ gửi đến hộ gia đình để giải trình.',
                  );
                }
              }}
            >
              Gửi giải trình
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              onClick={onOpenCreateModal}
            >
              Gửi phản ánh mới
            </Button>
          )}
        </div>
      </div>

      {complaintsError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {complaintsError}
        </div>
      )}

      {complaintsLoading ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-600"
        >
          <RefreshCw
            className="size-4 animate-spin text-primary"
            aria-hidden="true"
          />
          <span>Đang tải danh sách phản ánh…</span>
        </div>
      ) : complaints.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-slate-200/80 space-y-2">
          <span className="material-symbols-outlined text-4xl text-slate-300">
            verified
          </span>
          <div className="text-sm font-semibold text-slate-800">
            {mode === 'doctor_reports'
              ? 'Hiện chưa có phản ánh nào từ Bác sĩ gửi liên quan đến hộ gia đình.'
              : complaintsStatus
                ? 'Không có phản ánh ở trạng thái đã chọn.'
                : 'Gia đình chưa gửi phản ánh nào.'}
          </div>
          <p className="text-xs text-slate-500">
            {mode === 'doctor_reports'
              ? 'Khi bác sĩ gửi phản ánh sự cố phối hợp và Admin xác nhận, hồ sơ sẽ hiển thị ngay tại đây để gia đình xem và gửi giải trình kèm ảnh bằng chứng.'
              : 'Khi có sự cố về lịch khám, thái độ hoặc phụ phí, gia đình có thể gửi phản ánh để Ban quản trị và Cơ sở y tế xác minh.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {complaints.map((ticket) => {
            const outcomeInfo = ticket.resolutionOutcome
              ? COMPLAINT_OUTCOME_DESCRIPTIONS[ticket.resolutionOutcome]
              : null;
            const attachments = Array.isArray(ticket.evidenceAttachments)
              ? ticket.evidenceAttachments
              : [];
            const ticketCases = complaintSupportCases.filter(
              (sc) => sc.complaintId === ticket.id,
            );

            const isDoctorFiled = ticket.complainantUser?.role === 'DOCTOR';
            const needsFamilyExplanation =
              isDoctorFiled &&
              ticket.status === 'INVESTIGATING' &&
              !ticket.familyRespondedAt;

            const visual = getComplaintStatusVisual(ticket.status);

            return (
              <article
                key={ticket.id}
                className={cn(
                  'p-4 sm:p-5 rounded-2xl border shadow-xs space-y-3',
                  visual.cardClass,
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-900 text-sm tabular-nums wrap-anywhere">
                      {ticket.complaintCode}
                    </span>
                    <Badge
                      variant="outline"
                      className="border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold"
                    >
                      {getComplaintCategoryLabel(ticket.complaintCategory)}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-xs font-semibold',
                        COMPLAINT_STATUS_STYLES[ticket.status],
                      )}
                    >
                      {COMPLAINT_STATUS_LABELS[ticket.status]}
                    </Badge>
                    {ticket.complainantUser?.role === 'DOCTOR' && (
                      <Badge
                        variant="outline"
                        className="border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-semibold"
                      >
                        Phản ánh từ bác sĩ
                      </Badge>
                    )}
                    {ticket.complainantUser?.role === 'DOCTOR' &&
                      ticket.status === 'INVESTIGATING' &&
                      !ticket.familyRespondedAt && (
                        <Badge className="bg-rose-600 text-white border-0 text-[11px] font-bold">
                          Cần gia đình giải trình
                        </Badge>
                      )}
                    {ticketCases.map((sc) => (
                      <Badge
                        key={sc.id}
                        variant="outline"
                        className={cn(
                          'text-xs font-semibold',
                          SUPPORT_CASE_STATUS_STYLES[sc.status],
                        )}
                      >
                        {sc.caseType === 'COMPLAINT_APPEAL'
                          ? 'Xem xét lại'
                          : 'Câu hỏi'}
                        : {getSupportCaseStatusLabel(sc.status, sc.caseType)}
                      </Badge>
                    ))}
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    Gửi lúc: {formatComplaintDate(ticket.createdAt)}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                  {ticket.description}
                </p>

                {attachments.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <Paperclip
                      className="size-3.5 text-primary shrink-0"
                      aria-hidden="true"
                    />
                    <span>Bằng chứng đính kèm:</span>
                    {attachments.map((key) => (
                      <span
                        key={key}
                        className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 break-all"
                      >
                        {evidenceFileNameFromKey(key)}
                      </span>
                    ))}
                  </div>
                )}

                {ticket.facilityResponse && (
                  <div className="p-3 bg-indigo-50/70 rounded-xl border border-indigo-200/80 text-xs space-y-1">
                    <div className="font-bold text-indigo-950 flex flex-wrap items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5">
                        <FileCheck2
                          className="size-3.5 text-indigo-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          Xác minh từ{' '}
                          {ticket.contract?.facility?.facilityName ||
                            'Cơ sở y tế'}
                        </span>
                      </span>
                      {ticket.facilityReviewedAt && (
                        <span className="text-[11px] font-normal text-indigo-700 tabular-nums">
                          {formatComplaintDate(ticket.facilityReviewedAt)}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                      {ticket.facilityResponse}
                    </p>
                  </div>
                )}

                {ticket.resolutionNotes && (
                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs space-y-1.5">
                    <div className="font-bold text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2
                          className="size-3.5 text-emerald-700 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Kết quả giải quyết từ Admin FamiDoc</span>
                      </span>
                      {outcomeInfo && (
                        <Badge className="bg-emerald-600 text-white text-[11px]">
                          {outcomeInfo.label}
                        </Badge>
                      )}
                    </div>
                    <p className="text-emerald-900 leading-relaxed whitespace-pre-wrap break-words">
                      {ticket.resolutionNotes}
                    </p>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>
                      Hợp đồng:{' '}
                      <strong className="text-slate-900 tabular-nums">
                        {ticket.contract?.contractNumber || ticket.contractId}
                      </strong>
                    </span>
                    {ticket.contract?.doctor?.doctorName && (
                      <span>
                        Bác sĩ:{' '}
                        <strong className="text-slate-900">
                          {ticket.contract.doctor.doctorName}
                        </strong>
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant={needsFamilyExplanation ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => onOpenDetail(ticket.id, ticket)}
                    className={
                      needsFamilyExplanation
                        ? 'bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer'
                        : 'cursor-pointer'
                    }
                  >
                    {needsFamilyExplanation
                      ? 'Xem & Gửi giải trình'
                      : 'Xem chi tiết & kết quả'}
                  </Button>
                </div>
              </article>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 pt-2 text-xs">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={complaintsPage <= 1 || complaintsLoading}
                onClick={() => onPageChange(Math.max(1, complaintsPage - 1))}
              >
                Trang trước
              </Button>
              <span className="tabular-nums text-slate-600">
                Trang {complaintsPage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={complaintsPage >= totalPages || complaintsLoading}
                onClick={() => onPageChange(complaintsPage + 1)}
              >
                Trang sau
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
