'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  History,
  Hospital,
  User,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { EncounterPatient } from '@/lib/api/encounters.api';
import {
  medicalBooksApi,
  type BookDocument,
  type BookVisitDetail,
  type PatientAdherenceStatus,
  type ReferralOrderStatus,
  type ReferralPatientProgress,
} from '@/lib/api/medical-books.api';
import { downloadBookDocument } from '@/features/prescriptions/components/download-book-document';
import { BachMaiPrescriptionSheet } from './bach-mai-prescription-sheet';
import { MemberPersonalProfileTab } from './member-personal-profile-tab';
import { MemberVisitHistoryTab } from './member-visit-history-tab';

const PROGRESSION_LABEL: Record<string, string> = {
  STABLE: 'Ổn định',
  IMPROVED: 'Cải thiện',
  WORSENED: 'Nặng hơn',
};

const SOURCE_LABEL: Record<string, string> = {
  SELF_PURCHASED: 'Tự mua không đơn',
  FAMIDOC_PRESCRIPTION: 'Đơn FamiDoc',
  OTHER_FACILITY: 'Đơn cơ sở khác',
  SUPPLEMENT: 'Thực phẩm chức năng',
};

const ASSESSMENT_LABEL: Record<string, string> = {
  CONTINUE: 'Tiếp tục',
  ADJUST: 'Điều chỉnh',
  STOP: 'Ngừng',
  CHECK: 'Cần kiểm tra',
};

const REFERRAL_STATUS_META: Record<
  ReferralOrderStatus,
  { label: string; className: string }
> = {
  ISSUED: {
    label: 'Chờ đi khám / nộp kết quả',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  RESULT_SUBMITTED: {
    label: 'Gia đình đã nộp kết quả',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
  },
  REVIEWED: {
    label: 'Đã đối chiếu',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
};

const REFERRAL_PROGRESS_LABEL: Record<ReferralPatientProgress, string> = {
  PENDING: 'Đang chờ lịch khám',
  COMPLETED: 'Đã đi khám & có kết quả',
  UNABLE_TO_ATTEND: 'Chưa đi khám được',
};

const ADHERENCE_META: Record<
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
    className: 'border-slate-300 bg-slate-100 text-slate-800',
  },
  SIDE_EFFECTS: {
    label: 'Gặp tác dụng phụ / Bất thường',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
};

function formatDateTimeVn(iso?: string | null) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}

