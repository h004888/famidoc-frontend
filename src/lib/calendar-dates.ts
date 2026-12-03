/**
 * Tiện ích lịch dùng chung cho các màn lịch khám (gia đình, bác sĩ, đặt lịch video).
 * Ngày được biểu diễn dạng chuỗi ISO `YYYY-MM-DD` theo giờ địa phương của trình duyệt.
 */

export interface CalendarDayCell {
  iso: string;
  dayNumber: number;
  isCurrentMonth: boolean;
}

export interface CalendarWeekDay {
  iso: string;
  dayLabel: string;
  shortDate: string;
}

function toIsoDate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Parse ngày ISO; ngày không hợp lệ thì dùng thời điểm hiện tại. */
function parseAnchorDate(anchorIso: string): Date {
  const base = new Date(`${anchorIso}T00:00:00`);
  return Number.isNaN(base.getTime()) ? new Date() : base;
}

/** `YYYY-MM-DD` → `DD/MM/YYYY`; chuỗi sai định dạng được trả nguyên. */
export function formatVnDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [yyyy, mm, dd] = isoDate.split('-');
  return `${dd}/${mm}/${yyyy}`;
}

/** Ca sáng (trước 12h) hoặc ca chiều theo giờ `HH:mm`. */
export function getSessionBucket(time: string): 'morning' | 'afternoon' {
  const hour = Number.parseInt(time.split(':')[0] || '8', 10);
  if (!Number.isFinite(hour) || hour < 12) return 'morning';
  return 'afternoon';
}

/** 7 ngày của tuần chứa `anchorIso`, bắt đầu từ Chủ nhật. */
export function getSundayWeekDays(anchorIso: string): CalendarWeekDay[] {
  const safe = parseAnchorDate(anchorIso);
  const sunday = new Date(safe);
  sunday.setDate(safe.getDate() - safe.getDay());
  const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return labels.map((dayLabel, idx) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + idx);
    const iso = toIsoDate(d);
    const [, mm, dd] = iso.split('-');
    return { iso, dayLabel, shortDate: `${dd}/${mm}` };
  });
}

/** Các ô lưới tháng (đủ tuần, bắt đầu Chủ nhật) cho tháng chứa `anchorIso`. */
export function getMonthGridDays(anchorIso: string): CalendarDayCell[] {
  const safe = parseAnchorDate(anchorIso);
  const year = safe.getFullYear();
  const month = safe.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const lastOfMonth = new Date(year, month + 1, 0);
  const startOffset = firstOfMonth.getDay(); // 0 = Chủ nhật
  const totalCells = Math.ceil((startOffset + lastOfMonth.getDate()) / 7) * 7;

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(year, month, 1 - startOffset + i);
    cells.push({
      iso: toIsoDate(d),
      dayNumber: d.getDate(),
      isCurrentMonth: d.getMonth() === month,
    });
  }
  return cells;
}

export function formatMonthYearLabel(anchorIso: string): string {
  const safe = parseAnchorDate(anchorIso);
  return `Tháng ${safe.getMonth() + 1}, ${safe.getFullYear()}`;
}

/** Dịch ngày ISO theo số tháng rồi số ngày. */
export function shiftIsoDate(anchorIso: string, deltaDays: number, deltaMonths = 0): string {
  const safe = parseAnchorDate(anchorIso);
  if (deltaMonths !== 0) safe.setMonth(safe.getMonth() + deltaMonths);
  if (deltaDays !== 0) safe.setDate(safe.getDate() + deltaDays);
  return toIsoDate(safe);
}
