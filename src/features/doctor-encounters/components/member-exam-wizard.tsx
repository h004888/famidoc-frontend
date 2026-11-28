'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { EncounterItem, EncounterPatient } from '@/lib/api/encounters.api';
import type { Icd10Item } from '@/lib/api/icd10.api';
import {
  medicalBooksApi,
  type BookVisitDetail,
  type HomeMedication,
  type VisitDiagnosis,
  type VisitVitals,
} from '@/lib/api/medical-books.api';
import { patientAgeMonths } from '@/lib/prescription-rules';
import {
  emptyPrescriptionContext,
  PrescriptionContextFields,
} from './prescription-context-fields';
import {
  DiagnosisSection,
  type DiagnosisProgression,
  type SelectedDiagnosis,
} from './diagnosis-section';
import { HomeMedicationsTable } from './home-medications-table';
import { buildClinicalContext } from '../lib/prescription-context';
import { findAllergyConflicts } from '../lib/drug-allergy-check';
import { validateVitals, VITAL_RANGES } from '../lib/vital-ranges';
import { MissingProfileFields } from './missing-profile-fields';
import type { MemberCompletionSummary } from './visit-completion-summary';

type MedicationType = 'SINGLE_INGREDIENT' | 'COMBINATION' | 'BIOLOGICAL';

interface DraftDrugLine {
  medicationName: string;
  medicationType: MedicationType;
  activeIngredient: string;
  strength: string;
  administrationRoute: string;
  dosage: string;
  frequency: string;
  durationDays: string;
  quantity: string;
  unit: string;
  changeType: 'NEW' | 'KEEP' | 'DOSE_CHANGED';
  /** id dòng thuốc ở đơn đang dùng mà dòng này kế thừa (Giữ nguyên/Đổi liều). */
  sourceDetailId?: string;
}

type OngoingDecision = 'KEEP' | 'DOSE_CHANGED' | 'STOP';

const emptyDrugLine = (): DraftDrugLine => ({
  medicationName: '',
  medicationType: 'SINGLE_INGREDIENT',
  activeIngredient: '',
  strength: '',
  administrationRoute: '',
  dosage: '',
  frequency: '',
  durationDays: '',
  quantity: '',
  unit: '',
  changeType: 'NEW',
});

type OngoingDetail = NonNullable<
  BookVisitDetail['activePrescription']
>['details'][number];

const drugLineFromOngoing = (
  detail: OngoingDetail,
  changeType: 'KEEP' | 'DOSE_CHANGED',
): DraftDrugLine => ({
  medicationName: detail.medicationName,
  medicationType: detail.medicationType ?? 'SINGLE_INGREDIENT',
  activeIngredient: detail.activeIngredient ?? '',
  strength: detail.strength ?? '',
  administrationRoute: detail.administrationRoute ?? '',
  dosage: detail.dosage,
  frequency: detail.frequency,
  durationDays: String(detail.durationDays),
  quantity: String(detail.quantity),
  unit: detail.unit,
  changeType,
  sourceDetailId: detail.id,
});

function toSelectedDiagnosis(
  d?: VisitDiagnosis | null,
): SelectedDiagnosis | null {
  if (!d?.icd10Code) return null;
  return {
    code: d.icd10Code,
    nameVi: d.nameSnapshot ?? d.icd10Code,
    longTermEligible: Boolean(d.longTermEligible),
  };
}

function toOptionalNumber(raw: string): number | undefined {
  const n = Number(raw.trim());
  return raw.trim() && Number.isFinite(n) ? n : undefined;
}

function formatAllergies(allergies: EncounterPatient['allergies']): string[] {
  if (!Array.isArray(allergies)) return [];
  return allergies
    .map((item) =>
      typeof item === 'string'
        ? item
        : item?.allergen ?? (item as { allergenName?: string })?.allergenName,
    )
    .filter((item): item is string => Boolean(item && item.trim()));
}

function formatVnDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
}

function initialVitalValue(
  vitals: BookVisitDetail['vitals'],
  key: keyof VisitVitals,
): string {
  if (!vitals || vitals.source !== 'DRAFT') return '';
  const v = vitals[key];
  return v !== undefined && v !== null ? String(v) : '';
}

export interface MemberExamWizardProps {
  encounterId: string;
  encounter: EncounterItem;
  member: EncounterPatient;
  initialVisitDetail?: BookVisitDetail;
  onBackToOverview: () => void;
  onFinalized: (summary: MemberCompletionSummary) => Promise<void> | void;
}

