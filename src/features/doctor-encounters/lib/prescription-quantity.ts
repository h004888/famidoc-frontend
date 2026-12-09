export const SESSION_OPTIONS = ['Sáng', 'Trưa', 'Chiều', 'Tối'] as const;

export function parseSessionsFromFrequency(frequency: string): string[] {
  const normalized = frequency.trim().toLowerCase();
  if (!normalized) return [];
  return SESSION_OPTIONS.filter((session) =>
    normalized.includes(session.toLowerCase()),
  );
}

export function parseFrequencyAndNote(rawFrequency: string): {
  frequency: string;
  usageNote: string;
} {
  const sepIndex = rawFrequency.indexOf(' — ');
  if (sepIndex === -1) {
    return { frequency: rawFrequency, usageNote: '' };
  }
  return {
    frequency: rawFrequency.slice(0, sepIndex).trim(),
    usageNote: rawFrequency.slice(sepIndex + 3).trim(),
  };
}

export function isNegativeDoseText(dosage: string): boolean {
  return /^\s*-/.test(dosage);
}

export function parseDoseAmount(dosage: string): number | null {
  const raw = dosage.trim();
  if (!raw) return null;
  const fractionMatch = raw.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (fractionMatch) {
    const num = Number(fractionMatch[1]);
    const den = Number(fractionMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return num / den;
    }
  }
  const numMatch = raw.match(/^(\d+(?:[.,]\d+)?)/);
  if (!numMatch) return null;
  const val = Number(numMatch[1].replace(',', '.'));
  return Number.isFinite(val) && val > 0 ? val : null;
}

export function calcTotalQuantity(input: {
  dosage: string;
  timesPerDay: number;
  durationDays: number;
}): number | null {
  const dose = parseDoseAmount(input.dosage);
  if (dose === null) return null;
  if (!Number.isFinite(input.timesPerDay) || input.timesPerDay <= 0) return null;
  if (!Number.isFinite(input.durationDays) || input.durationDays <= 0) return null;
  return Math.ceil(dose * input.timesPerDay * input.durationDays);
}