function VisitRecordSections({
  detail,
  familyId,
}: {
  detail: BookVisitDetail;
  familyId: string;
}) {
  const [referralStatusOverride, setReferralStatusOverride] =
    useState<ReferralOrderStatus | null>(null);
  const [reviewingReferral, setReviewingReferral] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [downloadingDocId, setDownloadingDocId] = useState('');

  useEffect(() => {
    setReferralStatusOverride(null);
    setReviewError('');
  }, [detail.id, detail.patient.id]);

  const secondaryDiagnoses = (detail.diagnoses ?? []).filter((d) => !d.isPrimary);
  const progressionCode = detail.progression ?? detail.exam?.progression ?? '';
  const referral = detail.referralOrder ?? null;
  const effectiveReferralStatus: ReferralOrderStatus | null = referral
    ? (referralStatusOverride ?? referral.status)
    : null;
  const adherenceMeta = detail.patientAdherenceStatus
    ? ADHERENCE_META[detail.patientAdherenceStatus]
    : null;

  const handleMarkReviewed = async () => {
    if (!referral || reviewingReferral) return;
    setReviewingReferral(true);
    setReviewError('');
    try {
      await medicalBooksApi.reviewReferralOrder(referral.id);
      setReferralStatusOverride('REVIEWED');
    } catch (err) {
      setReviewError(
        err instanceof Error
          ? err.message
          : 'Chưa cập nhật được trạng thái đối chiếu. Vui lòng thử lại.',
      );
    } finally {
      setReviewingReferral(false);
    }
  };

  const handleDownloadDoc = async (doc: BookDocument) => {
    if (downloadingDocId) return;
    setDownloadingDocId(doc.id);
    try {
      await downloadBookDocument(
        familyId,
        detail.patient.id,
        doc.id,
        doc.documentName,
      );
    } finally {
      setDownloadingDocId('');
    }
  };

  return (
    <div className="space-y-5">
      {/* I. Hỏi bệnh */}
        <section className="space-y-1.5">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            I. Hỏi bệnh
          </h3>
          {detail.exam ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
              <p className="sm:col-span-2">
                <span className="text-slate-500">Lý do khám: </span>
                <strong className="text-slate-900">{detail.exam.chiefComplaint || '—'}</strong>
              </p>
              <p className="sm:col-span-2">
                <span className="text-slate-500">Bệnh sử: </span>
                <span className="text-slate-900">{detail.exam.anamnesis || '—'}</span>
              </p>
              <p>
                <span className="text-slate-500">Tiền sử bản thân: </span>
                <span className="text-slate-900">{detail.exam.personalHistory || '—'}</span>
              </p>
              <p>
                <span className="text-slate-500">Tiền sử gia đình: </span>
                <span className="text-slate-900">{detail.exam.familyHistory || '—'}</span>
              </p>
              <p>
                <span className="text-slate-500">Tuân thủ thuốc: </span>
                <span className="text-slate-900">{detail.exam.medicationAdherence || '—'}</span>
              </p>
              <p>
                <span className="text-slate-500">Người cung cấp thông tin: </span>
                <span className="text-slate-900">
                  {detail.exam.informantName
                    ? `${detail.exam.informantName}${detail.exam.informantRelation ? ` (${detail.exam.informantRelation})` : ''}`
                    : '—'}
                </span>
              </p>
            </div>
          ) : (
            <p className="text-slate-500">Chưa có nội dung hỏi bệnh.</p>
          )}
        </section>

        {/* II. Khám */}
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            II. Khám
          </h3>
          {detail.vitals && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="font-semibold text-slate-800">Chỉ số sinh hiệu</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-slate-700">
                {detail.vitals.systolicBp != null && (
                  <span>HA tâm thu: {detail.vitals.systolicBp} mmHg</span>
                )}
                {detail.vitals.diastolicBp != null && (
                  <span>HA tâm trương: {detail.vitals.diastolicBp} mmHg</span>
                )}
                {detail.vitals.heartRate != null && (
                  <span>Nhịp tim: {detail.vitals.heartRate} l/p</span>
                )}
                {detail.vitals.temperature != null && (
                  <span>Nhiệt độ: {detail.vitals.temperature}°C</span>
                )}
                {detail.vitals.spo2 != null && <span>SpO2: {detail.vitals.spo2}%</span>}
                {detail.vitals.respiratoryRate != null && (
                  <span>Nhịp thở: {detail.vitals.respiratoryRate} l/p</span>
                )}
                {detail.vitals.weightKg != null && (
                  <span>Cân nặng: {detail.vitals.weightKg} kg</span>
                )}
                {detail.vitals.heightCm != null && (
                  <span>Chiều cao: {detail.vitals.heightCm} cm</span>
                )}
              </div>
            </div>
          )}
          {detail.exam && (
            <div className="space-y-1">
              <p>
                <span className="text-slate-500">Toàn thân: </span>
                <span className="text-slate-900">{detail.exam.generalExam || '—'}</span>
              </p>
              <p>
                <span className="text-slate-500">Kết quả thăm khám: </span>
                <strong className="text-slate-900">{detail.exam.clinicalFindings || '—'}</strong>
              </p>
            </div>
          )}
        </section>

        {/* III. Chẩn đoán */}
        <section className="space-y-1.5">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            III. Chẩn đoán
          </h3>
          <p>
            <span className="text-slate-500">Bệnh chính: </span>
            <strong className="text-slate-900">
              {detail.exam?.icd10Code} — {detail.exam?.icd10Diagnosis}
            </strong>
          </p>
          {secondaryDiagnoses.length > 0 && (
            <p>
              <span className="text-slate-500">Bệnh kèm theo: </span>
              <span className="text-slate-900">
                {secondaryDiagnoses
                  .map((d) => `${d.icd10Code} — ${d.nameSnapshot || ''}`.trim())
                  .join('; ')}
              </span>
            </p>
          )}
          <p>
            <span className="text-slate-500">Diễn tiến: </span>
            <span className="text-slate-900">
              {PROGRESSION_LABEL[progressionCode] || progressionCode || '—'}
            </span>
          </p>
        </section>

        {/* IV. Tủ thuốc ở nhà */}
        <section className="space-y-1.5">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            IV. Tủ thuốc ở nhà
          </h3>
          {detail.homeMedications && detail.homeMedications.length > 0 ? (
            <ul className="list-disc pl-4 space-y-1 text-slate-700">
              {detail.homeMedications.map((m, idx) => (
                <li key={idx}>
                  <strong>{m.medicationName}</strong> ·{' '}
                  {SOURCE_LABEL[m.source] || m.source} ·{' '}
                  {ASSESSMENT_LABEL[m.assessment] || m.assessment}
                  {m.notes ? ` (${m.notes})` : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">Không ghi nhận thuốc đang tự dùng.</p>
          )}
          {detail.exam?.selfCareNotes && (
            <p>
              <span className="text-slate-500">Tự chăm sóc: </span>
              <span className="text-slate-900">{detail.exam.selfCareNotes}</span>
            </p>
          )}
        </section>

        {/* V. Xử trí & Đơn thuốc */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            V. Xử trí &amp; Đơn thuốc
          </h3>
          <div className="space-y-1">
            <p>
              <span className="text-slate-500">Kế hoạch điều trị: </span>
              <strong className="text-slate-900">{detail.exam?.treatmentPlan || '—'}</strong>
            </p>
          </div>
          {detail.prescription && (
            <BachMaiPrescriptionSheet
              facilityName={detail.facility?.facilityName}
              facilityAddress={detail.facility?.address}
              departmentLabel={
                detail.encounterType === 'TELEHEALTH' ? 'Khám từ xa' : 'Khám tại nhà'
              }
              prescriptionCode={detail.prescription.prescriptionCode}
              patientCode={detail.patient.id.slice(0, 10).toUpperCase()}
              orderCode={detail.id.slice(0, 12).toUpperCase()}
              patientName={detail.patient.fullName}
              dateOfBirth={detail.patient.dateOfBirth}
              gender={detail.patient.gender}
              diagnosis={
                detail.exam?.icd10Code
                  ? `${detail.exam.icd10Code} — ${detail.exam.icd10Diagnosis}`
                  : undefined
              }
              weightKg={detail.vitals?.weightKg}
              prescribedDate={detail.prescription.prescribedDate || detail.scheduledDate}
              doctorName={detail.doctorName}
              instructions={detail.prescription.instructions}
              drugs={detail.prescription.details}
            />
          )}
        </section>

        {/* VI. Chỉ định khám thêm / Chuyển tuyến */}
        {referral && effectiveReferralStatus && (
          <section className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 pb-2">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-amber-950">
                <Hospital className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                VI. Chỉ định khám thêm / Chuyển tuyến
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                  Mã phiếu: {referral.referralCode}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${REFERRAL_STATUS_META[effectiveReferralStatus].className}`}
                >
                  {REFERRAL_STATUS_META[effectiveReferralStatus].label}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
              <p>
                <span className="text-slate-500">Cơ sở / Chuyên khoa gợi ý: </span>
                <strong className="text-slate-900">{referral.targetFacilityName}</strong>
              </p>
              {referral.transportationMethod && (
                <p>
                  <span className="text-slate-500">Phương tiện di chuyển: </span>
                  <span className="text-slate-900">{referral.transportationMethod}</span>
                </p>
              )}
              <p className="sm:col-span-2">
                <span className="text-slate-500">Lý do &amp; nội dung cần kiểm tra: </span>
                <span className="text-slate-900 whitespace-pre-wrap">
                  {referral.reasonForReferral}
                </span>
              </p>
              <p className="sm:col-span-2">
                <span className="text-slate-500">Tóm tắt lâm sàng gửi tuyến trên: </span>
                <span className="text-slate-900 whitespace-pre-wrap">
                  {referral.clinicalSummary}
                </span>
              </p>
            </div>

            {(referral.patientProgress !== 'PENDING' || referral.patientNote) && (
              <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">
                    Phản hồi gia đình:{' '}
                    {REFERRAL_PROGRESS_LABEL[referral.patientProgress] ??
                      referral.patientProgress}
                  </span>
                  {referral.submittedAt && (
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Cập nhật {formatDateTimeVn(referral.submittedAt)}
                    </span>
                  )}
                </div>
                {referral.patientNote && (
                  <p className="text-slate-700 whitespace-pre-wrap">
                    Ghi chú: {referral.patientNote}
                  </p>
                )}
              </div>
            )}

            {referral.documents && referral.documents.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5">
                <div className="font-semibold text-slate-800">
                  Tài liệu kết quả gia đình đã nộp ({referral.documents.length})
                </div>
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
                        className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                          <FileText className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          {doc.documentName}
                        </span>
                        <div className="flex items-center gap-2">
                          {doc.downloadAvailable && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={Boolean(downloadingDocId)}
                              onClick={() => handleDownloadDoc(doc)}
                              className="h-7 px-2 text-[11px] gap-1"
                            >
                              <Download className="w-3 h-3" />
                              {downloadingDocId === doc.id ? 'Đang tải…' : 'Tải kết quả'}
                            </Button>
                          )}
                          {externalHref && (
                            <a
                              href={externalHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-teal-800 underline underline-offset-2"
                            >
                              Mở tệp <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {reviewError && (
              <p role="alert" className="text-red-700">
                {reviewError}
              </p>
            )}

            {effectiveReferralStatus === 'RESULT_SUBMITTED' && (
              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  size="sm"
                  disabled={reviewingReferral}
                  onClick={handleMarkReviewed}
                  className="h-8 bg-teal-700 hover:bg-teal-800 text-xs font-semibold"
                >
                  {reviewingReferral ? 'Đang xác nhận…' : 'Đánh dấu đã đối chiếu'}
                </Button>
              </div>
            )}
          </section>
        )}

        {/* Phản hồi tuân thủ điều trị từ gia đình */}
        {adherenceMeta && (
          <section className="space-y-1.5 rounded-xl border border-teal-200 bg-teal-50/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-teal-950">
                <ClipboardCheck
                  className="w-4 h-4 text-teal-700 shrink-0"
                  aria-hidden="true"
                />
                Phản hồi tuân thủ điều trị từ gia đình
              </h3>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${adherenceMeta.className}`}
              >
                {adherenceMeta.label}
              </span>
            </div>
            {detail.patientAdherenceNote && (
              <p className="text-slate-800 whitespace-pre-wrap">
                Ghi chú gia đình: {detail.patientAdherenceNote}
              </p>
            )}
            {detail.patientAdherenceUpdatedAt && (
              <p className="text-[11px] text-slate-500 tabular-nums">
                Cập nhật lúc {formatDateTimeVn(detail.patientAdherenceUpdatedAt)}
              </p>
            )}
          </section>
        )}
    </div>
  );
}

type MemberRecordTab = 'record' | 'profile' | 'history';

export function MemberVisitRecordView({
  detail,
  familyId,
  member,
  onBackToOverview,
}: {
  detail: BookVisitDetail;
  familyId?: string;
  member?: EncounterPatient | null;
  onBackToOverview?: () => void;
}) {
  const resolvedFamilyId = familyId || detail.patient.familyId || '';
  const [activeTab, setActiveTab] = useState<MemberRecordTab>('record');

  useEffect(() => {
    setActiveTab('record');
  }, [detail.id, detail.patient.id]);

  const finalizedText = formatDateTimeVn(detail.finalizedAt);

  return (
    <div className="space-y-4">
      {onBackToOverview && (
        <Button type="button" variant="ghost" size="sm" onClick={onBackToOverview}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          Quay lại
        </Button>
      )}
      <Card className="p-4 sm:p-6 border border-slate-200 bg-white space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Hồ sơ khám: {detail.patient.fullName}
            </h2>
            {finalizedText && (
              <p className="text-slate-500">Đã chốt lúc {finalizedText}</p>
            )}
          </div>
          {detail.isFinalized && (
            <Badge className="bg-emerald-600 text-white">
              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
              Đã chốt hồ sơ (Chỉ xem)
            </Badge>
          )}
        </div>

        {/* Tabs: Hồ sơ khám lần này / Hồ sơ cá nhân / Lịch sử khám */}
        <div
          role="tablist"
          aria-label="Thông tin bệnh nhân"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'record'}
            onClick={() => setActiveTab('record')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'record'
                ? 'bg-white text-teal-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Hồ sơ khám lần này
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'profile'
                ? 'bg-white text-teal-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            Hồ sơ cá nhân
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'history'
                ? 'bg-white text-teal-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Lịch sử khám
          </button>
        </div>

        {activeTab === 'profile' && (
          <MemberPersonalProfileTab
            detail={detail}
            familyId={resolvedFamilyId}
            member={member}
          />
        )}

        {activeTab === 'history' && (
          <MemberVisitHistoryTab
            familyId={resolvedFamilyId}
            patientId={detail.patient.id}
            currentEncounterId={detail.id}
            renderVisitDetail={(visitDetail) => (
              <VisitRecordSections
                detail={visitDetail}
                familyId={resolvedFamilyId}
              />
            )}
          />
        )}

        {activeTab === 'record' && (
          <VisitRecordSections detail={detail} familyId={resolvedFamilyId} />
        )}
      </Card>
    </div>
  );
}
