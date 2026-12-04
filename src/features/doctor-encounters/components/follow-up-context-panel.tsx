'use client';

import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, FileText, History } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type {
  PatientAdherenceStatus,
  PreviousVisitContext,
  ReferralOrderSummary,
} from '@/lib/api/medical-books.api';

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

function formatDateVi(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('vi-VN');
}

export interface FollowUpContextPanelProps {
  context?: PreviousVisitContext | null;
  onReviewReferral: (referralId: string) => Promise<void>;
}

export function FollowUpContextPanel({
  context,
  onReviewReferral,
}: FollowUpContextPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [reviewedIds, setReviewedIds] = useState<Record<string, boolean>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const prev = context?.previousVisit ?? null;
  const referrals = context?.pendingReferrals ?? [];

  if (!prev && referrals.length === 0) {
    return null;
  }

  const handleMarkReviewed = async (referralId: string) => {
    setReviewingId(referralId);
    try {
      await onReviewReferral(referralId);
      setReviewedIds((prevMap) => ({ ...prevMap, [referralId]: true }));
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <Card className="border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-indigo-950">
          <History className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>Dấu vết lịch sử khám gần nhất &amp; Chỉ định cần đối chiếu</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setExpanded((v) => !v)}
          className="h-7 px-2 text-xs text-indigo-800"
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
          {prev && (
            <div className="rounded-xl border border-indigo-200/80 bg-white p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  Lần khám trước ({formatDateVi(prev.scheduledDate)}) — {prev.doctorName}
                </span>
                <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700">
                  {prev.icd10Code} · {prev.icd10Diagnosis}
                </Badge>
              </div>
              {prev.prescription && prev.prescription.details.length > 0 && (
                <p className="text-slate-600">
                  <strong>Đơn thuốc trước:</strong>{' '}
                  {prev.prescription.details.map((d) => d.medicineName).join(', ')}
                </p>
              )}
              {prev.patientAdherenceStatus && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-semibold text-slate-700">
                    Bệnh nhân tự cập nhật tuân thủ:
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

          {referrals.map((ref) => {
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
                <p className="text-slate-700">
                  <strong>Nội dung chỉ định:</strong> {ref.reasonForReferral}
                </p>
                {ref.patientNote && (
                  <p className="text-slate-600">
                    <strong>Phản hồi của gia đình:</strong> {ref.patientNote}
                  </p>
                )}
                {ref.documents.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="font-semibold text-slate-700">Kết quả đính kèm:</span>
                    {ref.documents.map((doc) => (
                      <a
                        key={doc.id}
                        href={doc.fileUrl ?? '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{doc.documentName}</span>
                      </a>
                    ))}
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
  );
}
