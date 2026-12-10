'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  FileText,
  History,
  Loader2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  medicalBooksApi,
  type BookDocument,
  type BookVisitDetail,
  type PatientAdherenceStatus,
  type PreviousVisitContext,
  type ReferralOrderSummary,
  type ReferralPatientProgress,
} from '@/lib/api/medical-books.api';
import { downloadBookDocument } from '@/features/prescriptions/components/download-book-document';
import { MemberVisitRecordView } from './member-visit-record-view';

const ADHERENCE_LABELS: Record<
  PatientAdherenceStatus,
  { label: string; className: string }
> = {
  FULL: {
    label: 'Tuân thủ đầy đủ',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  PARTIAL: {
    label: 'Tuân thủ một phần',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  NOT_FOLLOWED: {
    label: 'Chưa thực hiện',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  SIDE_EFFECTS: {
    label: 'Gặp tác dụng phụ',
    className: 'border-red-300 bg-red-50 text-red-800',
  },
};

const REFERRAL_STATUS_LABELS: Record<
  ReferralOrderSummary['status'],
  { label: string; className: string }
> = {
  ISSUED: {
    label: 'Chờ đi khám / nộp kết quả',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  RESULT_SUBMITTED: {
    label: 'Đã có kết quả - Chờ đối chiếu',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
  },
  REVIEWED: {
    label: 'Đã đối chiếu',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
};

const PROGRESS_LABELS: Record<ReferralPatientProgress, string> = {
  PENDING: 'Đang chờ đi khám',
  COMPLETED: 'Đã đi khám & có kết quả',
  UNABLE_TO_ATTEND: 'Chưa đi khám được',
};

function formatDateVi(iso?: string | null) {
  if (!iso) return '';
  const raw = String(iso).trim();
  const dateOnly = raw.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly) && !raw.includes('T')) {
    const [yyyy, mm, dd] = dateOnly.split('-');
    return `${dd}/${mm}/${yyyy}`;
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return dateOnly;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}

function getSafeExternalUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? url
      : null;
  } catch {
    return null;
  }
}

export interface FollowUpContextPanelProps {
  context?: PreviousVisitContext | null;
  familyId?: string;
  patientId?: string;
  onReviewReferral: (referralId: string) => Promise<void>;
}

export function FollowUpContextPanel({
  context,
  familyId,
  patientId,
  onReviewReferral,
}: FollowUpContextPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [reviewedIds, setReviewedIds] = useState<Record<string, boolean>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [docError, setDocError] = useState('');
  const [drawerEncounterId, setDrawerEncounterId] = useState<string | null>(null);
  const [drawerSubtitle, setDrawerSubtitle] = useState('');
  const [visitCache, setVisitCache] = useState<Record<string, BookVisitDetail>>({});
  const [drawerError, setDrawerError] = useState('');
  const [drawerReloadTick, setDrawerReloadTick] = useState(0);

  const prev = context?.previousVisit ?? null;
  const referrals = context?.pendingReferrals ?? [];
  const latestVisitReferrals = prev
    ? referrals.filter((r) => !r.encounterId || r.encounterId === prev.encounterId)
    : referrals;
  const visibleReferrals = latestVisitReferrals.slice(0, 1);
  const activeDrawerDetail = drawerEncounterId
    ? visitCache[drawerEncounterId] ?? null
    : null;
  const drawerLoading = Boolean(
    drawerEncounterId && !activeDrawerDetail && !drawerError,
  );

  useEffect(() => {
    if (!drawerEncounterId || visitCache[drawerEncounterId]) {
      return;
    }
    const controller = new AbortController();
    medicalBooksApi
      .visit(drawerEncounterId, controller.signal, patientId)
      .then((detail) => {
        if (controller.signal.aborted) return;
        setVisitCache((prevCache) => ({
          ...prevCache,
          [drawerEncounterId]: detail,
        }));
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setDrawerError(
          err instanceof Error && err.message
            ? err.message
            : 'Không thể tải hồ sơ lần khám trước.',
        );
      });
    return () => controller.abort();
  }, [drawerEncounterId, patientId, visitCache, drawerReloadTick]);

  if (!prev && visibleReferrals.length === 0) {
    return null;
  }

  const openVisitDrawer = (targetEncounterId: string, subtitle: string) => {
    setDrawerError('');
    setDrawerSubtitle(subtitle);
    setDrawerEncounterId(targetEncounterId);
  };

  const handleMarkReviewed = async (referralId: string) => {
    setReviewingId(referralId);
    try {
      await onReviewReferral(referralId);
      setReviewedIds((prevMap) => ({ ...prevMap, [referralId]: true }));
    } finally {
      setReviewingId(null);
    }
  };

  const handleViewDoc = async (doc: BookDocument) => {
    if (!familyId || !patientId || busyDocId) return;
    setDocError('');
    setBusyDocId(`view:${doc.id}`);
    try {
      const blob = await medicalBooksApi.downloadDocument(
        familyId,
        patientId,
        doc.id,
      );
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setDocError(`Không thể mở tài liệu "${doc.documentName}". Vui lòng thử tải về.`);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDownloadDoc = async (doc: BookDocument) => {
    if (!familyId || !patientId || busyDocId) return;
    setDocError('');
    setBusyDocId(`download:${doc.id}`);
    try {
      await downloadBookDocument(familyId, patientId, doc.id, doc.documentName);
    } catch {
      setDocError(`Không thể tải tài liệu "${doc.documentName}". Vui lòng thử lại.`);
    } finally {
      setBusyDocId(null);
    }
  };

  return (
    <>
      <Card className="gap-3 border-teal-200/80 bg-teal-50/30 p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-white text-teal-700">
            <History className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">
              Theo dõi từ lần khám trước &amp; Chỉ định cần đối chiếu
            </h3>
            <p className="text-[11px] text-slate-500">
              {[
                prev ? `Lần khám ${formatDateVi(prev.scheduledDate)}` : null,
                visibleReferrals.length > 0
                  ? `${visibleReferrals.length} phiếu chỉ định`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setExpanded((v) => !v)}
          className="h-7 px-2.5 text-xs border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        >
          {expanded ? (
            <>
              <span>Thu gọn</span>
              <ChevronUp className="w-3.5 h-3.5 ml-1" />
            </>
          ) : (
            <>
              <span>Mở rộng</span>
              <ChevronDown className="w-3.5 h-3.5 ml-1" />
            </>
          )}
        </Button>
      </div>

      {expanded && (
        <div className="space-y-3 text-xs">
          {docError && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {docError}
            </p>
          )}

          {prev && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Lần khám trước · {formatDateVi(prev.scheduledDate)}
                  </div>
                  <div className="font-bold text-slate-900">{prev.doctorName}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(prev.icd10Code || prev.icd10Diagnosis) && (
                    <Badge
                      variant="outline"
                      className="border-teal-200 bg-teal-50/70 text-teal-900 font-medium"
                    >
                      {[prev.icd10Code, prev.icd10Diagnosis]
                        .filter(Boolean)
                        .join(' · ')}
                    </Badge>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      openVisitDrawer(
                        prev.encounterId,
                        `Ngày ${formatDateVi(prev.scheduledDate)} · ${prev.doctorName}`,
                      )
                    }
                    className="h-7 px-2.5 text-[11px] font-semibold border-teal-200 bg-teal-50/50 text-teal-800 hover:bg-teal-100/70"
                  >
                    <FileText className="w-3 h-3 mr-1" />
                    Xem hồ sơ cũ
                  </Button>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {prev.treatmentPlan && (
                  <div className="rounded-lg bg-slate-50/80 px-3 py-2 space-y-0.5">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Kế hoạch xử trí trước
                    </span>
                    <p className="text-slate-800 leading-relaxed">{prev.treatmentPlan}</p>
                  </div>
                )}
                {prev.prescription && prev.prescription.details.length > 0 && (
                  <div className="rounded-lg bg-slate-50/80 px-3 py-2 space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Đơn thuốc trước ({prev.prescription.details.length} thuốc)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {prev.prescription.details.map((d, idx) => (
                        <span
                          key={`${d.medicineName}-${idx}`}
                          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-800"
                        >
                          {d.medicineName}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {prev.patientAdherenceStatus && (
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                  <span className="font-semibold text-slate-700">
                    Tuân thủ điều trị:
                  </span>
                  <Badge
                    variant="outline"
                    className={
                      ADHERENCE_LABELS[prev.patientAdherenceStatus]?.className ??
                      'border-slate-200 bg-slate-50 text-slate-700'
                    }
                  >
                    {ADHERENCE_LABELS[prev.patientAdherenceStatus]?.label ??
                      prev.patientAdherenceStatus}
                  </Badge>
                  {prev.patientAdherenceNote && (
                    <span className="text-slate-600 italic">
                      &ldquo;{prev.patientAdherenceNote}&rdquo;
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {visibleReferrals.map((ref) => {
            const effectiveStatus = reviewedIds[ref.id] ? 'REVIEWED' : ref.status;
            const statusMeta = REFERRAL_STATUS_LABELS[effectiveStatus];
            return (
              <div
                key={ref.id}
                className="rounded-xl border border-amber-200 bg-white p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-900">
                    Phiếu chỉ định {ref.referralCode} — {ref.targetFacilityName}
                  </div>
                  <Badge variant="outline" className={statusMeta.className}>
                    {statusMeta.label}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                  {ref.issuedAt && <span>Ngày chỉ định: {formatDateVi(ref.issuedAt)}</span>}
                  <span>
                    Tiến độ gia đình: {PROGRESS_LABELS[ref.patientProgress] ?? ref.patientProgress}
                  </span>
                  {ref.submittedAt && <span>Ngày nộp KQ: {formatDateVi(ref.submittedAt)}</span>}
                </div>
                <p className="text-slate-700">
                  <strong>Nội dung chỉ định:</strong> {ref.reasonForReferral}
                </p>
                {ref.clinicalSummary && (
                  <p className="text-slate-600">
                    <strong>Tóm tắt lâm sàng đã gửi:</strong> {ref.clinicalSummary}
                  </p>
                )}
                {ref.transportationMethod && (
                  <p className="text-slate-600">
                    <strong>Lưu ý di chuyển:</strong> {ref.transportationMethod}
                  </p>
                )}
                {ref.patientNote && (
                  <p className="text-slate-600">
                    <strong>Phản hồi của gia đình:</strong> {ref.patientNote}
                  </p>
                )}
                {ref.documents.length > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                    <div className="font-semibold text-slate-700">
                      Kết quả đính kèm ({ref.documents.length}):
                    </div>
                    <ul className="divide-y divide-slate-200/70">
                      {ref.documents.map((doc) => {
                        const externalHref = getSafeExternalUrl(doc.fileUrl);
                        const canUsePrivateApi = Boolean(
                          doc.downloadAvailable && familyId && patientId,
                        );
                        return (
                          <li
                            key={doc.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-1.5 first:pt-0 last:pb-0"
                          >
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                              <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <span>{doc.documentName}</span>
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {canUsePrivateApi && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={Boolean(busyDocId)}
                                    onClick={() => void handleViewDoc(doc)}
                                    className="h-7 px-2 text-[11px] gap-1 border-blue-200 bg-white text-blue-700 hover:bg-blue-50"
                                  >
                                    <Eye className="w-3 h-3" />
                                    {busyDocId === `view:${doc.id}` ? 'Đang mở…' : 'Xem kết quả'}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={Boolean(busyDocId)}
                                    onClick={() => void handleDownloadDoc(doc)}
                                    className="h-7 px-2 text-[11px] gap-1 bg-white"
                                  >
                                    <Download className="w-3 h-3" />
                                    {busyDocId === `download:${doc.id}` ? 'Đang tải…' : 'Tải về'}
                                  </Button>
                                </>
                              )}
                              {externalHref && (
                                <a
                                  href={externalHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Mở liên kết</span>
                                </a>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                {effectiveStatus !== 'REVIEWED' && (
                  <div className="flex justify-end pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={reviewingId === ref.id}
                      onClick={() => void handleMarkReviewed(ref.id)}
                      className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                      {reviewingId === ref.id ? 'Đang lưu...' : 'Đánh dấu đã đối chiếu'}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      </Card>

      <Sheet
        open={Boolean(drawerEncounterId)}
        onOpenChange={(open) => {
          if (!open) setDrawerEncounterId(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full sm:max-w-3xl p-0 gap-0 overflow-hidden"
        >
          <SheetHeader className="border-b border-slate-200 bg-white px-5 py-4 pr-12">
            <SheetTitle className="text-base font-bold text-slate-900">
              Hồ sơ lần khám trước
            </SheetTitle>
            <SheetDescription className="text-xs text-slate-500">
              {drawerSubtitle || 'Đối chiếu bệnh án cũ ngay trên màn hình khám hiện tại'}
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto bg-slate-50/70 p-4 sm:p-5">
            {drawerLoading && (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                <span>Đang tải hồ sơ lần khám trước…</span>
              </div>
            )}
            {!drawerLoading && drawerError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 space-y-2">
                <p>{drawerError}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setDrawerError('');
                    setDrawerReloadTick((t) => t + 1);
                  }}
                  className="bg-white"
                >
                  Thử lại
                </Button>
              </div>
            )}
            {!drawerLoading && !drawerError && activeDrawerDetail && (
              <MemberVisitRecordView detail={activeDrawerDetail} />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
