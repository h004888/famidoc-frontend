'use client';

import { useCallback, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  Home,
  Info,
  Pill,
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
  snapshot: Record<string, unknown>,
): T {
  const merged: Record<string, unknown> = { ...(current as Record<string, unknown>) };
  for (const [key, value] of Object.entries(snapshot)) {
    if (value !== null && value !== undefined) {
      merged[key] = value;
    }
  }
  return merged as T;
}

function ReadVisit({
  visit: currentVisit,
  initialSubTab = 'clinical',
  onRefresh,
}: {
  visit: BookVisitDetail;
  initialSubTab?: 'clinical' | 'prescription';
  onRefresh?: () => void;
}) {
  const [visitSubTab, setVisitSubTab] = useState<'clinical' | 'prescription'>(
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
    ? {
        facilityName: visit.facility?.facilityName,
        facilityAddress: visit.facility?.address,
        departmentLabel: visitTypes[visit.encounterType] ?? 'Khám tại nhà',
        prescriptionCode: prescription.prescriptionCode,
        patientCode: visit.patient.id.slice(0, 10).toUpperCase(),
        orderCode: visit.id.slice(0, 12).toUpperCase(),
        patientName: visit.patient.fullName,
        dateOfBirth: visit.patient.dateOfBirth,
        gender: visit.patient.gender,
        identityDocument: ctx?.identityDocument ?? ctx?.citizenId,
        phone: ctx?.phone,
        insuranceNumber: ctx?.insuranceNumber,
        address: ctx?.address,
        diagnosis: exam?.icd10Code
          ? `${exam.icd10Code} — ${exam.icd10Diagnosis}`
          : exam?.icd10Diagnosis || undefined,
        weightKg: ctx?.weightKg ?? visit.vitals?.weightKg,
        caregiverName: ctx?.caregiverName,
        prescribedDate: prescription.prescribedDate || visit.scheduledDate,
        doctorName: visit.doctorName,
        instructions: prescription.instructions,
        drugs: prescription.details,
        hideInternalMeta: true,
      }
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
      </div>

      {visitSubTab === 'clinical' &&
        !exam &&
        !vitalItems.length &&
        !homeMeds.length &&
        !homeEnv &&
        !visit.referralOrder && (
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
          homeEnv ||
          visit.referralOrder) && (
          <div className="space-y-4">
            {visit.referralOrder && (
              <ReferralOrderCard
                referral={visit.referralOrder}
                familyId={visit.patient.familyId}
                patientId={visit.patient.id}
                onUpdated={() => onRefresh?.()}
              />
            )}

            {vitalItems.length > 0 && (
              <section className={`${paper} space-y-3 p-4 sm:p-5`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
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
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5"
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
              <section className={`${paper} space-y-3 p-4 sm:p-5`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h4 className="text-sm font-bold text-slate-900">
                    Chẩn đoán &amp; Xử trí
                  </h4>
                  {visit.isFinalized && !prescription && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                      <Info size={13} aria-hidden="true" /> Đã khám · Chưa kê
                      đơn
                    </span>
                  )}
                </div>
                <dl className="space-y-3 text-sm">
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">
                      Chẩn đoán chính
                    </dt>
                    <dd className="mt-1 flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                      {[exam.icd10Code, exam.icd10Diagnosis]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </dd>
                  </div>
                  {secondaryDiagnoses.length > 0 && (
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-slate-500">
                        Chẩn đoán kèm theo
                      </dt>
                      <dd className="mt-1 flex flex-wrap gap-1.5">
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
                      </dd>
                    </div>
                  )}
                  <div className="min-w-0 border-t border-slate-100 pt-2.5">
                    <dt className="text-xs font-semibold text-slate-500">
                      Kế hoạch điều trị
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                      {exam.treatmentPlan || '—'}
                    </dd>
                  </div>
                </dl>
              </section>
            )}

            {exam && (
              <section className={`${paper} space-y-3 p-4 sm:p-5`}>
                <h4 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
                  Hỏi bệnh &amp; Tiền sử
                </h4>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  {[
                    ['Lý do khám', exam.chiefComplaint],
                    ['Bệnh sử', exam.anamnesis],
                    ['Tiền sử cá nhân', exam.personalHistory],
                    ['Tiền sử gia đình', exam.familyHistory],
                    ['Tuân thủ dùng thuốc', exam.medicationAdherence],
                    ['Người khai bệnh', informantText],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs font-semibold text-slate-500">
                        {label}
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                        {value || '—'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {exam && (
              <section className={`${paper} space-y-3 p-4 sm:p-5`}>
                <h4 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
                  Khám thực thể
                </h4>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">
                      Khám toàn thân
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                      {exam.generalExam || '—'}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">
                      Kết quả thăm khám
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                      {exam.clinicalFindings || '—'}
                    </dd>
                  </div>
                </dl>
              </section>
            )}

            {(homeMeds.length > 0 || exam?.selfCareNotes) && (
              <section className={`${paper} space-y-3 p-4 sm:p-5`}>
                <h4 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
                  Tủ thuốc tại nhà &amp; Tự chăm sóc
                </h4>
                {homeMeds.length > 0 && (
                  <ul className="divide-y divide-slate-100">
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
              <section className={`${paper} space-y-3 p-4 sm:p-5`}>
                <h4 className="flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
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
              <section className={`${paper} space-y-3 p-4 sm:p-5`}>
                <h4 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
                  Thông tin bổ sung &amp; theo dõi
                </h4>
                <PrescriptionContextSummary
                  context={prescription.clinicalContext}
                />
              </section>
            )}
          </div>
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
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              <p>
                {prescription.replacedBy
                  ? `Đơn đã được thay thế bởi ${prescription.replacedBy.prescriptionCode}. Không sử dụng bản cũ này.`
                  : `Đơn này thay thế ${prescription.replaces?.prescriptionCode}.`}
              </p>
              {prescription.replacementReason && (
                <p>Lý do: {prescription.replacementReason}</p>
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

      {visitSubTab === 'clinical' && visit.isFinalized && (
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
  initialSubTab?: 'clinical' | 'prescription';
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
      {visit.prescriptionHistory?.map((previous) => (
        <details
          key={previous.id}
          className="rounded-xl border border-slate-200 bg-white p-4"
        >
          <summary className="cursor-pointer font-semibold">
            Xem bản đơn cũ · {dateLabel(previous.prescribedDate)} ·{' '}
            {previous.prescriptionCode}
          </summary>
          <div className="mt-4">
            <ReadVisit visit={{ ...visit, prescription: previous }} />
          </div>
        </details>
      ))}
    </article>
  );
}
