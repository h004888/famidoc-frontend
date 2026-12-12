import type { EncounterItem } from '@/lib/api/encounters.api';
import {
  SLOT_WINDOWS,
  mapTimeToSlotWindow,
  type SlotWindow,
} from '@/lib/slot-windows';

function resolveSlotWindow(
  slotWindow?: string | null,
  time?: string | null,
): SlotWindow {
  const normalized = String(slotWindow ?? '').trim().toUpperCase();
  if (
    normalized === 'MORNING' ||
    normalized === 'AFTERNOON' ||
    normalized === 'EVENING'
  ) {
    return normalized;
  }
  return mapTimeToSlotWindow(time ?? '08:00');
}

export type ReconciledEncounterStatus =
  | 'UPCOMING'
  | 'ACTIVE'
  | 'PENDING_RECORD'
  | 'COMPLETED'
  | 'DISPUTED'
  | 'NO_SHOW'
  | 'CANCELLED';

export interface DualLaneState {
  reconciledStatus: ReconciledEncounterStatus;
  familyConfirmed: boolean;
  familyReportedNoShow: boolean;
  doctorFinalizedCount: number;
  doctorDraftCount: number;
  hasFinalizedRecord: boolean;
  isOverdue: boolean;
  remainingRecordHours: number | null;
  autoClosedByTimeout: boolean;
  allowReview: boolean;
  autoCloseLocked: boolean;
  familyStatusLabel: string;
  doctorStatusLabel: string;
}

export interface FamilyStepperStep {
  key: 'scheduled' | 'visit' | 'result';
  label: string;
  status: 'done' | 'current' | 'upcoming';
}

