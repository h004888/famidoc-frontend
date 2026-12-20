'use client';

import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  FileText,
  Hospital,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  medicalBooksApi,
  type BookDocument,
  type ReferralOrderStatus,
  type ReferralOrderSummary,
  type ReferralPatientProgress,
} from '@/lib/api/medical-books.api';
import type { PatientDocumentType } from '@/lib/api/patients.api';
import { prescriptionErrorMessage } from '@/lib/api/prescriptions.api';
import { downloadBookDocument } from './download-book-document';

const dateTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

const REFERRAL_STATUS_META: Record<
  ReferralOrderStatus,
  { label: string; className: string }
> = {
  ISSUED: {
    label: 'Chờ thực hiện',
    className: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  RESULT_SUBMITTED: {
    label: 'Đã nộp kết quả',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
  },
  REVIEWED: {
    label: 'Bác sĩ đã đối chiếu',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
};

const PROGRESS_LABELS: Record<ReferralPatientProgress, string> = {
  PENDING: 'Đang chờ lịch khám',
  COMPLETED: 'Đã đi khám & có kết quả',
  UNABLE_TO_ATTEND: 'Chưa đi khám được',
};

function formatDate(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : dateFormat.format(d);
}

function formatDateTime(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : dateTimeFormat.format(d);
}

function todayIsoDate() {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

export function ReferralOrderCard({
  referral,
  familyId,
  patientId,
  onUpdated,
  readOnly = false,
}: {
  referral: ReferralOrderSummary;
  familyId: string;
  patientId: string;
  onUpdated: () => void;
  readOnly?: boolean;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [progress, setProgress] = useState<ReferralPatientProgress>(
    referral.patientProgress === 'PENDING'
      ? 'COMPLETED'
      : referral.patientProgress,
  );
  const [patientNote, setPatientNote] = useState(referral.patientNote ?? '');
  const [documentName, setDocumentName] = useState('');
  const [documentType, setDocumentType] =
    useState<PatientDocumentType>('LAB_RESULT');
  const [recordedDate, setRecordedDate] = useState(todayIsoDate);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [downloadingId, setDownloadingId] = useState('');
  const [downloadError, setDownloadError] = useState('');

  const statusMeta =
    REFERRAL_STATUS_META[referral.status] ?? REFERRAL_STATUS_META.ISSUED;

  const openModal = () => {
    setProgress(
      referral.patientProgress === 'UNABLE_TO_ATTEND'
        ? 'UNABLE_TO_ATTEND'
        : 'COMPLETED',
    );
    setPatientNote(referral.patientNote ?? '');
    setDocumentName('');
    setDocumentType('LAB_RESULT');
    setRecordedDate(todayIsoDate());
    setSelectedFile(null);
    setSubmitError('');
    setModalOpen(true);
  };

  async function handleDownload(doc: BookDocument) {
    setDownloadingId(doc.id);
    setDownloadError('');
    try {
      await downloadBookDocument(familyId, patientId, doc.id, doc.documentName);
    } catch (error) {
      setDownloadError(
        prescriptionErrorMessage(
          error,
          'Chưa tải được tài liệu kết quả. Vui lòng thử lại.',
        ),
      );
    } finally {
      setDownloadingId('');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitError('');

    if (progress === 'UNABLE_TO_ATTEND' && !patientNote.trim()) {
      setSubmitError('Vui lòng nhập lý do chưa đi khám để bác sĩ nắm thông tin.');
      return;
    }

    if (selectedFile && selectedFile.size > 10 * 1024 * 1024) {
      setSubmitError('Tệp kết quả có dung lượng tối đa 10 MB.');
      return;
    }

    const formData = new FormData();
    formData.set('patientProgress', progress);
    if (patientNote.trim()) {
      formData.set('patientNote', patientNote.trim());
    }
    if (progress === 'COMPLETED' && selectedFile) {
      formData.set('file', selectedFile);
      formData.set('documentType', documentType);
      formData.set(
        'documentName',
        documentName.trim() || selectedFile.name || `Kết quả ${referral.referralCode}`,
      );
      if (recordedDate) {
        formData.set('recordedDate', recordedDate);
      }
    }

    setSubmitting(true);
    try {
      await medicalBooksApi.submitReferralResult(referral.id, formData);
      setModalOpen(false);
      setStatusMessage(
        progress === 'COMPLETED'
          ? 'Đã gửi tình trạng và kết quả khám cho bác sĩ.'
          : 'Đã cập nhật lý do chưa đi khám cho bác sĩ.',
      );
      onUpdated();
    } catch (error) {
      setSubmitError(
        prescriptionErrorMessage(
          error,
          'Chưa gửi được kết quả chỉ định. Vui lòng thử lại.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <section
        aria-label="Chỉ định khám thêm từ Bác sĩ"
        className="min-w-0 space-y-3.5 rounded-2xl border border-amber-200/90 bg-amber-50/40 p-4 shadow-xs sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-amber-200/70 pb-3">
          <div className="min-w-0 space-y-0.5">
            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Hospital size={16} className="shrink-0 text-amber-700" aria-hidden="true" />
              Chỉ định khám thêm từ Bác sĩ
            </h4>
            <p className="text-xs text-slate-600 tabular-nums">
              Mã phiếu: <strong>{referral.referralCode}</strong>
              {referral.issuedAt ? ` · Phát hành ${formatDateTime(referral.issuedAt)}` : ''}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
          >
            {referral.status === 'REVIEWED' && (
              <CheckCircle2 size={13} aria-hidden="true" />
            )}
            {statusMeta.label}
          </span>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-slate-500">
              Cơ sở / Chuyên khoa gợi ý
            </dt>
            <dd className="mt-0.5 break-words font-semibold text-slate-900">
              {referral.targetFacilityName}
            </dd>
          </div>
          {referral.transportationMethod && (
            <div className="min-w-0">
              <dt className="text-xs font-semibold text-slate-500">
                Phương tiện / Hỗ trợ di chuyển
              </dt>
              <dd className="mt-0.5 break-words text-slate-900">
                {referral.transportationMethod}
              </dd>
            </div>
          )}
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs font-semibold text-slate-500">
              Lý do &amp; nội dung cần kiểm tra
            </dt>
            <dd className="mt-0.5 whitespace-pre-wrap break-words text-slate-900">
              {referral.reasonForReferral}
            </dd>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs font-semibold text-slate-500">
              Tóm tắt lâm sàng gửi tuyến trên
            </dt>
            <dd className="mt-0.5 whitespace-pre-wrap break-words text-slate-800">
              {referral.clinicalSummary}
            </dd>
          </div>
        </dl>

        {/* Phản hồi hiện tại của gia đình */}
        {(referral.patientProgress !== 'PENDING' || referral.patientNote) && (
          <div className="rounded-xl border border-slate-200/80 bg-white p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <ClipboardList size={14} className="text-primary" aria-hidden="true" />
                Tình trạng gia đình báo cáo:{' '}
                <strong className="text-slate-900">
                  {PROGRESS_LABELS[referral.patientProgress] ?? referral.patientProgress}
                </strong>
              </span>
              {referral.submittedAt && (
                <span className="text-[11px] text-slate-500 tabular-nums">
                  Cập nhật {formatDateTime(referral.submittedAt)}
                </span>
              )}
            </div>
            {referral.patientNote && (
              <p className="mt-1.5 whitespace-pre-wrap break-words text-xs text-slate-700">
                Ghi chú: {referral.patientNote}
              </p>
            )}
          </div>
        )}

        {/* Danh sách tài liệu kết quả đã nộp */}
        {referral.documents && referral.documents.length > 0 && (
          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-white p-3">
            <p className="text-xs font-semibold text-slate-700">
              Tài liệu kết quả đã đính kèm ({referral.documents.length})
            </p>
            <ul className="divide-y divide-slate-100">
              {referral.documents.map((doc) => {
                const externalHref =
                  doc.fileUrl &&
                  URL.canParse(doc.fileUrl) &&
                  ['https:', 'http:'].includes(new URL(doc.fileUrl).protocol)
                    ? doc.fileUrl
                    : null;
                return (
                  <li
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText
                        size={15}
                        className="shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span className="break-words font-medium text-slate-900">
                        {doc.documentName}
                      </span>
                      {doc.recordedDate && (
                        <span className="text-slate-500 tabular-nums">
                          · {formatDate(doc.recordedDate)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {doc.downloadAvailable && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={Boolean(downloadingId)}
                          onClick={() => handleDownload(doc)}
                          className="h-7 gap-1 px-2 text-xs"
                        >
                          <Download size={13} aria-hidden="true" />
                          {downloadingId === doc.id ? 'Đang tải…' : 'Tải kết quả'}
                        </Button>
                      )}
                      {externalHref && (
                        <a
                          href={externalHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-4"
                        >
                          Mở tệp <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {downloadError && (
              <p role="alert" className="text-xs text-red-700">
                {downloadError}
              </p>
            )}
          </div>
        )}

        {statusMessage && (
          <p role="status" className="text-xs font-medium text-emerald-800">
            {statusMessage}
          </p>
        )}

        {!readOnly && referral.status !== 'REVIEWED' && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              onClick={openModal}
              className="gap-1.5 text-xs font-semibold"
            >
              <Upload size={14} aria-hidden="true" />
              {referral.status === 'RESULT_SUBMITTED'
                ? 'Cập nhật / Nộp thêm kết quả'
                : 'Cập nhật tình trạng & Nộp kết quả khám'}
            </Button>
          </div>
        )}
      </section>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Cập nhật tình trạng &amp; Nộp kết quả khám</DialogTitle>
            <DialogDescription>
              Phiếu chỉ định {referral.referralCode} · {referral.targetFacilityName}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <fieldset disabled={submitting} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor={`referral-progress-${referral.id}`}>
                  Tình trạng thực hiện chỉ định
                </Label>
                <select
                  id={`referral-progress-${referral.id}`}
                  value={progress}
                  onChange={(e) =>
                    setProgress(e.target.value as ReferralPatientProgress)
                  }
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="COMPLETED">Đã đi khám &amp; có kết quả</option>
                  <option value="UNABLE_TO_ATTEND">Chưa đi khám được</option>
                  <option value="PENDING">Đang chờ lịch khám</option>
                </select>
              </div>

              {progress === 'COMPLETED' && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-semibold text-slate-700">
                    Đính kèm tài liệu kết quả khám (PDF, PNG hoặc JPEG, tối đa 10 MB)
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor={`referral-file-${referral.id}`}>
                      Tệp kết quả khám
                    </Label>
                    <Input
                      id={`referral-file-${referral.id}`}
                      type="file"
                      accept="application/pdf,image/png,image/jpeg"
                      className="bg-white"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        setSelectedFile(file);
                        if (file && !documentName.trim()) {
                          setDocumentName(file.name.replace(/\.[^.]+$/, ''));
                        }
                      }}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor={`referral-doc-name-${referral.id}`}>
                        Tên tài liệu
                      </Label>
                      <Input
                        id={`referral-doc-name-${referral.id}`}
                        value={documentName}
                        onChange={(e) => setDocumentName(e.target.value)}
                        maxLength={200}
                        placeholder="VD: Kết quả siêu âm tim"
                        className="bg-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`referral-doc-type-${referral.id}`}>
                        Loại tài liệu
                      </Label>
                      <select
                        id={`referral-doc-type-${referral.id}`}
                        value={documentType}
                        onChange={(e) =>
                          setDocumentType(e.target.value as PatientDocumentType)
                        }
                        className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                      >
                        <option value="LAB_RESULT">Kết quả xét nghiệm</option>
                        <option value="IMAGING_XRAY_CT">Chẩn đoán hình ảnh</option>
                        <option value="DISCHARGE_SUMMARY">Giấy ra viện</option>
                        <option value="PRESCRIPTION">Đơn thuốc tuyến trên</option>
                        <option value="OTHER">Tài liệu khác</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`referral-doc-date-${referral.id}`}>
                      Ngày ghi nhận kết quả
                    </Label>
                    <Input
                      id={`referral-doc-date-${referral.id}`}
                      type="date"
                      value={recordedDate}
                      onChange={(e) => setRecordedDate(e.target.value)}
                      className="bg-white"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor={`referral-note-${referral.id}`}>
                  {progress === 'UNABLE_TO_ATTEND'
                    ? 'Lý do chưa đi khám *'
                    : 'Ghi chú cho bác sĩ'}
                </Label>
                <Textarea
                  id={`referral-note-${referral.id}`}
                  rows={3}
                  value={patientNote}
                  onChange={(e) => setPatientNote(e.target.value)}
                  maxLength={2000}
                  placeholder={
                    progress === 'UNABLE_TO_ATTEND'
                      ? 'VD: Gia đình bận công việc, dự kiến đưa bác đi khám vào tuần sau...'
                      : 'VD: Đã khám ngày 02/12, bác sĩ chuyên khoa kết luận ổn định...'
                  }
                />
              </div>
            </fieldset>

            {submitError && (
              <p role="alert" className="text-sm text-red-700">
                {submitError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Đang gửi…' : 'Gửi cập nhật cho bác sĩ'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
