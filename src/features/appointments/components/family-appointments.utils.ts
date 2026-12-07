import type {
  EncounterItem,
  EncounterRescheduleRequestItem,
} from '@/lib/api/encounters.api';
import { formatVnDate } from '@/lib/calendar-dates';

export interface Appointment {
  id: string;
  contractId?: string;
  careGroupName?: string | null;
  type: 'home' | 'telehealth';
  category: 'PERIODIC_ROUTINE' | 'AD_HOC_ON_DEMAND' | string;
  patientId?: string;
  patientName: string;
  doctorName: string;
  hospital: string;
  date: string;
  displayDate: string;
  time: string;
  status:
    | 'requested'
    | 'confirmed'
    | 'on_the_way'
    | 'arrived'
    | 'in_progress'
    | 'pending_record'
    | 'disputed'
    | 'completed'
    | 'cancelled';
  rawStatus: string;
  chiefComplaint: string;
  address?: string;
  needsReschedule?: boolean;
  rescheduleNotice?: string | null;
  pendingReschedule?: EncounterRescheduleRequestItem | null;
}

export function getCalendarPillStyle(apt: Appointment): string {
  if (apt.status === 'completed' || apt.status === 'cancelled') {
    return 'bg-slate-100 text-slate-600 border-slate-200/80 hover:bg-slate-200/70';
  }
  if (apt.needsReschedule && !apt.pendingReschedule) {
    return 'bg-amber-100 text-amber-950 border-amber-300 hover:bg-amber-200/80';
  }
  if (apt.status === 'requested') {
    return 'bg-amber-50 text-amber-900 border-amber-200/80 hover:bg-amber-100/80';
  }
  if (apt.status === 'disputed') {
    return 'bg-rose-50 text-rose-900 border-rose-200/80 hover:bg-rose-100/80';
  }
  if (
    apt.status === 'arrived' ||
    apt.status === 'in_progress' ||
    apt.status === 'pending_record'
  ) {
    return 'bg-emerald-50 text-emerald-900 border-emerald-200/80 hover:bg-emerald-100/80';
  }
  if (apt.type === 'telehealth') {
    return 'bg-violet-50 text-violet-900 border-violet-200/80 hover:bg-violet-100/80';
  }
  return 'bg-sky-50 text-sky-900 border-sky-200/80 hover:bg-sky-100/80';
}

export function formatTimelineDayHeading(
  isoDate: string,
  todayIso: string,
): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const weekdayNames = [
    'Chủ nhật',
    'Thứ 2',
    'Thứ 3',
    'Thứ 4',
    'Thứ 5',
    'Thứ 6',
    'Thứ 7',
  ];
  const wd = weekdayNames[parsed.getDay()];
  const formatted = formatVnDate(isoDate);
  if (isoDate === todayIso) return `Hôm nay · ${wd}, ${formatted}`;
  return `${wd}, ${formatted}`;
}

export function mapEncounterToAppointment(item: EncounterItem): Appointment {
  const careGroupName = item.contract?.careGroupName?.trim() || null;
  const repName =
    item.contract?.familyUnit?.representativeUser?.fullName ||
    item.contract?.familyUnit?.representativeUser?.name;
  const isFamilyVisit =
    item.visitScope === 'FAMILY' ||
    (item.participants && item.participants.length > 1);
  const participantNames = isFamilyVisit
    ? careGroupName || (repName ? `Hộ ${repName}` : 'Toàn bộ gia đình')
    : item.participants?.[0]?.patient?.fullName ||
      item.patient?.fullName ||
      careGroupName ||
      (repName ? `Hộ ${repName}` : 'Thành viên gia đình');
  const patientId = item.patientId || item.participants?.[0]?.patientId;
  const dateStr = item.scheduledDate ? item.scheduledDate.slice(0, 10) : '';
  const timeStr = item.scheduledTime?.includes('T')
    ? item.scheduledTime.slice(11, 16)
    : item.scheduledTime?.slice(0, 5) || '';
  const rawStatus = String(item.encounterStatus || 'CONFIRMED').toUpperCase();
  const statusMap: Record<string, Appointment['status']> = {
    CONFIRMED: 'confirmed',
    REQUESTED: 'requested',
    ON_THE_WAY: 'on_the_way',
    ARRIVED: 'arrived',
    IN_PROGRESS: 'in_progress',
    PENDING_RECORD: 'pending_record',
    DISPUTED: 'disputed',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
    WRAP_UP: 'completed',
    NO_SHOW: 'cancelled',
  };
  const isClosedStatus = ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'WRAP_UP'].includes(rawStatus);
  const isHome =
    item.encounterType !== 'TELEHEALTH' && item.encounterType !== 'TELEMEDICINE';
  const resolvedAddress = isHome
    ? item.contract?.homeVisitAddress ||
      item.contract?.familyUnit?.homeAddress ||
      item.contract?.familyUnit?.address ||
      item.patient?.address ||
      undefined
    : undefined;
  const pendingReschedule =
    (item.rescheduleRequests ?? []).find((r) => r.status === 'PENDING') ?? null;

  return {
    id: item.id,
    contractId: item.contractId || item.contract?.id,
    careGroupName,
    type: isHome ? 'home' : 'telehealth',
    category: item.category || 'PERIODIC_ROUTINE',
    patientId,
    patientName: participantNames,
    doctorName: item.doctor?.doctorName || 'Bác sĩ phụ trách',
    hospital: item.doctor?.facility?.facilityName || 'Cơ sở y tế đối tác',
    date: dateStr,
    displayDate: formatVnDate(dateStr),
    time: timeStr,
    status: statusMap[rawStatus] ?? 'confirmed',
    rawStatus,
    chiefComplaint:
      item.subjectiveNote?.trim() ||
      (item.category === 'PERIODIC_ROUTINE'
        ? 'Khám định kỳ gia đình theo gói chăm sóc'
        : 'Khám theo nhu cầu gia đình'),
    address: resolvedAddress,
    needsReschedule: Boolean(item.needsReschedule) && !isClosedStatus,
    rescheduleNotice: item.rescheduleNotice ?? null,
    pendingReschedule,
  };
}
