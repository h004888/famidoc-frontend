import { describe, it, expect } from 'vitest';
import {
  mapVerificationApiErrors,
  matchSpecialtyId,
  resolveCanonicalTitle,
  validateCredentialIssueDate,
  validateCredentialIssuer,
  validateCredentialNumber,
} from '../doctor-verification-validation';
import { formatIsoToVnDate, formatVnDateMask, parseVnDateInputToIso } from '@/lib/date-vn';

const DEFS = [
  { type: 'PRACTICE_LICENSE_CCHN' as const, shortLabel: 'CCHN' },
  { type: 'DEGREE' as const, shortLabel: 'Bằng' },
  { type: 'FAMILY_MEDICINE_CERT' as const, shortLabel: 'YHGĐ' },
];

describe('doctor-verification-validation (khớp backend)', () => {
  it.each(['004128/BYT-CCHN', 'YHGĐ 2021/15', 'QĐ 123/2020 (bản sao)'])('số hiệu hợp lệ %s', (v) => {
    expect(validateCredentialNumber(v, 'CCHN')).toBeNull();
  });
  it.each(['', '12', 'ABC-XYZ', '/123', '12#3', 'A'.repeat(101)])('số hiệu không hợp lệ "%s"', (v) => {
    expect(validateCredentialNumber(v, 'CCHN')).not.toBeNull();
  });

  it('cơ quan cấp', () => {
    expect(validateCredentialIssuer('Sở Y tế TP.HCM', 'CCHN')).toBeNull();
    expect(validateCredentialIssuer('AB', 'CCHN')).toContain('từ 3 đến 200');
    expect(validateCredentialIssuer('12345', 'CCHN')).toContain('chỉ gồm');
    expect(validateCredentialIssuer('x'.repeat(201), 'CCHN')).toContain('từ 3 đến 200');
  });

  it('ngày cấp dd/mm/yyyy', () => {
    const today = '2026-12-12';
    expect(validateCredentialIssueDate('', 'CCHN', today)).toContain('Vui lòng nhập');
    expect(validateCredentialIssueDate('31/02/2022', 'CCHN', today)).toContain('không hợp lệ');
    expect(validateCredentialIssueDate('12/2022', 'CCHN', today)).toContain('không hợp lệ');
    expect(validateCredentialIssueDate('13/12/2026', 'CCHN', today)).toContain('tương lai');
    expect(validateCredentialIssueDate('31/12/1949', 'CCHN', today)).toContain('1950');
    expect(validateCredentialIssueDate('12/12/2026', 'CCHN', today)).toBeNull();
  });

  it('helper ngày', () => {
    expect(formatVnDateMask('15062022')).toBe('15/06/2022');
    expect(formatVnDateMask('1a5b0')).toBe('15/0');
    expect(parseVnDateInputToIso('29/02/2024')).toBe('2024-02-29');
    expect(parseVnDateInputToIso('29/02/2023')).toBeNull();
    expect(formatIsoToVnDate('2022-01-01T00:00:00.000Z')).toBe('01/01/2022');
    expect(formatIsoToVnDate('2019-07-01')).toBe('01/07/2019');
  });

  it('chuẩn hoá học hàm/học vị cũ', () => {
    expect(resolveCanonicalTitle('ThS. BS.CKI', 'CKI')).toBe('BS.CKI');
    expect(resolveCanonicalTitle('PGS. TS. BS', null)).toBe('PGS.TS.BS');
    expect(resolveCanonicalTitle('bs.ckii', undefined)).toBe('BS.CKII');
    expect(resolveCanonicalTitle('TTƯT.BS', null)).toBe('');
    expect(resolveCanonicalTitle(null, 'THS')).toBe('ThS.BS');
    expect(resolveCanonicalTitle('Bác sĩ (BS)', null)).toBe('BS');
    expect(resolveCanonicalTitle('Thạc sĩ Bác sĩ', null)).toBe('ThS.BS');
    expect(resolveCanonicalTitle('Phó Giáo sư · Tiến sĩ (PGS.TS.BS)', null)).toBe('PGS.TS.BS');
    expect(resolveCanonicalTitle('Tiến sĩ Bác sĩ (TS.BS)', null)).toBe('TS.BS');
  });

  it('ánh xạ chuyên khoa theo tên/mã, bỏ dấu và tiền tố "Khoa"', () => {
    const list = [
      { id: 'a', code: 'FAMILY_MEDICINE', nameVi: 'Y học gia đình', sortOrder: 1 },
      { id: 'b', code: 'ENDOCRINOLOGY', nameVi: 'Nội tiết & Đái tháo đường', sortOrder: 2 },
    ];
    expect(matchSpecialtyId('Khoa Y học Gia đình', list)).toBe('a');
    expect(matchSpecialtyId('noi tiet va dai thao duong', list)).toBe('b');
    expect(matchSpecialtyId('family medicine', list)).toBe('a');
    expect(matchSpecialtyId('sdadcasa', list)).toBe('');
  });

  it('map lỗi máy chủ về đúng ô theo thứ tự gửi giấy tờ', () => {
    const { fieldErrors, generalErrors } = mapVerificationApiErrors(
      {
        'credentials.0.certificateNumber': 'Trùng CCHN',
        'credentials.2.issueDate': 'Ngày tương lai',
        specialtyIds: 'Chuyên khoa sai',
        degreeId: 'Học vị sai',
        credentials: 'Thiếu giấy tờ',
      },
      DEFS,
    );
    expect(fieldErrors).toEqual({
      'PRACTICE_LICENSE_CCHN.certificateNumber': 'Trùng CCHN',
      'FAMILY_MEDICINE_CERT.issueDate': 'Ngày tương lai',
      primarySpecialty: 'Chuyên khoa sai',
      academicTitle: 'Học vị sai',
    });
    expect(generalErrors).toEqual(['Thiếu giấy tờ']);
  });
});
