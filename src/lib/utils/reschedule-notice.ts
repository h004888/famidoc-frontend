/** Khớp `INCIDENT_INTERIM_RESCHEDULE_NOTICE` của backend. */
const INCIDENT_INTERIM_NOTICE_PREFIX = 'Bác sĩ phụ trách gặp sự cố';

export function isIncidentInterimNotice(notice?: string | null): boolean {
  return Boolean(notice?.startsWith(INCIDENT_INTERIM_NOTICE_PREFIX));
}

/** Nhãn đúng nguyên nhân: đang chờ xử lý sự cố khác với trùng lịch bác sĩ thay thế. */
export function needsRescheduleLabel(notice?: string | null): string {
  return isIncidentInterimNotice(notice)
    ? 'Cần dời lịch (bác sĩ gặp sự cố)'
    : 'Cần dời lịch (trùng lịch BS thay thế)';
}
