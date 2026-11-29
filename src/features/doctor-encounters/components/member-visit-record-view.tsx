import React from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { BookVisitDetail } from '@/lib/api/medical-books.api';
import { BachMaiPrescriptionSheet } from './bach-mai-prescription-sheet';

function formatVnDate(raw?: string | null): string {
  if (!raw) return '—';
  const [y, m, d] = String(raw).slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : String(raw);
}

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

export function MemberVisitRecordView({
  detail,
  onBackToOverview,
}: {
  detail: BookVisitDetail;
  onBackToOverview?: () => void;
}) {
  const finalizedText = detail.finalizedAt
    ? new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(new Date(detail.finalizedAt))
    : null;

  const secondaryDiagnoses = (detail.diagnoses ?? []).filter((d) => !d.isPrimary);
  const progressionCode = detail.progression ?? detail.exam?.progression ?? '';
  const followUpRaw = detail.followUpDate ?? detail.exam?.followUpDate ?? null;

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
            <p>
              <span className="text-slate-500">Hẹn tái khám: </span>
              <strong className="text-slate-900">{formatVnDate(followUpRaw)}</strong>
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
              followUpDate={followUpRaw}
              drugs={detail.prescription.details}
            />
          )}
        </section>
      </Card>
    </div>
  );
}
