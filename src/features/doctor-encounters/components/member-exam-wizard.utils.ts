import type { EncounterPatient } from '@/lib/api/encounters.api';
import type {
  BookVisitDetail,
  VisitDiagnosis,
  VisitVitals,
} from '@/lib/api/medical-books.api';
import type { SelectedDiagnosis } from './diagnosis-section';
import type { DraftDrugLine } from './prescription-line-editor';
import {
  parseFrequencyAndNote,
  parseSessionsFromFrequency,
} from '../lib/prescription-quantity';

export type OngoingDecision = 'KEEP' | 'DOSE_CHANGED' | 'STOP';

export type OngoingDetail = NonNullable<
  BookVisitDetail['activePrescription']
>['details'][number];

export const emptyDrugLine = (): DraftDrugLine => ({
  medicationName: '',
  medicationType: 'SINGLE_INGREDIENT',
  activeIngredient: '',
  strength: '',
  administrationRoute: '',
  dosage: '',
  frequency: '',
  usageNote: '',
  durationDays: '7',
  quantity: '',
  unit: '',
  changeType: 'NEW',
});

export const drugLineFromOngoing = (
  detail: OngoingDetail,
  changeType: 'NEW' | 'KEEP' | 'DOSE_CHANGED',
): DraftDrugLine => {
  const { frequency, usageNote } = parseFrequencyAndNote(detail.frequency);
  return {
    medicationName: detail.medicationName,
    medicationType: detail.medicationType ?? 'SINGLE_INGREDIENT',
    activeIngredient: detail.activeIngredient ?? '',
    strength: detail.strength ?? '',
    administrationRoute: detail.administrationRoute ?? '',
    dosage: detail.dosage,
    frequency,
    usageNote,
    sessions: parseSessionsFromFrequency(frequency),
    durationDays: String(detail.durationDays),
    quantity: String(detail.quantity),
    unit: detail.unit,
    changeType,
    ...(changeType === 'NEW' ? {} : { sourceDetailId: detail.id }),
  };
};

export function toSelectedDiagnosis(
  d?: VisitDiagnosis | null,
): SelectedDiagnosis | null {
  if (!d?.icd10Code) return null;
  return {
    code: d.icd10Code,
    nameVi: d.nameSnapshot ?? d.icd10Code,
    longTermEligible: Boolean(d.longTermEligible),
  };
}

export function toOptionalNumber(raw: string): number | undefined {
  const n = Number(raw.trim());
  return raw.trim() && Number.isFinite(n) ? n : undefined;
}

export function formatAllergies(
  allergies: EncounterPatient['allergies'],
): string[] {
  if (!Array.isArray(allergies)) return [];
  return allergies
    .map((item) =>
      typeof item === 'string'
        ? item
        : item?.allergen ?? (item as { allergenName?: string })?.allergenName,
    )
    .filter((item): item is string => Boolean(item && item.trim()));
}

export function formatVnDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function initialVitalValue(
  vitals: BookVisitDetail['vitals'],
  key: keyof VisitVitals,
): string {
  if (!vitals || vitals.source !== 'DRAFT') return '';
  const v = vitals[key];
  return v !== undefined && v !== null ? String(v) : '';
}
