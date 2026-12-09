'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Download,
  Home,
  Info,
  Pill,
  Stethoscope,
  Video,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  BachMaiPrescriptionSheet,
  type BachMaiPrescriptionSheetProps,
} from '@/features/doctor-encounters/components/bach-mai-prescription-sheet';
import {
  medicalBooksApi,
  type BookVisitDetail,
} from '@/lib/api/medical-books.api';
import { prescriptionErrorMessage } from '@/lib/api/prescriptions.api';
import { buildNationalPrescriptionPayload } from '@/lib/national-prescription';
import { exportBachMaiPrescriptionPng } from './export-bach-mai-prescription-png';
import {
  confirmationFormat,
  dateLabel,
  homeMedAssessments,
  homeMedSources,
  paper,
  progressionConfig,
  QueryStatus,
  useBookQuery,
  visitLabel,
  visitTypes,
} from './medical-book.utils';
import { NationalPrescriptionDialog } from './national-prescription-dialog';
import { PatientAdherenceCard } from './patient-adherence-card';
import { PrescriptionContextSummary } from './prescription-context-summary';
import { ReferralOrderCard } from './referral-order-card';

function mergeSnapshotPatient<T extends object>(
  current: T,
  snapshot?: Record<string, unknown> | null,
): T {
  if (!snapshot) return current;
  const merged: Record<string, unknown> = { ...(current as Record<string, unknown>) };
  for (const [key, value] of Object.entries(snapshot)) {
    if (value !== null && value !== undefined) {
      merged[key] = value;
    }
  }
  return merged as T;
}

function buildBachMaiPropsForPrescription(
  visit: BookVisitDetail,
  rx: NonNullable<BookVisitDetail['prescription']>,
): BachMaiPrescriptionSheetProps {
  const ctx = rx.clinicalContext;
  const exam = rx.recordSnapshot?.exam
    ? { ...visit.exam, ...rx.recordSnapshot.exam }
    : visit.exam;
  const patient = mergeSnapshotPatient(visit.patient, rx.recordSnapshot?.patient);
  return {
    facilityName: rx.recordSnapshot?.facility?.facilityName ?? visit.facility?.facilityName,
    facilityAddress: rx.recordSnapshot?.facility?.address ?? visit.facility?.address,
    departmentLabel: visitTypes[visit.encounterType] ?? 'Khám tại nhà',
    prescriptionCode: rx.prescriptionCode,
    patientCode: visit.patient.id.slice(0, 10).toUpperCase(),
    orderCode: visit.id.slice(0, 12).toUpperCase(),
    patientName: patient.fullName,
    dateOfBirth: patient.dateOfBirth,
    gender: patient.gender,
    identityDocument: ctx?.identityDocument ?? ctx?.citizenId,
    phone: ctx?.phone?.trim() || visit.onSiteContactPhone?.trim() || undefined,
    insuranceNumber: ctx?.insuranceNumber,
    address:
      ctx?.address?.trim() ||
      visit.homeVisitAddress?.trim() ||
      visit.homeEnvironment?.visitAddress?.trim() ||
      undefined,
    diagnosis: exam?.icd10Code
      ? `${exam.icd10Code} — ${exam.icd10Diagnosis}`
      : exam?.icd10Diagnosis || undefined,
    weightKg: ctx?.weightKg ?? visit.vitals?.weightKg,
    caregiverName: ctx?.caregiverName,
    prescribedDate: rx.prescribedDate || visit.scheduledDate,
    doctorName: rx.recordSnapshot?.doctorName ?? visit.doctorName,
    instructions: rx.instructions,
    drugs: rx.details,
    hideInternalMeta: true,
  };
}

export type VisitDetailSubTab = 'clinical' | 'prescription' | 'referral';

