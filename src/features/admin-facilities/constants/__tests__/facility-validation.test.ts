import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/http/errors';
import {
  ADDRESS_MAX_LENGTH,
  EMAIL_LOCAL_PART_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  cleanCreateFacilityForm,
  cleanFacilityField,
  cleanSingleLineText,
  mapCreateFacilityApiError,
  validateCreateFacilityField,
  validateCreateFacilityForm,
  type CreateFacilityForm,
} from '../facility-validation';

const VALID_FORM: CreateFacilityForm = {
  facilityName: 'Bệnh viện Đa khoa Quốc tế FamiDoc',
  facilityTierId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  representativeName: 'TS.BS Nguyễn Văn A',
  email: 'contact@hospital.vn',
  phone: '0912345678',
  provinceName: 'Hà Nội',
  wardName: 'Phường Hai Bà Trưng',
  address: 'Số 10 Phố Huế, Hai Bà Trưng, Hà Nội',
};

describe('cleanSingleLineText / cleanFacilityField', () => {
  it('chuẩn hóa NFC, bỏ ký tự vô hình, trim và gộp khoảng trắng', () => {
    expect(cleanSingleLineText('  Bệnh\u00A0viện\u200B  Đa   khoa  ')).toBe(
      'Bệnh viện Đa khoa',
    );
  });

  it('hạ chữ thường email/hạng CSYT và chuẩn hóa SĐT +84', () => {
    expect(cleanFacilityField('email', ' Contact@Hospital.VN ')).toBe(
      'contact@hospital.vn',
    );
    expect(
      cleanFacilityField('facilityTierId', 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA'),
    ).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(cleanFacilityField('phone', '+84 912-345-678')).toBe('0912345678');
    expect(cleanFacilityField('phone', '912 345 678')).toBe('0912345678');
  });

  it('cleanCreateFacilityForm làm sạch đủ 6 trường', () => {
    expect(
      cleanCreateFacilityForm({
        ...VALID_FORM,
        facilityName: '  Bệnh viện   A ',
        email: ' A@B.VN ',
        phone: '84912345678',
      }),
    ).toEqual({
      ...VALID_FORM,
      facilityName: 'Bệnh viện A',
      email: 'a@b.vn',
      phone: '0912345678',
    });
  });
});

describe('validateCreateFacilityField – facilityName', () => {
  it.each([
    ['', 'Tên cơ sở y tế không được để trống'],
    ['   ', 'Tên cơ sở y tế không được để trống'],
    ['BV', 'Tên cơ sở y tế tối thiểu 5 ký tự'],
    ['A'.repeat(101), 'Tên cơ sở y tế tối đa 100 ký tự'],
    ['Bệnh viện @abc', 'Tên cơ sở y tế chứa ký tự không được phép'],
    ['108 Bệnh viện', 'Tên cơ sở y tế không được bắt đầu bằng số và phải chứa chữ cái'],
    ['12345 67890', 'Tên cơ sở y tế không được bắt đầu bằng số và phải chứa chữ cái'],
  ])('từ chối %j', (value, message) => {
    expect(validateCreateFacilityField('facilityName', value)).toBe(message);
  });

  it.each([
    'Bệnh viện Đa khoa Quốc tế FamiDoc',
    'Phòng khám Đa khoa & Chuyên khoa (Quận 1)',
    "Bệnh viện Phụ sản Hà Nội - Cơ sở 2",
  ])('chấp nhận %j', (value) => {
    expect(validateCreateFacilityField('facilityName', value)).toBeNull();
  });
});

describe('validateCreateFacilityField – facilityTierId', () => {
  it('bắt buộc chọn hạng CSYT', () => {
    expect(validateCreateFacilityField('facilityTierId', '')).toBe(
      'Vui lòng chọn hạng cơ sở y tế',
    );
  });

  it('chỉ chấp nhận UUID v4', () => {
    expect(
      validateCreateFacilityField(
        'facilityTierId',
        'aaaaaaaa-aaaa-1aaa-8aaa-aaaaaaaaaaaa',
      ),
    ).toBe('Vui lòng chọn hạng cơ sở y tế');
    expect(
      validateCreateFacilityField(
        'facilityTierId',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      ),
    ).toBeNull();
  });
});

describe('validateCreateFacilityField – representativeName', () => {
  it.each([
    ['', 'Tên người đại diện không được để trống'],
    ['Văn', 'Tên người đại diện tối thiểu 5 ký tự'],
    ['A'.repeat(101), 'Tên người đại diện tối đa 100 ký tự'],
    ['Nguyễn Văn 123', "Tên người đại diện chỉ gồm chữ cái, khoảng trắng và dấu . ' -"],
    ['.....-', "Tên người đại diện chỉ gồm chữ cái, khoảng trắng và dấu . ' -"],
  ])('từ chối %j', (value, message) => {
    expect(validateCreateFacilityField('representativeName', value)).toBe(
      message,
    );
  });

  it.each(["TS.BS Nguyễn Văn A", 'Nguyễn Thị Bích-Ngọc', "Đỗ O'Neil"])(
    'chấp nhận %j',
    (value) => {
      expect(validateCreateFacilityField('representativeName', value)).toBeNull();
    },
  );
});

describe('validateCreateFacilityField – email', () => {
  it.each([
    ['', 'Email không được để trống'],
    ['sai-email', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
    ['a@x', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
    ['a@x.c', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
    ['a@x.c0m', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
    ['a..b@x.com', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
    ['.a@x.com', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
    ['a.@x.com', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
    ['a@-x.com', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
    ['a@x-.com', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
    ['a@127.0.0.1', 'Email không đúng định dạng (vd: contact@hospital.vn)'],
  ])('từ chối %j', (value, message) => {
    expect(validateCreateFacilityField('email', value)).toBe(message);
  });

  it.each([
    'contact@hospital.vn',
    'ten+phu@benhvien.vn',
    'a@b.co',
    'a@sub.hospital.vn',
    'a@bệnhviện.vn',
  ])('chấp nhận %j', (value) => {
    expect(validateCreateFacilityField('email', value)).toBeNull();
  });

  it('giới hạn local part 64 ký tự và tổng 254 ký tự như BE', () => {
    const localMax = 'a'.repeat(EMAIL_LOCAL_PART_MAX_LENGTH);
    expect(validateCreateFacilityField('email', `${localMax}@x.com`)).toBeNull();
    expect(
      validateCreateFacilityField('email', `${localMax}b@x.com`),
    ).not.toBeNull();

    const tooLong = `a@${`${'a'.repeat(60)}.`.repeat(5)}com`;
    expect([...tooLong].length).toBeGreaterThan(EMAIL_MAX_LENGTH);
    expect(validateCreateFacilityField('email', tooLong)).not.toBeNull();
  });
});

describe('validateCreateFacilityField – phone', () => {
  it.each([
    ['', 'Số điện thoại không được để trống'],
    ['0241234567', 'Số điện thoại phải là số di động Việt Nam 10 chữ số (đầu 03, 05, 07, 08, 09)'],
    ['0112345678', 'Số điện thoại phải là số di động Việt Nam 10 chữ số (đầu 03, 05, 07, 08, 09)'],
    ['09123456789', 'Số điện thoại phải là số di động Việt Nam 10 chữ số (đầu 03, 05, 07, 08, 09)'],
    ['091234567a', 'Số điện thoại phải là số di động Việt Nam 10 chữ số (đầu 03, 05, 07, 08, 09)'],
  ])('từ chối %j', (value, message) => {
    expect(validateCreateFacilityField('phone', value)).toBe(message);
  });

  it.each([
    '0912345678',
    '+84 912-345-678',
    '84912345678',
    '+84912345678',
    '0312345678',
    '0512345678',
    '0712345678',
    '0812345678',
  ])('chấp nhận %j', (value) => {
    expect(validateCreateFacilityField('phone', value)).toBeNull();
  });
});

describe('validateCreateFacilityField – address', () => {
  it('bắt buộc và phải có chữ cái', () => {
    expect(validateCreateFacilityField('address', '')).toBe(
      'Địa chỉ trụ sở không được để trống',
    );
    expect(validateCreateFacilityField('address', '123 456 789')).toBe(
      'Địa chỉ trụ sở không được chỉ gồm chữ số (phải có tên đường/khu vực)',
    );
  });

  it('giới hạn tối đa 500 ký tự', () => {
    const max = `Số 1 ${'A'.repeat(ADDRESS_MAX_LENGTH - 5)}`;
    expect([...max].length).toBe(ADDRESS_MAX_LENGTH);
    expect(validateCreateFacilityField('address', max)).toBeNull();
    expect(validateCreateFacilityField('address', `${max}A`)).toBe(
      'Địa chỉ trụ sở tối đa 500 ký tự',
    );
  });

  it('chấp nhận địa chỉ tiếng Việt có số nhà', () => {
    expect(
      validateCreateFacilityField('address', 'Số 10 Phố Huế, Hai Bà Trưng, Hà Nội'),
    ).toBeNull();
  });
});

describe('validateCreateFacilityForm', () => {
  it('trả đủ lỗi cho 8 trường khi form rỗng', () => {
    const errors = validateCreateFacilityForm({
      facilityName: '',
      facilityTierId: '',
      representativeName: '',
      email: '',
      phone: '',
      provinceName: '',
      wardName: '',
      address: '',
    });
    expect(Object.keys(errors).sort()).toEqual(
      [
        'address',
        'email',
        'facilityName',
        'facilityTierId',
        'phone',
        'provinceName',
        'wardName',
        'representativeName',
      ].sort(),
    );
  });

  it('trả object rỗng với form hợp lệ (kể cả khi còn khoảng trắng đầu/cuối)', () => {
    expect(
      validateCreateFacilityForm({
        ...VALID_FORM,
        facilityName: `  ${VALID_FORM.facilityName}  `,
        email: ` ${VALID_FORM.email} `,
      }),
    ).toEqual({});
  });
});

describe('mapCreateFacilityApiError', () => {
  it('ưu tiên invalidParams của BE (ApiError.details) để gắn lỗi inline đúng trường', () => {
    const error = new ApiError('Conflict', 409, {
      error: {
        errorCode: 'EMAIL_ALREADY_EXISTS',
        invalidParams: [
          {
            field: 'email',
            message: 'Email này đã được sử dụng cho tài khoản khác',
          },
        ],
      },
    });
    const mapped = mapCreateFacilityApiError(error);
    expect(mapped.fieldErrors).toEqual({
      email: 'Email này đã được sử dụng cho tài khoản khác',
    });
    expect(mapped.globalMessage).toBeNull();
  });

  it('fallback theo errorCode khi BE không trả invalidParams', () => {
    const mapped = mapCreateFacilityApiError(
      new ApiError('Conflict', 409, {
        error: { errorCode: 'PHONE_ALREADY_EXISTS' },
      }),
    );
    expect(mapped.fieldErrors.phone).toBe(
      'Số điện thoại này đã được sử dụng cho tài khoản khác',
    );
    expect(mapped.globalMessage).toBeNull();
  });

  it('409 không xác định trường → thông báo chung', () => {
    const mapped = mapCreateFacilityApiError(new ApiError('Conflict', 409, {}));
    expect(mapped.fieldErrors).toEqual({});
    expect(mapped.globalMessage).toBe(
      'Dữ liệu này đã tồn tại trên hệ thống. Vui lòng kiểm tra lại.',
    );
  });

  it('422 → thông báo kiểm tra lại các trường', () => {
    const mapped = mapCreateFacilityApiError(
      new ApiError('Unprocessable', 422, {}),
    );
    expect(mapped.fieldErrors).toEqual({});
    expect(mapped.globalMessage).toBe(
      'Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại các trường thông tin.',
    );
  });

  it('lỗi khác → thông báo chung thân thiện', () => {
    const mapped = mapCreateFacilityApiError(new ApiError('Server', 500, {}));
    expect(mapped.fieldErrors).toEqual({});
    expect(mapped.globalMessage).toBe(
      'Không thể khởi tạo tài khoản Cơ sở Y tế. Vui lòng thử lại sau.',
    );
  });
});
