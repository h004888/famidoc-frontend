export type VisitStep = 'start' | 'exam' | 'prescription' | 'finalize' | 'complete';

export interface ResolveVisitStepInput {
  encounterStatus: string;
  hasHomeEnvironment: boolean;
  finalizedCount: number;
  presentCount: number;
  hasPrescriptionPending: boolean;
  doctorCompletedAt?: string | null;
}

export function resolveVisitStep(input: ResolveVisitStepInput): VisitStep {
  const status = String(input.encounterStatus || '').toUpperCase();
  if (
    Boolean(input.doctorCompletedAt) ||
    status === 'COMPLETED' ||
    status === 'WRAP_UP'
  ) {
    return 'complete';
  }
  if (!input.hasHomeEnvironment && status === 'CONFIRMED') {
    return 'start';
  }
  if (input.presentCount > 0 && input.finalizedCount >= input.presentCount) {
    if (input.hasPrescriptionPending) return 'prescription';
    return 'finalize';
  }
  if (status === 'IN_PROGRESS' || status === 'PENDING_RECORD') {
    return input.hasHomeEnvironment ? 'exam' : 'start';
  }
  return 'exam';
}

const VIETNAM_TIME_OFFSET_MS = 7 * 60 * 60 * 1000;

export function isVisitDayReached(
  scheduledDate?: string | null,
  now: Date = new Date(),
): boolean {
  if (!scheduledDate) return false;
  const scheduledKey = String(scheduledDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledKey)) return false;
  const vnTodayKey = new Date(now.getTime() + VIETNAM_TIME_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
  return vnTodayKey >= scheduledKey;
}