function ReadVisit({
  visit: currentVisit,
  initialSubTab = 'clinical',
  onRefresh,
}: {
  visit: BookVisitDetail;
  initialSubTab?: VisitDetailSubTab;
  onRefresh?: () => void;
}) {
  const [visitSubTab, setVisitSubTab] = useState<VisitDetailSubTab>(
    initialSubTab,
  );
  const [nationalDialogOpen, setNationalDialogOpen] = useState(false);
  const [exportingImage, setExportingImage] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const snapshot = currentVisit.prescription?.recordSnapshot;
  const visit = snapshot
    ? {
        ...currentVisit,
        patient: mergeSnapshotPatient(currentVisit.patient, snapshot.patient),
        doctorName: snapshot.doctorName,
        facility: snapshot.facility,
        exam: currentVisit.exam
          ? { ...currentVisit.exam, ...snapshot.exam }
          : (snapshot.exam as NonNullable<BookVisitDetail['exam']>),
      }
    : currentVisit;
  const exam = visit.exam;
  const prescription = visit.prescription;
  const ctx = prescription?.clinicalContext;

  const nationalSyncData = prescription
    ? buildNationalPrescriptionPayload({
        prescriptionSeed: prescription.id || prescription.prescriptionCode,
        prescriptionStatus: prescription.status,
        prescribedAt: prescription.prescribedDate,
        validUntil: prescription.validUntil ?? undefined,
        encounterType:
          visit.encounterType === 'TELEHEALTH' ? 'TELEHEALTH' : 'HOME_VISIT',
        patientName: visit.patient.fullName,
        patientDob: visit.patient.dateOfBirth ?? undefined,
        patientGender: visit.patient.gender ?? undefined,
        weightKg: ctx?.weightKg,
        ageMonths: ctx?.ageMonths,
        citizenId: ctx?.citizenId,
        identityDocument: ctx?.identityDocument,
        insuranceNumber: ctx?.insuranceNumber,
        ethnicity: ctx?.ethnicity,
        patientAddress: ctx?.address,
        patientPhone: ctx?.phone,
        caregiverName: ctx?.caregiverName,
        conclusion: ctx?.conclusion,
        precautions: ctx?.precautions,
        treatmentMode: ctx?.treatmentMode,
        followUpDays: ctx?.followUpDays,
        doctorName: visit.doctorName,
        facilityName: visit.facility?.facilityName,
        facilityAddress: visit.facility?.address ?? undefined,
        icd10Code: exam?.icd10Code ?? '',
        diagnosis: exam?.icd10Diagnosis ?? '',
        treatmentPlan: exam?.treatmentPlan ?? '',
        instructions: prescription.instructions ?? undefined,
        drugs: (prescription.details || []).map((d) => ({
          medicationCode: d.medicationCode ?? undefined,
          activeIngredient: d.activeIngredient ?? undefined,
          medicationName: d.medicationName,
          strength: d.strength ?? undefined,
          administrationRoute: d.administrationRoute ?? undefined,
          dosage: d.dosage ?? undefined,
          frequency: d.frequency ?? undefined,
          quantity: d.quantity,
          unit: d.unit,
          durationDays: d.durationDays,
        })),
      }).syncResult
    : null;

  const bachMaiProps: BachMaiPrescriptionSheetProps | null = prescription
    ? buildBachMaiPropsForPrescription(visit, prescription)
    : null;

  const handleExportPng = async () => {
    if (!bachMaiProps || exportingImage) return;
    setExportingImage(true);
    setDownloadError('');
    try {
      await exportBachMaiPrescriptionPng(bachMaiProps);
    } catch (failure) {
      setDownloadError(
        prescriptionErrorMessage(
          failure,
          'Chưa xuất được ảnh đơn thuốc. Vui lòng thử lại.',
        ),
      );
    } finally {
      setExportingImage(false);
    }
  };

  const vitals = visit.vitals;
  const vitalItems = vitals
    ? [
        {
          label: 'Huyết áp',
          value:
            vitals.systolicBp != null && vitals.diastolicBp != null
              ? `${vitals.systolicBp}/${vitals.diastolicBp} mmHg`
              : null,
        },
        {
          label: 'Nhịp tim',
          value:
            vitals.heartRate != null ? `${vitals.heartRate} lần/phút` : null,
        },
        {
          label: 'Nhiệt độ',
          value: vitals.temperature != null ? `${vitals.temperature} °C` : null,
        },
        {
          label: 'SpO₂',
          value: vitals.spo2 != null ? `${vitals.spo2} %` : null,
        },
        {
          label: 'Nhịp thở',
          value:
            vitals.respiratoryRate != null
              ? `${vitals.respiratoryRate} lần/phút`
              : null,
        },
        {
          label: 'Cân nặng',
          value: vitals.weightKg != null ? `${vitals.weightKg} kg` : null,
        },
        {
          label: 'Chiều cao',
          value: vitals.heightCm != null ? `${vitals.heightCm} cm` : null,
        },
      ].filter((item) => item.value !== null)
    : [];

  const secondaryDiagnoses = (visit.diagnoses ?? []).filter(
    (d) => !d.isPrimary && d.icd10Code !== exam?.icd10Code,
  );
  const homeMeds = visit.homeMedications ?? [];
  const homeEnv = visit.homeEnvironment;
  const informantText = [exam?.informantName, exam?.informantRelation]
    .filter(Boolean)
    .join(' · ');
  const isTelehealth =
    visit.encounterType === 'TELEHEALTH' ||
    visit.encounterType === 'TELEMEDICINE';
  const hasClinicalOrOrderData = Boolean(
    exam ||
      prescription ||
      visit.referralOrder ||
      vitalItems.length ||
      homeMeds.length ||
      homeEnv,
  );
  const consultNote = visit.consultNote ?? null;
  const consultSections = consultNote
    ? [
        { label: 'Tình trạng / bệnh ghi nhận', value: consultNote.conditionSummary },
        { label: 'Lưu ý thuốc đang dùng', value: consultNote.medicationAdvice },
        { label: 'Chế độ ăn uống', value: consultNote.dietAdvice },
        { label: 'Vận động / sinh hoạt', value: consultNote.exerciseAdvice },
        { label: 'Dấu hiệu cần tái khám / đi viện ngay', value: consultNote.warningSigns },
        { label: 'Hẹn theo dõi / tái khám', value: consultNote.followUpAdvice },
      ].filter((section) => Boolean(section.value?.trim()))
    : [];

  if (isTelehealth && !hasClinicalOrOrderData) {
    return (
      <>
        <section className={`${paper} overflow-hidden divide-y divide-slate-100`}>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/40 px-4 py-3 sm:px-5">
            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Video size={16} className="text-indigo-600" aria-hidden="true" />
              Ghi chú &amp; lời dặn Tư vấn Video
            </h4>
            <Link
              href="/family/doctor-notes"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Mở trang Lời dặn bác sĩ →
            </Link>
          </div>
          {consultSections.length > 0 ? (
            <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
              {consultSections.map((section) => (
                <div
                  key={section.label}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {section.label}
                  </p>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-800">
                    {section.value}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2 p-6 text-center">
              <Info className="mx-auto size-8 text-slate-300" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700">
                Buổi Tư vấn Video đã hoàn tất. Bác sĩ chưa ghi nhận lời dặn riêng cho thành viên này.
              </p>
            </div>
          )}
        </section>

        <footer className="rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm text-slate-900">
          Bác sĩ tư vấn: <strong>{visit.doctorName}</strong>
          {visit.finalizedAt && (
            <span className="mt-0.5 block text-xs text-slate-600">
              Hoàn tất lúc:{' '}
              {confirmationFormat.format(new Date(visit.finalizedAt))}
            </span>
          )}
        </footer>
      </>
    );
  }

  return (
    <>
      <div
        className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1"
        role="group"
        aria-label="Chi tiết lần khám"
      >
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-pressed={visitSubTab === 'clinical'}
          className="cursor-pointer rounded-lg text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-primary aria-pressed:shadow-xs"
          onClick={() => setVisitSubTab('clinical')}
        >
          Lâm sàng
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-pressed={visitSubTab === 'prescription'}
          className="cursor-pointer rounded-lg text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-primary aria-pressed:shadow-xs"
          onClick={() => setVisitSubTab('prescription')}
        >
          Đơn thuốc
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-pressed={visitSubTab === 'referral'}
          className="cursor-pointer rounded-lg text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-primary aria-pressed:shadow-xs"
          onClick={() => setVisitSubTab('referral')}
        >
          Phiếu chỉ định
        </Button>
      </div>

      {visitSubTab === 'clinical' &&
        !exam &&
        !vitalItems.length &&
        !homeMeds.length &&
        !homeEnv && (
          <section className={`${paper} p-6 text-center space-y-2`}>
            <Info className="mx-auto size-8 text-slate-300" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700">
              Lần khám này chưa có hồ sơ khám lâm sàng.
            </p>
          </section>
        )}

      {visitSubTab === 'clinical' &&
        (exam ||
          vitalItems.length > 0 ||
          homeMeds.length > 0 ||
          homeEnv) && (
          <div className={`${paper} overflow-hidden divide-y divide-slate-100`}>
            {vitalItems.length > 0 && (
              <section className="space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Activity
                      size={16}
                      className="text-primary"
                      aria-hidden="true"
                    />
                    Chỉ số sinh hiệu
                  </h4>
                  {vitals?.recordedAt && (
                    <span className="text-xs text-slate-500 tabular-nums">
                      Đo lúc{' '}
                      {confirmationFormat.format(new Date(vitals.recordedAt))}
                    </span>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {vitalItems.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2.5"
                    >
                      <dt className="text-[11px] font-medium text-slate-500">
                        {item.label}
                      </dt>
                      <dd className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {exam && (
              <section className="space-y-3.5 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Stethoscope
                      size={16}
                      className="text-primary"
                      aria-hidden="true"
                    />
                    Chẩn đoán &amp; Xử trí
                  </h4>
                  {visit.isFinalized && !prescription && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                      <Info size={13} aria-hidden="true" /> Đã khám · Chưa kê
                      đơn
                    </span>
                  )}
                </div>
                <div className="space-y-3 text-sm">
                  <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-800">
                      Chẩn đoán chính
                    </p>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {[exam.icd10Code, exam.icd10Diagnosis]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </p>
                  </div>
                  {secondaryDiagnoses.length > 0 && (
                    <div className="min-w-0 space-y-1.5">
                      <p className="text-xs font-semibold text-slate-500">
                        Chẩn đoán kèm theo
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {secondaryDiagnoses.map((diag, idx) => (
                          <span
                            key={diag.id ?? `${diag.icd10Code}-${idx}`}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                          >
                            {[diag.icd10Code, diag.nameSnapshot]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold text-slate-500">
                      Kế hoạch điều trị
                    </p>
                    <p className="whitespace-pre-wrap break-words leading-relaxed text-slate-900">
                      {exam.treatmentPlan || '—'}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {exam && (
              <section className="space-y-3 p-4 sm:p-5">
                <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ClipboardList
                    size={16}
                    className="text-primary"
                    aria-hidden="true"
                  />
                  Hỏi bệnh &amp; Khám thực thể
                </h4>
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  {[
                    { label: 'Lý do khám', value: exam.chiefComplaint, required: true },
                    { label: 'Kết quả thăm khám', value: exam.clinicalFindings, required: true },
                    { label: 'Khám toàn thân', value: exam.generalExam, required: false },
                    { label: 'Bệnh sử', value: exam.anamnesis, required: false },
                    { label: 'Tiền sử cá nhân', value: exam.personalHistory, required: false },
                    { label: 'Tiền sử gia đình', value: exam.familyHistory, required: false },
                    { label: 'Tuân thủ dùng thuốc', value: exam.medicationAdherence, required: false },
                    { label: 'Người khai bệnh', value: informantText, required: false },
                  ]
                    .filter((item) => item.required || Boolean(item.value?.trim()))
                    .map((item) => (
                      <div key={item.label} className="min-w-0">
                        <dt className="text-xs font-semibold text-slate-500">
                          {item.label}
                        </dt>
                        <dd className="mt-0.5 whitespace-pre-wrap break-words leading-relaxed text-slate-900">
                          {item.value || '—'}
                        </dd>
                      </div>
                    ))}
                </dl>
              </section>
            )}

            {(homeMeds.length > 0 || exam?.selfCareNotes) && (
              <section className="space-y-3 p-4 sm:p-5">
                <h4 className="text-sm font-bold text-slate-900">
                  Tủ thuốc tại nhà &amp; Tự chăm sóc
                </h4>
                {homeMeds.length > 0 && (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 bg-slate-50/40 px-3">
                    {homeMeds.map((med, idx) => {
                      const assess = homeMedAssessments[med.assessment];
                      return (
                        <li
                          key={med.id ?? `${med.medicationName}-${idx}`}
                          className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-sm"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-semibold text-slate-900">
                              {med.medicationName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {homeMedSources[med.source] ?? med.source}
                              {med.notes ? ` · ${med.notes}` : ''}
                            </p>
                          </div>
                          {assess && (
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${assess.className}`}
                            >
                              {assess.label}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {exam?.selfCareNotes && (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-sm">
                    <p className="text-xs font-semibold text-slate-500">
                      Hướng dẫn tự chăm sóc
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                      {exam.selfCareNotes}
                    </p>
                  </div>
                )}
              </section>
            )}

            {homeEnv && (
              <section className="space-y-3 p-4 sm:p-5">
                <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Home size={16} className="text-primary" aria-hidden="true" />
                  Môi trường sống &amp; Bối cảnh tại nhà
                </h4>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  {homeEnv.visitAddress && (
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-slate-500">
                        Địa chỉ khám
                      </dt>
                      <dd className="mt-1 break-words text-slate-900">
                        {homeEnv.visitAddress}
                      </dd>
                    </div>
                  )}
                  {homeEnv.primaryInformantName && (
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-slate-500">
                        Người tiếp đón / cung cấp thông tin
                      </dt>
                      <dd className="mt-1 break-words text-slate-900">
                        {homeEnv.primaryInformantName}
                      </dd>
                    </div>
                  )}
                  {homeEnv.waterSource && (
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-slate-500">
                        Nguồn nước
                      </dt>
                      <dd className="mt-1 break-words text-slate-900">
                        {homeEnv.waterSource}
                      </dd>
                    </div>
                  )}
                  {homeEnv.pets && (
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-slate-500">
                        Vật nuôi
                      </dt>
                      <dd className="mt-1 break-words text-slate-900">
                        {homeEnv.pets}
                      </dd>
                    </div>
                  )}
                  {(homeEnv.fallRisk !== null &&
                    homeEnv.fallRisk !== undefined) ||
                  (homeEnv.smokingInHouse !== null &&
                    homeEnv.smokingInHouse !== undefined) ? (
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      {homeEnv.fallRisk !== null &&
                        homeEnv.fallRisk !== undefined && (
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                            Nguy cơ té ngã: {homeEnv.fallRisk ? 'Có' : 'Không'}
                          </span>
                        )}
                      {homeEnv.smokingInHouse !== null &&
                        homeEnv.smokingInHouse !== undefined && (
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                            Hút thuốc trong nhà:{' '}
                            {homeEnv.smokingInHouse ? 'Có' : 'Không'}
                          </span>
                        )}
                    </div>
                  ) : null}
                  {homeEnv.housingNotes && (
                    <div className="min-w-0 sm:col-span-2">
                      <dt className="text-xs font-semibold text-slate-500">
                        Điều kiện nhà ở
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                        {homeEnv.housingNotes}
                      </dd>
                    </div>
                  )}
                  {homeEnv.notes && (
                    <div className="min-w-0 sm:col-span-2">
                      <dt className="text-xs font-semibold text-slate-500">
                        Ghi chú môi trường
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                        {homeEnv.notes}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

            {prescription?.clinicalContext && (
              <section className="space-y-3 bg-slate-50/40 p-4 sm:p-5">
                <h4 className="text-sm font-bold text-slate-900">
                  Thông tin bổ sung &amp; theo dõi
                </h4>
                <PrescriptionContextSummary
                  context={prescription.clinicalContext}
                />
              </section>
            )}

            {visit.isFinalized && (
              <footer className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/50 px-4 py-3 text-xs sm:px-5 sm:text-sm text-slate-900">
                <span>
                  Bác sĩ xác nhận: <strong>{visit.doctorName}</strong>
                </span>
                {visit.finalizedAt && (
                  <span className="text-xs text-slate-600 tabular-nums">
                    Thời gian xác nhận:{' '}
                    {confirmationFormat.format(new Date(visit.finalizedAt))}
                  </span>
                )}
              </footer>
            )}
          </div>
        )}

      {visitSubTab === 'referral' && !visit.referralOrder && (
        <section className={`${paper} p-6 text-center space-y-2`}>
          <Info className="mx-auto size-8 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">
            Lần khám này không có phiếu chỉ định khám thêm / chuyển tuyến.
          </p>
        </section>
      )}

      {visitSubTab === 'referral' && visit.referralOrder && (
        <section
          aria-label="Phiếu chỉ định khám thêm từ bác sĩ"
          className="space-y-4"
        >
          <ReferralOrderCard
            referral={visit.referralOrder}
            familyId={visit.patient.familyId}
            patientId={visit.patient.id}
            onUpdated={() => onRefresh?.()}
          />
        </section>
      )}

      {visitSubTab === 'prescription' && !prescription && (
        <section className={`${paper} p-6 text-center space-y-2`}>
          <Pill className="mx-auto size-8 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">
            Lần khám này chưa có đơn thuốc được kê.
          </p>
        </section>
      )}

      {visitSubTab === 'prescription' && prescription && bachMaiProps && (
        <section
          aria-label="Đơn thuốc điện tử đã lưu"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              disabled={exportingImage}
              onClick={handleExportPng}
              className="gap-1.5 text-xs font-semibold"
            >
              <Download size={14} aria-hidden="true" />
              {exportingImage ? 'Đang xuất ảnh…' : 'Tải ảnh đơn (PNG)'}
            </Button>
          </div>

          {downloadError && (
            <p role="alert" className="text-sm text-red-700">
              {downloadError}
            </p>
          )}

          {(prescription.replaces || prescription.replacedBy) && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 space-y-0.5">
              <p className="font-medium">
                {prescription.replacedBy
                  ? `Đơn này đã được thay thế bởi ${prescription.replacedBy.prescriptionCode}. Không sử dụng bản cũ này.`
                  : `Đơn này được bác sĩ cập nhật nối tiếp / thay thế cho đơn trước (${prescription.replaces?.prescriptionCode}). Hãy sử dụng đơn này.`}
              </p>
              {prescription.replacementReason && (
                <p className="text-xs text-amber-900">
                  Lý do: {prescription.replacementReason}
                </p>
              )}
            </div>
          )}

          <BachMaiPrescriptionSheet {...bachMaiProps} />

          {visit.isFinalized && (
            <PatientAdherenceCard
              encounterId={visit.id}
              patientId={visit.patient.id}
              initialStatus={visit.patientAdherenceStatus}
              initialNote={visit.patientAdherenceNote}
              initialUpdatedAt={visit.patientAdherenceUpdatedAt}
              onSaved={() => onRefresh?.()}
            />
          )}

          {Boolean(visit.prescriptionHistory?.length) && (
            <div
              data-testid="prescription-history-section"
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
            >
              <div className="space-y-0.5">
                <h4 className="text-sm font-bold text-slate-900">
                  Đơn thuốc trước đó đã được nối tiếp / thay thế (Chỉ để đối chiếu)
                </h4>
                <p className="text-xs text-slate-600">
                  Đơn hiển thị ở trên là bản mới nhất đang có hiệu lực. Các bản bên dưới đã cũ và không còn giá trị sử dụng.
                </p>
              </div>
              <div className="space-y-2.5">
                {visit.prescriptionHistory?.map((previous) => {
                  const prevDateKey = String(previous.prescribedDate || '').slice(0, 10);
                  const visitDateKey = String(visit.scheduledDate || '').slice(0, 10);
                  const isFromEarlierVisit =
                    Boolean(prevDateKey && visitDateKey && prevDateKey !== visitDateKey);
                  return (
                    <details
                      key={previous.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-800">
                        <span>
                          {isFromEarlierVisit
                            ? `Đơn từ lần khám trước (${dateLabel(previous.prescribedDate)}) đã được nối tiếp`
                            : `Bản đơn cũ cùng buổi khám (${dateLabel(previous.prescribedDate)}) đã cập nhật`}{' '}
                          · {previous.prescriptionCode}
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          Đã thay thế · Chỉ đối chiếu
                        </span>
                      </summary>
                      <div className="mt-3 space-y-2.5">
                        {previous.replacementReason && (
                          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                            Lý do cập nhật: {previous.replacementReason}
                          </p>
                        )}
                        <BachMaiPrescriptionSheet
                          {...buildBachMaiPropsForPrescription(currentVisit, previous)}
                        />
                      </div>
                    </details>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {visitSubTab === 'clinical' && visit.isFinalized && !prescription && (
        <PatientAdherenceCard
          encounterId={visit.id}
          patientId={visit.patient.id}
          initialStatus={visit.patientAdherenceStatus}
          initialNote={visit.patientAdherenceNote}
          initialUpdatedAt={visit.patientAdherenceUpdatedAt}
          onSaved={() => onRefresh?.()}
        />
      )}

      {visitSubTab === 'clinical' &&
        visit.isFinalized &&
        !exam &&
        !vitalItems.length &&
        !homeMeds.length &&
        !homeEnv && (
          <footer className="rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm text-slate-900">
            Bác sĩ xác nhận: <strong>{visit.doctorName}</strong>
            {visit.finalizedAt && (
              <span className="block text-xs text-slate-600 mt-0.5">
                Thời gian xác nhận:{' '}
                {confirmationFormat.format(new Date(visit.finalizedAt))}
              </span>
            )}
          </footer>
        )}

      {nationalSyncData && nationalDialogOpen && (
        <NationalPrescriptionDialog
          open={nationalDialogOpen}
          onOpenChange={setNationalDialogOpen}
          syncResult={nationalSyncData}
          prescriptionStatus={prescription!.status}
        />
      )}
    </>
  );
}

export function VisitPage({
  id,
  patientId,
  initialSubTab = 'clinical',
  inModal = false,
}: {
  id: string;
  patientId?: string;
  initialSubTab?: VisitDetailSubTab;
  inModal?: boolean;
}) {
  const request = useCallback(
    (signal: AbortSignal) =>
      patientId
        ? medicalBooksApi.visit(id, signal, patientId)
        : medicalBooksApi.visit(id, signal),
    [id, patientId],
  );
  const query = useBookQuery(request);
  const visit = query.data;
  if (!visit)
    return (
      <QueryStatus
        error={query.error}
        retry={query.reload}
        label="Đang mở trang khám…"
      />
    );
  if (patientId && visit.patient.id !== patientId)
    return (
      <p role="alert" className="text-sm text-red-800">
        Trang khám không thuộc thành viên đang mở.
      </p>
    );
  const progressionMeta = visit.progression
    ? progressionConfig[visit.progression]
    : null;

  return (
    <article className="min-w-0 space-y-4">
      <header
        className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 ${
          inModal ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'
        }`}
      >
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-slate-900">
            Lần khám {visitLabel(visit)}
          </h3>
          <p className="mt-1 break-words text-sm text-slate-600">
            {visit.patient.fullName} · {visit.doctorName} ·{' '}
            {visitTypes[visit.encounterType] ?? 'Buổi khám'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {progressionMeta && (
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${progressionMeta.className}`}
            >
              Diễn tiến: {progressionMeta.label}
            </span>
          )}
          {visit.isFinalized && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-primary shadow-2xs">
              <CheckCircle2 size={15} aria-hidden="true" /> Đã xác nhận
            </span>
          )}
        </div>
      </header>
      <ReadVisit
        visit={visit}
        initialSubTab={initialSubTab}
        onRefresh={query.reload}
      />
    </article>
  );
}
