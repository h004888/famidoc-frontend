export type SlotWindow = 'MORNING' | 'AFTERNOON' | 'EVENING';

export interface SlotWindowMeta {
  key: SlotWindow;
  /** Nhãn đầy đủ dùng trong UI: "Khung Sáng (08:00 - 11:30)". */
  label: string;
  /** Nhãn ngắn cho câu thông báo: "Sáng" | "Chiều" | "Tối". */
  shortLabel: string;
  emoji: string;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
}

/** Nguồn duy nhất phía frontend cho biên giờ 3 khung (khớp backend). */
export const SLOT_WINDOWS: Record<SlotWindow, SlotWindowMeta> = {
  MORNING: {
    key: 'MORNING',
    label: 'Khung Sáng (08:00 - 11:30)',
    shortLabel: 'Sáng',
    emoji: '☀',
    startTime: '08:00',
    endTime: '11:30',
    startMinutes: 8 * 60,
    endMinutes: 11 * 60 + 30,
  },
  AFTERNOON: {
    key: 'AFTERNOON',
    label: 'Khung Chiều (13:30 - 17:30)',
    shortLabel: 'Chiều',
    emoji: '🌤',
    startTime: '13:30',
    endTime: '17:30',
    startMinutes: 13 * 60 + 30,
    endMinutes: 17 * 60 + 30,
  },
  EVENING: {
    key: 'EVENING',
    label: 'Khung Tối (19:00 - 22:00)',
    shortLabel: 'Tối',
    emoji: '🌙',
    startTime: '19:00',
    endTime: '22:00',
    startMinutes: 19 * 60,
    endMinutes: 22 * 60,
  },
};

/** Khung dành cho Tư vấn Video (ad-hoc). */
export const VIDEO_SLOT_WINDOWS: readonly SlotWindow[] = [
  'MORNING',
  'AFTERNOON',
  'EVENING',
];

/** Khung dành cho Khám tại nhà / lịch định kỳ (không có ca Tối). */
export const HOME_VISIT_SLOTS: readonly SlotWindow[] = ['MORNING', 'AFTERNOON'];

export const VIDEO_SAME_DAY_CUTOFF_BEFORE_END_MINUTES = 120;

export function isSlotWindow(value: unknown): value is SlotWindow {
  return (
    value === 'MORNING' || value === 'AFTERNOON' || value === 'EVENING'
  );
}

export function getSlotWindowMeta(
  slot: SlotWindow | string | null | undefined,
): SlotWindowMeta {
  const normalized = String(slot ?? '').trim().toUpperCase();
  return isSlotWindow(normalized)
    ? SLOT_WINDOWS[normalized]
    : SLOT_WINDOWS.AFTERNOON;
}

export function formatSlotWindowLabel(
  slot: SlotWindow | string | null | undefined,
): string {
  return getSlotWindowMeta(slot).label;
}

export function formatSlotWindowShortLabel(
  slot: SlotWindow | string | null | undefined,
): string {
  return getSlotWindowMeta(slot).shortLabel;
}

/** Chuyển "HH:mm", "HH:mm:ss" hoặc ISO time sang số phút trong ngày. */
export function getTimeMinutes(time: string | null | undefined): number {
  if (!time) return 8 * 60;
  const hhmm = time.includes('T') ? time.slice(11, 16) : time;
  const parts = hhmm.split(':').map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

/** Chia ngày thành Sáng (<12:00), Chiều (<18:00) và Tối (>=18:00). */
export function mapTimeToSlotWindow(
  time: string | null | undefined,
): SlotWindow {
  const minutes = getTimeMinutes(time);
  if (minutes < 12 * 60) return 'MORNING';
  if (minutes < 18 * 60) return 'AFTERNOON';
  return 'EVENING';
}

/** Giờ đặt muộn nhất trong ngày cho một khung (Tối chốt 22:00 - 120' = 20:00). */
export function getSameDayCutoffMinutes(slot: SlotWindow): number {
  return SLOT_WINDOWS[slot].endMinutes - VIDEO_SAME_DAY_CUTOFF_BEFORE_END_MINUTES;
}

/** Mốc bắt đầu muộn nhất của ca 30' trong khung (giữ đúng hành vi đặt trong ngày). */
export function getLastStartMinutes(slot: SlotWindow): number {
  switch (slot) {
    case 'MORNING':
      return 11 * 60 + 30;
    case 'EVENING':
      return 20 * 60;
    default:
      return 17 * 60;
  }
}
