import type { ComplaintStatus } from '@/lib/api';

export interface DoctorEncounterReview {
  id: string;
  encounterDate: string;
  encounterType: 'home_visit' | 'telehealth';
  doctorName: string;
  doctorAvatar: string;
  hospital: string;
  memberTreated: string;
  status: 'reviewed' | 'pending';
  overallRating?: number;
  expertiseRating?: number;
  mannerRating?: number;
  punctualityRating?: number;
  reviewComment?: string;
  reviewedAt?: string;
}

export const COMPLAINT_STATUS_STYLES: Record<ComplaintStatus, string> = {
  SUBMITTED: 'border-amber-300 bg-amber-50 text-amber-900',
  INVESTIGATING: 'border-blue-300 bg-blue-50 text-blue-900',
  RESOLVED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  CLOSED: 'border-slate-300 bg-slate-100 text-slate-700',
};

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatComplaintDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? dateFormat.format(parsed) : value;
}

export function isAllowedEvidenceFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return (
    mime === 'application/pdf' ||
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    name.endsWith('.pdf') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg')
  );
}

export function evidenceFileNameFromKey(key: string): string {
  const parts = key.split('/');
  return parts[parts.length - 1] || key;
}

const APPEAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function isWithinAppealWindow(resolvedAt?: string | null): boolean {
  if (!resolvedAt) return true;
  const parsed = Date.parse(resolvedAt);
  if (!Number.isFinite(parsed)) return true;
  return Date.now() - parsed <= APPEAL_WINDOW_MS;
}
