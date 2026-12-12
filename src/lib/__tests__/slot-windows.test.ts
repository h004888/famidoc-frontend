import { describe, expect, it } from 'vitest';
import {
  HOME_VISIT_SLOTS,
  SLOT_WINDOWS,
  VIDEO_SLOT_WINDOWS,
  formatSlotWindowLabel,
  formatSlotWindowShortLabel,
  getLastStartMinutes,
  getSameDayCutoffMinutes,
  mapTimeToSlotWindow,
} from '../slot-windows';

describe('slot-windows', () => {
  it('khung Tối chạy 19:00 - 22:00 với nhãn tiếng Việt', () => {
    expect(SLOT_WINDOWS.EVENING.startTime).toBe('19:00');
    expect(SLOT_WINDOWS.EVENING.endTime).toBe('22:00');
    expect(SLOT_WINDOWS.EVENING.startMinutes).toBe(19 * 60);
    expect(SLOT_WINDOWS.EVENING.endMinutes).toBe(22 * 60);
    expect(formatSlotWindowLabel('EVENING')).toBe('Khung Tối (19:00 - 22:00)');
    expect(formatSlotWindowShortLabel('EVENING')).toBe('Tối');
  });

  it('map giờ sang khung với mốc 12:00 và 18:00', () => {
    expect(mapTimeToSlotWindow('08:30')).toBe('MORNING');
    expect(mapTimeToSlotWindow('11:59:00')).toBe('MORNING');
    expect(mapTimeToSlotWindow('13:45')).toBe('AFTERNOON');
    expect(mapTimeToSlotWindow('17:59')).toBe('AFTERNOON');
    expect(mapTimeToSlotWindow('18:30')).toBe('EVENING');
    expect(mapTimeToSlotWindow('19:00')).toBe('EVENING');
    expect(mapTimeToSlotWindow(null)).toBe('MORNING');
  });

  it('Khám tại nhà chỉ dùng 2 khung, Tư vấn Video dùng 3 khung', () => {
    expect(HOME_VISIT_SLOTS).toEqual(['MORNING', 'AFTERNOON']);
    expect(HOME_VISIT_SLOTS).not.toContain('EVENING');
    expect(VIDEO_SLOT_WINDOWS).toEqual(['MORNING', 'AFTERNOON', 'EVENING']);
  });

  it('chốt đặt trong ngày của ca Tối là 20:00', () => {
    expect(getSameDayCutoffMinutes('EVENING')).toBe(20 * 60);
    expect(getLastStartMinutes('EVENING')).toBe(20 * 60);
    expect(getLastStartMinutes('MORNING')).toBe(11 * 60 + 30);
    expect(getLastStartMinutes('AFTERNOON')).toBe(17 * 60);
  });
});
