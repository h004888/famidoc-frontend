'use client';

import { Badge } from '@/components/ui/badge';
import type { ClinicalRecord } from '@/lib/api/facility-oversight.api';
import { accessBasisLabel, formatDate } from '../oversight-labels';

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="space-y-0.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="whitespace-pre-line break-words text-sm text-slate-800">{value}</dd>
    </div>
  );
}

function vitalsText(v: ClinicalRecord['medicalRecords'][number]['vitalSigns'][number]) {
  const parts = [
    v.systolicBp && v.diastolicBp ? `HA ${v.systolicBp}/${v.diastolicBp} mmHg` : null,
    v.heartRate ? `Mạch ${v.heartRate} l/p` : null,
    v.temperature ? `Nhiệt độ ${v.temperature}°C` : null,
    v.spo2 ? `SpO₂ ${v.spo2}%` : null,
    v.respiratoryRate ? `Nhịp thở ${v.respiratoryRate} l/p` : null,
    v.bloodGlucose ? `Đường huyết ${v.bloodGlucose} mmol/L` : null,
  ].filter(Boolean);
  return parts.join(' · ');
}

/** Hiển thị hồ sơ chuyên môn đã mở có kiểm soát (tầng B). */
export function ClinicalRecordPanel({ record }: { record: ClinicalRecord }) {
  const hasContent = record.medicalRecords.length > 0 || record.consultNotes.length > 0;

  return (
    <section aria-label="Hồ sơ chuyên môn" className="space-y-4">
      <div
        role="note"
        className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          shield_person
        </span>
        <p>
          Dữ liệu sức khỏe nhạy cảm, mở với căn cứ{' '}
          <strong>{accessBasisLabel[record.basis] ?? record.basis}</strong>. Lần xem này đã được ghi vào
          nhật ký hệ thống. Không sao chép hay chia sẻ ra ngoài mục đích kiểm tra.
        </p>
      </div>

      {!hasContent && (
        <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
          Ca khám chưa có bệnh án, đơn thuốc hay ghi chú tư vấn nào được lưu.
        </p>
      )}

      {record.medicalRecords.map((emr) => (
        <article key={emr.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900">Bệnh án · {emr.patient.fullName}</h4>
            <Badge
              variant="outline"
              className={
                emr.isFinalized
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }
            >
              {emr.isFinalized ? 'Đã chốt bệnh án' : 'Chưa chốt bệnh án'}
            </Badge>
          </header>

          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Lý do khám" value={emr.chiefComplaint} />
            <Field label="Khám lâm sàng" value={emr.clinicalFindings} />
            <div className="space-y-1 sm:col-span-2">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Chẩn đoán</dt>
              <dd>
                <ul className="space-y-1 text-sm text-slate-800">
                  {(emr.diagnoses.length
                    ? emr.diagnoses
                    : [{ ...emr.primaryDiagnosis, isPrimary: true }]
                  ).map((d) => (
                    <li key={d.icd10Code} className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                        {d.icd10Code}
                      </span>
                      <span>{d.name}</span>
                      {d.isPrimary && <span className="text-[11px] font-semibold text-primary">Bệnh chính</span>}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
            <Field label="Hướng điều trị" value={emr.treatmentPlan} />
            <Field label="Dặn dò tự chăm sóc" value={emr.selfCareNotes} />
            {emr.followUpDate && <Field label="Hẹn tái khám" value={formatDate(emr.followUpDate)} />}
            {emr.vitalSigns.length > 0 && (
              <Field label="Sinh hiệu" value={emr.vitalSigns.map(vitalsText).filter(Boolean).join('\n')} />
            )}
          </dl>

          {emr.prescriptions.map((rx) => (
            <div key={rx.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900">
                  Đơn thuốc <span className="tabular-nums">{rx.prescriptionCode}</span>
                </span>
                <span className="text-slate-500 tabular-nums">
                  {formatDate(rx.prescribedDate)}
                  {rx.status === 'CANCELLED' && ' · Đã hủy'}
                  {rx.status === 'EXPIRED' && ' · Hết hiệu lực'}
                </span>
              </div>
              <ol className="space-y-1.5 text-sm">
                {rx.items.map((item, index) => (
                  <li key={`${rx.id}-${index}`} className="rounded-lg bg-white px-2.5 py-2 shadow-2xs">
                    <p className="font-semibold text-slate-900">
                      {index + 1}. {item.medicationName}
                      {item.strength ? ` ${item.strength}` : ''}
                    </p>
                    <p className="text-xs text-slate-600">
                      {item.dosage} · {item.frequency} · {item.durationDays} ngày · SL {item.quantity} {item.unit}
                      {item.administrationRoute ? ` · ${item.administrationRoute}` : ''}
                    </p>
                  </li>
                ))}
              </ol>
              {rx.instructions && (
                <p className="text-xs text-slate-600">
                  <strong>Lời dặn:</strong> {rx.instructions}
                </p>
              )}
            </div>
          ))}
        </article>
      ))}

      {record.consultNotes.map((note) => (
        <article
          key={`${note.patient.id}-${note.sharedAt}`}
          className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4"
        >
          <h4 className="text-sm font-bold text-slate-900">Ghi chú tư vấn đã gửi gia đình · {note.patient.fullName}</h4>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Tình trạng ghi nhận" value={note.conditionSummary} />
            <Field label="Thuốc nên dùng" value={note.medicationAdvice} />
            <Field label="Chế độ ăn" value={note.dietAdvice} />
            <Field label="Vận động" value={note.exerciseAdvice} />
            <Field label="Dấu hiệu cần đi khám" value={note.warningSigns} />
            <Field label="Tái khám" value={note.followUpAdvice} />
          </dl>
        </article>
      ))}
    </section>
  );
}
