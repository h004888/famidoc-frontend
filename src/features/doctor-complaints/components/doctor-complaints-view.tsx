'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ClipboardList,
  Gavel,
  Info,
  Paperclip,
  Plus,
  RefreshCw,
  Stethoscope,
  Upload,
  UsersRound,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ComplaintEvidenceList, PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
  contractsApi,
  extractErrorMessage,
  reviewsApi,
  type ComplaintItem,
  type ComplaintStatus,
  type FourPartyContract,
} from '@/lib/api';
import {
  COMPLAINT_OUTCOME_DESCRIPTIONS,
  COMPLAINT_STATUS_LABELS,
  DOCTOR_COMPLAINT_CATEGORIES,
  getComplaintCategoryLabel,
  getComplaintStatusVisual,
  resolveComplaintParties,
  type ComplaintCategory,
} from '@/lib/complaint-labels';
import { cn } from '@/lib/utils';

const MAX_DOCTOR_EVIDENCE_FILES = 5;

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

function getDoctorComplaintTone(item: ComplaintItem) {
  return getComplaintStatusVisual(item.status);
}

export function DoctorComplaintsView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requestedComplaintId = searchParams?.get('complaintId')?.trim() || '';
  const handledComplaintIdRef = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<'family_reports' | 'doctor_filed'>(
    'doctor_filed',
  );
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | ''>('');
  const [items, setItems] = useState<ComplaintItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [contracts, setContracts] = useState<FourPartyContract[]>([]);

  const [selected, setSelected] = useState<ComplaintItem | null>(null);
  const [detail, setDetail] = useState<ComplaintItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [closingComplaint, setClosingComplaint] = useState(false);

  // Modal tạo phản ánh hộ gia đình từ Bác sĩ
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createContractId, setCreateContractId] = useState('');
  const [createCategory, setCreateCategory] = useState<ComplaintCategory>(
    'FAMILY_UNCOOPERATIVE',
  );
  const [createDescription, setCreateDescription] = useState('');
  const [createFiles, setCreateFiles] = useState<File[]>([]);
  const [createError, setCreateError] = useState('');
  const [createSubmitting, setCreateSubmitting] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await reviewsApi.listComplaints({
        status: statusFilter || undefined,
        page: 1,
        limit: 50,
      });
      setItems(res.items ?? []);
    } catch (cause) {
      setError(
        extractErrorMessage(
          cause,
          'Không tải được danh sách phản ánh liên quan đến bác sĩ.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    let mounted = true;
    if (typeof contractsApi?.getMedicalContracts !== 'function') return;
    contractsApi
      .getMedicalContracts()
      .then((res) => {
        if (!mounted) return;
        const list: FourPartyContract[] = Array.isArray(res)
          ? res
          : ((res as { items?: FourPartyContract[] })?.items ?? []);
        const activeOnly = list.filter(
          (c) => (c.rawContractStatus || c.status || '').toUpperCase() === 'ACTIVE',
        );
        setContracts(activeOnly);
        if (activeOnly[0]) {
          setCreateContractId((prev) =>
            activeOnly.some((c) => c.id === prev) ? prev : activeOnly[0].id,
          );
        } else {
          setCreateContractId('');
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const clearComplaintIdFromUrl = useCallback(() => {
    if (!requestedComplaintId) return;
    const next = new URLSearchParams(searchParams?.toString());
    next.delete('complaintId');
    const query = next.toString();
    router?.replace?.(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, requestedComplaintId, router, searchParams]);

  const clearComplaintIdRef = useRef(clearComplaintIdFromUrl);
  useEffect(() => {
    clearComplaintIdRef.current = clearComplaintIdFromUrl;
  }, [clearComplaintIdFromUrl]);

  useEffect(() => {
    if (!requestedComplaintId) {
      handledComplaintIdRef.current = null;
      return;
    }
    if (handledComplaintIdRef.current === requestedComplaintId) return;
    handledComplaintIdRef.current = requestedComplaintId;

    let active = true;
    setDetailLoading(true);
    reviewsApi
      .getComplaintById(requestedComplaintId)
      .then((fresh) => {
        if (!active) return;
        setActiveTab(
          fresh.complainantUser?.role === 'DOCTOR'
            ? 'doctor_filed'
            : 'family_reports',
        );
        setSelected(fresh);
        setDetail(fresh);
        setNotes('');
        setFiles([]);
        setSubmitError('');
      })
      .catch((cause) => {
        if (!active) return;
        toast.error(
          extractErrorMessage(
            cause,
            'Không tìm thấy hồ sơ phản ánh tương ứng. Vui lòng chọn trong danh sách bên dưới.',
          ),
        );
        clearComplaintIdRef.current();
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestedComplaintId]);

  const handleOpenDetail = async (item: ComplaintItem) => {
    setSelected(item);
    setDetail(item);
    setNotes('');
    setFiles([]);
    setSubmitError('');
    setDetailLoading(true);
    try {
      const fresh = await reviewsApi.getComplaintById(item.id);
      setDetail(fresh);
    } catch (cause) {
      toast.error(
        extractErrorMessage(cause, 'Không tải được chi tiết hồ sơ phản ánh.'),
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmitExplanation = async (e: React.FormEvent) => {
    e.preventDefault();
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
      toast.success(
        'Đã gửi giải trình và bằng chứng tới Cơ sở y tế và Ban quản trị.',
      );
      await loadList();
    } catch (cause) {
      setSubmitError(
        extractErrorMessage(
          cause,
          'Không gửi được giải trình. Vui lòng thử lại.',
        ),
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
      setDetail((prev) =>
        prev ? { ...prev, ...closed, status: 'CLOSED' } : closed,
      );
      toast.success('Đã xác nhận đồng ý kết quả và đóng hồ sơ phản ánh.');
      await loadList();
    } catch (cause) {
      toast.error(
        extractErrorMessage(
          cause,
          'Không thể đóng hồ sơ phản ánh lúc này. Vui lòng thử lại.',
        ),
      );
    } finally {
      setClosingComplaint(false);
    }
  };

  const handleCreateDoctorComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createSubmitting) return;
    setCreateError('');

    if (!createContractId) {
      setCreateError('Vui lòng chọn hợp đồng / hộ gia đình liên quan.');
      return;
    }
    const trimmed = createDescription.trim();
    if (trimmed.length < 10 || trimmed.length > 4000) {
      setCreateError('Mô tả sự việc phải từ 10 đến 4.000 ký tự.');
      return;
    }

    setCreateSubmitting(true);
    try {
      let evidenceKeys: string[] | undefined;
      if (createFiles.length > 0) {
        const uploaded = await Promise.all(
          createFiles.map((file) => reviewsApi.uploadComplaintEvidence(file)),
        );
        evidenceKeys = uploaded.map((u) => u.evidenceKey);
      }

      await reviewsApi.submitComplaint({
        contractId: createContractId,
        category: createCategory,
        description: trimmed,
        ...(evidenceKeys ? { evidenceKeys } : {}),
      });

      setShowCreateModal(false);
      setCreateDescription('');
      setCreateFiles([]);
      setActiveTab('doctor_filed');
      toast.success(
        'Đã gửi phản ánh hộ gia đình thẳng tới Ban quản trị FamiDoc (Cơ sở y tế cũng được thông báo để nắm bắt).',
      );
      await loadList();
    } catch (cause) {
      setCreateError(
        extractErrorMessage(
          cause,
          'Không gửi được phản ánh. Vui lòng thử lại.',
        ),
      );
    } finally {
      setCreateSubmitting(false);
    }
  };

  const active = detail ?? selected;
  const activeIsDoctorFiled = active?.complainantUser?.role === 'DOCTOR';
  const canExplain =
    !activeIsDoctorFiled &&
    active?.status === 'INVESTIGATING' &&
    !active.doctorRespondedAt;
  const canDoctorConfirmClose =
    activeIsDoctorFiled && active?.status === 'RESOLVED';

  const familyReports = items.filter(
    (item) => item.complainantUser?.role !== 'DOCTOR',
  );
  const doctorFiledItems = items.filter(
    (item) => item.complainantUser?.role === 'DOCTOR',
  );
  const pendingExplanationItems = familyReports.filter(
    (item) => item.status === 'INVESTIGATING' && !item.doctorRespondedAt,
  );
  const pendingConfirmItems = doctorFiledItems.filter(
    (item) => item.status === 'RESOLVED',
  );
  const firstPendingExplanation = pendingExplanationItems[0] ?? null;
  const isFamilyReportsTab = activeTab === 'family_reports';
  const visibleItems = isFamilyReportsTab ? familyReports : doctorFiledItems;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 font-sans antialiased text-slate-900">
      <div className="space-y-4">
        <PageHeader
          title="Phản ánh & Giải trình chuyên môn"
          // description="Theo dõi phản ánh từ hộ gia đình để gửi giải trình kèm bằng chứng, hoặc gửi phản ánh hộ gia đình thẳng lên Ban quản trị."
        />

        {/* Thanh chuyển tab đối xứng với trang Gia đình */}
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 pt-1">
          <button
            type="button"
            onClick={() => setActiveTab('doctor_filed')}
            className={cn(
              'pb-3 px-1 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 cursor-pointer',
              !isFamilyReportsTab
                ? 'border-[#2E37A4] text-[#2E37A4]'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            <UsersRound className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Phản Ánh Của Bác Sĩ ({doctorFiledItems.length})</span>
            {pendingConfirmItems.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                {pendingConfirmItems.length} chờ xác nhận
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('family_reports')}
            className={cn(
              'pb-3 px-1 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 cursor-pointer',
              isFamilyReportsTab
                ? 'border-rose-600 text-rose-700'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            <Stethoscope className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Gia Đình Phản Ánh &amp; Giải Trình ({familyReports.length})</span>
            {pendingExplanationItems.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                {pendingExplanationItems.length} cần giải trình
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Thanh lọc trạng thái + Làm mới + Nút thao tác gọn 1 hàng */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
        <select
          aria-label="Lọc trạng thái phản ánh"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as ComplaintStatus | '')
          }
          className="h-9 w-full sm:w-52 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 cursor-pointer"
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

          {isFamilyReportsTab ? (
            <Button
              type="button"
              size="sm"
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              onClick={() => {
                if (firstPendingExplanation) {
                  void handleOpenDetail(firstPendingExplanation);
                } else if (familyReports.length > 0) {
                  void handleOpenDetail(familyReports[0]);
                } else {
                  toast.info(
                    'Hiện chưa có phản ánh nào từ Gia đình đang chờ bác sĩ gửi giải trình.',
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
              onClick={() => {
                setCreateError('');
                setShowCreateModal(true);
              }}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              <span>Gửi phản ánh</span>
            </Button>
          )}
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <RefreshCw className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          <span>Đang tải danh sách phản ánh…</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {!loading && !error && visibleItems.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
          <ClipboardList className="h-10 w-10 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-700">
            {isFamilyReportsTab
              ? 'Hiện chưa có phản ánh nào từ Hộ gia đình gửi liên quan đến bác sĩ.'
              : 'Bạn chưa gửi phản ánh hộ gia đình nào lên Ban quản trị.'}
          </p>
          <p className="max-w-xl text-xs text-slate-500">
            {isFamilyReportsTab
              ? 'Khi hộ gia đình gửi phản ánh và Admin xác nhận chuyển tiếp, hồ sơ sẽ hiển thị ngay tại đây để bác sĩ xem và bấm Gửi giải trình kèm ảnh bằng chứng.'
              : 'Khi hộ gia đình chưa phối hợp theo lịch hẹn hoặc có sự cố phát sinh, bấm Gửi phản ánh hộ gia đình ở thanh phía trên để báo trực tiếp tới Ban quản trị.'}
          </p>
        </div>
      )}

      {!loading && !error && visibleItems.length > 0 && (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const itemParties = resolveComplaintParties(item);
            const isDoctorFiled = itemParties.isDoctorFiled;
            const visual = getDoctorComplaintTone(item);
            const needsExplanation =
              !isDoctorFiled &&
              item.status === 'INVESTIGATING' &&
              !item.doctorRespondedAt;
            const doctorDone =
              !isDoctorFiled &&
              item.status === 'INVESTIGATING' &&
              Boolean(item.doctorRespondedAt);
            const familyExplained =
              isDoctorFiled && Boolean(item.familyRespondedAt);
            const needsDoctorConfirm =
              isDoctorFiled && item.status === 'RESOLVED';
            const evidenceCount = Array.isArray(item.evidenceAttachments)
              ? item.evidenceAttachments.length
              : 0;

            return (
              <Card
                key={item.id}
                className={cn(
                  'rounded-2xl shadow-xs transition-all',
                  visual.cardClass,
                )}
              >
                <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-start sm:p-5">
                  <div className="min-w-0 flex-1 space-y-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={cn('font-bold', visual.titleClass)}>
                        {getComplaintCategoryLabel(item.complaintCategory)}
                      </h3>
                      <Badge
                        variant="outline"
                        className={cn('text-xs font-semibold', visual.badgeClass)}
                      >
                        {COMPLAINT_STATUS_LABELS[item.status]}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[11px] font-semibold',
                          isDoctorFiled
                            ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                            : 'border-amber-200 bg-amber-50 text-amber-800',
                        )}
                      >
                        {isDoctorFiled ? 'Phản ánh bạn đã gửi' : 'Gia đình phản ánh'}
                      </Badge>
                      {needsExplanation && (
                        <Badge className="bg-rose-600 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          Cần bác sĩ giải trình
                        </Badge>
                      )}
                      {doctorDone && (
                        <Badge className="bg-emerald-600 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          Đã gửi giải trình
                        </Badge>
                      )}
                      {familyExplained && (
                        <Badge className="bg-emerald-600 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          Gia đình đã giải trình
                        </Badge>
                      )}
                      {needsDoctorConfirm && (
                        <Badge className="bg-emerald-600 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          Đã có kết quả giải quyết · Chờ xác nhận đóng
                        </Badge>
                      )}
                      {evidenceCount > 0 && (
                        <Badge
                          variant="outline"
                          className="border-blue-200 bg-white/90 text-blue-800 text-[11px] font-semibold gap-1"
                        >
                          <Paperclip className="h-3 w-3" aria-hidden="true" />
                          <span>{evidenceCount} bằng chứng</span>
                        </Badge>
                      )}
                    </div>

                    <p
                      className={cn(
                        'line-clamp-2 text-xs sm:text-sm leading-relaxed',
                        visual.descClass,
                      )}
                    >
                      {item.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        {isDoctorFiled ? 'Gia đình bị phản ánh' : 'Gia đình phản ánh'}:{' '}
                        {itemParties.familyName}
                      </span>
                      <span>
                        Bác sĩ: {itemParties.doctorName} (thuộc {itemParties.facilityName})
                      </span>
                      <span>
                        Gửi lúc: {dateFormat.format(new Date(item.createdAt))}
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={
                      needsExplanation || needsDoctorConfirm ? 'default' : 'outline'
                    }
                    onClick={() => void handleOpenDetail(item)}
                    className={cn(
                      'shrink-0 self-start rounded-xl text-xs font-semibold cursor-pointer',
                      needsExplanation
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : needsDoctorConfirm
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-white',
                    )}
                  >
                    {needsExplanation
                      ? 'Gửi giải trình ngay'
                      : needsDoctorConfirm
                        ? 'Xem kết quả & Xác nhận'
                        : 'Xem chi tiết'}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Popup chi tiết & Gửi giải trình / Xác nhận đóng của Bác sĩ */}
      <Dialog
        open={Boolean(active)}
        onOpenChange={(open) => {
          if (!open && !submitting && !closingComplaint) {
            setSelected(null);
            setDetail(null);
            setNotes('');
            setFiles([]);
            setSubmitError('');
            clearComplaintIdFromUrl();
          }
        }}
      >
        <DialogContent className="flex max-h-[92dvh] w-[95vw] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-4xl sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
          {active && (() => {
            const activeParties = resolveComplaintParties(detail, selected);
            return (
            <>
              <DialogHeader className="shrink-0 bg-gradient-to-r from-[#09253b] to-[#0037c1] px-5 py-3.5 text-left text-white sm:px-6 sm:py-4">
                <div className="flex flex-wrap items-center gap-2 pr-8 text-xs text-blue-100">
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    {COMPLAINT_STATUS_LABELS[active.status]}
                  </span>
                  <span className="tabular-nums text-[11px] text-blue-200/90">
                    {active.complaintCode}
                  </span>
                </div>
                <DialogTitle className="mt-1 text-base font-semibold text-white">
                  {getComplaintCategoryLabel(active.complaintCategory)}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-blue-100/90">
                  Gia đình: <strong className="text-white">{activeParties.familyName}</strong>
                  {' · '}CSYT: <strong className="text-white">{activeParties.facilityName}</strong>
                </DialogDescription>
              </DialogHeader>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-sm sm:p-6">
                {detailLoading && (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>Đang cập nhật thông tin…</span>
                  </div>
                )}

                {/* 1. Nội dung phản ánh */}
                <section className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                      <span>Nội dung phản ánh</span>
                    </h4>
                    <span className="text-xs text-slate-500">
                      {dateFormat.format(new Date(active.createdAt))}
                    </span>
                  </div>
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                      {active.description}
                    </p>
                    <ComplaintEvidenceList
                      complaintId={active.id}
                      attachments={active.evidenceAttachments}
                      label="Tài liệu đính kèm"
                    />
                  </div>
                </section>

                {/* 2A. Nếu Bác sĩ là người gửi -> hiển thị giải trình của Gia đình */}
                {activeIsDoctorFiled ? (
                  <section className="space-y-2.5">
                    <h4 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 font-bold text-slate-900 text-sm">
                      <UsersRound className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span>Giải trình từ Hộ gia đình</span>
                    </h4>
                    {active.familyResponse ? (
                      <div className="rounded-2xl border border-blue-200 bg-blue-50/45 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950">
                          <span className="font-bold">Đại diện hộ gia đình đã phản hồi</span>
                          {active.familyRespondedAt && (
                            <span className="text-[11px] text-blue-700">
                              {dateFormat.format(new Date(active.familyRespondedAt))}
                            </span>
                          )}
                        </div>
                        <div className="rounded-xl border border-blue-100 bg-white p-4">
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                            {active.familyResponse}
                          </p>
                        </div>
                        <ComplaintEvidenceList
                          complaintId={active.id}
                          attachments={active.familyEvidenceAttachments}
                          label="Ảnh & tài liệu giải trình từ hộ gia đình"
                        />
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <span>
                          Hộ gia đình chưa gửi giải trình bổ sung. Ban quản trị FamiDoc sẽ xử lý trực tiếp (Cơ sở y tế chỉ nắm bắt thông tin để theo dõi hỗ trợ bác sĩ).
                        </span>
                      </div>
                    )}
                  </section>
                ) : (
                  /* 2B. Nếu Gia đình là người gửi -> hiển thị form/kết quả giải trình của Bác sĩ */
                  <section className="space-y-2.5">
                    <h4 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 font-bold text-slate-900 text-sm">
                      <Stethoscope className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span>Giải trình &amp; Bằng chứng của Bác sĩ</span>
                    </h4>

                    {active.doctorResponse ? (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                          <span className="font-bold flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            Bác sĩ đã gửi giải trình
                          </span>
                          {active.doctorRespondedAt && (
                            <span className="text-[11px] text-emerald-700">
                              {dateFormat.format(new Date(active.doctorRespondedAt))}
                            </span>
                          )}
                        </div>
                        <div className="rounded-xl border border-emerald-100 bg-white p-4">
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                            {active.doctorResponse}
                          </p>
                        </div>
                        <ComplaintEvidenceList
                          complaintId={active.id}
                          attachments={active.doctorEvidenceAttachments}
                          label="Ảnh & tài liệu giải trình bác sĩ đã gửi"
                        />
                      </div>
                    ) : canExplain ? (
                      <form
                        noValidate
                        onSubmit={handleSubmitExplanation}
                        className="space-y-3.5 rounded-2xl border border-blue-200 bg-blue-50/40 p-4 sm:p-5"
                      >
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="doctor-complaint-explanation"
                            className="text-xs sm:text-sm font-bold text-slate-900"
                          >
                            Nội dung giải trình gửi Cơ sở y tế &amp; Ban quản trị{' '}
                            <span className="text-rose-500">*</span>
                          </Label>
                          <Textarea
                            id="doctor-complaint-explanation"
                            rows={4}
                            maxLength={4000}
                            disabled={submitting}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Trình bày rõ diễn biến ca khám, thời gian liên hệ với gia đình, lý do khách quan (nếu có) để CSYT và Ban quản trị có đầy đủ căn cứ..."
                            className="rounded-xl bg-white text-xs sm:text-sm"
                          />
                          <div className="flex justify-between text-[11px] text-slate-500">
                            <span>Tối thiểu 10 ký tự</span>
                            <span className="tabular-nums">
                              {notes.trim().length}/4000
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800">
                              Đính kèm ảnh/tài liệu chứng minh (tối đa {MAX_DOCTOR_EVIDENCE_FILES} tệp, mỗi tệp tối đa 5 MB)
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                              {files.length}/{MAX_DOCTOR_EVIDENCE_FILES}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              id="doctor-explanation-files"
                              type="file"
                              multiple
                              accept=".pdf,.png,.jpg,.jpeg"
                              disabled={
                                submitting ||
                                files.length >= MAX_DOCTOR_EVIDENCE_FILES
                              }
                              className="hidden"
                              onChange={(e) => {
                                const picked = Array.from(
                                  e.currentTarget.files ?? [],
                                );
                                e.currentTarget.value = '';
                                setSubmitError('');
                                if (!picked.length) return;
                                if (
                                  files.length + picked.length >
                                  MAX_DOCTOR_EVIDENCE_FILES
                                ) {
                                  setSubmitError(
                                    `Chỉ được đính kèm tối đa ${MAX_DOCTOR_EVIDENCE_FILES} ảnh/tệp bằng chứng.`,
                                  );
                                  return;
                                }
                                if (
                                  picked.some((f) => !isAllowedEvidenceFile(f))
                                ) {
                                  setSubmitError(
                                    'Chỉ chấp nhận tệp định dạng PDF, PNG hoặc JPEG.',
                                  );
                                  return;
                                }
                                if (
                                  picked.some(
                                    (f) =>
                                      f.size === 0 || f.size > 5 * 1024 * 1024,
                                  )
                                ) {
                                  setSubmitError(
                                    'Mỗi tệp phải có dung lượng từ 1 byte đến 5 MB.',
                                  );
                                  return;
                                }
                                setFiles([...files, ...picked]);
                              }}
                            />
                            <label
                              htmlFor="doctor-explanation-files"
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700',
                                submitting ||
                                  files.length >= MAX_DOCTOR_EVIDENCE_FILES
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
                                  className="inline-flex max-w-52 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-900"
                                >
                                  <span className="truncate">{file.name}</span>
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    aria-label={`Xóa tệp ${file.name}`}
                                    onClick={() =>
                                      setFiles(
                                        files.filter((_, pos) => pos !== index),
                                      )
                                    }
                                    className="text-blue-700 hover:text-blue-950 cursor-pointer"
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

                        <div className="flex justify-end">
                          <Button
                            type="submit"
                            disabled={submitting || notes.trim().length < 10}
                            className="rounded-xl bg-primary text-white hover:bg-primary/90 text-xs sm:text-sm font-semibold cursor-pointer"
                          >
                            {submitting ? 'Đang gửi giải trình…' : 'Gửi giải trình'}
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <span>
                          {active.status === 'SUBMITTED'
                            ? 'Hồ sơ đang chờ Admin xác nhận phản ánh. Khi chuyển sang bước xác minh, bạn có thể gửi giải trình trực tiếp tại đây.'
                            : 'Hồ sơ đã hoàn tất giai đoạn xác minh.'}
                        </span>
                      </div>
                    )}
                  </section>
                )}

                {/* 3. Biên bản CSYT (chỉ hiển thị với phản ánh từ gia đình nếu đã có) */}
                {!activeIsDoctorFiled && active.facilityResponse && (
                  <section className="space-y-2">
                    <h4 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 font-bold text-slate-900 text-sm">
                      <Building2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                      <span>Biên bản xác minh từ Cơ sở y tế</span>
                    </h4>
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
                      <p className="whitespace-pre-wrap break-words rounded-xl border border-indigo-100 bg-white p-3.5 text-sm text-slate-800">
                        {active.facilityResponse}
                      </p>
                    </div>
                  </section>
                )}

                {/* 4. Kết quả giải quyết của Admin + Nút Bác sĩ xác nhận đóng (nếu Bác sĩ là người gửi) */}
                {active.resolutionNotes && (
                  <section className="space-y-2">
                    <h4 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 font-bold text-slate-900 text-sm">
                      <Gavel className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      <span>Kết quả giải quyết của Admin</span>
                    </h4>
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                      {active.resolutionOutcome && (
                        <Badge className="bg-emerald-600 text-white text-xs font-bold">
                          {COMPLAINT_OUTCOME_DESCRIPTIONS[
                            active.resolutionOutcome
                          ]?.label || active.resolutionOutcome}
                        </Badge>
                      )}
                      <p className="whitespace-pre-wrap break-words rounded-xl border border-emerald-100 bg-white p-3.5 text-sm text-slate-800">
                        {active.resolutionNotes}
                      </p>

                      {canDoctorConfirmClose && (
                        <div className="flex flex-col gap-2.5 rounded-xl border border-emerald-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-xs text-slate-700 leading-relaxed">
                            Nếu bạn đồng ý với kết luận xử lý của Ban quản trị, bấm xác nhận để hoàn tất và đóng hồ sơ phản ánh này.
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            disabled={closingComplaint}
                            onClick={() => void handleConfirmClose()}
                            className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                            {closingComplaint
                              ? 'Đang đóng hồ sơ…'
                              : 'Đồng ý kết quả & Đóng hồ sơ'}
                          </Button>
                        </div>
                      )}
                    </div>
                  </section>
                )}
              </div>

              <DialogFooter className="shrink-0 flex-row items-center justify-end border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-7">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting || closingComplaint}
                  onClick={() => {
                    setSelected(null);
                    setDetail(null);
                  }}
                >
                  Đóng
                </Button>
              </DialogFooter>
            </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Modal Bác sĩ gửi phản ánh Hộ gia đình */}
      <Dialog
        open={showCreateModal}
        onOpenChange={(nextOpen) => {
          if (!createSubmitting) {
            setShowCreateModal(nextOpen);
            if (!nextOpen) {
              setCreateFiles([]);
              setCreateError('');
            }
          }
        }}
      >
        <DialogContent className="flex max-h-[90dvh] w-[95vw] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-xl sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
          <DialogHeader className="shrink-0 bg-gradient-to-r from-rose-700 to-rose-600 p-5 text-left text-white">
            <div className="pr-8 text-xs font-semibold text-rose-100">
              Bảo vệ bác sĩ &amp; quy tắc phối hợp
            </div>
            <DialogTitle className="mt-0.5 text-base font-bold text-white sm:text-lg">
              Gửi phản ánh hộ gia đình lên Ban quản trị
            </DialogTitle>
            <DialogDescription className="text-xs text-rose-100/90">
              Phản ánh được gửi thẳng tới Ban quản trị FamiDoc để xử lý trực tiếp (Cơ sở y tế chỉ nắm bắt thông tin để đồng hành cùng bác sĩ).
            </DialogDescription>
          </DialogHeader>

          <form
            noValidate
            onSubmit={handleCreateDoctorComplaint}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-xs sm:text-sm">
              <div className="space-y-1.5">
                <Label
                  htmlFor="doctor-complaint-contract"
                  className="text-xs font-semibold text-slate-800"
                >
                  Hợp đồng / Hộ gia đình liên quan <span className="text-rose-500">*</span>
                </Label>
                <select
                  id="doctor-complaint-contract"
                  disabled={createSubmitting || contracts.length === 0}
                  value={createContractId}
                  onChange={(e) => setCreateContractId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-medium text-slate-800"
                >
                  {contracts.length === 0 ? (
                    <option value="">Chưa có hộ gia đình đang quản lý (hợp đồng hiệu lực)</option>
                  ) : (
                    contracts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.familyRepresentativeName || 'Hộ gia đình'}
                        {c.careGroupName ? ` (${c.careGroupName})` : ''}
                        {c.contractNumber ? ` — HĐ ${c.contractNumber}` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {(() => {
                const chosen = contracts.find((c) => c.id === createContractId);
                if (!chosen) return null;
                return (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 text-xs sm:grid-cols-2">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">
                        Gia đình bị phản ánh
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        {chosen.familyRepresentativeName ||
                          chosen.careGroupName ||
                          'Đại diện hộ gia đình'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">
                        Bác sĩ gửi phản ánh (thuộc CSYT)
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        {chosen.assignedDoctorName || chosen.doctorName || 'Bác sĩ phụ trách'}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Thuộc: {chosen.facilityName || 'Cơ sở y tế quản lý'}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-1.5">
                <Label
                  htmlFor="doctor-complaint-category"
                  className="text-xs font-semibold text-slate-800"
                >
                  Loại sự cố <span className="text-rose-500">*</span>
                </Label>
                <select
                  id="doctor-complaint-category"
                  disabled={createSubmitting}
                  value={createCategory}
                  onChange={(e) =>
                    setCreateCategory(e.target.value as ComplaintCategory)
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-medium text-slate-800"
                >
                  {DOCTOR_COMPLAINT_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="doctor-complaint-description"
                  className="text-xs font-semibold text-slate-800"
                >
                  Mô tả chi tiết sự việc <span className="text-rose-500">*</span>
                </Label>
                <Textarea
                  id="doctor-complaint-description"
                  rows={4}
                  maxLength={4000}
                  disabled={createSubmitting}
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  placeholder="Nêu rõ thời gian hẹn khám, tình huống gia đình không phối hợp / không mở cửa / ứng xử chưa phù hợp để Ban quản trị làm việc với gia đình..."
                  className="rounded-xl text-xs sm:text-sm"
                />
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Tối thiểu 10 ký tự</span>
                  <span className="tabular-nums">
                    {createDescription.trim().length}/4000
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    Ảnh / tài liệu bằng chứng (tối đa {MAX_DOCTOR_EVIDENCE_FILES} tệp, mỗi tệp tối đa 5 MB)
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {createFiles.length}/{MAX_DOCTOR_EVIDENCE_FILES}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="doctor-create-complaint-files"
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg"
                    disabled={
                      createSubmitting ||
                      createFiles.length >= MAX_DOCTOR_EVIDENCE_FILES
                    }
                    className="hidden"
                    onChange={(e) => {
                      const picked = Array.from(e.currentTarget.files ?? []);
                      e.currentTarget.value = '';
                      setCreateError('');
                      if (!picked.length) return;
                      if (
                        createFiles.length + picked.length >
                        MAX_DOCTOR_EVIDENCE_FILES
                      ) {
                        setCreateError(
                          `Chỉ được đính kèm tối đa ${MAX_DOCTOR_EVIDENCE_FILES} ảnh/tệp bằng chứng.`,
                        );
                        return;
                      }
                      if (picked.some((f) => !isAllowedEvidenceFile(f))) {
                        setCreateError(
                          'Chỉ chấp nhận tệp định dạng PDF, PNG hoặc JPEG.',
                        );
                        return;
                      }
                      if (
                        picked.some(
                          (f) => f.size === 0 || f.size > 5 * 1024 * 1024,
                        )
                      ) {
                        setCreateError(
                          'Mỗi tệp phải có dung lượng từ 1 byte đến 5 MB.',
                        );
                        return;
                      }
                      setCreateFiles([...createFiles, ...picked]);
                    }}
                  />
                  <label
                    htmlFor="doctor-create-complaint-files"
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-700',
                      createSubmitting ||
                        createFiles.length >= MAX_DOCTOR_EVIDENCE_FILES
                        ? 'cursor-not-allowed opacity-50'
                        : 'cursor-pointer hover:bg-slate-200',
                    )}
                  >
                    <Upload className="size-3.5" aria-hidden="true" />
                    <span>Chọn ảnh / tài liệu bằng chứng</span>
                  </label>
                </div>

                {createFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {createFiles.map((file, index) => (
                      <span
                        key={`${file.name}:${file.size}:${index}`}
                        className="inline-flex max-w-52 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900"
                      >
                        <span className="truncate">{file.name}</span>
                        <button
                          type="button"
                          disabled={createSubmitting}
                          aria-label={`Xóa tệp phản ánh ${file.name}`}
                          onClick={() =>
                            setCreateFiles(
                              createFiles.filter((_, pos) => pos !== index),
                            )
                          }
                          className="text-blue-700 hover:text-blue-950 cursor-pointer"
                        >
                          <X className="size-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {createError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
                >
                  {createError}
                </div>
              )}
            </div>

            <DialogFooter className="shrink-0 flex-row items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <Button
                type="button"
                variant="outline"
                disabled={createSubmitting}
                onClick={() => setShowCreateModal(false)}
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={createSubmitting || contracts.length === 0}
                className="bg-rose-600 hover:bg-rose-700 text-white"
              >
                {createSubmitting ? 'Đang gửi phản ánh…' : 'Gửi phản ánh'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
