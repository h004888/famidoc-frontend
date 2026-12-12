/**
 * Trả về chuỗi ngày YYYY-MM-DD hiện tại theo múi giờ Việt Nam (UTC+7).
 */
export function getTodayInVietnamYmd(now: Date = new Date()): string {
  const vnTime = new Date(now.getTime() + 7 * 3600 * 1000);
  const year = vnTime.getUTCFullYear();
  const month = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vnTime.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Kiểm tra chuỗi ngày YYYY-MM-DD có hợp lệ và không lớn hơn ngày hôm nay tại Việt Nam (UTC+7).
 */
export function isValidPastOrTodayVietnamDate(
  rawDate: string,
  now: Date = new Date(),
): boolean {
  const trimmed = rawDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return false;
  }
  return trimmed <= getTodayInVietnamYmd(now);
}

/** Tự chèn dấu "/" khi gõ ngày dạng dd/mm/yyyy (chỉ giữ tối đa 8 chữ số). */
export function formatVnDateMask(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** dd/mm/yyyy (hoặc YYYY-MM-DD) → YYYY-MM-DD; trả null nếu không phải ngày có thật. */
export function parseVnDateInputToIso(raw: string): string | null {
  const trimmed = raw.trim();
  let year: number;
  let month: number;
  let day: number;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dmy) {
    day = Number(dmy[1]);
    month = Number(dmy[2]);
    year = Number(dmy[3]);
  } else if (ymd) {
    year = Number(ymd[1]);
    month = Number(ymd[2]);
    day = Number(ymd[3]);
  } else {
    return null;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** YYYY-MM-DD (hoặc chuỗi ISO đầy đủ) → dd/mm/yyyy theo lịch Việt Nam. */
export function formatIsoToVnDate(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  const [y, m, d] = getTodayInVietnamYmd(parsed).split('-');
  return `${d}/${m}/${y}`;
}
