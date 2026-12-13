/**
 * Validate + chuẩn hóa form hồ sơ pháp lý CSYT (`/facility/legal-profile`).
 * Bám sát `SubmitFacilityLegalProfileDto` ở backend để lỗi được chặn ngay tại FE.
 */
import {
  cleanSingleLineText,
  FACILITY_NAME_LETTER_RULE_REGEX,
  FACILITY_NAME_REGEX,
  REPRESENTATIVE_NAME_REGEX,
} from '@/features/admin-facilities/constants/facility-validation';
import { extractInvalidParams } from '@/lib/api/error-handler';
import { normalizeVietQrAccountHolder } from '@/lib/vietqr';

export type LegalProfileField =
  | 'facilityName'
  | 'representativeName'
  | 'licenseNumber'
  | 'licenseIssuer'
  | 'licenseDate'
  | 'taxCode'
  | 'hotline'
  | 'address'
  | 'bankName'
  | 'bankAccountNumber'
  | 'bankAccountHolder'
  | 'operatingLicenseFile'
  | 'businessLicenseFile';

/** Thứ tự hiển thị trên trang, dùng để focus/cuộn tới lỗi đầu tiên. */
export const LEGAL_PROFILE_FIELD_ORDER: LegalProfileField[] = [
  'facilityName',
  'representativeName',
  'licenseNumber',
  'licenseIssuer',
  'licenseDate',
  'taxCode',
  'hotline',
  'address',
  'bankName',
  'bankAccountNumber',
  'bankAccountHolder',
  'operatingLicenseFile',
  'businessLicenseFile',
];

export const legalFieldDomId = (field: LegalProfileField) => `legal-${field}`;

export const LEGAL_LIMITS = {
  facilityNameMin: 5,
  facilityNameMax: 100,
  representativeNameMin: 5,
  representativeNameMax: 100,
  licenseNumberMin: 3,
  licenseNumberMax: 50,
  licenseIssuerMin: 2,
  licenseIssuerMax: 255,
  addressMin: 5,
  addressMax: 500,
  bankNameMax: 100,
  bankAccountMin: 6,
  bankAccountMax: 19,
  bankAccountHolderMin: 2,
  bankAccountHolderMax: 100,
  taxCodeMax: 14,
  hotlineMax: 20,
  licenseMinDateIso: '1950-01-01',
} as const;

