/**
 * Nguồn sự thật duy nhất cho hằng số + validate của màn hình `/admin/facilities`.
 * Phủ rule: DEC-01..07, VAL-STATUSFILTER-FE-01, VAL-SEARCH-FE-01, VAL-SORT-FE-01,
 * VAL-FACNAME-FE-01..03, VAL-REPNAME-FE-01..03, VAL-EMAIL-FE-01..03,
 * VAL-PHONE-FE-01..02, VAL-ADDRESS-FE-01, ERR-*-FE-*.
 */
import {
  isValidVietnameseMobilePhone,
  normalizeVietnameseMobilePhone,
} from '@/lib/phone-vn';
import { extractInvalidParams } from '@/lib/api/error-handler';

export type FacilityOnboardingStatus =
  | 'ALL'
  | 'LEGAL_SUBMITTED'
  | 'PENDING_LEGAL'
  | 'ACTIVE'
  | 'REJECTED'
  | 'SUSPENDED';

export type FacilitySortOption = 'WAIT_LONGEST' | 'NEWEST' | 'NAME_ASC';

/** BR-FILTER-01: 6 lựa chọn lọc trạng thái hợp nhất, nhãn tiếng Việt thuần. */
export const FACILITY_STATUS_FILTERS: ReadonlyArray<{
  value: FacilityOnboardingStatus;
  label: string;
  countKey: keyof FacilitySummaryCounts;
  icon: 'all' | 'legalSubmitted' | 'pendingLegal' | 'active' | 'rejected' | 'suspended';
}> = [
  { value: 'ALL', label: 'Tất cả', countKey: 'all', icon: 'all' },
  {
    value: 'LEGAL_SUBMITTED',
    label: 'Chờ duyệt hồ sơ',
    countKey: 'legalSubmitted',
    icon: 'legalSubmitted',
  },
  {
    value: 'PENDING_LEGAL',
    label: 'Chờ nộp hồ sơ',
    countKey: 'pendingLegal',
    icon: 'pendingLegal',
  },
  { value: 'ACTIVE', label: 'Đang hoạt động', countKey: 'active', icon: 'active' },
  { value: 'REJECTED', label: 'Hồ sơ bị từ chối', countKey: 'rejected', icon: 'rejected' },
  { value: 'SUSPENDED', label: 'Tạm ngưng', countKey: 'suspended', icon: 'suspended' },
];

export interface FacilitySummaryCounts {
  all: number;
  legalSubmitted: number;
  pendingLegal: number;
  active: number;
  rejected: number;
  suspended: number;
}

/** VAL-SORT-FE-01: 3 tiêu chí sắp xếp whitelist. */
export const FACILITY_SORT_OPTIONS: ReadonlyArray<{
  value: FacilitySortOption;
  label: string;
}> = [
  { value: 'WAIT_LONGEST', label: 'Chờ duyệt lâu nhất' },
  { value: 'NEWEST', label: 'Mới đăng ký nhất' },
  { value: 'NAME_ASC', label: 'Tên A–Z' },
];

/** DEC-05 / VAL-LIMIT-FE-01 */
export const FACILITY_PAGE_SIZE = 10;

/** DEC-05 / VAL-SEARCH-FE-01 / ERR-SEARCH-FE-01 */
export const FACILITY_SEARCH_MAX_LENGTH = 100;

/** VAL-SEARCH-FE-01: debounce gõ phím trước khi gọi API. */
export const FACILITY_SEARCH_DEBOUNCE_MS = 300;

/** DEC-06: ngưỡng cảnh báo chờ thẩm định quá lâu (giờ). */
export const FACILITY_WAITING_ALERT_HOURS = 72;

/** BR-FILTER-02 / DEC-07: giá trị mặc định khi mở trang không có query param. */
export const FACILITY_DEFAULT_STATUS: FacilityOnboardingStatus = 'ALL';
export const FACILITY_DEFAULT_SORT: FacilitySortOption = 'NEWEST';

export const FACILITY_DEFAULT_SORT_BY_STATUS: Record<
  FacilityOnboardingStatus,
  FacilitySortOption
> = {
  ALL: 'NEWEST',
  LEGAL_SUBMITTED: 'WAIT_LONGEST',
  PENDING_LEGAL: 'NEWEST',
  ACTIVE: 'NEWEST',
  REJECTED: 'NEWEST',
  SUSPENDED: 'NEWEST',
};

