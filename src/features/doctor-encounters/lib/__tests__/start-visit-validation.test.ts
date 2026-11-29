import { describe, expect, it } from 'vitest';
import { validateStartVisit } from '../start-visit-validation';

const baseValid = {
  visitAddress: '123 Nguyễn Trãi, Q.1',
  primaryInformant: 'Nguyễn Văn An',
  otherInformantName: '',
  otherInformantRelation: '',
  members: [{ id: 'p1' }, { id: 'p2' }],
  attendanceMap: {
    p1: { attendanceStatus: 'PRESENT' as const, absenceReason: '' },
    p2: { attendanceStatus: 'PRESENT' as const, absenceReason: '' },
  },
};

describe('validateStartVisit', () => {
  it('trả lỗi khi thiếu địa điểm khám', () => {
    expect(validateStartVisit({ ...baseValid, visitAddress: '   ' })).toMatchObject({
      visitAddress: 'Vui lòng nhập địa điểm khám.',
    });
  });

  it('trả lỗi khi chưa chọn người cung cấp thông tin chính', () => {
    expect(validateStartVisit({ ...baseValid, primaryInformant: '' })).toMatchObject({
      primaryInformant: 'Vui lòng chọn người cung cấp thông tin chính.',
    });
  });

  it('trả lỗi khi chọn OTHER mà thiếu họ tên hoặc quan hệ', () => {
    expect(
      validateStartVisit({
        ...baseValid,
        primaryInformant: 'OTHER',
        otherInformantName: '',
        otherInformantRelation: '',
      }),
    ).toMatchObject({
      otherInformantName: 'Vui lòng nhập họ tên người cung cấp thông tin.',
      otherInformantRelation: 'Vui lòng nhập quan hệ với người bệnh.',
    });
  });

  it('trả lỗi khi tất cả thành viên đều ABSENT', () => {
    expect(
      validateStartVisit({
        ...baseValid,
        attendanceMap: {
          p1: { attendanceStatus: 'ABSENT', absenceReason: 'Đi công tác' },
          p2: { attendanceStatus: 'ABSENT', absenceReason: 'Đi học' },
        },
      }),
    ).toMatchObject({
      participants: 'Cần ít nhất 1 thành viên có mặt.',
    });
  });

  it('trả lỗi cho từng thành viên ABSENT thiếu lý do', () => {
    expect(
      validateStartVisit({
        ...baseValid,
        attendanceMap: {
          p1: { attendanceStatus: 'PRESENT', absenceReason: '' },
          p2: { attendanceStatus: 'ABSENT', absenceReason: '' },
        },
      }),
    ).toMatchObject({
      'absenceReason.p2': 'Vui lòng ghi lý do vắng mặt.',
    });
  });

  it('trả {} khi form hợp lệ', () => {
    expect(validateStartVisit(baseValid)).toEqual({});
  });
});
