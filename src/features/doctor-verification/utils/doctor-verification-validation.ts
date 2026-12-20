import type { CatalogItemDto } from '@/lib/api/catalogs.api';
import type { DoctorCredentialDto } from '@/lib/api';
import {
  DOCTOR_ACADEMIC_TITLE_OPTIONS,
  DOCTOR_DEGREE_TO_TITLE,
  DOCTOR_TITLE_CODE_MAP,
  isCatalogUuid,
} from '@/lib/constants/doctor-academic-titles';
import { getTodayInVietnamYmd, parseVnDateInputToIso } from '@/lib/date-vn';
import {
  cleanDoctorName,
  DOCTOR_FORM_LIMITS,
  DOCTOR_NAME_REGEX,
} from '@/features/facility-staff/utils/doctor-provision-validation';

/**
 * Quy tắc validate trang "Hồ sơ y khoa & xác thực CCHN" (/doctor/verification).
 * Đồng bộ 1-1 với backend:
 *   famidoc-backend/src/modules/doctors/utils/doctor-credential-validation.util.ts
 *   famidoc-backend/src/modules/doctors/utils/doctor-provision-validation.util.ts
 */

export type CredentialType = DoctorCredentialDto['credentialType'];
export type CredentialField = 'certificateNumber' | 'issuingAuthority' | 'issueDate' | 'file';
export type ProfileField =
  | 'doctorName'
  | 'academicTitle'
  | 'primarySpecialty'
  | 'extraSpecialties'
  | 'experienceYears'
  | 'bio';

/** Khoá lỗi: trường hồ sơ ("academicTitle") hoặc trường giấy tờ ("DEGREE.issueDate"). */
export type VerificationErrorKey = ProfileField | `${CredentialType}.${CredentialField}`;
export type VerificationErrors = Partial<Record<VerificationErrorKey, string>>;

export const VERIFICATION_LIMITS = {
  certificateNumberMin: 3,
  certificateNumberMax: 100,
  issuerMin: 3,
  issuerMax: 200,
  experienceMax: 60,
  bioMax: 2000,
  maxSpecialties: 5,
  minIssueDateIso: '1950-01-01',
  maxFileBytes: 10 * 1024 * 1024,
  maxFilesPerCredential: 5,
} as const;

export const ALLOWED_CREDENTIAL_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg'] as const;
export const ALLOWED_CREDENTIAL_MIME_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'] as const;

