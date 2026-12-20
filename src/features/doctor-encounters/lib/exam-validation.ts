import { VITAL_RANGES } from './vital-ranges';

export type ExamField =
  | 'reasonForVisit'
  | 'anamnesis'
  | 'personalHistory'
  | 'familyHistory'
  | 'medicationAdherence'
  | 'informantName'
  | 'informantRelation'
  | 'prescriptionInstructions'
  | 'referralTransportation'
  | 'pulse'
  | 'bloodPressure'
  | 'temperature'
  | 'examFindings'
  | 'primaryDiagnosis'
  | 'treatmentPlan'
  | `rx.${number}.name`
  | `rx.${number}.activeIngredient`
  | `rx.${number}.strength`
  | `rx.${number}.administrationRoute`
  | `rx.${number}.dosage`
  | `rx.${number}.frequency`
  | `rx.${number}.durationDays`
  | `rx.${number}.quantity`
  | `rx.${number}.unit`;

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

const OPTIONAL_TEXT_LIMITS: Record<
  | 'anamnesis'
  | 'personalHistory'
  | 'familyHistory'
  | 'medicationAdherence'
  | 'informantName'
  | 'informantRelation'
  | 'prescriptionInstructions'
  | 'referralTransportation',
  { label: string; min: number; max: number }
> = {
  anamnesis: { label: 'Bệnh sử', min: 2, max: 2000 },
  personalHistory: { label: 'Tiền sử bản thân', min: 2, max: 2000 },
  familyHistory: { label: 'Tiền sử gia đình', min: 2, max: 2000 },
  medicationAdherence: { label: 'Tuân thủ thuốc', min: 2, max: 500 },
  informantName: { label: 'Người cung cấp thông tin', min: 2, max: 100 },
  informantRelation: { label: 'Quan hệ với người bệnh', min: 2, max: 100 },
  prescriptionInstructions: { label: 'Lời dặn dùng thuốc', min: 2, max: 2000 },
  referralTransportation: { label: 'Lưu ý di chuyển', min: 2, max: 250 },
};

function hasLetters(str: string): boolean {
  return /\p{L}/u.test(str);
}

export function validateExamField(
  field: ExamField,
  value: unknown,
  ctx: ExamValidationContext = { requireVitals: true },
): string | null {
  const str = typeof value === 'string' ? value.trim() : '';

  if (field === 'reasonForVisit') {
    if (!str) return 'Vui lòng nhập lý do khám.';
    if (str.length < 10) return 'Lý do khám phải có ít nhất 10 ký tự.';
    if (str.length > 1000) return 'Lý do khám không được vượt quá 1000 ký tự.';
    if (!hasLetters(str)) return 'Lý do khám phải chứa chữ cái hợp lệ.';
    return null;
  }
  if (field === 'examFindings') {
    if (!str) return 'Vui lòng nhập kết quả thăm khám.';
    if (str.length < 10) return 'Kết quả thăm khám phải có ít nhất 10 ký tự.';
    if (str.length > 2000) return 'Kết quả thăm khám không được vượt quá 2000 ký tự.';
    if (!hasLetters(str)) return 'Kết quả thăm khám phải chứa chữ cái hợp lệ.';
    return null;
  }
  if (field === 'primaryDiagnosis') {
    return null;
  }
  if (field === 'treatmentPlan') {
    if (!str) return 'Vui lòng nhập kế hoạch điều trị.';
    if (str.length < 10) return 'Kế hoạch điều trị phải có ít nhất 10 ký tự.';
    if (str.length > 2000) return 'Kế hoạch điều trị không được vượt quá 2000 ký tự.';
    if (!hasLetters(str)) return 'Kế hoạch điều trị phải chứa chữ cái hợp lệ.';
    return null;
  }
  if (field in OPTIONAL_TEXT_LIMITS) {
    if (!str) return null;
    const rule = OPTIONAL_TEXT_LIMITS[field as keyof typeof OPTIONAL_TEXT_LIMITS];
    if (str.length < rule.min) {
      return `${rule.label} phải có ít nhất ${rule.min} ký tự.`;
    }
    if (str.length > rule.max) {
      return `${rule.label} không được vượt quá ${rule.max} ký tự.`;
    }
    if (!hasLetters(str)) {
      return `${rule.label} phải chứa chữ cái hợp lệ.`;
    }
    return null;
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

  const rxMatch = field.match(
    /^rx\.(\d+)\.(name|activeIngredient|strength|administrationRoute|dosage|frequency|durationDays|quantity|unit)$/,
  );
  if (rxMatch) {
    const prop = rxMatch[2];
    if (prop === 'name') {
      if (!str) return 'Vui lòng nhập tên thuốc.';
      return hasLetters(str) ? null : 'Tên thuốc phải chứa chữ cái hợp lệ.';
    }
    if (prop === 'activeIngredient') {
      if (!str) return 'Vui lòng nhập hoạt chất.';
      return hasLetters(str) ? null : 'Hoạt chất phải chứa chữ cái hợp lệ.';
    }
    if (prop === 'strength') return str ? null : 'Vui lòng nhập hàm lượng.';
    if (prop === 'administrationRoute') {
      if (!str || str === 'Khác') return 'Vui lòng chọn hoặc nhập đường dùng.';
      return hasLetters(str) ? null : 'Đường dùng phải chứa chữ cái hợp lệ.';
    }
    if (prop === 'dosage') return str ? null : 'Vui lòng nhập liều mỗi lần.';
    if (prop === 'frequency') return str ? null : 'Vui lòng nhập số lần/ngày.';
    if (prop === 'unit') {
      if (!str) return 'Vui lòng nhập đơn vị.';
      return hasLetters(str) ? null : 'Đơn vị phải chứa chữ cái hợp lệ.';
    }
    if (prop === 'quantity') {
      const qty = Number(str);
      if (!str || !Number.isInteger(qty) || qty < 1) {
        return 'Tổng số lượng phải là số nguyên >= 1.';
      }
      return null;
    }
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
