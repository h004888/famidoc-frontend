
/**
 * Extract YYYY-MM-DD from an ISO date string or Date-like value (stored in UTC date-only format by backend).
 */
export function extractEncounterDateIso(raw?: string | null): string {
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw.slice(0, 10);
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/**
 * Extract HH:mm from a backend time string (e.g. "1970-01-01T09:00:00.000Z" or "09:00:00" or "09:00").
 * Backend stores wall-clock time inside UTC hours/minutes, so we read slices 11..16 of ISO strings.
 */
export function extractEncounterTimeHm(raw?: string | null): string {
  if (!raw) return '';
  const hhmmMatch = /^(\d{2}:\d{2})/.exec(raw.trim());
  if (hhmmMatch) return hhmmMatch[1];
  const isoTimeMatch = /T(\d{2}:\d{2})/.exec(raw);
  if (isoTimeMatch) return isoTimeMatch[1];
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(11, 16);
}

/**
 * Format YYYY-MM-DD (or ISO string) into Vietnamese DD/MM/YYYY for UI display.
 */
export function formatEncounterDateVi(raw?: string | null): string {
  const iso = extractEncounterDateIso(raw);
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
