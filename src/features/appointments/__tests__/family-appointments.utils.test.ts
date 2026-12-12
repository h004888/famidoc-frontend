import { describe, expect, it } from 'vitest';
import { formatRescheduleScheduleText } from '../components/family-appointments.utils';

describe('family-appointments.utils — nhãn khung giờ', () => {
  it('ca Khám tại nhà buổi tối dùng nhãn Khung Tối 19:00 - 22:00', () => {
    const text = formatRescheduleScheduleText({
      encounterType: 'HOME_VISIT',
      date: '2026-12-15',
      time: '19:30',
    });
    expect(text).toBe('Khung Tối (19:00 - 22:00) · 15/12/2026');
  });

  it('giữ nhãn Sáng/Chiều cho Khám tại nhà', () => {
    expect(
      formatRescheduleScheduleText({
        encounterType: 'HOME_VISIT',
        date: '2026-12-15',
        time: '08:30',
      }),
    ).toBe('Khung Sáng (08:00 - 11:30) · 15/12/2026');
    expect(
      formatRescheduleScheduleText({
        encounterType: 'HOME_VISIT',
        date: '2026-12-15',
        time: '14:30',
      }),
    ).toBe('Khung Chiều (13:30 - 17:30) · 15/12/2026');
  });

  it('Tư vấn Video vẫn hiển thị giờ cụ thể', () => {
    expect(
      formatRescheduleScheduleText({
        encounterType: 'TELEHEALTH',
        date: '2026-12-15',
        time: '19:30',
      }),
    ).toBe('lúc 19:30 ngày 15/12/2026');
  });
});