export function MemberExamWizard({
  encounterId,
  encounter,
  member,
  initialVisitDetail,
  onBackToOverview,
  onFinalized,
}: MemberExamWizardProps) {
  const initialVitals = initialVisitDetail?.vitals ?? null;
  const previousVitalsDate =
    initialVitals?.source === 'PREVIOUS' ? formatVnDate(initialVitals.recordedAt) : '';

  // I. Hỏi bệnh
  const [chiefComplaint, setChiefComplaint] = useState(
    initialVisitDetail?.exam?.chiefComplaint ?? '',
  );
  const [anamnesis, setAnamnesis] = useState(
    initialVisitDetail?.exam?.anamnesis ?? '',
  );
  const [personalHistory, setPersonalHistory] = useState(
    initialVisitDetail?.exam?.personalHistory ?? '',
  );
  const [familyHistory, setFamilyHistory] = useState(
    initialVisitDetail?.exam?.familyHistory ?? '',
  );
  const [medicationAdherence, setMedicationAdherence] = useState(
    initialVisitDetail?.exam?.medicationAdherence ?? '',
  );
  const [informantName, setInformantName] = useState(
    initialVisitDetail?.exam?.informantName ?? '',
  );
  const [informantRelation, setInformantRelation] = useState(
    initialVisitDetail?.exam?.informantRelation ?? '',
  );

  // II. Khám
  const [systolicBp, setSystolicBp] = useState(() =>
    initialVitalValue(initialVitals, 'systolicBp'),
  );
  const [diastolicBp, setDiastolicBp] = useState(() =>
    initialVitalValue(initialVitals, 'diastolicBp'),
  );
  const [heartRate, setHeartRate] = useState(() =>
    initialVitalValue(initialVitals, 'heartRate'),
  );
  const [temperature, setTemperature] = useState(() =>
    initialVitalValue(initialVitals, 'temperature'),
  );
  const [spo2, setSpo2] = useState(() =>
    initialVitalValue(initialVitals, 'spo2'),
  );
  const [respiratoryRate, setRespiratoryRate] = useState(() =>
    initialVitalValue(initialVitals, 'respiratoryRate'),
  );
  const [weightKg, setWeightKg] = useState(() =>
    initialVitalValue(initialVitals, 'weightKg'),
  );
  const [heightCm, setHeightCm] = useState(() =>
    initialVitalValue(initialVitals, 'heightCm'),
  );
  const [generalExam, setGeneralExam] = useState(
    initialVisitDetail?.exam?.generalExam ?? '',
  );
  const [clinicalFindings, setClinicalFindings] = useState(
    initialVisitDetail?.exam?.clinicalFindings ?? '',
  );

  // III. Chẩn đoán
  const [primaryDiagnosis, setPrimaryDiagnosis] =
    useState<SelectedDiagnosis | null>(() => {
      const fromList = initialVisitDetail?.diagnoses?.find((d) => d.isPrimary);
      if (fromList) return toSelectedDiagnosis(fromList);
      if (initialVisitDetail?.exam?.icd10Code) {
        return {
          code: initialVisitDetail.exam.icd10Code,
          nameVi:
            initialVisitDetail.exam.icd10Diagnosis ||
            initialVisitDetail.exam.icd10Code,
          longTermEligible: false,
        };
      }
      return null;
    });
  const [secondaryDiagnoses, setSecondaryDiagnoses] = useState<
    Array<SelectedDiagnosis | null>
  >(() =>
    (initialVisitDetail?.diagnoses ?? [])
      .filter((d) => !d.isPrimary)
      .map((d) => toSelectedDiagnosis(d))
      .filter((d): d is SelectedDiagnosis => Boolean(d)),
  );
  const [progression, setProgression] = useState<
    'STABLE' | 'IMPROVED' | 'WORSENED' | ''
  >(initialVisitDetail?.progression ?? initialVisitDetail?.exam?.progression ?? '');

  // IV. Tủ thuốc ở nhà
  const [homeMedications, setHomeMedications] = useState<HomeMedication[]>(() =>
    initialVisitDetail?.homeMedications?.length
      ? initialVisitDetail.homeMedications
      : [],
  );
  const [selfCareNotes, setSelfCareNotes] = useState(
    initialVisitDetail?.exam?.selfCareNotes ?? '',
  );

  // V. Xử trí & Đơn thuốc
  const [treatmentPlan, setTreatmentPlan] = useState(
    initialVisitDetail?.exam?.treatmentPlan ?? '',
  );
  const [followUpDate, setFollowUpDate] = useState(
    initialVisitDetail?.followUpDate ?? initialVisitDetail?.exam?.followUpDate ?? '',
  );

  const ongoingPrescription = initialVisitDetail?.prescription
    ? null
    : initialVisitDetail?.activePrescription ?? null;
  const [includePrescription, setIncludePrescription] = useState(
    Boolean(ongoingPrescription),
  );
  const [drugs, setDrugs] = useState<DraftDrugLine[]>(() =>
    ongoingPrescription ? [] : [emptyDrugLine()],
  );
  const [ongoingDecisions, setOngoingDecisions] = useState<
    Record<string, OngoingDecision>
  >({});
  const [stopReasons, setStopReasons] = useState<Record<string, string>>({});
  const [prescriptionInstructions, setPrescriptionInstructions] = useState('');
  const [rxContext, setRxContext] = useState(() => ({
    ...emptyPrescriptionContext,
    weightKg: initialVitalValue(initialVitals, 'weightKg'),
  }));
  const [allergyConfirmed, setAllergyConfirmed] = useState(false);

  const chooseOngoingDecision = (
    detail: OngoingDetail,
    decision: OngoingDecision,
  ) => {
    setStepError(null);
    setAllergyConfirmed(false);
    setOngoingDecisions((prev) => ({ ...prev, [detail.id]: decision }));
    setDrugs((prev) => {
      const existingIndex = prev.findIndex((d) => d.sourceDetailId === detail.id);
      if (decision === 'STOP') {
        return prev.filter((d) => d.sourceDetailId !== detail.id);
      }
      if (existingIndex < 0) {
        return [...prev, drugLineFromOngoing(detail, decision)];
      }
      return prev.map((d, i) => {
        if (i !== existingIndex) return d;
        // Giữ nguyên = khôi phục đúng liều của đơn cũ; Đổi liều = giữ dòng để sửa.
        return decision === 'KEEP'
          ? drugLineFromOngoing(detail, 'KEEP')
          : { ...d, changeType: decision };
      });
    });
  };

  const [stepError, setStepError] = useState<string | null>(null);
  const [draftFailed, setDraftFailed] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const allergies = formatAllergies(member.allergies);

  const buildVitalsPayload = (): VisitVitals => ({
    systolicBp: toOptionalNumber(systolicBp),
    diastolicBp: toOptionalNumber(diastolicBp),
    heartRate: toOptionalNumber(heartRate),
    temperature: toOptionalNumber(temperature),
    spo2: toOptionalNumber(spo2),
    respiratoryRate: toOptionalNumber(respiratoryRate),
    weightKg: toOptionalNumber(weightKg),
    heightCm: toOptionalNumber(heightCm),
  });

  const cleanVitalsPayload = (): VisitVitals | undefined => {
    const raw = buildVitalsPayload();
    const entries = Object.entries(raw).filter(([, v]) => v !== undefined);
    return entries.length > 0 ? (Object.fromEntries(entries) as VisitVitals) : undefined;
  };

  const selectedDiagnoses = useMemo(() => {
    const list: SelectedDiagnosis[] = [];
    if (primaryDiagnosis) list.push(primaryDiagnosis);
    for (const sec of secondaryDiagnoses) {
      if (sec) list.push(sec);
    }
    return list;
  }, [primaryDiagnosis, secondaryDiagnoses]);

  const buildDiagnosesPayload = () => {
    const result: Array<{ icd10Code: string; isPrimary: boolean }> = [];
    if (primaryDiagnosis) {
      result.push({ icd10Code: primaryDiagnosis.code, isPrimary: true });
    }
    for (const sec of secondaryDiagnoses) {
      if (sec && sec.code !== primaryDiagnosis?.code) {
        result.push({ icd10Code: sec.code, isPrimary: false });
      }
    }
    return result;
  };

  const buildExamPayload = () => {
    const diagnoses = buildDiagnosesPayload();
    const validHomeMeds = homeMedications
      .filter((m) => m.medicationName.trim().length > 0)
      .map((m) => ({
        medicationName: m.medicationName.trim(),
        source: m.source || ('SELF_PURCHASED' as const),
        assessment: m.assessment || ('CONTINUE' as const),
        ...(m.notes?.trim() ? { notes: m.notes.trim() } : {}),
      }));

    return {
      chiefComplaint: chiefComplaint.trim(),
      clinicalFindings: clinicalFindings.trim(),
      icd10Code: primaryDiagnosis?.code ?? '',
      icd10Diagnosis: primaryDiagnosis?.nameVi ?? '',
      treatmentPlan: treatmentPlan.trim(),
      ...(anamnesis.trim() ? { anamnesis: anamnesis.trim() } : {}),
      ...(personalHistory.trim() ? { personalHistory: personalHistory.trim() } : {}),
      ...(familyHistory.trim() ? { familyHistory: familyHistory.trim() } : {}),
      ...(medicationAdherence.trim()
        ? { medicationAdherence: medicationAdherence.trim() }
        : {}),
      ...(informantName.trim() ? { informantName: informantName.trim() } : {}),
      ...(informantRelation.trim()
        ? { informantRelation: informantRelation.trim() }
        : {}),
      ...(generalExam.trim() ? { generalExam: generalExam.trim() } : {}),
      ...(selfCareNotes.trim() ? { selfCareNotes: selfCareNotes.trim() } : {}),
      ...(progression ? { progression } : {}),
      ...(followUpDate.trim() ? { followUpDate: followUpDate.trim() } : {}),
      ...(diagnoses.length > 0 ? { diagnoses } : {}),
      ...(validHomeMeds.length > 0 ? { homeMedications: validHomeMeds } : {}),
    };
  };

  const namedDrugs = useMemo(
    () => drugs.filter((d) => d.medicationName.trim().length > 0),
    [drugs],
  );
  const hasNamedDrugs = namedDrugs.length > 0;

  const allergyConflicts = useMemo(
    () =>
      findAllergyConflicts(
        namedDrugs,
        Array.isArray(member.allergies) ? (member.allergies as any[]) : [],
      ),
    [namedDrugs, member.allergies],
  );

  const [patientDob, setPatientDob] = useState<string>(
    initialVisitDetail?.patient.dateOfBirth ?? member.dateOfBirth ?? '',
  );
  const [patientGender, setPatientGender] = useState<string>(
    initialVisitDetail?.patient.gender ?? member.gender ?? '',
  );

  const visitForContext: BookVisitDetail = useMemo(() => {
    const base = initialVisitDetail ?? {
      id: encounterId,
      encounterType: String(encounter.encounterType),
      scheduledDate: encounter.scheduledDate,
      scheduledTime: encounter.scheduledTime,
      doctorName: encounter.doctor?.doctorName ?? '',
      isFinalized: false,
      finalizedAt: null,
      patient: {
        id: member.id,
        fullName: member.fullName,
        dateOfBirth: patientDob || null,
        relationshipToHead: '',
        familyId: encounter.contract?.familyUnit?.id ?? '',
        gender: patientGender || undefined,
      },
      exam: null,
      recipient: encounter.contract?.familyUnit?.representativeUser?.id
        ? {
            id: encounter.contract.familyUnit.representativeUser.id,
            name:
              encounter.contract.familyUnit.representativeUser.fullName ??
              encounter.contract.familyUnit.representativeUser.name ??
              '',
          }
        : null,
      prescription: null,
    };
    return {
      ...base,
      patient: {
        ...base.patient,
        dateOfBirth: patientDob || null,
        gender: patientGender || undefined,
      },
    };
  }, [initialVisitDetail, encounterId, encounter, member, patientDob, patientGender]);

  const validateVitalsAll = (): string | null => {
    const vitalsPayload = buildVitalsPayload();
    const vitalErrors = validateVitals(vitalsPayload);
    const firstVitalError = Object.values(vitalErrors)[0];
    if (firstVitalError) return firstVitalError;
    if (
      vitalsPayload.heightCm !== undefined &&
      (!Number.isFinite(vitalsPayload.heightCm) ||
        vitalsPayload.heightCm < 30 ||
        vitalsPayload.heightCm > 250)
    ) {
      return 'Chiều cao phải từ 30 đến 250 cm.';
    }
    return null;
  };

  const saveDraftToDb = async (): Promise<boolean> => {
    const vitalErr = validateVitalsAll();
    if (vitalErr) {
      setStepError(vitalErr);
      return false;
    }
    setSavingDraft(true);
    setDraftFailed(false);
    setStepError(null);
    try {
      const vitals = cleanVitalsPayload();
      const res = await medicalBooksApi.saveDraft(encounterId, {
        patientId: member.id,
        exam: buildExamPayload(),
        ...(vitals ? { vitals } : {}),
      });
      setDraftSavedAt(res?.savedAt ?? new Date().toISOString());
      return true;
    } catch (err) {
      setDraftFailed(true);
      setStepError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể lưu nháp hồ sơ khám.',
      );
      return false;
    } finally {
      setSavingDraft(false);
    }
  };

  const validatePrescriptionStep = (): string | null => {
    if (!includePrescription) return null;
    if (ongoingPrescription) {
      for (const detail of ongoingPrescription.details) {
        const decision = ongoingDecisions[detail.id];
        if (!decision) {
          return `Vui lòng chọn Giữ nguyên, Đổi liều hoặc Ngừng cho thuốc ${detail.medicationName}.`;
        }
        if (
          decision === 'STOP' &&
          (stopReasons[detail.id] ?? '').trim().length < 3
        ) {
          return 'Vui lòng ghi lý do ngừng thuốc.';
        }
      }
    }
    if (!hasNamedDrugs) {
      return 'Vui lòng thêm ít nhất 1 thuốc hoặc bỏ chọn Kê đơn thuốc.';
    }

    const hasLongTermEligibleDiagnosis = selectedDiagnoses.some(
      (d) => d.longTermEligible,
    );

    for (let i = 0; i < drugs.length; i += 1) {
      const d = drugs[i];
      if (!d.medicationName.trim()) continue;
      const missing: string[] = [];
      if (!d.strength.trim()) missing.push('Hàm lượng');
      if (!d.dosage.trim()) missing.push('Liều mỗi lần');
      if (!d.administrationRoute.trim()) missing.push('Đường dùng');
      if (!d.frequency.trim()) missing.push('Tần suất');
      const days = Number(d.durationDays);
      if (!d.durationDays.trim() || !Number.isFinite(days) || days < 1 || days > 90) {
        missing.push('Số ngày');
      }
      const qty = Number(d.quantity);
      if (!d.quantity.trim() || !Number.isFinite(qty) || qty < 1) {
        missing.push('Tổng số lượng');
      }
      if (!d.unit.trim()) missing.push('Đơn vị');
      if (missing.length > 0) {
        return `Dòng ${i + 1}: thiếu ${missing.join(', ')}.`;
      }
      if (d.medicationType === 'SINGLE_INGREDIENT' && !d.activeIngredient.trim()) {
        return `Thuốc ${i + 1}: vui lòng nhập tên hoạt chất (INN).`;
      }
      if (days > 30 && !hasLongTermEligibleDiagnosis) {
        return 'Kê trên 30 ngày cần chẩn đoán thuộc Phụ lục VII.';
      }
    }

    if (!rxContext.address.trim()) {
      return 'Vui lòng nhập nơi cư trú của người bệnh.';
    }
    if (!rxContext.phone.trim()) {
      return 'Vui lòng nhập số điện thoại liên hệ của người bệnh hoặc người đại diện.';
    }
    const todayVn = new Date(Date.now() + 7 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const ageMonths = patientAgeMonths(visitForContext.patient.dateOfBirth, todayVn);
    if (ageMonths === null) {
      return 'Cần bổ sung ngày sinh trước khi kê đơn.';
    }
    if (
      ageMonths < 72 &&
      (!rxContext.weightKg.trim() || !rxContext.caregiverName.trim())
    ) {
      return 'Trẻ dưới 72 tháng tuổi cần có cân nặng và họ tên người đưa trẻ đến khám.';
    }
    return null;
  };

  const handleConfirmMember = async () => {
    if (!primaryDiagnosis) {
      setStepError('Vui lòng chọn bệnh chính từ danh mục ICD-10.');
      return;
    }
    if (!chiefComplaint.trim()) {
      setStepError('Vui lòng nhập lý do khám.');
      return;
    }
    if (!clinicalFindings.trim()) {
      setStepError('Vui lòng nhập kết quả thăm khám.');
      return;
    }
    const vitalErr = validateVitalsAll();
    if (vitalErr) {
      setStepError(vitalErr);
      return;
    }
    if (!treatmentPlan.trim()) {
      setStepError('Vui lòng nhập kế hoạch điều trị.');
      return;
    }

    const rxErr = validatePrescriptionStep();
    if (rxErr) {
      setStepError(rxErr);
      return;
    }

    const validDrugs = includePrescription ? namedDrugs : [];
    const recipientId = encounter.contract?.familyUnit?.representativeUser?.id ?? '';
    if (validDrugs.length > 0 && !recipientId) {
      setStepError(
        'Hộ gia đình chưa có người đại diện nhận đơn — không thể gửi đơn thuốc. Liên hệ quản trị.',
      );
      return;
    }

    setSubmitting(true);
    setStepError(null);
    try {
      const vitals = cleanVitalsPayload();
      const discontinuedMedications = (ongoingPrescription?.details ?? [])
        .filter((detail) => ongoingDecisions[detail.id] === 'STOP')
        .map((detail) => ({
          medicationName: detail.medicationName,
          reason: (stopReasons[detail.id] ?? '').trim(),
        }));
      const hasLongTermDrug = validDrugs.some(
        (d) => Number(d.durationDays) > 30,
      );

      await medicalBooksApi.confirm(encounterId, {
        patientId: member.id,
        confirmed: true,
        exam: buildExamPayload(),
        ...(vitals ? { vitals } : {}),
        ...(validDrugs.length > 0
          ? {
              prescription: {
                recipientUserId: recipientId,
                recipientAuthorized: true,
                clinicalContext: buildClinicalContext(rxContext, hasLongTermDrug),
                instructions:
                  prescriptionInstructions.trim() ||
                  'Dùng thuốc theo đúng chỉ dẫn bác sĩ.',
                details: validDrugs.map((d) => ({
                  medicationName: d.medicationName.trim(),
                  medicationType: d.medicationType,
                  ...(d.activeIngredient.trim()
                    ? { activeIngredient: d.activeIngredient.trim() }
                    : {}),
                  strength: d.strength.trim(),
                  administrationRoute: d.administrationRoute.trim(),
                  dosage: d.dosage.trim(),
                  frequency: d.frequency.trim(),
                  durationDays: Number(d.durationDays),
                  quantity: Number(d.quantity),
                  unit: d.unit.trim(),
                  changeType: d.changeType,
                })),
                ...(ongoingPrescription
                  ? { replacesPrescriptionId: ongoingPrescription.id }
                  : {}),
                ...(discontinuedMedications.length > 0
                  ? { discontinuedMedications }
                  : {}),
              },
            }
          : {}),
      });

      await onFinalized({
        patientId: member.id,
        patientName: member.fullName,
        attendanceStatus: 'EXAMINED',
        icd10Code: primaryDiagnosis.code,
        icd10Diagnosis: primaryDiagnosis.nameVi,
        followUpDate: followUpDate.trim() || null,
        prescriptionSummary:
          validDrugs.length > 0
            ? `${validDrugs[0].medicationName} (${validDrugs.length} thuốc)`
            : 'Không kê đơn thuốc',
      });
    } catch (err) {
      setStepError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể chốt hồ sơ thành viên.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const vitalFields: Array<{
    key: keyof VisitVitals;
    id: string;
    label: string;
    value: string;
    setter: (v: string) => void;
    min: number;
    max: number;
    step: string;
    fallbackPlaceholder: string;
  }> = [
    ...(Object.keys(VITAL_RANGES) as Array<keyof typeof VITAL_RANGES>).map((key) => {
      const range = VITAL_RANGES[key];
      const map: Record<
        keyof typeof VITAL_RANGES,
        { id: string; label: string; value: string; setter: (v: string) => void; placeholder: string }
      > = {
        systolicBp: {
          id: 'systolic-bp',
          label: 'Huyết áp tâm thu',
          value: systolicBp,
          setter: setSystolicBp,
          placeholder: '120',
        },
        diastolicBp: {
          id: 'diastolic-bp',
          label: 'Huyết áp tâm trương',
          value: diastolicBp,
          setter: setDiastolicBp,
          placeholder: '80',
        },
        heartRate: {
          id: 'heart-rate',
          label: 'Nhịp tim (lần/phút)',
          value: heartRate,
          setter: setHeartRate,
          placeholder: '75',
        },
        temperature: {
          id: 'temperature',
          label: 'Nhiệt độ (°C)',
          value: temperature,
          setter: setTemperature,
          placeholder: '36.8',
        },
        spo2: {
          id: 'spo2',
          label: 'SpO2 (%)',
          value: spo2,
          setter: setSpo2,
          placeholder: '98',
        },
        respiratoryRate: {
          id: 'respiratory-rate',
          label: 'Nhịp thở (lần/phút)',
          value: respiratoryRate,
          setter: setRespiratoryRate,
          placeholder: '18',
        },
        weightKg: {
          id: 'weight-kg',
          label: 'Cân nặng (kg)',
          value: weightKg,
          setter: (v: string) => {
            setWeightKg(v);
            if (v.trim() && !rxContext.weightKg.trim()) {
              setRxContext((prev) => ({ ...prev, weightKg: v.trim() }));
            }
          },
          placeholder: '60',
        },
      };
      return {
        key,
        id: map[key].id,
        label: map[key].label,
        value: map[key].value,
        setter: map[key].setter,
        min: range.min,
        max: range.max,
        step: range.step,
        fallbackPlaceholder: map[key].placeholder,
      };
    }),
    {
      key: 'heightCm',
      id: 'height-cm',
      label: 'Chiều cao (cm)',
      value: heightCm,
      setter: setHeightCm,
      min: 30,
      max: 250,
      step: '0.1',
      fallbackPlaceholder: '165',
    },
  ];

  const handleSelectPrimary = (item: Icd10Item) => {
    setPrimaryDiagnosis({
      code: item.code,
      nameVi: item.nameVi,
      longTermEligible: item.longTermEligible,
    });
    setStepError(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onBackToOverview}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          Quay lại danh sách thành viên
        </Button>
        <Badge variant="outline" className="bg-teal-50 text-teal-800 border-teal-200 font-bold">
          Mẫu MS 15/BV1
        </Badge>
      </div>

      {allergies.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>
            <strong>Cảnh báo dị ứng ({member.fullName}):</strong> {allergies.join(', ')}
          </span>
        </div>
      )}

      <Card className="p-4 sm:p-5 border border-slate-200 bg-white space-y-6">
        <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Phiếu khám: {member.fullName}
            </h2>
            <p className="text-xs text-slate-500">
              Hồ sơ khám chữa bệnh tại nhà theo mẫu MS 15/BV1
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            {savingDraft && <span>Đang lưu nháp...</span>}
            {!savingDraft && draftSavedAt && <span>Đã lưu nháp</span>}
          </div>
        </div>

        {stepError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 flex items-center justify-between gap-2"
          >
            <span>{stepError}</span>
            {draftFailed && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingDraft}
                onClick={() => void saveDraftToDb()}
              >
                Thử lại
              </Button>
            )}
          </div>
        )}

        {/* I. Hỏi bệnh */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            I. Hỏi bệnh
          </h3>
          <div className="space-y-1.5">
            <Label htmlFor="chief-complaint">Lý do khám *</Label>
            <Textarea
              id="chief-complaint"
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="Triệu chứng chính, lý do thăm khám..."
              rows={2}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="anamnesis">Bệnh sử</Label>
            <Textarea
              id="anamnesis"
              value={anamnesis}
              onChange={(e) => setAnamnesis(e.target.value)}
              placeholder="Quá trình khởi phát và diễn biến bệnh..."
              rows={2}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="personal-history">Tiền sử bản thân</Label>
              <Input
                id="personal-history"
                value={personalHistory}
                onChange={(e) => setPersonalHistory(e.target.value)}
                placeholder="Bệnh lý nền, phẫu thuật, dị ứng..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="family-history">Tiền sử gia đình</Label>
              <Input
                id="family-history"
                value={familyHistory}
                onChange={(e) => setFamilyHistory(e.target.value)}
                placeholder="Bệnh di truyền, tim mạch, ĐTĐ..."
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="medication-adherence">Tuân thủ thuốc</Label>
              <Input
                id="medication-adherence"
                value={medicationAdherence}
                onChange={(e) => setMedicationAdherence(e.target.value)}
                placeholder="Đều đặn / Quên liều / Tự ý ngừng"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="informant-name">Người cung cấp thông tin</Label>
              <Input
                id="informant-name"
                value={informantName}
                onChange={(e) => setInformantName(e.target.value)}
                placeholder="Họ tên người khai"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="informant-relation">Quan hệ với người bệnh</Label>
              <Input
                id="informant-relation"
                value={informantRelation}
                onChange={(e) => setInformantRelation(e.target.value)}
                placeholder="Bản thân / Con / Vợ chồng"
              />
            </div>
          </div>
        </section>

        {/* II. Khám */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            II. Khám
          </h3>
          {previousVitalsDate && (
            <p className="text-xs text-slate-500">
              Lần đo trước: {previousVitalsDate}
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {vitalFields.map((field) => {
              const prevVal =
                initialVitals?.source === 'PREVIOUS'
                  ? initialVitals[field.key]
                  : undefined;
              return (
                <div key={field.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <Label htmlFor={field.id} className="text-xs">
                      {field.label}
                    </Label>
                    {prevVal !== undefined && prevVal !== null && (
                      <span className="text-[11px] text-slate-500">
                        Lần trước: {prevVal}
                      </span>
                    )}
                  </div>
                  <Input
                    id={field.id}
                    type="number"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={field.value}
                    onChange={(e) => field.setter(e.target.value)}
                    placeholder={
                      prevVal !== undefined && prevVal !== null
                        ? String(prevVal)
                        : field.fallbackPlaceholder
                    }
                  />
                </div>
              );
            })}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="general-exam">Toàn thân</Label>
            <Textarea
              id="general-exam"
              value={generalExam}
              onChange={(e) => setGeneralExam(e.target.value)}
              placeholder="Tỉnh táo, tiếp xúc tốt, da niêm mạc hồng..."
              rows={2}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="clinical-findings">Kết quả thăm khám *</Label>
            <Textarea
              id="clinical-findings"
              value={clinicalFindings}
              onChange={(e) => setClinicalFindings(e.target.value)}
              placeholder="Ghi nhận khám lâm sàng các cơ quan..."
              rows={3}
            />
          </div>
        </section>

        {/* III. Chẩn đoán */}
        <DiagnosisSection
          primaryDiagnosis={primaryDiagnosis}
          secondaryDiagnoses={secondaryDiagnoses}
          progression={progression as DiagnosisProgression}
          onSelectPrimary={handleSelectPrimary}
          onChangeSecondary={setSecondaryDiagnoses}
          onChangeProgression={setProgression}
        />

        {/* IV. Tủ thuốc ở nhà */}
        <HomeMedicationsTable
          homeMedications={homeMedications}
          selfCareNotes={selfCareNotes}
          onChangeMedications={setHomeMedications}
          onChangeSelfCareNotes={setSelfCareNotes}
        />

        {/* V. Xử trí */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            V. Xử trí
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="treatment-plan">Kế hoạch điều trị *</Label>
              <Textarea
                id="treatment-plan"
                value={treatmentPlan}
                onChange={(e) => setTreatmentPlan(e.target.value)}
                placeholder="Hướng dẫn theo dõi, chế độ sinh hoạt, tái khám..."
                rows={3}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="follow-up-date">Hẹn tái khám</Label>
              <Input
                id="follow-up-date"
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includePrescription}
                onChange={(e) => {
                  setIncludePrescription(e.target.checked);
                  setStepError(null);
                }}
              />
              <span>Kê đơn thuốc</span>
            </label>

            {includePrescription && (
              <div className="space-y-3 pt-1">
                {!patientDob && (
                  <MissingProfileFields
                    encounterId={encounterId}
                    patientId={member.id}
                    initialGender={patientGender}
                    onSaved={(dob, gender) => {
                      setPatientDob(dob);
                      if (gender) setPatientGender(gender);
                      setStepError(null);
                    }}
                  />
                )}

                {ongoingPrescription && (
                  <div className="rounded-xl border border-slate-300 bg-white p-3 space-y-2">
                    <p className="text-xs font-bold text-slate-900">
                      Đơn đang dùng (#{ongoingPrescription.prescriptionCode})
                    </p>
                    <p className="text-xs text-slate-600">
                      Chọn cách xử lý từng thuốc. Đơn mới sẽ thay cho đơn này.
                    </p>
                    {ongoingPrescription.details.map((detail) => {
                      const decision = ongoingDecisions[detail.id];
                      const options: Array<[OngoingDecision, string]> = [
                        ['KEEP', 'Giữ nguyên'],
                        ['DOSE_CHANGED', 'Đổi liều'],
                        ['STOP', 'Ngừng'],
                      ];
                      return (
                        <div
                          key={detail.id}
                          className="rounded-lg border border-slate-200 p-2 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-slate-900">
                              <strong>{detail.medicationName}</strong>
                              {detail.strength ? ` ${detail.strength}` : ''} ·{' '}
                              {detail.dosage} · {detail.frequency} ·{' '}
                              {detail.durationDays} ngày
                            </span>
                            <div className="flex gap-1">
                              {options.map(([value, label]) => (
                                <Button
                                  key={value}
                                  type="button"
                                  size="sm"
                                  variant={decision === value ? 'default' : 'outline'}
                                  aria-label={`${label} ${detail.medicationName}`}
                                  aria-pressed={decision === value}
                                  onClick={() => chooseOngoingDecision(detail, value)}
                                >
                                  {label}
                                </Button>
                              ))}
                            </div>
                          </div>
                          {decision === 'STOP' && (
                            <Input
                              aria-label={`Lý do ngừng ${detail.medicationName}`}
                              placeholder="Lý do ngừng thuốc"
                              value={stopReasons[detail.id] ?? ''}
                              onChange={(e) => {
                                const value = e.target.value;
                                setStepError(null);
                                setStopReasons((prev) => ({
                                  ...prev,
                                  [detail.id]: value,
                                }));
                              }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {drugs.map((drug, idx) => {
                  const lineConflicts = allergyConflicts.filter(
                    (c) => c.drugIndex === idx,
                  );
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">
                          Thuốc #{idx + 1}
                          {drug.changeType === 'KEEP' && ' · Giữ nguyên'}
                          {drug.changeType === 'DOSE_CHANGED' && ' · Đổi liều'}
                        </span>
                        {(drugs.length > 1 || drug.sourceDetailId) && (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => {
                              const sourceId = drug.sourceDetailId;
                              if (sourceId) {
                                setOngoingDecisions((prev) => {
                                  const next = { ...prev };
                                  delete next[sourceId];
                                  return next;
                                });
                              }
                              setDrugs((prev) => prev.filter((_, i) => i !== idx));
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                          </Button>
                        )}
                      </div>
                      <fieldset className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <Input
                          disabled={drug.changeType === 'KEEP'}
                          placeholder="Tên thuốc"
                          value={drug.medicationName}
                          onChange={(e) => {
                            setAllergyConfirmed(false);
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, medicationName: e.target.value } : d,
                              ),
                            );
                          }}
                        />
                        <select
                          aria-label={`Loại thuốc ${idx + 1}`}
                          disabled={drug.changeType === 'KEEP'}
                          value={drug.medicationType}
                          onChange={(e) =>
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx
                                  ? {
                                      ...d,
                                      medicationType: e.target.value as MedicationType,
                                    }
                                  : d,
                              ),
                            )
                          }
                          className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs disabled:opacity-60"
                        >
                          <option value="SINGLE_INGREDIENT">Đơn thành phần</option>
                          <option value="COMBINATION">Phối hợp</option>
                          <option value="BIOLOGICAL">Sinh phẩm</option>
                        </select>
                        <Input
                          disabled={drug.changeType === 'KEEP'}
                          placeholder="Hoạt chất (INN)"
                          value={drug.activeIngredient}
                          onChange={(e) => {
                            setAllergyConfirmed(false);
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx
                                  ? { ...d, activeIngredient: e.target.value }
                                  : d,
                              ),
                            );
                          }}
                        />
                        <Input
                          disabled={drug.changeType === 'KEEP'}
                          placeholder="Hàm lượng (500mg)"
                          value={drug.strength}
                          onChange={(e) =>
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, strength: e.target.value } : d,
                              ),
                            )
                          }
                        />
                        <select
                          aria-label={`Đường dùng ${idx + 1}`}
                          disabled={drug.changeType === 'KEEP'}
                          value={drug.administrationRoute}
                          onChange={(e) =>
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx
                                  ? { ...d, administrationRoute: e.target.value }
                                  : d,
                              ),
                            )
                          }
                          className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs disabled:opacity-60"
                        >
                          <option value="">-- Đường dùng --</option>
                          <option value="Uống">Uống</option>
                          <option value="Tiêm">Tiêm</option>
                          <option value="Bôi">Bôi</option>
                          <option value="Nhỏ">Nhỏ</option>
                          <option value="Khác">Khác</option>
                        </select>
                        <Input
                          disabled={drug.changeType === 'KEEP'}
                          placeholder="Liều dùng (1 viên)"
                          value={drug.dosage}
                          onChange={(e) =>
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, dosage: e.target.value } : d,
                              ),
                            )
                          }
                        />
                        <Input
                          disabled={drug.changeType === 'KEEP'}
                          placeholder="Tần suất (2 lần/ngày)"
                          value={drug.frequency}
                          onChange={(e) =>
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, frequency: e.target.value } : d,
                              ),
                            )
                          }
                        />
                        <Input
                          type="number"
                          min={1}
                          max={90}
                          placeholder="Số ngày (1–90)"
                          value={drug.durationDays}
                          onChange={(e) =>
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, durationDays: e.target.value } : d,
                              ),
                            )
                          }
                        />
                        <Input
                          type="number"
                          min={1}
                          placeholder="Tổng số lượng"
                          value={drug.quantity}
                          onChange={(e) =>
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, quantity: e.target.value } : d,
                              ),
                            )
                          }
                        />
                        <Input
                          disabled={drug.changeType === 'KEEP'}
                          placeholder="Đơn vị (viên)"
                          value={drug.unit}
                          onChange={(e) =>
                            setDrugs((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, unit: e.target.value } : d,
                              ),
                            )
                          }
                        />
                      </div>
                      </fieldset>
                      {lineConflicts.length > 0 && (
                        <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-800 font-medium">
                          Cảnh báo xung đột dị ứng:{' '}
                          {lineConflicts
                            .map((c) => `${c.allergenName} (${c.severity})`)
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  );
                })}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDrugs((prev) => [...prev, emptyDrugLine()])}
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Thêm thuốc
                </Button>

                {hasNamedDrugs && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <PrescriptionContextFields
                      visit={visitForContext}
                      idPrefix="wizard-rx"
                      value={rxContext}
                      onChange={setRxContext}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="rx-instructions">Lời dặn dùng thuốc</Label>
                  <Textarea
                    id="rx-instructions"
                    value={prescriptionInstructions}
                    onChange={(e) => setPrescriptionInstructions(e.target.value)}
                    placeholder="Uống sau ăn, theo dõi tác dụng phụ..."
                    rows={2}
                  />
                </div>

                {allergyConflicts.length > 0 && (
                  <label className="flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allergyConfirmed}
                      onChange={(e) => setAllergyConfirmed(e.target.checked)}
                    />
                    <span>Tôi đã kiểm tra dị ứng và vẫn kê thuốc này</span>
                  </label>
                )}
              </div>
            )}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={savingDraft || submitting}
            onClick={() => void saveDraftToDb()}
          >
            <Save className="w-4 h-4 mr-1.5" />
            Lưu nháp
          </Button>
          <Button
            type="button"
            disabled={
              submitting ||
              (includePrescription &&
                allergyConflicts.length > 0 &&
                !allergyConfirmed)
            }
            onClick={() => void handleConfirmMember()}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
          >
            <CheckCircle2 className="w-4 h-4 mr-1.5" />
            Xác nhận trang khám
          </Button>
        </div>
      </Card>
    </div>
  );
}