export const CREDENTIAL_NUMBER_REGEX = /^(?=.*\p{N})[\p{L}\p{N}][\p{L}\p{M}\p{N}\s/._()-]*$/u;
export const CREDENTIAL_ISSUER_REGEX = /^(?=(?:[^\p{L}]*\p{L}){2})[\p{L}\p{M}\p{N}\s.,'&()/-]+$/u;

export function cleanSingleLine(value: string): string {
  return value
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex -- loại ký tự điều khiển/zero-width do copy-paste
    .replace(/[\u0000-\u001f\u007f​-‍﻿]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanMultiline(value: string): string {
  return value
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex -- loại ký tự điều khiển, giữ lại xuống dòng
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‍﻿]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeCredentialNumberKey(value: string): string {
  return cleanSingleLine(value).replace(/\s+/g, '').toUpperCase();
}

export function validateCredentialNumber(raw: string, label: string): string | null {
  const value = cleanSingleLine(raw);
  if (!value) return `Vui lòng nhập số hiệu ${label}`;
  if (
    value.length < VERIFICATION_LIMITS.certificateNumberMin ||
    value.length > VERIFICATION_LIMITS.certificateNumberMax
  ) {
    return `Số hiệu ${label} phải từ ${VERIFICATION_LIMITS.certificateNumberMin} đến ${VERIFICATION_LIMITS.certificateNumberMax} ký tự`;
  }
  if (!CREDENTIAL_NUMBER_REGEX.test(value)) {
    return `Số hiệu ${label} phải có chữ số và chỉ gồm chữ, số, khoảng trắng, / - . _ ( ) (VD: 004128/BYT-CCHN)`;
  }
  return null;
}

export function validateCredentialIssuer(raw: string, label: string): string | null {
  const value = cleanSingleLine(raw);
  if (!value) return `Vui lòng nhập cơ quan cấp ${label}`;
  if (value.length < VERIFICATION_LIMITS.issuerMin || value.length > VERIFICATION_LIMITS.issuerMax) {
    return `Cơ quan cấp ${label} phải từ ${VERIFICATION_LIMITS.issuerMin} đến ${VERIFICATION_LIMITS.issuerMax} ký tự`;
  }
  if (!CREDENTIAL_ISSUER_REGEX.test(value)) {
    return `Cơ quan cấp ${label} chỉ gồm chữ, số, khoảng trắng và . , ' & ( ) / - (VD: Sở Y tế Hà Nội)`;
  }
  return null;
}

/** Ngày cấp nhập dạng dd/mm/yyyy. */
export function validateCredentialIssueDate(
  rawDmy: string,
  label: string,
  todayIso: string = getTodayInVietnamYmd(),
): string | null {
  const value = rawDmy.trim();
  if (!value) return `Vui lòng nhập ngày cấp ${label}`;
  const iso = parseVnDateInputToIso(value);
  if (!iso) return `Ngày cấp ${label} không hợp lệ (định dạng dd/mm/yyyy)`;
  if (iso > todayIso) return `Ngày cấp ${label} không được ở tương lai`;
  if (iso < VERIFICATION_LIMITS.minIssueDateIso) return `Ngày cấp ${label} phải từ 01/01/1950 trở đi`;
  return null;
}

/** Kiểm tra tệp scan khi chọn: đuôi + MIME + dung lượng (máy chủ kiểm tra thêm chữ ký tệp). */
export function validateCredentialFile(file: File, label: string): string | null {
  const lower = file.name.toLowerCase();
  const hasValidExt = ALLOWED_CREDENTIAL_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const mime = (file.type || '').toLowerCase();
  if (!hasValidExt || (mime && !(ALLOWED_CREDENTIAL_MIME_TYPES as readonly string[]).includes(mime))) {
    return `${label}: chỉ chấp nhận tệp PDF, PNG hoặc JPG/JPEG`;
  }
  if (file.size <= 0) return `${label}: tệp "${file.name}" rỗng hoặc bị lỗi, vui lòng chọn lại`;
  if (file.size > VERIFICATION_LIMITS.maxFileBytes) {
    return `${label}: tệp "${file.name}" vượt quá giới hạn 10MB`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Chuẩn hoá dữ liệu cũ khi nạp hồ sơ                                  */
/* ------------------------------------------------------------------ */

function compactTitle(value: string): string {
  return value.replace(/[\s.]/g, '').toUpperCase();
}

function normalizeTitleText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/** Đưa học hàm/học vị hiện có về một trong các giá trị chuẩn của danh sách chọn ('' nếu không xác định). */
export function resolveCanonicalTitle(
  academicTitle: string | null | undefined,
  doctorDegree: string | null | undefined,
  academicTitleId?: string | null,
  academicTitleCatalog?: CatalogItemDto[],
): string {
  if (doctorDegree && DOCTOR_DEGREE_TO_TITLE[doctorDegree]) {
    return DOCTOR_DEGREE_TO_TITLE[doctorDegree];
  }
  if (academicTitleId && academicTitleCatalog?.length) {
    const matchedCatalog = academicTitleCatalog.find((item) => item.id === academicTitleId);
    if (matchedCatalog) {
      if (DOCTOR_DEGREE_TO_TITLE[matchedCatalog.code]) {
        return DOCTOR_DEGREE_TO_TITLE[matchedCatalog.code];
      }
      const fromCatalogName = resolveCanonicalTitle(matchedCatalog.nameVi, null);
      if (fromCatalogName) return fromCatalogName;
    }
  }
  if (!academicTitle) return '';
  const key = compactTitle(academicTitle);
  const byExactCode = Object.keys(DOCTOR_TITLE_CODE_MAP).find((option) => compactTitle(option) === key);
  if (byExactCode) return byExactCode;

  const parenMatch = /\(([^)]+)\)/.exec(academicTitle);
  if (parenMatch?.[1]) {
    const parenKey = compactTitle(parenMatch[1]);
    const byParenCode = Object.keys(DOCTOR_TITLE_CODE_MAP).find((option) => compactTitle(option) === parenKey);
    if (byParenCode) return byParenCode;
  }

  const normalizedInput = normalizeTitleText(academicTitle);
  if (!normalizedInput) return '';
  const byLabel = DOCTOR_ACADEMIC_TITLE_OPTIONS.find((opt) => {
    const fullLabelNorm = normalizeTitleText(opt.label);
    const shortLabelNorm = normalizeTitleText(opt.label.replace(/\s*\([^)]*\)/, ''));
    return fullLabelNorm === normalizedInput || shortLabelNorm === normalizedInput;
  });
  return byLabel?.value ?? '';
}

function normalizeSpecialtyKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/&/g, ' va ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(?:khoa|chuyen khoa|phong kham) /, '')
    .trim();
}

/** Tìm chuyên khoa trong danh mục theo tên/viết tắt/mã (bỏ dấu, bỏ tiền tố "Khoa"). */
export function matchSpecialtyId(text: string | null | undefined, specialties: CatalogItemDto[]): string {
  if (!text) return '';
  const key = normalizeSpecialtyKey(text);
  if (!key) return '';
  const found = specialties.find((s) =>
    [s.nameVi, s.shortName ?? '', s.code.replace(/_/g, ' ')].some(
      (candidate) => candidate && normalizeSpecialtyKey(candidate) === key,
    ),
  );
  return found?.id ?? '';
}

/* ------------------------------------------------------------------ */
/* Validate toàn bộ form                                                */
/* ------------------------------------------------------------------ */

export interface CredentialFormValues {
  certificateNumber: string;
  issuingAuthority: string;
  /** dd/mm/yyyy */
  issueDate: string;
  /** Tệp đã nộp trước đó, còn giữ lại */
  existingFiles: Array<{ id: string }>;
  /** Tệp mới chọn, chưa tải lên */
  newFiles: File[];
}

export interface VerificationFormValues {
  doctorName?: string;
  academicTitle: string;
  primarySpecialtyId: string;
  extraSpecialtyIds: string[];
  experienceYears: string;
  bio: string;
  credentials: Record<CredentialType, CredentialFormValues>;
}

export interface CredentialDef {
  type: CredentialType;
  shortLabel: string;
}

export function validateProfileField(
  field: ProfileField,
  values: VerificationFormValues,
  specialties: CatalogItemDto[],
): string | null {
  switch (field) {
    case 'doctorName': {
      if (values.doctorName === undefined) return null;
      const name = cleanDoctorName(values.doctorName);
      if (!name) return 'Vui lòng nhập họ và tên bác sĩ';
      if (name.length < DOCTOR_FORM_LIMITS.nameMin || name.length > DOCTOR_FORM_LIMITS.nameMax) {
        return `Họ và tên bác sĩ phải từ ${DOCTOR_FORM_LIMITS.nameMin} đến ${DOCTOR_FORM_LIMITS.nameMax} ký tự`;
      }
      if (!DOCTOR_NAME_REGEX.test(name)) {
        return "Họ và tên chỉ gồm chữ cái, khoảng trắng và dấu . ' - (không chứa chữ số hoặc ký tự đặc biệt)";
      }
      return null;
    }
    case 'academicTitle':
      if (!values.academicTitle) return 'Vui lòng chọn học hàm / học vị';
      if (!DOCTOR_TITLE_CODE_MAP[values.academicTitle]) return 'Vui lòng chọn học hàm / học vị trong danh sách';
      return null;
    case 'primarySpecialty':
      if (!values.primarySpecialtyId) return 'Vui lòng chọn chuyên khoa hành nghề chính';
      if (!specialties.some((s) => s.id === values.primarySpecialtyId)) {
        return 'Chuyên khoa đã chọn không có trong danh mục, vui lòng chọn lại';
      }
      return null;
    case 'extraSpecialties': {
      if (values.extraSpecialtyIds.length > VERIFICATION_LIMITS.maxSpecialties - 1) {
        return `Chỉ chọn tối đa ${VERIFICATION_LIMITS.maxSpecialties - 1} chuyên khoa bổ sung`;
      }
      if (values.extraSpecialtyIds.some((id) => !specialties.some((s) => s.id === id))) {
        return 'Có chuyên khoa bổ sung không còn trong danh mục, vui lòng bỏ chọn';
      }
      return null;
    }
    case 'experienceYears': {
      const exp = values.experienceYears.trim();
      if (!exp) return 'Vui lòng nhập số năm kinh nghiệm';
      if (!/^\d+$/.test(exp)) return 'Số năm kinh nghiệm phải là số nguyên không âm';
      if (Number(exp) > VERIFICATION_LIMITS.experienceMax) {
        return `Số năm kinh nghiệm tối đa ${VERIFICATION_LIMITS.experienceMax} năm`;
      }
      return null;
    }
    case 'bio': {
      const bio = cleanMultiline(values.bio);
      if (bio.length > VERIFICATION_LIMITS.bioMax) return `Tiểu sử tối đa ${VERIFICATION_LIMITS.bioMax} ký tự`;
      if (bio && !/\p{L}/u.test(bio)) return 'Tiểu sử phải có nội dung chữ';
      return null;
    }
    default:
      return null;
  }
}

export function validateCredentialField(
  def: CredentialDef,
  field: CredentialField,
  values: VerificationFormValues,
  defs: CredentialDef[],
  todayIso?: string,
): string | null {
  const item = values.credentials[def.type];
  switch (field) {
    case 'certificateNumber': {
      const error = validateCredentialNumber(item.certificateNumber, def.shortLabel);
      if (error) return error;
      const key = normalizeCredentialNumberKey(item.certificateNumber);
      const duplicate = defs.find(
        (other) =>
          other.type !== def.type &&
          normalizeCredentialNumberKey(values.credentials[other.type].certificateNumber) === key,
      );
      // Chỉ báo trùng ở giấy tờ đứng sau để không hiện lỗi kép ở cả 2 ô.
      if (duplicate && defs.indexOf(duplicate) < defs.indexOf(def)) {
        return `Số hiệu ${def.shortLabel} đang trùng với số hiệu ${duplicate.shortLabel}. Mỗi giấy tờ phải có số hiệu riêng.`;
      }
      return null;
    }
    case 'issuingAuthority':
      return validateCredentialIssuer(item.issuingAuthority, def.shortLabel);
    case 'issueDate':
      return validateCredentialIssueDate(item.issueDate, def.shortLabel, todayIso);
    case 'file': {
      const total = item.existingFiles.length + item.newFiles.length;
      if (total === 0) return `Vui lòng tải lên tệp scan (PDF/PNG/JPG) cho ${def.shortLabel}`;
      if (total > VERIFICATION_LIMITS.maxFilesPerCredential) {
        return `${def.shortLabel} chỉ được tối đa ${VERIFICATION_LIMITS.maxFilesPerCredential} tệp scan`;
      }
      for (const file of item.newFiles) {
        const error = validateCredentialFile(file, def.shortLabel);
        if (error) return error;
      }
      return null;
    }
    default:
      return null;
  }
}

export const PROFILE_FIELD_ORDER: ProfileField[] = [
  'doctorName',
  'academicTitle',
  'primarySpecialty',
  'extraSpecialties',
  'experienceYears',
  'bio',
];
export const CREDENTIAL_FIELD_ORDER: CredentialField[] = [
  'certificateNumber',
  'issuingAuthority',
  'issueDate',
  'file',
];

/** Thứ tự ô trên giao diện, dùng để focus ô lỗi đầu tiên. */
export function verificationFieldOrder(defs: CredentialDef[]): VerificationErrorKey[] {
  return [
    ...PROFILE_FIELD_ORDER,
    ...defs.flatMap((def) =>
      CREDENTIAL_FIELD_ORDER.map((field) => `${def.type}.${field}` as VerificationErrorKey),
    ),
  ];
}

export function validateVerificationForm(
  values: VerificationFormValues,
  specialties: CatalogItemDto[],
  defs: CredentialDef[],
  todayIso?: string,
): VerificationErrors {
  const errors: VerificationErrors = {};
  for (const field of PROFILE_FIELD_ORDER) {
    const error = validateProfileField(field, values, specialties);
    if (error) errors[field] = error;
  }
  for (const def of defs) {
    for (const field of CREDENTIAL_FIELD_ORDER) {
      const error = validateCredentialField(def, field, values, defs, todayIso);
      if (error) errors[`${def.type}.${field}`] = error;
    }
  }
  return errors;
}

export function firstVerificationErrorKey(
  errors: VerificationErrors,
  defs: CredentialDef[],
): VerificationErrorKey | null {
  return verificationFieldOrder(defs).find((key) => Boolean(errors[key])) ?? null;
}

/** DOM id thống nhất cho từng ô (để focus/aria-describedby). */
export function verificationFieldDomId(key: VerificationErrorKey): string {
  return `doctor-verification-${key.replace('.', '-')}`;
}

/* ------------------------------------------------------------------ */
/* Payload & lỗi máy chủ                                                */
/* ------------------------------------------------------------------ */

export function buildVerificationPayload(
  values: VerificationFormValues,
  catalogs: { specialties: CatalogItemDto[]; degrees: CatalogItemDto[]; academicTitles: CatalogItemDto[] },
  defs: CredentialDef[],
) {
  const titleCodes = DOCTOR_TITLE_CODE_MAP[values.academicTitle];
  const degree = titleCodes ? catalogs.degrees.find((d) => d.code === titleCodes.degreeCode) : undefined;
  const academic = titleCodes?.academicCode
    ? catalogs.academicTitles.find((a) => a.code === titleCodes.academicCode)
    : undefined;
  const specialtyIds = [values.primarySpecialtyId, ...values.extraSpecialtyIds].filter(
    (id, index, arr) => isCatalogUuid(id) && arr.indexOf(id) === index,
  );
  const primary = catalogs.specialties.find((s) => s.id === values.primarySpecialtyId);

  return {
    ...(values.doctorName !== undefined ? { doctorName: cleanDoctorName(values.doctorName) } : {}),
    academicTitle: values.academicTitle,
    ...(isCatalogUuid(degree?.id) ? { degreeId: degree.id } : {}),
    ...(isCatalogUuid(academic?.id) ? { academicTitleId: academic.id } : {}),
    specialty: primary?.nameVi ?? '',
    specialtyIds,
    experienceYears: Number(values.experienceYears.trim()),
    bio: cleanMultiline(values.bio),
    credentials: defs.map((def) => {
      const item = values.credentials[def.type];
      return {
        credentialType: def.type,
        certificateNumber: cleanSingleLine(item.certificateNumber),
        issueDate: parseVnDateInputToIso(item.issueDate) ?? '',
        issuingAuthority: cleanSingleLine(item.issuingAuthority),
        keepFileIds: item.existingFiles.map((f) => f.id),
      };
    }),
  };
}

/**
 * Map invalidParams từ máy chủ về đúng ô. Giấy tờ được gửi theo thứ tự `defs`
 * nên `credentials.<index>.<field>` ↔ defs[index].
 */
export function mapVerificationApiErrors(
  invalidParams: Record<string, string>,
  defs: CredentialDef[],
): { fieldErrors: VerificationErrors; generalErrors: string[] } {
  const fieldErrors: VerificationErrors = {};
  const generalErrors: string[] = [];
  const profileMap: Record<string, ProfileField> = {
    doctorName: 'doctorName',
    academicTitle: 'academicTitle',
    degreeId: 'academicTitle',
    academicTitleId: 'academicTitle',
    doctorDegree: 'academicTitle',
    specialty: 'primarySpecialty',
    specialtyIds: 'primarySpecialty',
    experienceYears: 'experienceYears',
    bio: 'bio',
  };
  for (const [key, message] of Object.entries(invalidParams)) {
    const credentialMatch =
      /^credentials\.(\d+)\.(certificateNumber|issuingAuthority|issueDate|files|keepFileIds)$/.exec(key);
    if (credentialMatch) {
      const def = defs[Number(credentialMatch[1])];
      if (def) {
        const field = credentialMatch[2] === 'files' || credentialMatch[2] === 'keepFileIds' ? 'file' : credentialMatch[2];
        const errorKey = `${def.type}.${field}` as VerificationErrorKey;
        if (!fieldErrors[errorKey]) fieldErrors[errorKey] = message;
        continue;
      }
    }
    const profileField = profileMap[key] ?? (key.startsWith('specialtyIds.') ? 'primarySpecialty' : undefined);
    if (profileField) {
      if (!fieldErrors[profileField]) fieldErrors[profileField] = message;
      continue;
    }
    generalErrors.push(message);
  }
  return { fieldErrors, generalErrors };
}
