import { VITAL_RANGES } from './vital-ranges';

export type ExamField =
  | 'reasonForVisit'
  | 'pulse'
  | 'bloodPressure'
  | 'temperature'
  | 'examFindings'
  | 'primaryDiagnosis'
  | 'treatmentPlan'
  | `rx.${number}.name`
  | `rx.${number}.dosage`
  | `rx.${number}.frequency`
  | `rx.${number}.durationDays`;

export interface ExamFormValidationInput {
  reasonForVisit: string;
  pulse?: string;
  bloodPressure?: string;
  temperature?: string;
  examFindings: string;
  primaryDiagnosis: unknown | null;
  treatmentPlan: string;
  includePrescription?: boolean;
  drugs?: Array<{
    medicationName: string;
    dosage: string;
    frequency: string;
    durationDays: string;
  }>;
}

export interface ExamValidationContext {
  requireVitals?: boolean;
}

export function validateExamField(
  field: ExamField,
  value: unknown,
  ctx: ExamValidationContext = { requireVitals: true },
): string | null {
  const str = typeof value === 'string' ? value.trim() : '';

  if (field === 'reasonForVisit') {
    if (!str) return 'Vui lòng nhập lý do khám.';
    return str.length < 10 ? 'Lý do khám phải có ít nhất 10 ký tự.' : null;
  }
  if (field === 'examFindings') {
    if (!str) return 'Vui lòng nhập kết quả thăm khám.';
    return str.length < 10 ? 'Kết quả thăm khám phải có ít nhất 10 ký tự.' : null;
  }
  if (field === 'primaryDiagnosis') {
    return null;
  }
  if (field === 'treatmentPlan') {
    if (!str) return 'Vui lòng nhập kế hoạch điều trị.';
    return str.length < 10 ? 'Kế hoạch điều trị phải có ít nhất 10 ký tự.' : null;
  }
  if (field === 'pulse') {
    if (!str) return ctx.requireVitals ? 'Vui lòng nhập mạch.' : null;
    const n = Number(str);
    const { min, max } = VITAL_RANGES.heartRate;
    if (!Number.isFinite(n) || n < min || n > max) {
      return `Mạch phải trong khoảng ${min}–${max} lần/phút.`;
    }
    return null;
  }
  if (field === 'bloodPressure') {
    if (!str) return ctx.requireVitals ? 'Vui lòng nhập huyết áp.' : null;
    const match = str.match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (!match) return 'Huyết áp nhập dạng 120/80.';
    const sys = Number(match[1]);
    const dia = Number(match[2]);
    if (
      sys < VITAL_RANGES.systolicBp.min ||
      sys > VITAL_RANGES.systolicBp.max ||
      dia < VITAL_RANGES.diastolicBp.min ||
      dia > VITAL_RANGES.diastolicBp.max
    ) {
      return 'Huyết áp nhập dạng 120/80.';
    }
    return null;
  }
  if (field === 'temperature') {
    if (!str) return ctx.requireVitals ? 'Vui lòng nhập nhiệt độ.' : null;
    const n = Number(str);
    const { min, max } = VITAL_RANGES.temperature;
    if (!Number.isFinite(n) || n < min || n > max) {
      return `Nhiệt độ phải trong khoảng ${min}–${max} °C.`;
    }
    return null;
  }

  const rxMatch = field.match(/^rx\.(\d+)\.(name|dosage|frequency|durationDays)$/);
  if (rxMatch) {
    const prop = rxMatch[2];
    if (prop === 'name') return str ? null : 'Vui lòng nhập tên thuốc.';
    if (prop === 'dosage') return str ? null : 'Vui lòng nhập liều mỗi lần.';
    if (prop === 'frequency') return str ? null : 'Vui lòng nhập số lần/ngày.';
    if (prop === 'durationDays') {
      const days = Number(str);
      if (!str || !Number.isFinite(days) || days < 1 || days > 90) {
        return 'Số ngày phải từ 1 đến 90.';
      }
      return null;
    }
  }

  return null;
}

export const REFERRAL_MIN_LENGTH = 5;

export function validateReferralFields(input: {
  referralTargetFacility: string;
  referralReason: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const facility = input.referralTargetFacility.trim();
  const reason = input.referralReason.trim();

  if (!facility) {
    errors.referralTargetFacility = 'Vui lòng nhập cơ sở y tế hoặc chuyên khoa gợi ý.';
  } else if (facility.length < REFERRAL_MIN_LENGTH) {
    errors.referralTargetFacility = `Cơ sở y tế / chuyên khoa gợi ý phải có ít nhất ${REFERRAL_MIN_LENGTH} ký tự.`;
  }

  if (!reason) {
    errors.referralReason = 'Vui lòng nhập lý do & nội dung cần kiểm tra.';
  } else if (reason.length < REFERRAL_MIN_LENGTH) {
    errors.referralReason = `Lý do & nội dung cần kiểm tra phải có ít nhất ${REFERRAL_MIN_LENGTH} ký tự.`;
  }

  return errors;
}

export function validateExamForm(
  form: ExamFormValidationInput,
  ctx: ExamValidationContext = { requireVitals: false },
): Record<string, string> {
  const errors: Record<string, string> = {};

  const checks: Array<[ExamField, unknown]> = [
    ['reasonForVisit', form.reasonForVisit],
    ['pulse', form.pulse ?? ''],
    ['bloodPressure', form.bloodPressure ?? ''],
    ['temperature', form.temperature ?? ''],
    ['examFindings', form.examFindings],
    ['primaryDiagnosis', form.primaryDiagnosis],
    ['treatmentPlan', form.treatmentPlan],
  ];

  for (const [field, val] of checks) {
    const err = validateExamField(field, val, ctx);
    if (err) errors[field] = err;
  }

  if (form.includePrescription && Array.isArray(form.drugs)) {
    form.drugs.forEach((drug, idx) => {
      const rxChecks: Array<[ExamField, unknown]> = [
        [`rx.${idx}.name`, drug.medicationName],
        [`rx.${idx}.dosage`, drug.dosage],
        [`rx.${idx}.frequency`, drug.frequency],
        [`rx.${idx}.durationDays`, drug.durationDays],
      ];
      for (const [field, val] of rxChecks) {
        const err = validateExamField(field, val, ctx);
        if (err) errors[field] = err;
      }
    });
  }

  return errors;
}

export const VITAL_REQUIRED_MESSAGES = {
  systolicBp: 'Vui lòng nhập huyết áp tâm thu.',
  diastolicBp: 'Vui lòng nhập huyết áp tâm trương.',
  heartRate: 'Vui lòng nhập nhịp tim.',
  temperature: 'Vui lòng nhập nhiệt độ.',
  weightKg: 'Vui lòng nhập cân nặng.',
} as const;

export type RequiredVitalKey = keyof typeof VITAL_REQUIRED_MESSAGES;

export function getRequiredVitalKeys(ageMonths: number | null): RequiredVitalKey[] {
  if (ageMonths !== null && ageMonths < 72) {
    return ['heartRate', 'temperature', 'weightKg'];
  }
  return ['systolicBp', 'diastolicBp', 'heartRate', 'temperature'];
}