/** VAL-FACNAME-FE-03 / VAL-FACNAME-BE-01 */
export const FACILITY_NAME_REGEX = /^[\p{L}\p{M}\p{N}\s.,'&()/-]+$/u;
export const FACILITY_NAME_LETTER_RULE_REGEX = /^(?!\p{N})(?=.*\p{L}).+$/u;
/** VAL-REPNAME-FE-03 */
export const REPRESENTATIVE_NAME_REGEX = /^(?=.*\p{L})[\p{L}\p{M}\s'.-]+$/u;
/** VAL-ADDRESS-FE-02 */
export const HAS_LETTER_REGEX = /\p{L}/u;
/**
 * VAL-EMAIL-FE-03 / DEC-03: bám sát @IsEmail() (validator.js) ở BE:
 * - local part dạng dot-atom: không bắt đầu/kết thúc bằng dấu chấm, không có 2 dấu chấm liền nhau;
 * - mỗi nhãn domain không bắt đầu/kết thúc bằng dấu gạch nối;
 * - TLD tối thiểu 2 chữ cái (loại IP literal, TLD chứa chữ số);
 * - hỗ trợ domain Unicode (tiếng Việt) giống BE.
 */
export const EMAIL_REGEX =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[\p{L}\p{M}\p{N}](?:[\p{L}\p{M}\p{N}-]*[\p{L}\p{M}\p{N}])?\.)+[\p{L}\p{M}]{2,}$/u;
/** VAL-EMAIL-FE-03: validator.js giới hạn local part tối đa 64 ký tự. */
export const EMAIL_LOCAL_PART_MAX_LENGTH = 64;
/** VAL-FACTIER-FE-01 / DEC-01: UUID v4 của hạng CSYT */
export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const FACILITY_NAME_MIN_LENGTH = 5;
export const FACILITY_NAME_MAX_LENGTH = 100;
export const REPRESENTATIVE_NAME_MIN_LENGTH = 5;
export const REPRESENTATIVE_NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
export const ADDRESS_MAX_LENGTH = 500;

/**
 * Làm sạch chuỗi một dòng dùng chung cho blur/submit ở cả Desktop & Mobile.
 * NFC + xóa ký tự vô hình (\u200B, \u00A0) + trim + gộp khoảng trắng liền nhau.
 */
export function cleanSingleLineText(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFC')
    .replace(/[\u200B\u00A0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type CreateFacilityField =
  | 'facilityName'
  | 'facilityTierId'
  | 'representativeName'
  | 'email'
  | 'phone'
  | 'provinceName'
  | 'wardName'
  | 'address';

export interface CreateFacilityForm {
  facilityName: string;
  facilityTierId: string;
  representativeName: string;
  email: string;
  phone: string;
  provinceName: string;
  wardName: string;
  address: string;
}

/** Làm sạch 1 trường đúng quy định đặc thù của nó trước khi validate/gửi API. */
export function cleanFacilityField(
  field: CreateFacilityField,
  raw: string,
): string {
  const cleaned = cleanSingleLineText(raw);
  if (field === 'email' || field === 'facilityTierId') return cleaned.toLowerCase();
  if (field === 'phone') return normalizeVietnameseMobilePhone(cleaned);
  return cleaned;
}

export function cleanCreateFacilityForm(
  form: CreateFacilityForm,
): CreateFacilityForm {
  return {
    facilityName: cleanFacilityField('facilityName', form.facilityName),
    facilityTierId: cleanFacilityField('facilityTierId', form.facilityTierId),
    representativeName: cleanFacilityField(
      'representativeName',
      form.representativeName,
    ),
    email: cleanFacilityField('email', form.email),
    phone: cleanFacilityField('phone', form.phone),
    provinceName: cleanFacilityField('provinceName', form.provinceName),
    wardName: cleanFacilityField('wardName', form.wardName),
    address: cleanFacilityField('address', form.address),
  };
}

/**
 * Validate đúng 1 trường; trả `null` nếu hợp lệ.
 * Dùng chung cho blur, submit, desktop và mobile (không lặp logic).
 */
export function validateCreateFacilityField(
  field: CreateFacilityField,
  rawValue: string,
): string | null {
  const value = cleanFacilityField(field, rawValue);

  switch (field) {
    case 'facilityName': {
      if (!value) return 'Tên cơ sở y tế không được để trống';
      const length = [...value].length;
      if (length < FACILITY_NAME_MIN_LENGTH) {
        return `Tên cơ sở y tế tối thiểu ${FACILITY_NAME_MIN_LENGTH} ký tự`;
      }
      if (length > FACILITY_NAME_MAX_LENGTH) {
        return `Tên cơ sở y tế tối đa ${FACILITY_NAME_MAX_LENGTH} ký tự`;
      }
      if (!FACILITY_NAME_REGEX.test(value)) {
        return 'Tên cơ sở y tế chứa ký tự không được phép';
      }
      if (!FACILITY_NAME_LETTER_RULE_REGEX.test(value)) {
        return 'Tên cơ sở y tế không được bắt đầu bằng số và phải chứa chữ cái';
      }
      return null;
    }
    case 'facilityTierId': {
      if (!value || !UUID_V4_REGEX.test(value)) {
        return 'Vui lòng chọn hạng cơ sở y tế';
      }
      return null;
    }
    case 'representativeName': {
      if (!value) return 'Tên người đại diện không được để trống';
      const length = [...value].length;
      if (length < REPRESENTATIVE_NAME_MIN_LENGTH) {
        return `Tên người đại diện tối thiểu ${REPRESENTATIVE_NAME_MIN_LENGTH} ký tự`;
      }
      if (length > REPRESENTATIVE_NAME_MAX_LENGTH) {
        return `Tên người đại diện tối đa ${REPRESENTATIVE_NAME_MAX_LENGTH} ký tự`;
      }
      if (!REPRESENTATIVE_NAME_REGEX.test(value)) {
        return "Tên người đại diện chỉ gồm chữ cái, khoảng trắng và dấu . ' -";
      }
      return null;
    }
    case 'email': {
      if (!value) return 'Email không được để trống';
      const localPart = value.split('@')[0] ?? '';
      if (
        [...value].length > EMAIL_MAX_LENGTH ||
        localPart.length > EMAIL_LOCAL_PART_MAX_LENGTH ||
        !EMAIL_REGEX.test(value)
      ) {
        return 'Email không đúng định dạng (vd: contact@hospital.vn)';
      }
      return null;
    }
    case 'phone': {
      if (!value) return 'Số điện thoại không được để trống';
      if (!isValidVietnameseMobilePhone(value)) {
        return 'Số điện thoại phải là số di động Việt Nam 10 chữ số (đầu 03, 05, 07, 08, 09)';
      }
      return null;
    }
    case 'provinceName': {
      if (!value) return 'Vui lòng chọn Tỉnh/Thành phố';
      return null;
    }
    case 'wardName': {
      if (!value) return 'Vui lòng chọn Phường/Xã';
      return null;
    }
    case 'address': {
      if (!value) return 'Địa chỉ trụ sở không được để trống';
      if ([...value].length > ADDRESS_MAX_LENGTH) {
        return `Địa chỉ trụ sở tối đa ${ADDRESS_MAX_LENGTH} ký tự`;
      }
      if (!HAS_LETTER_REGEX.test(value)) {
        return 'Địa chỉ trụ sở không được chỉ gồm chữ số (phải có tên đường/khu vực)';
      }
      return null;
    }
    default:
      return null;
  }
}

export type CreateFacilityFieldErrors = Partial<
  Record<CreateFacilityField, string>
>;

/** Validate toàn bộ 6 trường; trả object rỗng nếu hợp lệ. */
export function validateCreateFacilityForm(
  form: CreateFacilityForm,
): CreateFacilityFieldErrors {
  const errors: CreateFacilityFieldErrors = {};
  const fields: CreateFacilityField[] = [
    'facilityName',
    'facilityTierId',
    'representativeName',
    'email',
    'phone',
    'provinceName',
    'wardName',
    'address',
  ];
  for (const field of fields) {
    const message = validateCreateFacilityField(field, form[field] ?? '');
    if (message) errors[field] = message;
  }
  return errors;
}

export interface MappedCreateFacilityError {
  fieldErrors: CreateFacilityFieldErrors;
  globalMessage: string | null;
}

const CREATE_FIELDS: CreateFacilityField[] = [
  'facilityName',
  'facilityTierId',
  'representativeName',
  'email',
  'phone',
  'provinceName',
  'wardName',
  'address',
];

/** Câu lỗi hiển thị đúng theo ERR-*-FE-04/03 khi BE trả 409 trùng dữ liệu. */
const CONFLICT_FIELD_MESSAGES: Partial<Record<CreateFacilityField, string>> = {
  facilityName: 'Tên cơ sở y tế này đã được đăng ký trên hệ thống',
  facilityTierId: 'Hạng cơ sở y tế không tồn tại hoặc đã ngừng áp dụng',
  email: 'Email này đã được sử dụng cho tài khoản khác',
  phone: 'Số điện thoại này đã được sử dụng cho tài khoản khác',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readErrorCode(error: unknown): string | null {
  if (!isRecord(error)) return null;
  const details = isRecord(error.details) ? error.details : undefined;
  const inner = isRecord(details?.error) ? details.error : undefined;
  const nested = isRecord(error.error) ? error.error : undefined;
  const code = inner?.errorCode ?? nested?.errorCode ?? error.errorCode;
  return typeof code === 'string' && code.trim() ? code.trim() : null;
}

function readStatus(error: unknown): number | null {
  if (!isRecord(error)) return null;
  if (typeof error.status === 'number') return error.status;
  const details = isRecord(error.details) ? error.details : undefined;
  return typeof details?.code === 'number' ? details.code : null;
}

/**
 * Map lỗi 409/422/500 từ API tạo CSYT về lỗi theo từng trường để gắn inline.
 * Ưu tiên `invalidParams[].field` (server đã trả field chuẩn), fallback `errorCode`.
 */
export function mapCreateFacilityApiError(
  error: unknown,
): MappedCreateFacilityError {
  const status = readStatus(error);
  const errorCode = readErrorCode(error);
  const rawInvalidParams = extractInvalidParams(error);
  const fieldErrors: CreateFacilityFieldErrors = {};

  for (const [field, message] of Object.entries(rawInvalidParams)) {
    if (CREATE_FIELDS.includes(field as CreateFacilityField) && message) {
      fieldErrors[field as CreateFacilityField] = message;
    }
  }

  if (Object.keys(fieldErrors).length === 0) {
    const codeToField: Partial<Record<string, CreateFacilityField>> = {
      FACILITY_NAME_ALREADY_EXISTS: 'facilityName',
      FACILITY_NAME_LOWER_UNIQUE_VIOLATION: 'facilityName',
      INVALID_FACILITY_TIER: 'facilityTierId',
      EMAIL_ALREADY_EXISTS: 'email',
      PHONE_ALREADY_EXISTS: 'phone',
    };
    const mappedField = errorCode ? codeToField[errorCode] : undefined;
    if (mappedField) {
      fieldErrors[mappedField] =
        CONFLICT_FIELD_MESSAGES[mappedField] ?? 'Giá trị này đã tồn tại trên hệ thống';
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, globalMessage: null };
  }

  if (status === 409) {
    return {
      fieldErrors,
      globalMessage: 'Dữ liệu này đã tồn tại trên hệ thống. Vui lòng kiểm tra lại.',
    };
  }
  if (status === 422) {
    return {
      fieldErrors,
      globalMessage: 'Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại các trường thông tin.',
    };
  }
  return {
    fieldErrors,
    globalMessage: 'Không thể khởi tạo tài khoản Cơ sở Y tế. Vui lòng thử lại sau.',
  };
}

/** VAL-STATUSFILTER-FE-01: giá trị lạ trên URL tự rơi về mặc định. */
export function normalizeFacilityStatus(
  raw: string | null | undefined,
): FacilityOnboardingStatus {
  const value = (raw ?? '').trim();
  const found = FACILITY_STATUS_FILTERS.find((item) => item.value === value);
  return found ? found.value : FACILITY_DEFAULT_STATUS;
}

/** VAL-SORT-FE-01: giá trị lạ trên URL tự rơi về mặc định theo trạng thái. */
export function normalizeFacilitySort(
  raw: string | null | undefined,
  status: FacilityOnboardingStatus,
): FacilitySortOption {
  const value = (raw ?? '').trim();
  const found = FACILITY_SORT_OPTIONS.find((item) => item.value === value);
  return found ? found.value : FACILITY_DEFAULT_SORT_BY_STATUS[status];
}

/** VAL-SEARCH-FE-01 / ERR-SEARCH-FE-01: cắt về 100 ký tự. */
export function normalizeFacilitySearch(raw: string | null | undefined): string {
  return (raw ?? '').slice(0, FACILITY_SEARCH_MAX_LENGTH);
}

/** VAL-PAGE-FE-01: số nguyên dương >= 1. */
export function normalizeFacilityPage(
  raw: string | number | null | undefined,
): number {
  const parsed =
    typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}
