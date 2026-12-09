'use client';

import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, RefreshCw } from 'lucide-react';
import { AdminPageNavigation } from '@/components/shared/admin-page-navigation';
import { ComplaintEvidenceList } from '@/components/shared';
import { SupportCaseThread } from '@/components/shared/support-case-thread';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { type ComplaintOutcome } from '@/lib/api/admin.api';
import {
  COMPLAINT_OUTCOME_DESCRIPTIONS,
  getComplaintCategoryLabel,
} from '@/lib/complaint-labels';
import {
  getSupportCaseStatusLabel,
  SUPPORT_CASE_STATUS_STYLES,
  SUPPORT_CASE_TYPE_LABELS,
  supportCasesApi,
  type SupportCaseDetail,
  type SupportCasePage,
  type SupportCaseStatus,
  type SupportCaseSummary,
} from '@/lib/api/support-cases.api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import { cn } from '@/lib/utils';

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function ComplaintSupportCaseList({
  initialSupportCaseId,
}: {
  initialSupportCaseId?: string | null;
} = {}) {
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState<
    'COMPLAINT' | 'COMPLAINT_APPEAL' | 'COMPLAINT_QUESTION'
  >('COMPLAINT');
  const [statusFilter, setStatusFilter] = useState<SupportCaseStatus | ''>('');
  const [data, setData] = useState<SupportCasePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedSummary, setSelectedSummary] =
    useState<SupportCaseSummary | null>(null);
  const [deepLinkedCaseId, setDeepLinkedCaseId] = useState<string | null>(
    initialSupportCaseId?.trim() || null,
  );
  const [caseDetail, setCaseDetail] = useState<SupportCaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await supportCasesApi.list({
        type: typeFilter,
        status: statusFilter || undefined,
        page,
        limit: 10,
      });
      setData(res);
    } catch (cause) {
      setError(
        extractErrorMessage(
          cause,
          'Không tải được danh sách yêu cầu xem xét lại và câu hỏi.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, typeFilter]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const loadDetail = useCallback(async (caseId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const detail = await supportCasesApi.detail(caseId);
      setCaseDetail(detail);
    } catch (cause) {
      setDetailError(
        extractErrorMessage(
          cause,
          'Không tải được chi tiết hồ sơ xem xét lại.',
        ),
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleOpen = (item: SupportCaseSummary) => {
    setDeepLinkedCaseId(null);
    setSelectedSummary(item);
    setCaseDetail(null);
    void loadDetail(item.id);
  };

  useEffect(() => {
    const trimmed = initialSupportCaseId?.trim() || null;
    if (!trimmed) return;
    setDeepLinkedCaseId(trimmed);
    setSelectedSummary(null);
    setCaseDetail(null);
    void loadDetail(trimmed);
  }, [initialSupportCaseId, loadDetail]);

  const activeCaseHeader = selectedSummary ?? caseDetail;

  return (
    <>
      <Card className="overflow-hidden rounded-2xl border-slate-200/90 py-0 gap-0 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/60 p-4 sm:px-5">
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Yêu cầu xem xét lại &amp; Câu hỏi từ gia đình
            </h2>
            <p className="text-xs text-slate-500">
              Hiển thị đầy đủ khiếu nại gốc, biên bản CSYT và kết quả giải quyết trước đó bên cạnh
              phản hồi mới của gia đình.
              {data ? ` Tổng số: ${data.total} hồ sơ.` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc loại hồ sơ hỗ trợ khiếu nại"
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(
                  event.target.value as
                    | 'COMPLAINT'
                    | 'COMPLAINT_APPEAL'
                    | 'COMPLAINT_QUESTION',
                );
                setPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-medium text-slate-700 cursor-pointer"
            >
              <option value="COMPLAINT">Tất cả loại</option>
              <option value="COMPLAINT_APPEAL">Yêu cầu xem xét lại</option>
              <option value="COMPLAINT_QUESTION">Câu hỏi về khiếu nại</option>
            </select>

            <select
              aria-label="Lọc trạng thái hồ sơ xem xét lại"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as SupportCaseStatus | '');
                setPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-medium text-slate-700 cursor-pointer"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="OPEN">Chờ Admin tiếp nhận</option>
              <option value="IN_REVIEW">Đang xem xét lại</option>
              <option value="NEED_MORE_INFO">Cần bổ sung thông tin</option>
              <option value="RESOLVED">Đã có kết quả</option>
              <option value="CLOSED">Đã đóng</option>
            </select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => void loadList()}
              className="rounded-xl bg-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw
                className={cn(
                  'h-3.5 w-3.5 text-slate-500',
                  loading && 'animate-spin',
                )}
                aria-hidden="true"
              />
              <span>Làm mới</span>
            </Button>
          </div>
        </div>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-10 text-slate-500 text-sm">
            <RefreshCw className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            <span>Đang tải hồ sơ xem xét lại &amp; câu hỏi…</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm text-rose-600"
          >
            {error}
          </div>
        )}

        {!loading && !error && data?.items.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center text-sm text-slate-600">
            <ClipboardList aria-hidden="true" className="h-10 w-10 text-slate-300" />
            <p className="font-medium text-slate-600">
              Chưa có yêu cầu xem xét lại hoặc câu hỏi nào phù hợp bộ lọc.
            </p>
          </div>
        )}

        {!!data?.items.length && (
          <ul className="divide-y divide-slate-100">
            {data.items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 p-4 transition-colors hover:bg-slate-50/80 sm:items-center sm:px-5"
              >
                <div className="min-w-0 flex-1 basis-64 space-y-1.5 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 tabular-nums">
                      {item.caseCode}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[11px] font-semibold',
                        item.caseType === 'COMPLAINT_APPEAL'
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-indigo-200 bg-indigo-50 text-indigo-800',
                      )}
                    >
                      {SUPPORT_CASE_TYPE_LABELS[item.caseType]}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[11px] font-semibold',
                        SUPPORT_CASE_STATUS_STYLES[item.status],
                      )}
                    >
                      {getSupportCaseStatusLabel(item.status, item.caseType)}
                    </Badge>
                    {item.complaint && (
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                        KN: {item.complaint.complaintCode} ·{' '}
                        {getComplaintCategoryLabel(
                          item.complaint.complaintCategory,
                        )}
                      </span>
                    )}
                  </div>

                  {item.lastMessage && (
                    <p className="line-clamp-2 text-xs text-slate-800 leading-relaxed">
                      {item.lastMessage.body}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">
                      Gia đình: {item.familyUser.fullName}
                    </span>
                    <span>CSYT: {item.contract.facilityName}</span>
                    <span className="tabular-nums text-slate-400">
                      HĐ: {item.contract.contractNumber}
                    </span>
                    <time
                      dateTime={item.updatedAt}
                      className="tabular-nums text-slate-400"
                    >
                      {dateFormat.format(new Date(item.updatedAt))}
                    </time>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={item.status === 'OPEN' ? 'default' : 'outline'}
                  onClick={() => handleOpen(item)}
                  className={cn(
                    'rounded-xl text-xs font-semibold cursor-pointer',
                    item.status === 'OPEN' &&
                      'bg-primary text-white hover:bg-primary/90',
                  )}
                >
                  Xem &amp; Phản hồi
                </Button>
              </li>
            ))}
          </ul>
        )}

        {data && (data.total > data.limit || page > 1) && (
          <div className="border-t border-slate-200 px-4 py-3">
            <AdminPageNavigation
              page={page}
              total={data.total}
              limit={data.limit}
              onPage={setPage}
            />
          </div>
        )}
      </Card>

      <Dialog
        open={Boolean(selectedSummary || deepLinkedCaseId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedSummary(null);
            setDeepLinkedCaseId(null);
            setCaseDetail(null);
            setDetailError('');
          }
        }}
      >
        <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-4xl sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
          <DialogHeader className="shrink-0 bg-gradient-to-r from-[#09253b] to-[#0037c1] p-4 text-left text-white sm:p-5">
            <div className="flex flex-wrap items-center gap-2 pr-8 text-xs text-blue-100">
              <span>
                {activeCaseHeader
                  ? SUPPORT_CASE_TYPE_LABELS[activeCaseHeader.caseType]
                  : 'Hồ sơ xem xét lại'}
              </span>
              {activeCaseHeader && (
                <>
                  <span aria-hidden="true">•</span>
                  <span className="rounded bg-white/15 px-1.5 py-0.5 tabular-nums text-[11px] text-white">
                    {activeCaseHeader.caseCode}
                  </span>
                </>
              )}
            </div>
            <DialogTitle className="mt-0.5 text-base font-bold text-white sm:text-lg">
              {caseDetail?.complaint
                ? `${caseDetail.complaint.complaintCode} — ${getComplaintCategoryLabel(caseDetail.complaint.complaintCategory)}`
                : selectedSummary?.complaint?.complaintCode ||
                  'Chi tiết hồ sơ trao đổi'}
            </DialogTitle>
            {activeCaseHeader && (
              <DialogDescription className="text-xs text-blue-100/90">
                Gia đình khiếu nại:{' '}
                <strong className="text-white">{activeCaseHeader.familyUser.fullName}</strong>
                {' • '}Bác sĩ:{' '}
                <strong className="text-white">
                  {caseDetail?.contract.doctorName ||
                    activeCaseHeader.contract.doctorName ||
                    'Chưa phân công bác sĩ'}
                </strong>{' '}
                (thuộc{' '}
                <strong className="text-white">
                  {caseDetail?.contract.facilityName || activeCaseHeader.contract.facilityName}
                </strong>
                ) • Hợp đồng: {activeCaseHeader.contract.contractNumber}
              </DialogDescription>
            )}
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 text-xs sm:p-6 sm:text-sm">
            {detailLoading && !caseDetail && (
              <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
                <RefreshCw
                  className="h-4 w-4 animate-spin text-primary"
                  aria-hidden="true"
                />
                <span>Đang tải toàn bộ hồ sơ khiếu nại và phản hồi…</span>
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

            {caseDetail && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-3.5 lg:col-span-5">
                  <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs sm:grid-cols-2">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">
                        Gia đình khiếu nại
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        {caseDetail.familyUser.fullName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">
                        Bác sĩ phụ trách (thuộc CSYT)
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        {caseDetail.contract.doctorName || 'Chưa phân công bác sĩ'}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Thuộc: {caseDetail.contract.facilityName}
                      </div>
                    </div>
                  </div>
                  {caseDetail.complaint && (
                    <>
                      <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                        <div className="text-xs font-bold text-slate-900">
                          1. Khiếu nại gốc ({caseDetail.complaint.complaintCode})
                        </div>
                        <p className="whitespace-pre-wrap break-words text-xs text-slate-800 leading-relaxed">
                          {caseDetail.complaint.description}
                        </p>
                        <ComplaintEvidenceList
                          complaintId={caseDetail.complaint.id}
                          attachments={caseDetail.complaint.evidenceAttachments}
                        />
                      </section>

                      {caseDetail.complaint.facilityResponse && (
                        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-1.5">
                          <div className="text-xs font-bold text-indigo-950">
                            2. Biên bản xác minh của CSYT
                          </div>
                          <p className="whitespace-pre-wrap break-words text-xs text-slate-800 leading-relaxed">
                            {caseDetail.complaint.facilityResponse}
                          </p>
                        </section>
                      )}

                      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-emerald-950">
                            3. Kết quả giải quyết ban đầu (giữ nguyên)
                          </span>
                          {caseDetail.complaint.resolutionOutcome && (
                            <Badge className="bg-emerald-600 text-white text-[10px]">
                              {COMPLAINT_OUTCOME_DESCRIPTIONS[
                                caseDetail.complaint
                                  .resolutionOutcome as ComplaintOutcome
                              ]?.label ||
                                caseDetail.complaint.resolutionOutcome}
                            </Badge>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap break-words text-xs text-slate-800 leading-relaxed">
                          {caseDetail.complaint.resolutionNotes ||
                            'Không có ghi chú giải quyết.'}
                        </p>
                      </section>
                    </>
                  )}
                </div>

                <div className="lg:col-span-7">
                  <SupportCaseThread
                    caseDetail={caseDetail}
                    viewerRole="ADMIN"
                    onUpdated={(updated) => {
                      setCaseDetail(updated);
                      void loadList();
                    }}
                    onRefresh={() => loadDetail(caseDetail.id)}
                    refreshing={detailLoading}
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedSummary(null);
                setCaseDetail(null);
              }}
            >
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