const LICENSE_NUMBER_REGEX = /^[\p{L}\p{M}\p{N}\s/.-]+$/u;
const LICENSE_ISSUER_REGEX = /^[\p{L}\p{M}\p{N}\s.,()/&-]+$/u;
const AT_LEAST_TWO_LETTERS_REGEX = /(?:\p{L}.*){2}/u;
const TAX_CODE_REGEX = /^\d{10}(-\d{3}|\d{3})?$/;
const TAX_CODE_REPEATED_REGEX = /^(\d)\1{9}/;
const HOTLINE_REGEX = /^(?:(?:\+?84|0)(?:[35789]\d{8}|2\d{9})|1[89]00\d{4,6})$/;
const BANK_NAME_REGEX = /^(?=.*\p{L})[\p{L}\p{M}\p{N}\s.,'&()/-]+$/u;
const BANK_ACCOUNT_REGEX = /^(?!0+$)\d{6,19}$/;
const BANK_HOLDER_REGEX = /^(?=.*[A-Z])[A-Z0-9 .,&()'-]+$/;

/** Số GPHĐ: gộp khoảng trắng, bỏ khoảng trắng quanh `/ - .`, in hoa. */
export function normalizeLicenseNumber(raw: string): string {
  return cleanSingleLineText(raw)
    .replace(/\s*([/.-])\s*/g, '$1')
    .toLocaleUpperCase('vi-VN');
}

/** MST: bỏ khoảng trắng; MST 13 số chuẩn hóa về `XXXXXXXXXX-XXX`. */
export function normalizeTaxCode(raw: string): string {
  const compact = raw.replace(/\s+/g, '').trim();
  const thirteen = /^(\d{10})-?(\d{3})$/.exec(compact);
  return thirteen ? `${thirteen[1]}-${thirteen[2]}` : compact;
}

export function normalizeHotline(raw: string): string {
  return raw.replace(/[\s.-]+/g, '').trim();
}

export function normalizeBankAccountNumber(raw: string): string {
  return raw.replace(/\s+/g, '').trim();
}

export interface LegalProfileFormValues {
  facilityName: string;
  representativeName: string;
  licenseNumber: string;
  licenseIssuer: string;
  /** ISO `YYYY-MM-DD` đã parse từ ô dd/mm/yyyy, hoặc null nếu không parse được. */
  licenseDateIso: string | null;
  licenseDateRaw: string;
  todayIso: string;
  taxCode: string;
  hotline: string;
  address: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  operatingFileCount: number;
  businessFileCount: number;
}

export interface NormalizedLegalProfile {
  facilityName: string;
  representativeName: string;
  licenseNumber: string;
  licenseIssuer: string;
  licenseDate: string;
  taxCode: string;
  hotline: string;
  address: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
}

export type LegalProfileErrors = Partial<Record<LegalProfileField, string>>;

const len = (value: string) => [...value].length;

const isPlaceholder = (value: string) => {
  const upper = value.trim().toUpperCase();
  return (
    upper.startsWith('PENDING_') ||
    upper === 'CHƯA_CẬP_NHẬT' ||
    upper === 'CHUA_CAP_NHAT'
  );
};

export function normalizeLegalProfile(
  values: LegalProfileFormValues,
): NormalizedLegalProfile {
  return {
    facilityName: cleanSingleLineText(values.facilityName),
    representativeName: cleanSingleLineText(values.representativeName),
    licenseNumber: normalizeLicenseNumber(values.licenseNumber),
    licenseIssuer: cleanSingleLineText(values.licenseIssuer),
    licenseDate: values.licenseDateIso ?? '',
    taxCode: normalizeTaxCode(values.taxCode),
    hotline: normalizeHotline(values.hotline),
    address: cleanSingleLineText(values.address),
    bankName: cleanSingleLineText(values.bankName),
    bankAccountNumber: normalizeBankAccountNumber(values.bankAccountNumber),
    bankAccountHolder: normalizeVietQrAccountHolder(values.bankAccountHolder),
  };
}

export function validateLegalProfile(
  values: LegalProfileFormValues,
): LegalProfileErrors {
  const v = normalizeLegalProfile(values);
  const errors: LegalProfileErrors = {};

  // Tên pháp nhân – cùng quy tắc với form Admin tạo CSYT
  if (!v.facilityName) {
    errors.facilityName = 'Tên pháp nhân cơ sở y tế không được để trống';
  } else if (len(v.facilityName) < LEGAL_LIMITS.facilityNameMin) {
    errors.facilityName = `Tên pháp nhân cơ sở y tế tối thiểu ${LEGAL_LIMITS.facilityNameMin} ký tự`;
  } else if (len(v.facilityName) > LEGAL_LIMITS.facilityNameMax) {
    errors.facilityName = `Tên pháp nhân cơ sở y tế tối đa ${LEGAL_LIMITS.facilityNameMax} ký tự`;
  } else if (!FACILITY_NAME_REGEX.test(v.facilityName)) {
    errors.facilityName = 'Tên pháp nhân cơ sở y tế chứa ký tự không được phép';
  } else if (!FACILITY_NAME_LETTER_RULE_REGEX.test(v.facilityName)) {
    errors.facilityName =
      'Tên pháp nhân cơ sở y tế không được bắt đầu bằng số và phải chứa chữ cái';
  }

  if (!v.representativeName) {
    errors.representativeName = 'Tên người đại diện không được để trống';
  } else if (len(v.representativeName) < LEGAL_LIMITS.representativeNameMin) {
    errors.representativeName = `Tên người đại diện tối thiểu ${LEGAL_LIMITS.representativeNameMin} ký tự`;
  } else if (len(v.representativeName) > LEGAL_LIMITS.representativeNameMax) {
    errors.representativeName = `Tên người đại diện tối đa ${LEGAL_LIMITS.representativeNameMax} ký tự`;
  } else if (!REPRESENTATIVE_NAME_REGEX.test(v.representativeName)) {
    errors.representativeName =
      "Tên người đại diện chỉ gồm chữ cái, khoảng trắng và dấu . ' -";
  }

  if (!v.licenseNumber) {
    errors.licenseNumber =
      'Vui lòng nhập số Giấy phép hoạt động (GPHĐ) do Bộ/Sở Y Tế cấp';
  } else if (
    len(v.licenseNumber) < LEGAL_LIMITS.licenseNumberMin ||
    len(v.licenseNumber) > LEGAL_LIMITS.licenseNumberMax
  ) {
    errors.licenseNumber = `Số giấy phép hoạt động phải từ ${LEGAL_LIMITS.licenseNumberMin} đến ${LEGAL_LIMITS.licenseNumberMax} ký tự`;
  } else if (isPlaceholder(v.licenseNumber) || !LICENSE_NUMBER_REGEX.test(v.licenseNumber)) {
    errors.licenseNumber =
      'Số giấy phép hoạt động chỉ gồm chữ cái, chữ số, khoảng trắng và các dấu / - .';
  } else if (!/\d/.test(v.licenseNumber)) {
    errors.licenseNumber = 'Số giấy phép hoạt động phải chứa ít nhất 1 chữ số';
  }

  if (!v.licenseIssuer) {
    errors.licenseIssuer = 'Vui lòng nhập Cơ quan cấp Giấy phép hoạt động';
  } else if (len(v.licenseIssuer) < LEGAL_LIMITS.licenseIssuerMin) {
    errors.licenseIssuer = `Cơ quan cấp giấy phép tối thiểu ${LEGAL_LIMITS.licenseIssuerMin} ký tự`;
  } else if (len(v.licenseIssuer) > LEGAL_LIMITS.licenseIssuerMax) {
    errors.licenseIssuer = `Cơ quan cấp giấy phép tối đa ${LEGAL_LIMITS.licenseIssuerMax} ký tự`;
  } else if (!LICENSE_ISSUER_REGEX.test(v.licenseIssuer)) {
    errors.licenseIssuer = 'Cơ quan cấp giấy phép chứa ký tự không được phép';
  } else if (!AT_LEAST_TWO_LETTERS_REGEX.test(v.licenseIssuer)) {
    errors.licenseIssuer = 'Cơ quan cấp giấy phép phải chứa ít nhất 2 chữ cái';
  }

  if (!values.licenseDateRaw.trim()) {
    errors.licenseDate = 'Vui lòng nhập Ngày cấp Giấy phép hoạt động (dd/mm/yyyy)';
  } else if (!values.licenseDateIso) {
    errors.licenseDate =
      'Ngày cấp giấy phép không hợp lệ (dd/mm/yyyy) hoặc nằm trong tương lai';
  } else if (values.licenseDateIso > values.todayIso) {
    errors.licenseDate =
      'Ngày cấp giấy phép không hợp lệ (dd/mm/yyyy) hoặc nằm trong tương lai';
  } else if (values.licenseDateIso < LEGAL_LIMITS.licenseMinDateIso) {
    errors.licenseDate = 'Ngày cấp giấy phép không được trước ngày 01/01/1950';
  }

  if (!v.taxCode) {
    errors.taxCode = 'Vui lòng nhập Mã số thuế doanh nghiệp';
  } else if (!TAX_CODE_REGEX.test(v.taxCode)) {
    errors.taxCode =
      'Mã số thuế phải gồm đúng 10 chữ số hoặc 13 chữ số';
  } else if (TAX_CODE_REPEATED_REGEX.test(v.taxCode)) {
    errors.taxCode = 'Mã số thuế không hợp lệ (không được gồm 10 chữ số giống nhau)';
  }

  if (!v.hotline) {
    errors.hotline = 'Vui lòng nhập số đường dây nóng cấp cứu / tiếp nhận y tế';
  } else if (!HOTLINE_REGEX.test(v.hotline)) {
    errors.hotline =
      'Hotline phải là số di động (10 số), số cố định (11 số, đầu 02) hoặc tổng đài 1800/1900 hợp lệ';
  }

  if (!v.address || len(v.address) < LEGAL_LIMITS.addressMin) {
    errors.address = 'Vui lòng nhập đầy đủ Địa chỉ trụ sở theo Giấy phép';
  } else if (len(v.address) > LEGAL_LIMITS.addressMax) {
    errors.address = `Địa chỉ trụ sở tối đa ${LEGAL_LIMITS.addressMax} ký tự`;
  } else if (!AT_LEAST_TWO_LETTERS_REGEX.test(v.address)) {
    errors.address =
      'Địa chỉ trụ sở phải có tên đường/khu vực (không được chỉ gồm chữ số hoặc ký tự đặc biệt)';
  }

  if (!v.bankName) {
    errors.bankName = 'Vui lòng chọn Ngân hàng thụ hưởng từ danh sách VietQR';
  } else if (len(v.bankName) > LEGAL_LIMITS.bankNameMax) {
    errors.bankName = `Tên ngân hàng tối đa ${LEGAL_LIMITS.bankNameMax} ký tự`;
  } else if (isPlaceholder(v.bankName) || !BANK_NAME_REGEX.test(v.bankName)) {
    errors.bankName = 'Tên ngân hàng không hợp lệ, vui lòng chọn từ danh sách VietQR';
  }

  if (!v.bankAccountNumber) {
    errors.bankAccountNumber = 'Vui lòng nhập số tài khoản ngân hàng phục vụ quyết toán';
  } else if (!BANK_ACCOUNT_REGEX.test(v.bankAccountNumber)) {
    errors.bankAccountNumber =
      'Số tài khoản ngân hàng chỉ gồm chữ số (6–19 số) và không chỉ gồm số 0';
  }

  if (!v.bankAccountHolder) {
    errors.bankAccountHolder = 'Vui lòng nhập tên chủ tài khoản (in hoa không dấu)';
  } else if (len(v.bankAccountHolder) < LEGAL_LIMITS.bankAccountHolderMin) {
    errors.bankAccountHolder = `Tên chủ tài khoản tối thiểu ${LEGAL_LIMITS.bankAccountHolderMin} ký tự`;
  } else if (len(v.bankAccountHolder) > LEGAL_LIMITS.bankAccountHolderMax) {
    errors.bankAccountHolder = `Tên chủ tài khoản tối đa ${LEGAL_LIMITS.bankAccountHolderMax} ký tự`;
  } else if (!BANK_HOLDER_REGEX.test(v.bankAccountHolder)) {
    errors.bankAccountHolder =
      "Tên chủ tài khoản chỉ gồm chữ in hoa không dấu, chữ số, khoảng trắng và các dấu . , & ( ) ' -";
  } else if (!/\S+\s+\S+/.test(v.bankAccountHolder)) {
    errors.bankAccountHolder =
      'Tên chủ tài khoản phải có khoảng trắng phân tách giữa các từ (không nhập viết liền)';
  }

  if (values.operatingFileCount === 0) {
    errors.operatingLicenseFile =
      'Vui lòng tải lên bản scan (PDF, PNG hoặc JPEG) Giấy phép hoạt động KBCB';
  }
  if (values.businessFileCount === 0) {
    errors.businessLicenseFile =
      'Vui lòng tải lên bản scan (PDF, PNG hoặc JPEG) Giấy phép kinh doanh';
  }

  return errors;
}

export function firstErrorField(
  errors: LegalProfileErrors,
): LegalProfileField | null {
  return LEGAL_PROFILE_FIELD_ORDER.find((field) => Boolean(errors[field])) ?? null;
}

const ERROR_CODE_TO_FIELD: Record<string, LegalProfileField> = {
  FACILITY_LICENSE_NUMBER_ALREADY_EXISTS: 'licenseNumber',
  FACILITY_TAX_CODE_ALREADY_EXISTS: 'taxCode',
  FACILITY_NAME_ALREADY_EXISTS: 'facilityName',
  FACILITY_NAME_LOWER_UNIQUE_VIOLATION: 'facilityName',
};

/** Câu lỗi backend (400/409) không có `invalidParams` → đoán trường theo nội dung. */
const MESSAGE_TO_FIELD: Array<[RegExp, LegalProfileField]> = [
  [/số giấy phép hoạt động/i, 'licenseNumber'],
  [/mã số thuế/i, 'taxCode'],
  [/tên cơ sở y tế|tên pháp nhân/i, 'facilityName'],
  [/ngày cấp/i, 'licenseDate'],
  [/giấy phép hoạt động kbcb/i, 'operatingLicenseFile'],
  [/giấy phép kinh doanh/i, 'businessLicenseFile'],
];

function readErrorCode(error: unknown): string | null {
  const queue: unknown[] = [error];
  for (let i = 0; i < queue.length && i < 12; i++) {
    const item = queue[i];
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (typeof record.errorCode === 'string' && record.errorCode.trim()) {
      return record.errorCode.trim();
    }
    for (const key of ['error', 'details', 'response', 'data']) {
      if (record[key] && typeof record[key] === 'object') queue.push(record[key]);
    }
  }
  return null;
}

/**
 * Map lỗi API về lỗi theo trường để hiển thị inline.
 * Ưu tiên `invalidParams[].field`, sau đó `errorCode`, cuối cùng là nội dung câu lỗi.
 */
export function mapLegalProfileApiError(
  error: unknown,
  message: string,
): LegalProfileErrors {
  const result: LegalProfileErrors = {};
  const fields = new Set<string>(LEGAL_PROFILE_FIELD_ORDER);

  for (const [field, fieldMessage] of Object.entries(extractInvalidParams(error))) {
    if (fields.has(field)) result[field as LegalProfileField] = fieldMessage;
  }
  if (Object.keys(result).length > 0) return result;

  const code = readErrorCode(error);
  if (code && ERROR_CODE_TO_FIELD[code]) {
    result[ERROR_CODE_TO_FIELD[code]] = message;
    return result;
  }

  for (const [pattern, field] of MESSAGE_TO_FIELD) {
    if (pattern.test(message)) {
      result[field] = message;
      return result;
    }
  }
  return result;
}
