// Ngày 22 hằng tháng: chốt số liệu và lập bảng quyết toán cho tháng trước.
export const SETTLEMENT_RELEASE_DAY = 22;
// Ngày 25 hằng tháng: Admin thực hiện chi trả cho CSYT.
export const SETTLEMENT_PAYOUT_DAY = 25;

export function getSettlementReleaseDateParts(year: number, month: number) {
  const releaseYear = month === 12 ? year + 1 : year;
  const releaseMonth = month === 12 ? 1 : month + 1;
  return {
    year: releaseYear,
    month: releaseMonth,
    day: SETTLEMENT_RELEASE_DAY,
  };
}

export function formatSettlementReleaseDateVi(
  year: number,
  month: number,
): string {
  const { year: releaseYear, month: releaseMonth, day } =
    getSettlementReleaseDateParts(year, month);
  return `${String(day).padStart(2, '0')}/${String(releaseMonth).padStart(2, '0')}/${releaseYear}`;
}

export function isSettlementPeriodEligible(
  year: number,
  month: number,
  now = new Date(),
): boolean {
  const vnNow = new Date(now.getTime() + 7 * 3_600_000);
  const currentIndex = vnNow.getUTCFullYear() * 12 + (vnNow.getUTCMonth() + 1);
  const release = getSettlementReleaseDateParts(year, month);
  const releaseIndex = release.year * 12 + release.month;
  if (currentIndex > releaseIndex) return true;
  if (currentIndex < releaseIndex) return false;
  return vnNow.getUTCDate() >= release.day;
}
