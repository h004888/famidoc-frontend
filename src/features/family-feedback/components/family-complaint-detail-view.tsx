'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { ComplaintPageShell } from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  readExistingSupportCaseId,
  reviewsApi,
  supportCasesApi,
  type ComplaintItem,
  type SupportCaseDetail,
  type SupportCaseSummary,
} from '@/lib/api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  COMPLAINT_STATUS_LABELS,
  getComplaintCategoryLabel,
  resolveComplaintParties,
} from '@/lib/complaint-labels';
import { ComplaintDetailContent } from './complaint-detail-content';

const BACK_HREF = '/family/feedback?tab=disputes';

/**
 * Trang chi tiết phản ánh của Hộ gia đình (thay cho popup): xem hồ sơ, viết giải trình
 * khi bác sĩ phản ánh, xác nhận đóng, yêu cầu xem xét lại / gửi câu hỏi cho Ban quản trị.
 */
export function FamilyComplaintDetailView({ complaintId }: { complaintId: string }) {
  const searchParams = useSearchParams();
  const requestedCaseId = searchParams?.get('supportCaseId')?.trim() || '';

  const [complaintDetail, setComplaintDetail] = useState<ComplaintItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState('');

  const [detailCases, setDetailCases] = useState<SupportCaseSummary[]>([]);
  const [activeCaseDetail, setActiveCaseDetail] = useState<SupportCaseDetail | null>(null);
  const [caseDetailLoading, setCaseDetailLoading] = useState(false);
  const [composerMode, setComposerMode] = useState<'APPEAL' | 'QUESTION' | null>(null);
  const [composerMessage, setComposerMessage] = useState('');
  const [composerFiles, setComposerFiles] = useState<File[]>([]);
  const [composerError, setComposerError] = useState('');
  const [composerSubmitting, setComposerSubmitting] = useState(false);
  const [closingComplaint, setClosingComplaint] = useState(false);
  const [familyExplainNotes, setFamilyExplainNotes] = useState('');
  const [familyExplainFiles, setFamilyExplainFiles] = useState<File[]>([]);
  const [familyExplainError, setFamilyExplainError] = useState('');
  const [familyExplainSubmitting, setFamilyExplainSubmitting] = useState(false);

  const loadSupportCaseDetail = useCallback(async (caseId: string) => {
    setCaseDetailLoading(true);
    try {
      const detail = await supportCasesApi.detail(caseId);
      setActiveCaseDetail(detail);
      return detail;
    } catch (cause) {
      toast.error(extractErrorMessage(cause, 'Không tải được trao đổi với Admin.'));
      return null;
    } finally {
      setCaseDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setDetailLoading(true);
    setDetailError('');
    void (async () => {
      try {
        const [fresh, casesPage] = await Promise.all([
          reviewsApi.getComplaintById(complaintId),
          supportCasesApi
            .list({ complaintId, limit: 10 })
            .catch(() => ({ items: [] as SupportCaseSummary[] })),
        ]);
        if (!active) return;
        setComplaintDetail(fresh);
        const foundCases = casesPage.items ?? [];
        setDetailCases(foundCases);
        const preferred = foundCases.find((c) => c.id === requestedCaseId) ?? foundCases[0];
        if (preferred) await loadSupportCaseDetail(preferred.id);
      } catch (cause) {
        if (!active) return;
        setDetailError(extractErrorMessage(cause, 'Không tải được chi tiết phản ánh.'));
      } finally {
        if (active) setDetailLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [complaintId, loadSupportCaseDetail, requestedCaseId]);

  const handleSubmitSupportCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintDetail || !composerMode || composerSubmitting) return;
    setComposerError('');

    const trimmed = composerMessage.trim();
    if (trimmed.length < 10 || trimmed.length > 2000) {
      setComposerError('Nội dung gửi phải có độ dài từ 10 đến 2.000 ký tự.');
      return;
    }

    setComposerSubmitting(true);
    try {
      let attachmentKeys: string[] | undefined;
      if (composerFiles.length > 0) {
        const uploaded = await Promise.all(
          composerFiles.map((file) => supportCasesApi.uploadAttachment(file)),
        );
        attachmentKeys = uploaded.map((item) => item.attachmentKey);
      }

      const created = await supportCasesApi.createComplaintCase({
        complaintId: complaintDetail.id,
        mode: composerMode,
        message: trimmed,
        ...(attachmentKeys ? { attachmentKeys } : {}),
      });

      setComposerMode(null);
      setComposerMessage('');
      setComposerFiles([]);
      setActiveCaseDetail(created);

      const refreshedPage = await supportCasesApi
        .list({ complaintId: complaintDetail.id, limit: 10 })
        .catch(() => null);
      if (refreshedPage?.items) setDetailCases(refreshedPage.items);

      toast.success(
        composerMode === 'APPEAL'
          ? `Đã gửi yêu cầu xem xét lại (${created.caseCode}). Ban quản trị sẽ xem lại toàn bộ hồ sơ và phản hồi tại đây.`
          : `Đã gửi câu hỏi trong hồ sơ (${created.caseCode}).`,
      );
    } catch (cause) {
      const existingId = readExistingSupportCaseId(cause);
      if (existingId && (await loadSupportCaseDetail(existingId))) {
        setComposerMode(null);
        setComposerMessage('');
        setComposerFiles([]);
        const cases = await supportCasesApi
          .list({ complaintId: complaintDetail.id, limit: 10 })
          .catch(() => null);
        if (cases) setDetailCases(cases.items ?? []);
        return;
      }
      setComposerError(
        extractErrorMessage(
          cause,
          'Không gửi được yêu cầu. Vui lòng kiểm tra lại và thử lại.',
        ),
      );
    } finally {
      setComposerSubmitting(false);
    }
  };

  const handleSubmitFamilyExplanation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintDetail || familyExplainSubmitting) return;
    setFamilyExplainError('');
    const trimmed = familyExplainNotes.trim();
    if (trimmed.length < 10 || trimmed.length > 4000) {
      setFamilyExplainError('Nội dung giải trình phải từ 10 đến 4.000 ký tự.');
      return;
    }
    setFamilyExplainSubmitting(true);
    try {
      let evidenceKeys: string[] | undefined;
      if (familyExplainFiles.length > 0) {
        const uploaded = await Promise.all(
          familyExplainFiles.map((file) => reviewsApi.uploadComplaintEvidence(file)),
        );
        evidenceKeys = uploaded.map((u) => u.evidenceKey);
      }
      const updated = await reviewsApi.submitFamilyExplanation(complaintDetail.id, {
        notes: trimmed,
        evidenceKeys,
      });
      setComplaintDetail((prev) => (prev ? { ...prev, ...updated } : updated));
      setFamilyExplainNotes('');
      setFamilyExplainFiles([]);
      toast.success('Đã gửi giải trình của gia đình tới Ban quản trị FamiDoc.');
    } catch (cause) {
      setFamilyExplainError(
        extractErrorMessage(cause, 'Không gửi được giải trình. Vui lòng thử lại.'),
      );
    } finally {
      setFamilyExplainSubmitting(false);
    }
  };

  const handleConfirmCloseComplaint = async () => {
    if (!complaintDetail || closingComplaint) return;
    setClosingComplaint(true);
    try {
      const closed = await reviewsApi.confirmCloseComplaint(complaintDetail.id);
      setComplaintDetail((prev) => (prev ? { ...prev, ...closed, status: 'CLOSED' } : closed));
      setComposerMode(null);
      setComposerMessage('');
      setComposerFiles([]);
      setComposerError('');
      toast.success('Gia đình đã xác nhận đồng ý kết quả và đóng hồ sơ phản ánh.');
    } catch (cause) {
      toast.error(
        extractErrorMessage(cause, 'Không thể đóng hồ sơ phản ánh lúc này. Vui lòng thử lại.'),
      );
    } finally {
      setClosingComplaint(false);
    }
  };

  if (!complaintDetail) {
    return (
      <ComplaintPageShell
        backHref={BACK_HREF}
        title={detailError ? 'Không mở được hồ sơ phản ánh' : 'Đang tải hồ sơ phản ánh…'}
      >
        {detailError ? (
          <>
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              {detailError}
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href={BACK_HREF}>Về danh sách phản ánh</Link>
            </Button>
          </>
        ) : (
          <div className="flex items-center gap-2 py-6 text-slate-500">
            <RefreshCw className="size-4 animate-spin text-primary" aria-hidden="true" />
            <span>Đang tải thông tin hồ sơ…</span>
          </div>
        )}
      </ComplaintPageShell>
    );
  }

  const parties = resolveComplaintParties(complaintDetail);

  return (
    <ComplaintPageShell
      backHref={BACK_HREF}
      statusLabel={COMPLAINT_STATUS_LABELS[complaintDetail.status]}
      code={complaintDetail.complaintCode}
      title={getComplaintCategoryLabel(complaintDetail.complaintCategory)}
      subtitle={
        <>
          CSYT: <strong className="text-white">{parties.facilityName}</strong>
          {parties.doctorName ? (
            <>
              {' · '}Bác sĩ: <strong className="text-white">{parties.doctorName}</strong>
            </>
          ) : null}
        </>
      }
    >
      <ComplaintDetailContent
        complaintDetail={complaintDetail}
        detailLoading={detailLoading}
        detailError={detailError}
        detailCases={detailCases}
        activeCaseDetail={activeCaseDetail}
        caseDetailLoading={caseDetailLoading}
        composerMode={composerMode}
        composerMessage={composerMessage}
        composerFiles={composerFiles}
        composerError={composerError}
        composerSubmitting={composerSubmitting}
        closingComplaint={closingComplaint}
        familyExplainNotes={familyExplainNotes}
        familyExplainFiles={familyExplainFiles}
        familyExplainError={familyExplainError}
        familyExplainSubmitting={familyExplainSubmitting}
        onConfirmCloseComplaint={() => void handleConfirmCloseComplaint()}
        onFamilyExplainNotesChange={setFamilyExplainNotes}
        onFamilyExplainFilesChange={setFamilyExplainFiles}
        onFamilyExplainErrorChange={setFamilyExplainError}
        onSubmitFamilyExplanation={handleSubmitFamilyExplanation}
        onComposerModeChange={setComposerMode}
        onComposerMessageChange={setComposerMessage}
        onComposerFilesChange={setComposerFiles}
        onComposerErrorChange={setComposerError}
        onSubmitSupportCase={handleSubmitSupportCase}
        onLoadSupportCaseDetail={loadSupportCaseDetail}
        onActiveCaseUpdated={setActiveCaseDetail}
      />
    </ComplaintPageShell>
  );
}
