'use client';

import React, { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Plus,
  Save,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportIssueButton } from '@/features/technical-issues/components/report-issue-button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { notifyApiError } from '@/lib/api/error-handler';
import type { EncounterItem, EncounterPatient } from '@/lib/api/encounters.api';
import type { Icd10Item } from '@/lib/api/icd10.api';
import {
  medicalBooksApi,
  type BookVisitDetail,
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
import { FollowUpContextPanel } from './follow-up-context-panel';
import { FacilitySuggestionInput } from './facility-suggestion-input';
import { buildClinicalContext } from '../lib/prescription-context';
import { findAllergyConflicts } from '../lib/drug-allergy-check';
import { isNegativeDoseText } from '../lib/prescription-quantity';
import {
  getRequiredVitalKeys,
  validateExamField,
  validateExamForm,
  validateReferralFields,
  VITAL_REQUIRED_MESSAGES,
  type RequiredVitalKey,
} from '../lib/exam-validation';
import { validateVitals, VITAL_RANGES } from '../lib/vital-ranges';
import { clearExamDrafts, useExamAutosave } from '../hooks/use-exam-autosave';
import { BachMaiPrescriptionSheet } from './bach-mai-prescription-sheet';
import { FieldError, RequiredLabel } from './form-field';
import { MissingProfileFields } from './missing-profile-fields';
import {
  PrescriptionLineEditor,
  validateDrugLineField,
  type DraftDrugLine,
  type DrugLineFieldKey,
} from './prescription-line-editor';
import type { MemberCompletionSummary } from './visit-completion-summary';
import {
  drugLineFromOngoing,
  emptyDrugLine,
  formatAllergies,
  formatVnDate,
  initialVitalValue,
  toOptionalNumber,
  toSelectedDiagnosis,
  type OngoingDecision,
  type OngoingDetail,
} from './member-exam-wizard.utils';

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
  const [includeReferral, setIncludeReferral] = useState(
    Boolean(initialVisitDetail?.referralOrder),
  );
  const [referralTargetFacility, setReferralTargetFacility] = useState(
    initialVisitDetail?.referralOrder?.targetFacilityName ?? '',
  );
  const [referralReason, setReferralReason] = useState(
    initialVisitDetail?.referralOrder?.reasonForReferral ?? '',
  );
  const [referralClinicalSummary, setReferralClinicalSummary] = useState(
    initialVisitDetail?.referralOrder?.clinicalSummary ?? '',
  );
  const [referralTransportation, setReferralTransportation] = useState(
    initialVisitDetail?.referralOrder?.transportationMethod ?? '',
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

  // IV. Xử trí & Đơn thuốc
  const [treatmentPlan, setTreatmentPlan] = useState(
    initialVisitDetail?.exam?.treatmentPlan ?? '',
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
  const [rxFieldErrors, setRxFieldErrors] = useState<
    Record<number, Partial<Record<DrugLineFieldKey, string>>>
  >({});

  const handleDrugBlur = (idx: number, field: DrugLineFieldKey) => {
    const drug = drugs[idx];
    if (!drug) return;
    const err = validateDrugLineField(drug, field);
    setRxFieldErrors((prev) => ({
      ...prev,
      [idx]: { ...prev[idx], [field]: err },
    }));
  };
  const [rxContext, setRxContext] = useState(() => ({
    ...emptyPrescriptionContext,
    weightKg: initialVitalValue(initialVitals, 'weightKg'),
    address:
      encounter.contract?.homeVisitAddress ||
      encounter.contract?.familyUnit?.homeAddress ||
      encounter.contract?.familyUnit?.address ||
      '',
    phone:
      encounter.contract?.onSiteContactPhone ||
      encounter.contract?.familyUnit?.representativeUser?.phone ||
      '',
  }));
  const [allergyConfirmed, setAllergyConfirmed] = useState(false);

  const chooseOngoingDecision = (
    detail: OngoingDetail,
    decision: OngoingDecision,
  ) => {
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

  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [vitalTouched, setVitalTouched] = useState<Record<string, boolean>>({});
  const [apiErrors, setApiErrors] = useState<Record<string, string>>({});

  const [patientDob, setPatientDob] = useState<string>(
    initialVisitDetail?.patient.dateOfBirth ?? member.dateOfBirth ?? '',
  );
  const [patientGender, setPatientGender] = useState<string>(
    initialVisitDetail?.patient.gender ?? member.gender ?? '',
  );

  const patientAgeMonthsAtVisit = useMemo(() => {
    const todayVn = new Date(Date.now() + 7 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    return patientAgeMonths(patientDob || member.dateOfBirth, todayVn);
  }, [patientDob, member.dateOfBirth]);

  const requiredVitalKeys = useMemo(
    () => new Set<keyof VisitVitals>(getRequiredVitalKeys(patientAgeMonthsAtVisit)),
    [patientAgeMonthsAtVisit],
  );

  const chiefComplaintRef = useRef<HTMLTextAreaElement | null>(null);
  const clinicalFindingsRef = useRef<HTMLTextAreaElement | null>(null);
  const treatmentPlanRef = useRef<HTMLTextAreaElement | null>(null);
  const referralTargetFacilityRef = useRef<HTMLInputElement | null>(null);
  const referralReasonRef = useRef<HTMLTextAreaElement | null>(null);

  const markTouched = (field: string) =>
    setTouched((prev) => ({ ...prev, [field]: true }));

  const clearApiError = (field: string) =>
    setApiErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });

  const examFieldErrors = useMemo(() => {
    const base = validateExamForm(
      {
        reasonForVisit: chiefComplaint,
        examFindings: clinicalFindings,
        primaryDiagnosis,
        treatmentPlan,
        includePrescription: false,
        drugs: [],
      },
      { requireVitals: false },
    );
    const referralErrors = includeReferral
      ? validateReferralFields({
          referralTargetFacility,
          referralReason,
        })
      : {};
    const optionalChecks: Array<[Parameters<typeof validateExamField>[0], string]> = [
      ['anamnesis', anamnesis],
      ['personalHistory', personalHistory],
      ['familyHistory', familyHistory],
      ['medicationAdherence', medicationAdherence],
      ['informantName', informantName],
      ['informantRelation', informantRelation],
      ['prescriptionInstructions', prescriptionInstructions],
      ...(includeReferral
        ? [['referralTransportation', referralTransportation] as [Parameters<typeof validateExamField>[0], string]]
        : []),
    ];
    for (const [f, val] of optionalChecks) {
      const err = validateExamField(f, val);
      if (err) base[f] = err;
    }
    return { ...base, ...referralErrors, ...apiErrors };
  }, [
    chiefComplaint,
    anamnesis,
    personalHistory,
    familyHistory,
    medicationAdherence,
    informantName,
    informantRelation,
    prescriptionInstructions,
    referralTransportation,
    clinicalFindings,
    primaryDiagnosis,
    treatmentPlan,
    includeReferral,
    referralTargetFacility,
    referralReason,
    apiErrors,
  ]);

  const getExamError = (field: string): string | undefined =>
    touched[field] || apiErrors[field] ? examFieldErrors[field] : undefined;

  const getVitalError = (fieldKey: keyof VisitVitals, rawValue: string): string | undefined => {
    if (!vitalTouched[fieldKey] && !apiErrors[fieldKey]) return undefined;
    if (apiErrors[fieldKey]) return apiErrors[fieldKey];
    if (!rawValue.trim()) {
      if (requiredVitalKeys.has(fieldKey)) {
        return VITAL_REQUIRED_MESSAGES[fieldKey as RequiredVitalKey];
      }
      return undefined;
    }
    const parsed = toOptionalNumber(rawValue);
    if (fieldKey === 'heightCm') {
      if (parsed === undefined || !Number.isFinite(parsed) || parsed < 30 || parsed > 250) {
        return 'Chiều cao phải từ 30 đến 250 cm.';
      }
      return undefined;
    }
    if (parsed === undefined) {
      const label =
        fieldKey in VITAL_RANGES
          ? VITAL_RANGES[fieldKey as keyof typeof VITAL_RANGES].label
          : 'Giá trị';
      return `${label} phải là số hợp lệ.`;
    }
    const errs = validateVitals({ [fieldKey]: parsed });
    return errs[fieldKey];
  };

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

    return {
      chiefComplaint: chiefComplaint.trim(),
      clinicalFindings: clinicalFindings.trim(),
      ...(primaryDiagnosis?.code ? { icd10Code: primaryDiagnosis.code } : {}),
      ...(primaryDiagnosis?.nameVi ? { icd10Diagnosis: primaryDiagnosis.nameVi } : {}),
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
      ...(progression ? { progression } : {}),
      diagnoses,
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

  const validVitalsForDraft = (): VisitVitals | undefined => {
    const raw = buildVitalsPayload();
    const vitalErrors = validateVitals(raw);
    const entries = Object.entries(raw).filter(
      ([k, v]) => v !== undefined && !vitalErrors[k],
    );
    if (
      raw.heightCm !== undefined &&
      (!Number.isFinite(raw.heightCm) || raw.heightCm < 30 || raw.heightCm > 250)
    ) {
      return Object.fromEntries(entries.filter(([k]) => k !== 'heightCm')) as VisitVitals;
    }
    return entries.length > 0 ? (Object.fromEntries(entries) as VisitVitals) : undefined;
  };

  const draftPayload = {
    exam: buildExamPayload(),
    vitals: validVitalsForDraft(),
  };

  const autosave = useExamAutosave({
    key: `famidoc:exam-draft:${encounterId}:${member.id}`,
    data: draftPayload,
    save: async (payload) =>
      medicalBooksApi.saveDraft(encounterId, {
        patientId: member.id,
        exam: payload.exam,
        ...(payload.vitals ? { vitals: payload.vitals } : {}),
      }),
    delayMs: 3000,
  });

  const formatHhMm = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  const saveDraftToDb = async (): Promise<boolean> => {
    const ok = await autosave.saveNow();
    if (ok) {
      toast.success(`Đã lưu nháp lúc ${formatHhMm(new Date())}`);
    } else {
      toast.error('Không thể lưu nháp hồ sơ khám.');
    }
    return ok;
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
      if (isNegativeDoseText(d.dosage)) {
        return `Thuốc ${i + 1}: liều mỗi lần không được nhập số âm.`;
      }
      const days = Number(d.durationDays);
      if (
        !d.durationDays.trim() ||
        !Number.isInteger(days) ||
        days < 1 ||
        days > 90
      ) {
        missing.push('Số ngày');
      }
      const qty = Number(d.quantity);
      if (!d.quantity.trim() || !Number.isInteger(qty) || qty < 1) {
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
    if (ageMonths < 72 && !rxContext.weightKg.trim()) {
      return 'Trẻ dưới 72 tháng tuổi cần có cân nặng.';
    }
    return null;
  };

  const handleConfirmMember = async () => {
    setTouched((prev) => ({
      ...prev,
      reasonForVisit: true,
      examFindings: true,
      primaryDiagnosis: true,
      treatmentPlan: true,
      ...(includeReferral
        ? { referralTargetFacility: true, referralReason: true }
        : {}),
    }));
    setVitalTouched((prev) => {
      const next = { ...prev };
      requiredVitalKeys.forEach((k) => {
        next[k] = true;
      });
      return next;
    });
    setApiErrors({});

    const baseErrors = validateExamForm(
      {
        reasonForVisit: chiefComplaint,
        examFindings: clinicalFindings,
        primaryDiagnosis,
        treatmentPlan,
        includePrescription: false,
        drugs: [],
      },
      { requireVitals: false },
    );
    const rawVitalsByKey: Partial<Record<keyof VisitVitals, string>> = {
      systolicBp,
      diastolicBp,
      heartRate,
      temperature,
      weightKg,
    };
    const requiredVitalErrors: Record<string, string> = {};
    requiredVitalKeys.forEach((k) => {
      const raw = rawVitalsByKey[k] ?? '';
      if (!raw.trim()) {
        requiredVitalErrors[k] = VITAL_REQUIRED_MESSAGES[k as RequiredVitalKey];
      }
    });
    const referralErrors = includeReferral
      ? validateReferralFields({
          referralTargetFacility,
          referralReason,
        })
      : {};
    const errorCount =
      Object.keys(baseErrors).length +
      Object.keys(requiredVitalErrors).length +
      Object.keys(referralErrors).length;
    if (errorCount > 0) {
      toast.error(`Còn ${errorCount} ô cần sửa.`);
      if (baseErrors.reasonForVisit) chiefComplaintRef.current?.focus();
      else if (baseErrors.examFindings) clinicalFindingsRef.current?.focus();
      else if (baseErrors.treatmentPlan) treatmentPlanRef.current?.focus();
      else if (referralErrors.referralTargetFacility)
        referralTargetFacilityRef.current?.focus();
      else if (referralErrors.referralReason) referralReasonRef.current?.focus();
      return;
    }

    const vitalErr = validateVitalsAll();
    if (vitalErr) {
      toast.error(vitalErr);
      return;
    }

    const rxErr = validatePrescriptionStep();
    if (rxErr) {
      toast.error(rxErr);
      return;
    }

    const validDrugs = includePrescription ? namedDrugs : [];
    const recipientId = encounter.contract?.familyUnit?.representativeUser?.id ?? '';
    if (validDrugs.length > 0 && !recipientId) {
      toast.error(
        'Hộ gia đình chưa có người đại diện nhận đơn — không thể gửi đơn thuốc. Liên hệ quản trị.',
      );
      return;
    }

    setSubmitting(true);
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
                  ...(d.drugCatalogItemId ? { drugCatalogItemId: d.drugCatalogItemId } : {}),
                  ...(d.medicationCode ? { medicationCode: d.medicationCode } : {}),
                  medicationName: d.medicationName.trim(),
                  medicationType: d.medicationType,
                  ...(d.activeIngredient.trim()
                    ? { activeIngredient: d.activeIngredient.trim() }
                    : {}),
                  strength: d.strength.trim(),
                  administrationRoute: d.administrationRoute.trim(),
                  dosage: d.dosage.trim(),
                  frequency: (d.usageNote ?? '').trim()
                    ? `${d.frequency.trim()} — ${(d.usageNote ?? '').trim()}`.slice(0, 100)
                    : d.frequency.trim(),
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
      if (includeReferral) {
        await medicalBooksApi.upsertReferralOrder(encounterId, member.id, {
          targetFacilityName: referralTargetFacility.trim(),
          reasonForReferral: referralReason.trim(),
          clinicalSummary:
            referralClinicalSummary.trim() ||
            clinicalFindings.trim() ||
            primaryDiagnosis?.nameVi ||
            chiefComplaint.trim() ||
            'Cần khám chuyên khoa / xét nghiệm bổ sung để chẩn đoán xác định.',
          ...(referralTransportation.trim()
            ? { transportationMethod: referralTransportation.trim() }
            : {}),
        });
      }
      clearExamDrafts();
      toast.success('Đã xác nhận trang khám.');

      await onFinalized({
        patientId: member.id,
        patientName: member.fullName,
        attendanceStatus: 'EXAMINED',
        icd10Code: primaryDiagnosis?.code ?? '',
        icd10Diagnosis: primaryDiagnosis?.nameVi ?? '',
        prescriptionSummary:
          validDrugs.length > 0
            ? `${validDrugs[0].medicationName} (${validDrugs.length} thuốc)`
            : 'Không kê đơn thuốc',
      });
    } catch (err) {
      const mapped = notifyApiError(err, 'Không thể chốt hồ sơ thành viên.');
      if (Object.keys(mapped).length > 0) setApiErrors(mapped);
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

  const handleSelectPrimary = (item: Icd10Item | null) => {
    if (!item) {
      setPrimaryDiagnosis(null);
      return;
    }
    setPrimaryDiagnosis({
      code: item.code,
      nameVi: item.nameVi,
      longTermEligible: item.longTermEligible,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onBackToOverview}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          Quay lại danh sách thành viên
        </Button>
        <ReportIssueButton
          area="MEDICAL_RECORD"
          encounterId={encounterId}
          defaultIssueType="SAVE_FAILED"
        />
      </div>

      {allergies.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>
            <strong>Cảnh báo dị ứng ({member.fullName}):</strong> {allergies.join(', ')}
          </span>
        </div>
      )}

      <FollowUpContextPanel
        context={initialVisitDetail?.previousVisitContext}
        familyId={
          initialVisitDetail?.patient.familyId ??
          encounter.contract?.familyUnit?.id
        }
        patientId={member.id}
        onReviewReferral={async (referralId) => {
          await medicalBooksApi.reviewReferralOrder(referralId);
          toast.success('Đã đánh dấu đối chiếu kết quả chỉ định.');
        }}
      />

      <Card className="p-4 sm:p-5 border border-slate-200 bg-white space-y-6">
        <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Phiếu khám: {member.fullName}
            </h2>
            <p className="text-xs text-slate-500">
              Hồ sơ khám chữa bệnh tại nhà
            </p>
          </div>
        </div>

        {/* I. Hỏi bệnh */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            I. Hỏi bệnh
          </h3>
          <div className="space-y-1.5">
            <RequiredLabel htmlFor="chief-complaint">Lý do khám</RequiredLabel>
            <Textarea
              ref={chiefComplaintRef}
              id="chief-complaint"
              aria-invalid={Boolean(getExamError('reasonForVisit'))}
              value={chiefComplaint}
              onChange={(e) => {
                setChiefComplaint(e.target.value);
                clearApiError('reasonForVisit');
              }}
              onBlur={() => markTouched('reasonForVisit')}
              placeholder="Triệu chứng chính, lý do thăm khám..."
              rows={2}
            />
            <FieldError message={getExamError('reasonForVisit')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="anamnesis">Bệnh sử</Label>
            <Textarea
              id="anamnesis"
              aria-invalid={Boolean(getExamError('anamnesis'))}
              value={anamnesis}
              onChange={(e) => {
                setAnamnesis(e.target.value);
                clearApiError('anamnesis');
              }}
              onBlur={() => markTouched('anamnesis')}
              placeholder="Quá trình khởi phát và diễn biến bệnh..."
              rows={2}
            />
            <FieldError message={getExamError('anamnesis')} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="personal-history">Tiền sử bản thân</Label>
              <Input
                id="personal-history"
                aria-invalid={Boolean(getExamError('personalHistory'))}
                value={personalHistory}
                onChange={(e) => {
                  setPersonalHistory(e.target.value);
                  clearApiError('personalHistory');
                }}
                onBlur={() => markTouched('personalHistory')}
                placeholder="Bệnh lý nền, phẫu thuật, dị ứng..."
              />
              <FieldError message={getExamError('personalHistory')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="family-history">Tiền sử gia đình</Label>
              <Input
                id="family-history"
                aria-invalid={Boolean(getExamError('familyHistory'))}
                value={familyHistory}
                onChange={(e) => {
                  setFamilyHistory(e.target.value);
                  clearApiError('familyHistory');
                }}
                onBlur={() => markTouched('familyHistory')}
                placeholder="Bệnh di truyền, tim mạch, ĐTĐ..."
              />
              <FieldError message={getExamError('familyHistory')} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="medication-adherence">Tuân thủ thuốc</Label>
              <Input
                id="medication-adherence"
                aria-invalid={Boolean(getExamError('medicationAdherence'))}
                value={medicationAdherence}
                onChange={(e) => {
                  setMedicationAdherence(e.target.value);
                  clearApiError('medicationAdherence');
                }}
                onBlur={() => markTouched('medicationAdherence')}
                placeholder="Đều đặn / Quên liều / Tự ý ngừng"
              />
              <FieldError message={getExamError('medicationAdherence')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="informant-name">Người cung cấp thông tin</Label>
              <Input
                id="informant-name"
                aria-invalid={Boolean(getExamError('informantName'))}
                value={informantName}
                onChange={(e) => {
                  setInformantName(e.target.value);
                  clearApiError('informantName');
                }}
                onBlur={() => markTouched('informantName')}
                placeholder="Họ tên người khai"
              />
              <FieldError message={getExamError('informantName')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="informant-relation">Quan hệ với người bệnh</Label>
              <Input
                id="informant-relation"
                aria-invalid={Boolean(getExamError('informantRelation'))}
                value={informantRelation}
                onChange={(e) => {
                  setInformantRelation(e.target.value);
                  clearApiError('informantRelation');
                }}
                onBlur={() => markTouched('informantRelation')}
                placeholder="Bản thân / Con / Vợ chồng"
              />
              <FieldError message={getExamError('informantRelation')} />
            </div>
          </div>
        </section>

        {/* II. Khám */}
        <section
          className="space-y-3"
          onFocus={() => {
            if (chiefComplaint.trim()) {
              void autosave.saveNow();
            }
          }}
        >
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
              const vitalErr = getVitalError(field.key, field.value);
              return (
                <div key={field.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    {requiredVitalKeys.has(field.key) ? (
                      <RequiredLabel htmlFor={field.id} className="text-xs">
                        {field.label}
                      </RequiredLabel>
                    ) : (
                      <Label htmlFor={field.id} className="text-xs">
                        {field.label}
                      </Label>
                    )}
                    {prevVal !== undefined && prevVal !== null && (
                      <span className="text-[11px] text-slate-500">
                        Lần trước: {prevVal}
                      </span>
                    )}
                  </div>
                  <Input
                    id={field.id}
                    type={field.key === 'weightKg' ? 'text' : 'number'}
                    inputMode={field.key === 'weightKg' ? 'decimal' : undefined}
                    min={field.key === 'weightKg' ? undefined : field.min}
                    max={field.key === 'weightKg' ? undefined : field.max}
                    step={field.key === 'weightKg' ? undefined : field.step}
                    aria-invalid={Boolean(vitalErr)}
                    value={field.value}
                    onChange={(e) => {
                      field.setter(e.target.value);
                      clearApiError(field.key);
                    }}
                    onBlur={() =>
                      setVitalTouched((prev) => ({ ...prev, [field.key]: true }))
                    }
                    placeholder={
                      prevVal !== undefined && prevVal !== null
                        ? String(prevVal)
                        : field.fallbackPlaceholder
                    }
                  />
                  <FieldError message={vitalErr} />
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
            <RequiredLabel htmlFor="clinical-findings">Kết quả thăm khám</RequiredLabel>
            <Textarea
              ref={clinicalFindingsRef}
              id="clinical-findings"
              aria-invalid={Boolean(getExamError('examFindings'))}
              value={clinicalFindings}
              onChange={(e) => {
                setClinicalFindings(e.target.value);
                clearApiError('examFindings');
              }}
              onBlur={() => markTouched('examFindings')}
              placeholder="Ghi nhận khám lâm sàng các cơ quan..."
              rows={3}
            />
            <FieldError message={getExamError('examFindings')} />
          </div>
        </section>

        {/* III. Chẩn đoán */}
        <div className="space-y-1">
          <DiagnosisSection
            primaryDiagnosis={primaryDiagnosis}
            secondaryDiagnoses={secondaryDiagnoses}
            progression={progression as DiagnosisProgression}
            onSelectPrimary={(d) => {
              handleSelectPrimary(d);
              clearApiError('primaryDiagnosis');
            }}
            onChangeSecondary={setSecondaryDiagnoses}
            onChangeProgression={setProgression}
          />
          <FieldError message={getExamError('primaryDiagnosis')} />
        </div>

        {/* IV. Xử trí */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-teal-900 border-b border-slate-100 pb-1">
            IV. Xử trí
          </h3>
          <div className="space-y-1.5">
            <RequiredLabel htmlFor="treatment-plan">Kế hoạch điều trị</RequiredLabel>
            <Textarea
              ref={treatmentPlanRef}
              id="treatment-plan"
              aria-invalid={Boolean(getExamError('treatmentPlan'))}
              value={treatmentPlan}
              onChange={(e) => {
                setTreatmentPlan(e.target.value);
                clearApiError('treatmentPlan');
              }}
              onBlur={() => markTouched('treatmentPlan')}
              placeholder="Hướng dẫn theo dõi, chế độ sinh hoạt, tái khám..."
              rows={3}
            />
            <FieldError message={getExamError('treatmentPlan')} />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includePrescription}
                onChange={(e) => {
                  setIncludePrescription(e.target.checked);
                }}
                className="h-4 w-4 rounded border-slate-300 text-primary shrink-0"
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
                    }}
                  />
                )}

                {ongoingPrescription && (
                  <div className="rounded-xl border border-slate-300 bg-white p-3 space-y-2">
                    <p className="text-xs font-bold text-slate-900">
                      Đơn đang dùng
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

                {drugs.map((drug, idx) => (
                  <PrescriptionLineEditor
                    key={idx}
                    index={idx}
                    drug={drug}
                    canRemove={drugs.length > 1 || Boolean(drug.sourceDetailId)}
                    conflicts={allergyConflicts.filter((c) => c.drugIndex === idx)}
                    showRequiredMarks
                    fieldErrors={rxFieldErrors[idx]}
                    onFieldBlur={(field) => handleDrugBlur(idx, field)}
                    onChange={(updater) => {
                      setAllergyConfirmed(false);
                      setDrugs((prev) => {
                        const next = prev.map((d, i) => (i === idx ? updater(d) : d));
                        const updatedDrug = next[idx];
                        if (updatedDrug) {
                          setRxFieldErrors((errPrev) => {
                            const rowErrs = errPrev[idx];
                            if (!rowErrs) return errPrev;
                            const nextRowErrs: Partial<Record<DrugLineFieldKey, string>> = {};
                            for (const key of Object.keys(rowErrs) as DrugLineFieldKey[]) {
                              if (rowErrs[key]) {
                                nextRowErrs[key] = validateDrugLineField(updatedDrug, key);
                              }
                            }
                            return { ...errPrev, [idx]: nextRowErrs };
                          });
                        }
                        return next;
                      });
                    }}
                    onRemove={() => {
                      const sourceId = drug.sourceDetailId;
                      if (sourceId) {
                        setOngoingDecisions((prev) => {
                          const next = { ...prev };
                          delete next[sourceId];
                          return next;
                        });
                      }
                      setRxFieldErrors((prev) => {
                        const next: Record<number, Partial<Record<DrugLineFieldKey, string>>> = {};
                        Object.entries(prev).forEach(([k, v]) => {
                          const kNum = Number(k);
                          if (kNum < idx) next[kNum] = v;
                          else if (kNum > idx) next[kNum - 1] = v;
                        });
                        return next;
                      });
                      setDrugs((prev) => prev.filter((_, i) => i !== idx));
                    }}
                  />
                ))}

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDrugs((prev) => [...prev, emptyDrugLine()])}
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Thêm thuốc
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const prevDetails = ongoingPrescription?.details ?? [];
                      if (prevDetails.length === 0) {
                        toast.info('Chưa có đơn thuốc trước để kê lại.');
                        return;
                      }
                      setDrugs(
                        prevDetails.map((detail) =>
                          drugLineFromOngoing(detail, 'NEW'),
                        ),
                      );
                    }}
                  >
                    Kê lại đơn lần trước
                  </Button>
                </div>

                {hasNamedDrugs && (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <PrescriptionContextFields
                        visit={visitForContext}
                        idPrefix="wizard-rx"
                        value={rxContext}
                        onChange={setRxContext}
                        hideFollowUpDaysInput
                        compactForSheet
                      />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-600">
                        Xem trước Đơn thuốc (tự động đồng bộ theo dữ liệu vừa nhập)
                      </p>
                      <BachMaiPrescriptionSheet
                        facilityName={visitForContext.facility?.facilityName}
                        facilityAddress={visitForContext.facility?.address}
                        departmentLabel="Khám tại nhà"
                        prescriptionCode={visitForContext.prescription?.prescriptionCode}
                        patientCode={member.id.slice(0, 10).toUpperCase()}
                        orderCode={encounterId.slice(0, 12).toUpperCase()}
                        patientName={member.fullName}
                        dateOfBirth={visitForContext.patient.dateOfBirth}
                        gender={visitForContext.patient.gender}
                        phone={rxContext.phone}
                        address={rxContext.address}
                        diagnosis={
                          selectedDiagnoses.length > 0
                            ? selectedDiagnoses
                                .map((d) => `${d.code} — ${d.nameVi}`)
                                .join('; ')
                            : '—'
                        }
                        weightKg={rxContext.weightKg || weightKg}
                        prescribedDate={encounter.scheduledDate}
                        doctorName={visitForContext.doctorName}
                        instructions={prescriptionInstructions}
                        drugs={namedDrugs}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="rx-instructions">Lời dặn dùng thuốc</Label>
                  <Textarea
                    id="rx-instructions"
                    aria-invalid={Boolean(getExamError('prescriptionInstructions'))}
                    value={prescriptionInstructions}
                    onChange={(e) => {
                      setPrescriptionInstructions(e.target.value);
                      clearApiError('prescriptionInstructions');
                    }}
                    onBlur={() => markTouched('prescriptionInstructions')}
                    placeholder="Uống sau ăn, theo dõi tác dụng phụ..."
                    rows={2}
                  />
                  <FieldError message={getExamError('prescriptionInstructions')} />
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

          <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeReferral}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIncludeReferral(checked);
                  if (!checked) {
                    setTouched((prev) => ({
                      ...prev,
                      referralTargetFacility: false,
                      referralReason: false,
                    }));
                  }
                }}
                className="h-4 w-4 rounded border-slate-300 text-primary shrink-0"
              />
              <span>
                Chỉ định khám chuyên khoa / xét nghiệm thêm{' '}
                <span className="font-normal text-slate-500">(nếu cần)</span>
              </span>
            </label>
            {includeReferral && (
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <RequiredLabel
                      htmlFor="referral-target-facility"
                      className="text-xs"
                    >
                      Cơ sở y tế / Chuyên khoa gợi ý
                    </RequiredLabel>
                    <FacilitySuggestionInput
                      inputRef={referralTargetFacilityRef}
                      id="referral-target-facility"
                      ariaInvalid={Boolean(getExamError('referralTargetFacility'))}
                      value={referralTargetFacility}
                      onChange={(next) => {
                        setReferralTargetFacility(next);
                        clearApiError('referralTargetFacility');
                      }}
                      onBlur={() => markTouched('referralTargetFacility')}
                      placeholder="Chọn bệnh viện gợi ý hoặc nhập chuyên khoa (VD: Bệnh viện Bạch Mai)"
                    />
                    <FieldError
                      message={getExamError('referralTargetFacility')}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="referral-transportation"
                      className="text-xs"
                    >
                      <span>Lưu ý di chuyển</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        (tùy chọn)
                      </span>
                    </Label>
                    <Input
                      id="referral-transportation"
                      aria-invalid={Boolean(getExamError('referralTransportation'))}
                      value={referralTransportation}
                      onChange={(e) => {
                        setReferralTransportation(e.target.value);
                        clearApiError('referralTransportation');
                      }}
                      onBlur={() => markTouched('referralTransportation')}
                      placeholder="VD: Tự di chuyển / Cần người nhà đi cùng"
                    />
                    <FieldError message={getExamError('referralTransportation')} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <RequiredLabel htmlFor="referral-reason" className="text-xs">
                      Lý do &amp; nội dung cần kiểm tra
                    </RequiredLabel>
                    <Textarea
                      ref={referralReasonRef}
                      id="referral-reason"
                      aria-invalid={Boolean(getExamError('referralReason'))}
                      rows={2}
                      value={referralReason}
                      onChange={(e) => {
                        setReferralReason(e.target.value);
                        clearApiError('referralReason');
                      }}
                      onBlur={() => markTouched('referralReason')}
                      placeholder="VD: Siêu âm tim, điện tâm đồ để xác định nguyên nhân đau ngực"
                    />
                    <FieldError message={getExamError('referralReason')} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label
                      htmlFor="referral-clinical-summary"
                      className="text-xs flex-wrap"
                    >
                      <span>Tóm tắt lâm sàng gửi tuyến trên</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        (tự điền từ bệnh án nếu để trống)
                      </span>
                    </Label>
                    <Textarea
                      id="referral-clinical-summary"
                      rows={2}
                      value={referralClinicalSummary}
                      onChange={(e) =>
                        setReferralClinicalSummary(e.target.value)
                      }
                      placeholder="VD: Bệnh nhân đau ngực trái khi gắng sức, HA 150/90 mmHg..."
                    />
                  </div>
                </div>
              </div>
            )}
          </section>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={autosave.status === 'saving' || submitting}
              onClick={() => void saveDraftToDb()}
            >
              <Save className="w-4 h-4 mr-1.5" />
              Lưu nháp
            </Button>
            <span className="text-xs text-slate-500">
              {autosave.status === 'saving' && 'Đang lưu…'}
              {autosave.status === 'saved' &&
                autosave.savedAt &&
                `Đã lưu lúc ${formatHhMm(autosave.savedAt)}`}
              {autosave.status === 'error' && (
                <span className="text-rose-600 font-medium">
                  Lưu lỗi —{' '}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void autosave.retry()}
                  >
                    Thử lại
                  </button>
                </span>
              )}
              {autosave.status === 'offline' && (
                <span className="text-amber-700 font-medium">
                  Mất mạng — đã lưu tạm trên máy
                </span>
              )}
            </span>
          </div>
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
