import type { CatalogItemDto } from '@/lib/api/catalogs.api';
import { normalizeVietnameseMobilePhone, isValidVietnameseMobilePhone } from '@/lib/phone-vn';
import { DOCTOR_TITLE_CODE_MAP, isCatalogUuid } from '@/lib/constants/doctor-academic-titles';

/**
 * Quy tắc validate form "Khởi tạo Tài khoản Bác sĩ Trực thuộc".
 * Đồng bộ 1-1 với backend: famidoc-backend/src/modules/doctors/utils/doctor-provision-validation.util.ts
 */

export type DoctorFormField =
  | 'doctorName'
  | 'email'
  | 'phone'
  | 'academicTitle'
  | 'experienceYears'
  | 'specialty';

export const DOCTOR_FORM_FIELD_ORDER: DoctorFormField[] = [
  'doctorName',
  'email',
  'phone',
  'academicTitle',
  'experienceYears',
  'specialty',
];

export const DOCTOR_FORM_LIMITS = {
  nameMin: 2,
  nameMax: 100,
  emailMax: 150,
  phoneMax: 15,
  experienceMax: 60,
} as const;

/** Họ tên: bắt đầu bằng chữ cái, chỉ gồm chữ (có dấu), khoảng trắng và . ' - ; tối thiểu 2 chữ cái. */
export const DOCTOR_NAME_REGEX = /^(?=(?:[^\p{L}]*\p{L}){2})\p{L}[\p{L}\p{M}\s.'-]*$/u;

/** Email ASCII chuẩn (khớp backend: IsEmail + regex chặt). */
export const DOCTOR_EMAIL_REGEX =
  /^(?!\.)(?!.*\.\.)[A-Za-z0-9._%+-]+(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

export function cleanDoctorName(value: string): string {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function normalizeDoctorEmail(value: string): string {
  return value.trim().toLowerCase();
}

export { DOCTOR_TITLE_CODE_MAP, isCatalogUuid };

export interface DoctorFormValues {
  doctorName: string;
  email: string;
  phone: string;
  academicTitle: string;
  experienceYears: string;
  specialty: string;
}

export type DoctorFormErrors = Partial<Record<DoctorFormField, string>>;

export function validateDoctorForm(
  values: DoctorFormValues,
  specialtyOptions: string[],
): DoctorFormErrors {
  const errors: DoctorFormErrors = {};

  const name = cleanDoctorName(values.doctorName);
  if (!name) {
    errors.doctorName = 'Vui lòng nhập họ và tên bác sĩ';
  } else if (name.length < DOCTOR_FORM_LIMITS.nameMin || name.length > DOCTOR_FORM_LIMITS.nameMax) {
    errors.doctorName = `Họ và tên bác sĩ phải từ ${DOCTOR_FORM_LIMITS.nameMin} đến ${DOCTOR_FORM_LIMITS.nameMax} ký tự`;
  } else if (!DOCTOR_NAME_REGEX.test(name)) {
    errors.doctorName =
      "Họ và tên chỉ gồm chữ cái, khoảng trắng và dấu . ' - (không chứa chữ số hoặc ký tự đặc biệt)";
  }

  const email = normalizeDoctorEmail(values.email);
  if (!email) {
    errors.email = 'Vui lòng nhập email đăng nhập';
  } else if (email.length > DOCTOR_FORM_LIMITS.emailMax) {
    errors.email = `Email tối đa ${DOCTOR_FORM_LIMITS.emailMax} ký tự`;
  } else if (!DOCTOR_EMAIL_REGEX.test(email)) {
    errors.email = 'Email không đúng định dạng hợp lệ (VD: ten.bacsi@benhvien.vn)';
  }

  if (!values.phone.trim()) {
    errors.phone = 'Vui lòng nhập số điện thoại';
  } else if (!isValidVietnameseMobilePhone(values.phone)) {
    errors.phone = 'Số điện thoại di động Việt Nam gồm 10 số, bắt đầu 03/05/07/08/09';
  }

  if (values.academicTitle && !DOCTOR_TITLE_CODE_MAP[values.academicTitle]) {
    errors.academicTitle = 'Vui lòng chọn học hàm / học vị trong danh sách';
  }

  const exp = values.experienceYears.trim();
  if (exp !== '') {
    if (!/^\d+$/.test(exp)) {
      errors.experienceYears = 'Số năm kinh nghiệm phải là số nguyên không âm';
    } else if (Number(exp) > DOCTOR_FORM_LIMITS.experienceMax) {
      errors.experienceYears = `Số năm kinh nghiệm tối đa ${DOCTOR_FORM_LIMITS.experienceMax}`;
    }
  }

  if (!values.specialty) {
    errors.specialty = 'Vui lòng chọn khoa phòng chuyên môn';
  } else if (specialtyOptions.length > 0 && !specialtyOptions.includes(values.specialty)) {
    errors.specialty = 'Vui lòng chọn khoa phòng chuyên môn trong danh sách';
  }

  return errors;
}

export function firstDoctorFormErrorField(errors: DoctorFormErrors): DoctorFormField | null {
  return DOCTOR_FORM_FIELD_ORDER.find((f) => Boolean(errors[f])) ?? null;
}

export interface BuildDoctorPayloadParams {
  values: DoctorFormValues;
  specialties: CatalogItemDto[];
  degrees: CatalogItemDto[];
  academicTitles: CatalogItemDto[];
}

export function buildCreateDoctorPayload({
  values,
  specialties,
  degrees,
  academicTitles,
}: BuildDoctorPayloadParams) {
  const exp = values.experienceYears.trim();
  const specialty = specialties.find((s) => s.nameVi === values.specialty);
  const titleCodes = values.academicTitle ? DOCTOR_TITLE_CODE_MAP[values.academicTitle] : undefined;
  const degree = titleCodes ? degrees.find((d) => d.code === titleCodes.degreeCode) : undefined;
  const academic = titleCodes?.academicCode
    ? academicTitles.find((a) => a.code === titleCodes.academicCode)
    : undefined;

  return {
    doctorName: cleanDoctorName(values.doctorName),
    email: normalizeDoctorEmail(values.email),
    phone: normalizeVietnameseMobilePhone(values.phone),
    specialty: values.specialty,
    ...(isCatalogUuid(specialty?.id) ? { specialtyIds: [specialty.id] } : {}),
    ...(values.academicTitle ? { academicTitle: values.academicTitle } : {}),
    ...(isCatalogUuid(degree?.id) ? { degreeId: degree.id } : {}),
    ...(isCatalogUuid(academic?.id) ? { academicTitleId: academic.id } : {}),
    ...(exp !== '' ? { experienceYears: Number(exp) } : {}),
  };
}

/** Map lỗi trả về từ API (invalidParams / errorCode) về đúng ô nhập. */
export function mapDoctorApiFieldErrors(invalidParams: Record<string, string>): DoctorFormErrors {
  const errors: DoctorFormErrors = {};
  const fieldMap: Record<string, DoctorFormField> = {
    doctorName: 'doctorName',
    email: 'email',
    phone: 'phone',
    specialty: 'specialty',
    specialtyIds: 'specialty',
    academicTitle: 'academicTitle',
    degreeId: 'academicTitle',
    academicTitleId: 'academicTitle',
    doctorDegree: 'academicTitle',
    experienceYears: 'experienceYears',
  };
  for (const [key, message] of Object.entries(invalidParams)) {
    const field = fieldMap[key];
    if (field && !errors[field]) errors[field] = message;
  }
  return errors;
}
