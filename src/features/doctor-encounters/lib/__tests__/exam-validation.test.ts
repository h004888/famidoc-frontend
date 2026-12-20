import { describe, expect, it } from 'vitest';
import {
  getRequiredVitalKeys,
  validateExamField,
  validateExamForm,
  validateReferralFields,
  VITAL_REQUIRED_MESSAGES,
} from '../exam-validation';

const validForm = {
  reasonForVisit: 'Ho khan kéo dài 3 ngày',
  pulse: '80',
  bloodPressure: '120/80',
  temperature: '37.0',
  examFindings: 'Phổi trong, họng đỏ nhẹ',
  primaryDiagnosis: { code: 'J06.9', nameVi: 'Viêm họng cấp', longTermEligible: false },
  treatmentPlan: 'Uống nhiều nước, theo dõi sát',
  includePrescription: false,
  drugs: [],
};

describe('validateExamField & validateExamForm', () => {
  it('kiểm tra các trường bắt buộc (>= 10 ký tự) và khoảng sinh hiệu', () => {
    expect(validateExamField('reasonForVisit', '')).toBe('Vui lòng nhập lý do khám.');
    expect(validateExamField('reasonForVisit', 'Ho nhẹ')).toBe('Lý do khám phải có ít nhất 10 ký tự.');
    expect(validateExamField('pulse', '')).toBe('Vui lòng nhập mạch.');
    expect(validateExamField('pulse', '300')).toMatch(/Mạch phải trong khoảng/);
    expect(validateExamField('bloodPressure', '120')).toBe('Huyết áp nhập dạng 120/80.');
    expect(validateExamField('temperature', '45')).toBe('Nhiệt độ phải trong khoảng 34–43 °C.');
    expect(validateExamField('examFindings', '')).toBe('Vui lòng nhập kết quả thăm khám.');
    expect(validateExamField('examFindings', 'Phổi bình')).toBe('Kết quả thăm khám phải có ít nhất 10 ký tự.');
    expect(validateExamField('primaryDiagnosis', null)).toBeNull();
    expect(validateExamField('treatmentPlan', '')).toBe('Vui lòng nhập kế hoạch điều trị.');
    expect(validateExamField('treatmentPlan', 'Theo dõi')).toBe('Kế hoạch điều trị phải có ít nhất 10 ký tự.');
  });

  it('kiểm tra dòng thuốc khi includePrescription=true', () => {
    const errs = validateExamForm({
      ...validForm,
      includePrescription: true,
      drugs: [
        {
          medicationName: '',
          dosage: '1 viên',
          frequency: '2 lần/ngày',
          durationDays: '0',
        },
      ],
    });
    expect(errs['rx.0.name']).toBe('Vui lòng nhập tên thuốc.');
    expect(errs['rx.0.durationDays']).toBe('Số ngày phải từ 1 đến 90.');
  });

  it('trả {} khi form hợp lệ (kể cả khi bỏ trống bệnh chính ICD-10)', () => {
    expect(validateExamForm(validForm)).toEqual({});
    expect(validateExamForm({ ...validForm, primaryDiagnosis: null })).toEqual({});
  });
});

describe('getRequiredVitalKeys (Task 3)', () => {
  it('người ≥ 6 tuổi hoặc chưa có ngày sinh: bắt buộc HA tâm thu, HA tâm trương, nhịp tim, nhiệt độ', () => {
    const adult = ['systolicBp', 'diastolicBp', 'heartRate', 'temperature'];
    expect(getRequiredVitalKeys(null)).toEqual(adult);
    expect(getRequiredVitalKeys(72)).toEqual(adult);
    expect(getRequiredVitalKeys(400)).toEqual(adult);
  });

  it('trẻ dưới 72 tháng: bắt buộc nhịp tim, nhiệt độ, cân nặng', () => {
    expect(getRequiredVitalKeys(0)).toEqual(['heartRate', 'temperature', 'weightKg']);
    expect(getRequiredVitalKeys(71)).toEqual(['heartRate', 'temperature', 'weightKg']);
  });

  it('kiểm tra các trường bắt buộc phiếu chỉ định tuyến trên (>= 5 ký tự)', () => {
    expect(
      validateReferralFields({ referralTargetFacility: '', referralReason: '' }),
    ).toEqual({
      referralTargetFacility: 'Vui lòng nhập cơ sở y tế hoặc chuyên khoa gợi ý.',
      referralReason: 'Vui lòng nhập lý do & nội dung cần kiểm tra.',
    });

    expect(
      validateReferralFields({ referralTargetFacility: 'BV A', referralReason: 'Đau' }),
    ).toEqual({
      referralTargetFacility: 'Cơ sở y tế / chuyên khoa gợi ý phải có ít nhất 5 ký tự.',
      referralReason: 'Lý do & nội dung cần kiểm tra phải có ít nhất 5 ký tự.',
    });

    expect(
      validateReferralFields({
        referralTargetFacility: 'BV Bạch Mai',
        referralReason: 'Siêu âm tim',
      }),
    ).toEqual({});
  });

  it('thông báo thiếu sinh hiệu bằng tiếng Việt', () => {
    expect(VITAL_REQUIRED_MESSAGES.systolicBp).toBe('Vui lòng nhập huyết áp tâm thu.');
    expect(VITAL_REQUIRED_MESSAGES.weightKg).toBe('Vui lòng nhập cân nặng.');
  });

  it('chặn chuỗi không có chữ cái hoặc vượt độ dài tối đa ở reasonForVisit, examFindings, treatmentPlan và các trường phụ', () => {
    expect(validateExamField('reasonForVisit', '----------')).toBeTruthy();
    expect(validateExamField('reasonForVisit', '1234567890')).toBeTruthy();
    expect(validateExamField('reasonForVisit', 'A'.repeat(1001))).toBeTruthy();
    expect(validateExamField('examFindings', '----------')).toBeTruthy();
    expect(validateExamField('treatmentPlan', '----------')).toBeTruthy();
    expect(validateExamField('anamnesis' as any, '---')).toBeTruthy();
    expect(validateExamField('informantName' as any, '123')).toBeTruthy();
    expect(validateExamField('anamnesis' as any, '')).toBeNull();
  });
});
