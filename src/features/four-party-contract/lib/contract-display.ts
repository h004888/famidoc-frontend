import type { FourPartyContract } from '../schemas/contract.schema';

/** Số bên ký trong hợp đồng 4 bên (gia đình, cơ sở, bác sĩ, nền tảng). */
export const TOTAL_PARTIES = 4;

export function countSignedParties(contract: FourPartyContract): number {
  const sigs = contract.signatures;
  if (!sigs) return 0;
  return [sigs.family, sigs.facility, sigs.doctor, sigs.platform].filter(Boolean)
    .length;
}

/** Định dạng thời điểm ký `dd/MM/yyyy HH:mm`; trả `null` khi thiếu hoặc không hợp lệ. */
export function formatSignedDateTime(value?: string): string | null {
  if (!value) return null;
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return null;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

export function formatCurrencyVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount);
}

/** Định dạng ngày `dd/MM/yyyy`; trả `—` khi thiếu hoặc không hợp lệ. */
export function formatShortDate(value?: string): string {
  if (!value) return '—';
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(ts));
}
