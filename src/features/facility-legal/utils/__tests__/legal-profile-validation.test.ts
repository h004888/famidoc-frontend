import { describe, expect, it } from 'vitest';
import {
  firstErrorField,
  mapLegalProfileApiError,
  normalizeLegalProfile,
  validateLegalProfile,
  type LegalProfileFormValues,
} from '../legal-profile-validation';

const valid: LegalProfileFormValues = {
  facilityName: 'Phòng khám Đa khoa An Sinh',
  representativeName: 'Nguyễn Văn Tuấn',
  licenseNumber: '01293/BYT-GPHĐ',
  licenseIssuer: 'Bộ Y tế - Cục Quản lý Khám chữa bệnh',
  licenseDateIso: '2024-05-15',
  licenseDateRaw: '15/05/2024',
  todayIso: '2026-12-11',
  taxCode: '0102030405',
  hotline: '19001234',
  address: '123 Giải Phóng, Hai Bà Trưng, Hà Nội',
  bankName: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam',
  bankAccountNumber: '0011002233445',
  bankAccountHolder: 'CONG TY AN SINH',
  operatingFileCount: 1,
  businessFileCount: 1,
};

const errorOf = (patch: Partial<LegalProfileFormValues>) =>
  validateLegalProfile({ ...valid, ...patch });

describe('validateLegalProfile', () => {
  it('chấp nhận hồ sơ hợp lệ', () => {
    expect(validateLegalProfile(valid)).toEqual({});
  });

  it.each(['@@@@@', '123 abc', '<b>x</b>', 'Abcd', 'Phòng khám #1'])(
    'từ chối tên pháp nhân không hợp lệ: %s',
    (facilityName) => {
      expect(errorOf({ facilityName }).facilityName).toBeTruthy();
    },
  );

  it.each(['1@#$%', '1 ;;;', 'PENDING_LICENSE_1', 'BYT-GPHD', 'AB'])(
    'từ chối số GPHĐ không hợp lệ: %s',
    (licenseNumber) => {
      expect(errorOf({ licenseNumber }).licenseNumber).toBeTruthy();
    },
  );

  it.each(['0000000000', '1111111111', '01020304051', 'ABC1234567'])(
    'từ chối MST không hợp lệ: %s',
    (taxCode) => {
      expect(errorOf({ taxCode }).taxCode).toBeTruthy();
    },
  );

  it.each(['12345', '.....', '1 a 2 3'])('từ chối địa chỉ thiếu chữ: %s', (address) => {
    expect(errorOf({ address }).address).toBeTruthy();
  });

  it.each(['a', '@@a', '12', 'abcd', 'B'.repeat(101)])('từ chối cơ quan cấp không hợp lệ: %s', (licenseIssuer) => {
    expect(errorOf({ licenseIssuer }).licenseIssuer).toBeTruthy();
  });

  it.each(['091234567', '0123456789', '12345', '0287654321'])(
    'từ chối hotline không hợp lệ: %s',
    (hotline) => {
      expect(errorOf({ hotline }).hotline).toBeTruthy();
    },
  );

  it.each(['0987654321', '+84987654321', '028 3822 9999', '1900-1234', '1800 599 920'])(
    'chấp nhận hotline hợp lệ: %s',
    (hotline) => {
      expect(errorOf({ hotline }).hotline).toBeUndefined();
    },
  );

  it.each(['1', '12345', '000000', 'ABC123456'])(
    'từ chối số tài khoản không hợp lệ: %s',
    (bankAccountNumber) => {
      expect(errorOf({ bankAccountNumber }).bankAccountNumber).toBeTruthy();
    },
  );

  it.each(['A', '123', '@@@', 'CHƯA_CẬP_NHẬT', 'NGUYENVANA', 'CONGTYANSINH'])(
    'từ chối tên chủ tài khoản không hợp lệ: %s',
    (bankAccountHolder) => {
      expect(errorOf({ bankAccountHolder }).bankAccountHolder).toBeTruthy();
    },
  );

  it('từ chối tên ngân hàng là giá trị giữ chỗ hoặc toàn khoảng trắng', () => {
    expect(errorOf({ bankName: 'CHƯA_CẬP_NHẬT' }).bankName).toBeTruthy();
    expect(errorOf({ bankName: '   ' }).bankName).toBeTruthy();
  });

  it('chặn ngày cấp tương lai, trước 1950 và ngày không có thật', () => {
    expect(errorOf({ licenseDateIso: '2026-12-12' }).licenseDate).toBeTruthy();
    expect(errorOf({ licenseDateIso: '1949-12-31' }).licenseDate).toMatch(/1950/);
    expect(errorOf({ licenseDateIso: null, licenseDateRaw: '31/02/2024' }).licenseDate).toBeTruthy();
    expect(errorOf({ licenseDateIso: '2026-12-11' }).licenseDate).toBeUndefined();
  });

  it('bắt buộc mỗi loại giấy phép có ít nhất 1 tệp', () => {
    const errors = errorOf({ operatingFileCount: 0, businessFileCount: 0 });
    expect(errors.operatingLicenseFile).toBeTruthy();
    expect(errors.businessLicenseFile).toBeTruthy();
  });

  it('trả trường lỗi đầu tiên theo thứ tự trên trang', () => {
    expect(firstErrorField(errorOf({ bankAccountNumber: '1', taxCode: 'x' }))).toBe('taxCode');
  });
});

describe('normalizeLegalProfile', () => {
  it('chuẩn hóa khoảng trắng, chữ hoa và định dạng MST', () => {
    const normalized = normalizeLegalProfile({
      ...valid,
      facilityName: '  Phòng   khám​ An Sinh  ',
      licenseNumber: ' 01293 / byt-gphđ ',
      taxCode: '0102030405001',
      hotline: '028 3822-9999',
      bankAccountHolder: 'Công ty Đức An',
    });
    expect(normalized).toMatchObject({
      facilityName: 'Phòng khám An Sinh',
      licenseNumber: '01293/BYT-GPHĐ',
      taxCode: '0102030405-001',
      hotline: '02838229999',
      bankAccountHolder: 'CONG TY DUC AN',
    });
  });
});

describe('mapLegalProfileApiError', () => {
  it('ưu tiên invalidParams của server', () => {
    const error = {
      details: {
        error: {
          errorCode: 'FACILITY_TAX_CODE_ALREADY_EXISTS',
          invalidParams: [{ field: 'taxCode', message: 'MST đã tồn tại' }],
        },
      },
    };
    expect(mapLegalProfileApiError(error, 'MST đã tồn tại')).toEqual({
      taxCode: 'MST đã tồn tại',
    });
  });

  it('dùng errorCode khi không có invalidParams', () => {
    const error = { details: { error: { errorCode: 'FACILITY_LICENSE_NUMBER_ALREADY_EXISTS' } } };
    expect(mapLegalProfileApiError(error, 'trùng')).toEqual({ licenseNumber: 'trùng' });
  });

  it('đoán trường theo nội dung câu lỗi 400', () => {
    expect(
      mapLegalProfileApiError({}, 'Ngày cấp giấy phép hoạt động không được ở tương lai'),
    ).toEqual({ licenseDate: 'Ngày cấp giấy phép hoạt động không được ở tương lai' });
    expect(mapLegalProfileApiError({}, 'Lỗi hệ thống')).toEqual({});
  });
});