function normalizeDateKey(dateStr?: string | null): string {
  if (!dateStr) return '';
  const match = String(dateStr).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function getVnDateKey(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function formatEncounterTime(scheduledTime?: string | null): string {
  if (!scheduledTime) return '—';
  const raw = String(scheduledTime).trim();
  if (!raw) return '—';
  const isoMatch = raw.match(/T(\d{2}):(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}:${isoMatch[2]}`;
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (match) return `${match[1].padStart(2, '0')}:${match[2]}`;
  return raw.slice(0, 5) || '—';
}

export function parseVnEncounterStart(
  scheduledDate?: string | null,
  scheduledTime?: string | null,
): Date | null {
  const dateKey = normalizeDateKey(scheduledDate);
  if (!dateKey) return null;
  const timeMatch = String(scheduledTime ?? '08:00').match(/(\d{1,2}):(\d{2})/);
  const hh = timeMatch ? timeMatch[1].padStart(2, '0') : '08';
  const mm = timeMatch ? timeMatch[2].padStart(2, '0') : '00';
  const parsed = new Date(`${dateKey}T${hh}:${mm}:00+07:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const DEFAULT_TELEHEALTH_JOIN_EARLY_MINUTES = 30;
const TELEHEALTH_JOIN_LATE_MINUTES = 120;

function readTelehealthEarlyMinutes(): number {
  const raw = process.env.NEXT_PUBLIC_TELEHEALTH_JOIN_EARLY_MINUTES;
  if (raw !== undefined && raw.trim() !== '') {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return DEFAULT_TELEHEALTH_JOIN_EARLY_MINUTES;
}

export function getTelehealthRoomOpenAt(
  encounter: Pick<
    EncounterItem,
    'encounterType' | 'encounterStatus' | 'scheduledDate' | 'scheduledTime'
  >,
): Date | null {
  const type = String(encounter.encounterType || '').toUpperCase();
  if (type !== 'TELEHEALTH' && type !== 'TELEMEDICINE') return null;
  if (String(encounter.encounterStatus || '').toUpperCase() !== 'CONFIRMED') {
    return null;
  }
  const start = parseVnEncounterStart(
    encounter.scheduledDate,
    encounter.scheduledTime,
  );
  if (!start) return null;
  return new Date(start.getTime() - readTelehealthEarlyMinutes() * 60 * 1000);
}

export function isTelehealthRoomOpenYet(
  encounter: Pick<
    EncounterItem,
    'encounterType' | 'encounterStatus' | 'scheduledDate' | 'scheduledTime'
  >,
  now: Date = new Date(),
): boolean {
  const openAt = getTelehealthRoomOpenAt(encounter);
  if (!openAt) return true;
  return now.getTime() >= openAt.getTime();
}

export function formatTelehealthOpenAtText(openAt: Date): string {
  const time = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  }).format(openAt);
  const date = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(openAt);
  return `${time} ngày ${date}`;
}

export function isTelehealthJoinWindowExpired(
  encounter: Pick<
    EncounterItem,
    'encounterType' | 'encounterStatus' | 'scheduledDate' | 'scheduledTime'
  >,
  now: Date = new Date(),
): boolean {
  const type = String(encounter.encounterType || '').toUpperCase();
  if (type !== 'TELEHEALTH' && type !== 'TELEMEDICINE') return false;
  if (String(encounter.encounterStatus || '').toUpperCase() !== 'CONFIRMED') {
    return false;
  }
  const start = parseVnEncounterStart(
    encounter.scheduledDate,
    encounter.scheduledTime,
  );
  if (!start) return false;
  return now.getTime() > start.getTime() + TELEHEALTH_JOIN_LATE_MINUTES * 60 * 1000;
}

export function canEnterTelehealthRoom(
  encounter: Pick<
    EncounterItem,
    'encounterType' | 'encounterStatus' | 'scheduledDate' | 'scheduledTime'
  >,
  now: Date = new Date(),
): boolean {
  const type = String(encounter.encounterType || '').toUpperCase();
  if (type !== 'TELEHEALTH' && type !== 'TELEMEDICINE') return false;
  const status = String(encounter.encounterStatus || '').toUpperCase();
  if (status === 'IN_PROGRESS') return true;
  if (status !== 'CONFIRMED') return false;
  return !isTelehealthJoinWindowExpired(encounter, now);
}

/**
 * Gia đình đang chờ bác sĩ mở phòng Tư vấn Video:
 * chỉ áp dụng cho ca TELEHEALTH đang CONFIRMED và chưa ghi nhận doctorJoinedAt.
 */
export function isWaitingDoctorToOpenTelehealth(
  encounter: Pick<EncounterItem, 'encounterType' | 'encounterStatus' | 'telehealthSession'>,
): boolean {
  const type = String(encounter.encounterType || '').toUpperCase();
  if (type !== 'TELEHEALTH' && type !== 'TELEMEDICINE') return false;
  const status = String(encounter.encounterStatus || '').toUpperCase();
  if (status !== 'CONFIRMED') return false;
  return !encounter.telehealthSession?.doctorJoinedAt;
}

export function getVideoSessionWindowEndMs(
  encounter: Pick<EncounterItem, 'scheduledDate' | 'scheduledTime' | 'slotWindow'>,
): number | null {
  const start = parseVnEncounterStart(encounter.scheduledDate, encounter.scheduledTime);
  const slotEndMs = getHomeVisitSessionEndMs(encounter);
  if (!start) return slotEndMs;
  const joinEndMs = start.getTime() + TELEHEALTH_JOIN_LATE_MINUTES * 60 * 1000;
  return slotEndMs !== null ? Math.max(slotEndMs, joinEndMs) : joinEndMs;
}

/**
 * Gia đình chỉ được báo bác sĩ không đến Tư vấn Video khi đã quá cửa sổ mở phòng
 * mà ca vẫn CONFIRMED và chưa ghi nhận doctorJoinedAt.
 */
export function canFamilyReportVideoDoctorAbsent(
  encounter: Pick<
    EncounterItem,
    'encounterType' | 'encounterStatus' | 'scheduledDate' | 'scheduledTime' | 'slotWindow' | 'telehealthSession'
  >,
  now: Date = new Date(),
): boolean {
  const type = String(encounter.encounterType || '').toUpperCase();
  if (type !== 'TELEHEALTH' && type !== 'TELEMEDICINE') return false;
  if (String(encounter.encounterStatus || '').toUpperCase() !== 'CONFIRMED') return false;
  if (encounter.telehealthSession?.doctorJoinedAt) return false;
  const windowEndMs = getVideoSessionWindowEndMs(encounter);
  if (windowEndMs === null) return false;
  return now.getTime() > windowEndMs;
}

export function isEncounterActiveToday(
  encounter: Pick<EncounterItem, 'scheduledDate' | 'encounterStatus'>,
  now: Date = new Date(),
): boolean {
  const status = String(encounter.encounterStatus || '').toUpperCase();
  if (
    status === 'CANCELLED' ||
    status === 'NO_SHOW' ||
    status === 'DISPUTED' ||
    status === 'COMPLETED'
  ) {
    return false;
  }
  const encounterDateKey = normalizeDateKey(encounter.scheduledDate);
  if (!encounterDateKey) return false;
  return encounterDateKey === getVnDateKey(now);
}

export function canFamilyConfirmAttendance(
  encounter: Pick<
    EncounterItem,
    'scheduledDate' | 'scheduledTime' | 'encounterStatus' | 'familyConfirmedArrivalAt' | 'sessionDeadlines'
  > & { encounterType?: string | null },
  now: Date = new Date(),
): boolean {
  if (encounter.encounterType && String(encounter.encounterType).toUpperCase() !== 'HOME_VISIT') {
    return false;
  }
  if (encounter.familyConfirmedArrivalAt) return false;
  const status = String(encounter.encounterStatus || '').toUpperCase();
  if (status !== 'CONFIRMED') {
    return false;
  }
  if (encounter.sessionDeadlines?.sessionStartAt) {
    const startMs = new Date(encounter.sessionDeadlines.sessionStartAt).getTime();
    if (!Number.isNaN(startMs)) {
      return now.getTime() >= startMs;
    }
  }
  const start = parseVnEncounterStart(encounter.scheduledDate, encounter.scheduledTime);
  if (!start) return false;
  return now.getTime() >= start.getTime();
}

export function getHomeVisitSessionEndMs(
  encounter: Pick<EncounterItem, 'scheduledDate' | 'scheduledTime' | 'slotWindow' | 'sessionDeadlines'>,
): number | null {
  if (encounter.sessionDeadlines?.sessionEndAt) {
    return new Date(encounter.sessionDeadlines.sessionEndAt).getTime();
  }
  const dateKey = normalizeDateKey(encounter.scheduledDate);
  if (!dateKey) return null;
  const sessionWindow = resolveSlotWindow(
    encounter.slotWindow,
    String(encounter.scheduledTime ?? '08:00'),
  );
  return new Date(
    `${dateKey}T${SLOT_WINDOWS[sessionWindow].endTime}:00+07:00`,
  ).getTime();
}

export function canFamilyReportDoctorAbsent(
  encounter: Pick<
    EncounterItem,
    | 'scheduledDate'
    | 'scheduledTime'
    | 'slotWindow'
    | 'sessionDeadlines'
    | 'encounterStatus'
    | 'familyConfirmedArrivalAt'
    | 'telehealthSession'
  > & { encounterType?: string | null },
  now: Date = new Date(),
): boolean {
  const type = String(encounter.encounterType || '').toUpperCase();
  if (type === 'TELEHEALTH' || type === 'TELEMEDICINE') {
    return canFamilyReportVideoDoctorAbsent(
      {
        ...encounter,
        encounterType: type,
      },
      now,
    );
  }
  if (!canFamilyConfirmAttendance(encounter, now)) return false;
  const sessionEndMs = getHomeVisitSessionEndMs(encounter);
  if (sessionEndMs === null) return false;
  return now.getTime() > sessionEndMs;
}

export interface DeriveDualLaneOptions {
  /**
   * Góc nhìn gia đình: ca Video đang WRAP_UP nhưng EMR đã chốt (bác sĩ đã gửi
   * lời dặn) được coi là hoàn tất. Mặc định false để bác sĩ/admin vẫn thấy ca
   * cần chốt.
   */
  treatWrapUpWithRecordAsCompleted?: boolean;
}

export function deriveDualLaneState(
  encounter: EncounterItem & { hasNoShowDispute?: boolean },
  now: Date = new Date(),
  options: DeriveDualLaneOptions = {},
): DualLaneState {
  const status = String(encounter.encounterStatus || '').toUpperCase();
  const isHomeVisit =
    !encounter.encounterType ||
    String(encounter.encounterType).toUpperCase() === 'HOME_VISIT';
  const clinicalEmrs = Array.isArray(encounter.clinicalEmrs) ? encounter.clinicalEmrs : [];
  const doctorFinalizedCount = clinicalEmrs.filter((e) => e.isFinalized).length;
  const doctorDraftCount = clinicalEmrs.filter((e) => !e.isFinalized).length;
  const sharedConsultNotes = Array.isArray(encounter.consultNotes)
    ? encounter.consultNotes
    : [];
  const hasSharedConsultNote = sharedConsultNotes.some((note) => note.sharedAt);
  const hasFinalizedRecord = isHomeVisit
    ? Boolean(encounter.doctorCompletedAt) || status === 'COMPLETED'
    : doctorFinalizedCount > 0 || status === 'COMPLETED';
  const familyConfirmed = Boolean(encounter.familyConfirmedArrivalAt);
  const isResolvedNoShow = status === 'NO_SHOW';
  const isActiveDispute =
    !isResolvedNoShow && (status === 'DISPUTED' || Boolean(encounter.hasNoShowDispute));
  const familyReportedNoShow = isResolvedNoShow || isActiveDispute;

  const dateKey = normalizeDateKey(encounter.scheduledDate);
  const sessionWindow = resolveSlotWindow(
    encounter.slotWindow,
    String(encounter.scheduledTime ?? '08:00'),
  );

  const sessionEndMs = encounter.sessionDeadlines?.sessionEndAt
    ? new Date(encounter.sessionDeadlines.sessionEndAt).getTime()
    : dateKey
      ? new Date(`${dateKey}T${SLOT_WINDOWS[sessionWindow].endTime}:00+07:00`).getTime()
      : null;

  const recordDeadlineMs = encounter.sessionDeadlines?.recordDeadlineAt
    ? new Date(encounter.sessionDeadlines.recordDeadlineAt).getTime()
    : dateKey
      ? new Date(`${dateKey}T23:59:59+07:00`).getTime()
      : null;

  const isOverdue =
    !hasFinalizedRecord &&
    status !== 'CANCELLED' &&
    !familyReportedNoShow &&
    (Boolean(encounter.recordOverdueAt) ||
      (recordDeadlineMs !== null && now.getTime() > recordDeadlineMs));

  const remainingRecordHours =
    recordDeadlineMs !== null
      ? Math.max(0, Math.ceil((recordDeadlineMs - now.getTime()) / (3600 * 1000)))
      : null;

  if (status === 'CANCELLED') {
    return {
      reconciledStatus: 'CANCELLED',
      familyConfirmed,
      familyReportedNoShow: false,
      doctorFinalizedCount,
      doctorDraftCount,
      hasFinalizedRecord,
      isOverdue: false,
      remainingRecordHours: null,
      autoClosedByTimeout: false,
      allowReview: false,
      autoCloseLocked: true,
      familyStatusLabel: 'Đã hủy lịch',
      doctorStatusLabel: 'Đã hủy',
    };
  }

  if (isResolvedNoShow) {
    return {
      reconciledStatus: 'NO_SHOW',
      familyConfirmed: false,
      familyReportedNoShow: true,
      doctorFinalizedCount,
      doctorDraftCount,
      hasFinalizedRecord,
      isOverdue: false,
      remainingRecordHours: null,
      autoClosedByTimeout: false,
      allowReview: false,
      autoCloseLocked: true,
      familyStatusLabel: 'Bác sĩ vắng mặt (đã xử lý)',
      doctorStatusLabel: 'Đã chốt vắng mặt',
    };
  }

  if (isActiveDispute) {
    return {
      reconciledStatus: 'DISPUTED',
      familyConfirmed: false,
      familyReportedNoShow: true,
      doctorFinalizedCount,
      doctorDraftCount,
      hasFinalizedRecord,
      isOverdue: false,
      remainingRecordHours: null,
      autoClosedByTimeout: false,
      allowReview: false,
      autoCloseLocked: true,
      familyStatusLabel: 'Đang kiểm tra sự cố',
      doctorStatusLabel: doctorDraftCount > 0 || doctorFinalizedCount > 0 ? 'Bị khóa tự đóng' : 'Chưa ghi nhận',
    };
  }

  // Video đã chốt hồ sơ (EMR finalized) hoặc đã chia sẻ lời dặn nhưng bác sĩ
  // chưa bấm "Hoàn tất ca": phía gia đình vẫn phải thấy "đã gửi lời dặn".
  const videoWrapUpWithRecord =
    options.treatWrapUpWithRecordAsCompleted === true &&
    !isHomeVisit &&
    status === 'WRAP_UP' &&
    (hasFinalizedRecord || hasSharedConsultNote);

  if (
    status === 'COMPLETED' ||
    (familyConfirmed && hasFinalizedRecord) ||
    videoWrapUpWithRecord
  ) {
    return {
      reconciledStatus: 'COMPLETED',
      familyConfirmed,
      familyReportedNoShow: false,
      doctorFinalizedCount,
      doctorDraftCount,
      hasFinalizedRecord: true,
      isOverdue: false,
      remainingRecordHours: 0,
      autoClosedByTimeout: false,
      allowReview: true,
      autoCloseLocked: false,
      familyStatusLabel: isHomeVisit
        ? 'Hoàn tất • Đã có kết quả'
        : 'Hoàn tất • Đã tư vấn Video',
      doctorStatusLabel: isHomeVisit
        ? `Đã chốt (${Math.max(1, doctorFinalizedCount)} phiếu)`
        : 'Đã gửi lời dặn',
    };
  }

  if (
    status === 'PENDING_RECORD' ||
    (familyConfirmed && !hasFinalizedRecord) ||
    (!isHomeVisit && status === 'WRAP_UP')
  ) {
    return {
      reconciledStatus: 'PENDING_RECORD',
      familyConfirmed,
      familyReportedNoShow: false,
      doctorFinalizedCount,
      doctorDraftCount,
      hasFinalizedRecord: false,
      isOverdue,
      remainingRecordHours,
      autoClosedByTimeout: false,
      allowReview: false,
      autoCloseLocked: false,
      familyStatusLabel: isHomeVisit
        ? 'Chờ bác sĩ gửi hồ sơ'
        : 'Chờ bác sĩ gửi lời dặn',
      doctorStatusLabel: isHomeVisit
        ? doctorDraftCount > 0
          ? 'Đang Nháp'
          : 'Chưa ghi nhận'
        : 'Đang viết lời dặn',
    };
  }

  const isPastSession = sessionEndMs !== null && now.getTime() > sessionEndMs;
  if (isEncounterActiveToday(encounter, now) && !isPastSession) {
    return {
      reconciledStatus: 'ACTIVE',
      familyConfirmed,
      familyReportedNoShow: false,
      doctorFinalizedCount,
      doctorDraftCount,
      hasFinalizedRecord,
      isOverdue,
      remainingRecordHours,
      autoClosedByTimeout: false,
      allowReview: false,
      autoCloseLocked: false,
      familyStatusLabel: 'Đang diễn ra hôm nay',
      doctorStatusLabel: hasFinalizedRecord
        ? `Đã chốt (${doctorFinalizedCount} phiếu)`
        : doctorDraftCount > 0
          ? 'Đang Nháp'
          : 'Chưa ghi nhận',
    };
  }

  if (isPastSession && !hasFinalizedRecord) {
    return {
      reconciledStatus: 'ACTIVE',
      familyConfirmed,
      familyReportedNoShow: false,
      doctorFinalizedCount,
      doctorDraftCount,
      hasFinalizedRecord: false,
      isOverdue,
      remainingRecordHours,
      autoClosedByTimeout: false,
      allowReview: false,
      autoCloseLocked: false,
      familyStatusLabel: 'Chờ gia đình xác nhận',
      doctorStatusLabel: doctorDraftCount > 0 ? 'Đang Nháp' : 'Chưa ghi nhận',
    };
  }

  return {
    reconciledStatus: 'UPCOMING',
    familyConfirmed,
    familyReportedNoShow: false,
    doctorFinalizedCount,
    doctorDraftCount,
    hasFinalizedRecord,
    isOverdue: false,
    remainingRecordHours: null,
    autoClosedByTimeout: false,
    allowReview: false,
    autoCloseLocked: false,
    familyStatusLabel: 'Đã chốt lịch',
    doctorStatusLabel: 'Chưa đến giờ khám',
  };
}

export function getFamilyVisitStepper(
  encounter: EncounterItem & { hasNoShowDispute?: boolean },
  now: Date = new Date(),
): FamilyStepperStep[] {
  const state = deriveDualLaneState(encounter, now, {
    treatWrapUpWithRecordAsCompleted: true,
  });
  if (state.reconciledStatus === 'COMPLETED') {
    return [
      { key: 'scheduled', label: 'Đã chốt lịch', status: 'done' },
      { key: 'visit', label: 'Khám hôm nay', status: 'done' },
      { key: 'result', label: 'Kết quả khám', status: 'done' },
    ];
  }
  if (state.reconciledStatus === 'PENDING_RECORD') {
    return [
      { key: 'scheduled', label: 'Đã chốt lịch', status: 'done' },
      { key: 'visit', label: 'Khám hôm nay', status: 'done' },
      { key: 'result', label: 'Kết quả khám', status: 'current' },
    ];
  }
  if (state.reconciledStatus === 'ACTIVE' || state.reconciledStatus === 'DISPUTED') {
    return [
      { key: 'scheduled', label: 'Đã chốt lịch', status: 'done' },
      { key: 'visit', label: 'Khám hôm nay', status: 'current' },
      { key: 'result', label: 'Kết quả khám', status: 'upcoming' },
    ];
  }
  return [
    { key: 'scheduled', label: 'Đã chốt lịch', status: 'done' },
    { key: 'visit', label: 'Khám hôm nay', status: 'upcoming' },
    { key: 'result', label: 'Kết quả khám', status: 'upcoming' },
  ];
}

export function formatRemainingRecordDeadline(hours: number | null): string {
  if (hours === null) return '';
  if (hours <= 0) return 'Đã quá hạn 23:59 ngày khám';
  return `Còn ${hours} giờ (hạn 23:59 ngày khám)`;
}

export function canFamilyReviewEncounter(
  encounter: Pick<EncounterItem, 'doctorId' | 'doctorReview'>,
  lane: Pick<DualLaneState, 'allowReview'>,
): boolean {
  return Boolean(lane.allowReview && encounter.doctorId && !encounter.doctorReview);
}
