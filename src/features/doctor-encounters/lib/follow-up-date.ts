const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoUtc(iso?: string | null): Date | null {
  if (!iso) return null;
  const datePart = String(iso).slice(0, 10);
  const m = datePart.match(ISO_DATE_RE);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isFinite(d.getTime()) ? d : null;
}

export function addDaysToIsoDate(baseIso: string, days: number): string {
  const d = parseIsoUtc(baseIso);
  if (!d || !Number.isFinite(days)) return '';
  const next = new Date(d.getTime() + days * 24 * 60 * 60 * 1000);
  return next.toISOString().slice(0, 10);
}

export function diffDaysIsoDate(fromIso: string, toIso: string): number | null {
  const from = parseIsoUtc(fromIso);
  const to = parseIsoUtc(toIso);
  if (!from || !to) return null;
  const diff = Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
  return diff >= 0 ? diff : null;
}
