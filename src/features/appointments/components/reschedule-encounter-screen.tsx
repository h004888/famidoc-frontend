'use client';

import { isIncidentInterimNotice } from '@/lib/utils/reschedule-notice';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  encountersApi,
  type EncounterItem,
  type MonthlyAvailabilityDay,
  type MonthlySlotStatus,
} from '@/lib/api/encounters.api';
import { FullMonthSlotCalendar } from '@/features/appointments/components/full-month-slot-calendar';
import {
  canRequestRescheduleByDeadline,
  extractRescheduleTimeHHmm,
  formatRescheduleScheduleText,
  getRescheduleUsage,
  isVideoType,
} from '@/features/appointments/components/family-appointments.utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  SLOT_WINDOWS,
  formatSlotWindowLabel,
  mapTimeToSlotWindow,
  type SlotWindow,
} from '@/lib/slot-windows';

const VIDEO_MORNING_TIMES = [
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
];

const VIDEO_AFTERNOON_TIMES = [
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
];

const VIDEO_EVENING_TIMES = [
  '19:00',
  '19:30',
  '20:00',
  '20:30',
  '21:00',
  '21:30',
];

function getVnCurrentMonth(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(new Date())
    .slice(0, 7);
}

/**
 * Màn hình đề xuất đổi lịch dùng chung cho cả Bác sĩ và Gia đình,
 * hỗ trợ phân biệt Khám tại nhà (chọn khung Sáng/Chiều) và Tư vấn Video (chọn giờ cụ thể).
 */
export function RescheduleEncounterScreen({ role }: { role: 'FAMILY' | 'DOCTOR' }) {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const encounterId = params?.id || '';
  const isDoctor = role === 'DOCTOR';

  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [month, setMonth] = useState(() => getVnCurrentMonth());
  const [days, setDays] = useState<MonthlyAvailabilityDay[]>([]);
  const [loadingCal, setLoadingCal] = useState(true);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<MonthlyAvailabilityDay | null>(null);
  const [slotWindow, setSlotWindow] = useState<SlotWindow>('MORNING');
  const [videoTime, setVideoTime] = useState<string>('08:00');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validateRescheduleReason = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) {
      return isDoctor
        ? 'Vui lòng nhập lý do đổi lịch để thông báo cho gia đình.'
        : 'Vui lòng nhập lý do đổi lịch để gửi tới bác sĩ.';
    }
    if (trimmed.length < 5) {
      return isDoctor
        ? 'Vui lòng nhập lý do đổi lịch tối thiểu 5 ký tự để thông báo cho gia đình.'
        : 'Vui lòng nhập lý do đổi lịch tối thiểu 5 ký tự để gửi tới bác sĩ.';
    }
    if (trimmed.length > 500) {
      return 'Lý do đổi lịch tối đa 500 ký tự.';
    }
    if (!/\p{L}/u.test(trimmed)) {
      return 'Lý do đổi lịch phải chứa chữ cái, không chỉ gồm số hoặc ký tự đặc biệt.';
    }
    return null;
  };

  useEffect(() => {
    if (!encounterId) return;
    encountersApi
      .getEncounterDetail(encounterId)
      .then((item) => {
        setEncounter(item);
        if (item.scheduledDate) {
          setMonth(item.scheduledDate.slice(0, 7));
        }
        const origTime = extractRescheduleTimeHHmm(item.scheduledTime);
        const origWindow = mapTimeToSlotWindow(origTime);
        setSlotWindow(origWindow);
        setVideoTime(
          origTime && mapTimeToSlotWindow(origTime) === origWindow
            ? origTime
            : SLOT_WINDOWS[origWindow].startTime,
        );
      })
      .catch(() =>
        toast.error(
          isDoctor
            ? 'Không thể tải thông tin ca khám.'
            : 'Không thể tải thông tin buổi khám.',
        ),
      );
  }, [encounterId, isDoctor]);

  const doctorId = encounter?.doctorId;
  const contractId = encounter?.contractId;
  const isVideo = isVideoType(encounter?.encounterType);

  const reloadAvailability = useCallback(() => {
    if (!doctorId) return;
    setLoadingCal(true);
    const eveningByDate: Promise<Map<string, MonthlySlotStatus>> = isVideo
      ? encountersApi
          .getDoctorVideoAvailability(doctorId, month, contractId)
          .then((res: any) => {
            const map = new Map<string, MonthlySlotStatus>();
            for (const day of res?.days ?? []) {
              if (day?.evening) map.set(day.date, day.evening);
            }
            return map;
          })
          .catch(() => new Map<string, MonthlySlotStatus>())
      : Promise.resolve(new Map<string, MonthlySlotStatus>());

    Promise.all([
      encountersApi.getDoctorMonthlyAvailability(doctorId, month, contractId, encounterId),
      eveningByDate,
    ])
      .then(([res, eveningMap]) => {
        setDays(
          (res.days ?? []).map((day) => {
            const evening = eveningMap.get(day.date);
            return evening ? { ...day, evening } : day;
          }),
        );
      })
      .catch(() => setDays([]))
      .finally(() => setLoadingCal(false));
  }, [doctorId, contractId, encounterId, month, isVideo]);

  useEffect(() => {
    reloadAvailability();
  }, [reloadAvailability]);

  const rawStatus = String(encounter?.encounterStatus || '').toUpperCase();
  const hasPendingReschedule = Boolean(
    encounter?.rescheduleRequests?.some((r) => r.status === 'PENDING'),
  );
  const rescheduleUsage = getRescheduleUsage(encounter);
  const usedReschedules = isDoctor
    ? rescheduleUsage.doctorUsed
    : rescheduleUsage.familyUsed;
  const rescheduleLimit = isDoctor
    ? rescheduleUsage.doctorLimit
    : rescheduleUsage.familyLimit;
  const isRescheduleLimitReached =
    Boolean(encounter) &&
    !encounter?.needsReschedule &&
    usedReschedules >= rescheduleLimit;
  const isEligibleStatus =
    !rawStatus ||
    rawStatus === 'CONFIRMED' ||
    (rawStatus === 'REQUESTED' && Boolean(encounter?.needsReschedule));
  const isPastDeadline =
    rawStatus === 'CONFIRMED' &&
    !encounter?.needsReschedule &&
    Boolean(encounter?.scheduledDate) &&
    !canRequestRescheduleByDeadline(encounter!.scheduledDate!.slice(0, 10));

  const ineligibleReason = encounter
    ? hasPendingReschedule
      ? isDoctor
        ? 'Ca khám này đang có yêu cầu đổi lịch chờ phản hồi. Vui lòng xử lý hoặc thu hồi yêu cầu hiện tại trước khi gửi đề xuất mới.'
        : 'Buổi khám này đang có yêu cầu đổi lịch chờ phản hồi. Vui lòng xử lý hoặc thu hồi yêu cầu hiện tại trước khi gửi đề xuất mới.'
      : isRescheduleLimitReached
        ? isDoctor
          ? `Ca khám này đã hết lượt đổi lịch từ phía bác sĩ (tối đa ${rescheduleLimit} lần).`
          : `Buổi khám này đã hết lượt đổi lịch từ phía gia đình (tối đa ${rescheduleLimit} lần).`
        : !isEligibleStatus
          ? 'Chỉ có thể đề xuất đổi lịch cho ca khám đã xác nhận hoặc ca khám đang được đánh dấu cần dời lịch.'
          : isPastDeadline
            ? 'Đã quá hạn đổi lịch (yêu cầu đổi lịch phải gửi trước 20:00 tối hôm trước ngày khám).'
            : null
    : null;

  const isSelectedSlotAvailable = selectedDay
    ? slotWindow === 'MORNING'
      ? Boolean(selectedDay.morning?.available)
      : slotWindow === 'AFTERNOON'
        ? Boolean(selectedDay.afternoon?.available)
        : Boolean(selectedDay.evening?.available)
    : false;

  const videoTimeOptions = useMemo(() => {
    const base =
      slotWindow === 'MORNING'
        ? VIDEO_MORNING_TIMES
        : slotWindow === 'EVENING'
          ? VIDEO_EVENING_TIMES
          : VIDEO_AFTERNOON_TIMES;
    const origTime = extractRescheduleTimeHHmm(encounter?.scheduledTime);
    const matchesWindow = mapTimeToSlotWindow(origTime) === slotWindow;
    if (matchesWindow && origTime && !base.includes(origTime)) {
      return [...base, origTime].sort();
    }
    return base;
  }, [slotWindow, encounter?.scheduledTime]);

  const syncWindowAndTime = (nextWin: SlotWindow) => {
    setSlotWindow(nextWin);
    const allowed =
      nextWin === 'MORNING'
        ? VIDEO_MORNING_TIMES
        : nextWin === 'EVENING'
          ? VIDEO_EVENING_TIMES
          : VIDEO_AFTERNOON_TIMES;
    if (!allowed.includes(videoTime)) {
      setVideoTime(SLOT_WINDOWS[nextWin].startTime);
    }
  };

  const handleSelectSlot = (day: MonthlyAvailabilityDay, win: 'MORNING' | 'AFTERNOON') => {
    setAlertMessage(null);
    setSelectedDay(day);
    if (win === 'MORNING' && !day.morning?.available && day.afternoon?.available) {
      syncWindowAndTime('AFTERNOON');
    } else if (win === 'AFTERNOON' && !day.afternoon?.available && day.morning?.available) {
      syncWindowAndTime('MORNING');
    } else {
      syncWindowAndTime(win);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ineligibleReason) {
      setAlertMessage(ineligibleReason);
      return;
    }
    if (!selectedDay) {
      setAlertMessage('Vui lòng chọn một ngày còn trống trên lịch.');
      return;
    }
    if (!isSelectedSlotAvailable) {
      setAlertMessage('Khung giờ đã chọn không còn trống. Vui lòng chọn khung giờ khác.');
      return;
    }
    const trimmedReason = reason.trim();
    const reasonValidationErr = validateRescheduleReason(reason);
    if (reasonValidationErr) {
      setReasonError(reasonValidationErr);
      setAlertMessage(reasonValidationErr);
      return;
    }
    setSubmitting(true);
    setAlertMessage(null);
    const proposedTime = isVideo
      ? videoTime
      : slotWindow === 'MORNING'
        ? '08:00'
        : '13:30';
    try {
      await encountersApi.requestReschedule(encounterId, {
        proposedDate: selectedDay.date,
        proposedTime,
        rescheduleReason: trimmedReason,
      });
      toast.success(
        isDoctor
          ? 'Đã gửi đề xuất đổi lịch tới Gia đình.'
          : 'Đã gửi đề xuất đổi lịch thành công.',
      );
      router.push(isDoctor ? '/doctor/timetable' : '/family/appointments');
    } catch (err: any) {
      const code = err?.code ?? err?.data?.code ?? err?.response?.data?.code;
      if (
        code === 'SLOT_TAKEN' ||
        (err instanceof Error &&
          (err.message.includes('Ca này vừa có người đặt') ||
            err.message.includes('đang được tạm giữ')))
      ) {
        toast.error(err instanceof Error ? err.message : 'Ca này vừa có người đặt, vui lòng chọn ca khác');
        setSelectedDay(null);
        reloadAvailability();
      } else {
        setAlertMessage(
          err instanceof Error
            ? err.message
            : 'Không thể gửi đề xuất đổi lịch. Vui lòng thử ngày khác.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const familyName =
    encounter?.contract?.careGroupName ||
    encounter?.contract?.familyUnit?.representativeUser?.fullName ||
    encounter?.patient?.fullName ||
    'Hộ gia đình';
  const visitAddress =
    !isVideo &&
    (encounter?.contract?.homeVisitAddress || encounter?.contract?.familyUnit?.homeAddress || '');

  const currentScheduleLabel = encounter
    ? formatRescheduleScheduleText({
        encounterType: encounter.encounterType,
        date: encounter.scheduledDate,
        time: encounter.scheduledTime,
      })
    : '';

  return (
    <div className="min-h-screen bg-[#f5f6f8] py-6 px-4 sm:px-6 lg:px-8">
      <main className="max-w-6xl mx-auto space-y-5">
        <div>
          <Link
            href={isDoctor ? '/doctor/timetable' : '/family/appointments'}
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 mb-1"
          >
            {isDoctor ? '← Quay lại Lịch làm việc' : '← Quay lại Lịch hẹn'}
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {isDoctor
              ? isVideo
                ? 'Bác sĩ đề xuất đổi lịch Tư vấn Video — Chọn trên lịch cả tháng'
                : 'Bác sĩ đề xuất đổi lịch — Chọn trực tiếp trên lịch cả tháng'
              : isVideo
                ? 'Đề xuất đổi lịch Tư vấn Video với Bác sĩ'
                : 'Đề xuất đổi lịch Khám tại nhà với Bác sĩ'}
          </h1>
          {encounter && (
            <p className="text-xs text-slate-500 mt-1">
              {isDoctor ? (
                <>
                  Nhóm chăm sóc: <strong>{familyName}</strong>
                  {' · Lịch hiện tại: '}
                  <strong>{currentScheduleLabel}</strong>
                  {visitAddress ? ` · Địa chỉ: ${visitAddress}` : ''}
                  {encounter.contract?.onSiteContactPhone
                    ? ` · Người liên hệ: ${encounter.contract.onSiteContactName ? `${encounter.contract.onSiteContactName} - ` : ''}${encounter.contract.onSiteContactPhone}`
                    : ''}
                </>
              ) : (
                <>
                  Lịch hiện tại: <strong>{currentScheduleLabel}</strong> ·{' '}
                  {encounter.doctor?.doctorName || 'Bác sĩ phụ trách'}
                </>
              )}
              {' · '}
              <span
                className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-semibold tabular-nums ${
                  isRescheduleLimitReached
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                Lượt đổi lịch: {usedReschedules}/{rescheduleLimit}
                {encounter.needsReschedule
                  ? isIncidentInterimNotice(encounter.rescheduleNotice)
                    ? ' (miễn giới hạn do bác sĩ gặp sự cố)'
                    : ' (miễn giới hạn do trùng lịch)'
                  : ''}
              </span>
            </p>
          )}
        </div>

        {ineligibleReason && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm font-medium text-amber-900"
          >
            {ineligibleReason}
          </div>
        )}

        {alertMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-medium text-rose-800 flex items-center justify-between gap-3"
          >
            <span>{alertMessage}</span>
            <button
              type="button"
              onClick={() => setAlertMessage(null)}
              className="text-rose-600 font-bold text-xs cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
          <div className="space-y-3">
            <FullMonthSlotCalendar
              month={month}
              days={days}
              selectedDate={selectedDay?.date ?? null}
              selectedSlotWindow={slotWindow}
              isLoading={loadingCal}
              onMonthChange={setMonth}
              onSelectSlot={handleSelectSlot}
            />
            <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <strong>S:</strong> Khung Sáng (08:00 - 11:30)
              </span>
              <span>
                <strong>C:</strong> Khung Chiều (13:30 - 17:30)
              </span>
              {isVideo && (
                <span>
                  <strong>T:</strong> Khung Tối (19:00 - 22:00)
                </span>
              )}
              <span>
                {isDoctor
                  ? '✓ Còn trống · ✗ Đã kín · Báo trước 20:00 tối hôm trước · Tạm giữ khung 24 giờ'
                  : '✓ Còn trống · ✗ Đã kín/tạm giữ · Báo trước 20:00 tối hôm trước · Tạm giữ 24 giờ'}
              </span>
            </div>
          </div>

          <form
            noValidate
            onSubmit={(e) => void handleSubmit(e)}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4 text-xs"
          >
            <h2 className="text-sm font-bold text-slate-900">
              {isDoctor ? 'Xác nhận đề xuất đổi lịch' : 'Xác nhận đổi lịch'}
            </h2>
            <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
              <div className="text-slate-500">
                {isDoctor ? 'Ngày mới đã chọn:' : 'Ngày đã chọn:'}
              </div>
              <div className="font-bold text-slate-900 text-sm mt-0.5 tabular-nums">
                {selectedDay
                  ? selectedDay.date.split('-').reverse().join('/')
                  : 'Chưa chọn (bấm vào ô trống trên lịch)'}
              </div>
            </div>

            {selectedDay && (
              <div className="space-y-2">
                <Label className="font-semibold text-slate-700">Chọn khung còn trống</Label>
                <label
                  className={`flex items-center justify-between rounded-xl border p-3 cursor-pointer ${
                    !selectedDay.morning.available
                      ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                      : slotWindow === 'MORNING'
                        ? 'border-[#2E37A4] bg-indigo-50/50'
                        : 'border-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="slotWindow"
                      disabled={!selectedDay.morning.available}
                      checked={slotWindow === 'MORNING'}
                      onChange={() => syncWindowAndTime('MORNING')}
                    />
                    <span className="font-semibold">Khung Sáng (08:00 - 11:30)</span>
                  </span>
                  <span>{selectedDay.morning.available ? 'Trống ✓' : 'Kín'}</span>
                </label>

                <label
                  className={`flex items-center justify-between rounded-xl border p-3 cursor-pointer ${
                    !selectedDay.afternoon.available
                      ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                      : slotWindow === 'AFTERNOON'
                        ? 'border-[#2E37A4] bg-indigo-50/50'
                        : 'border-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="slotWindow"
                      disabled={!selectedDay.afternoon.available}
                      checked={slotWindow === 'AFTERNOON'}
                      onChange={() => syncWindowAndTime('AFTERNOON')}
                    />
                    <span className="font-semibold">Khung Chiều (13:30 - 17:30)</span>
                  </span>
                  <span>{selectedDay.afternoon.available ? 'Trống ✓' : 'Kín'}</span>
                </label>

                {isVideo && (
                  <label
                    className={`flex items-center justify-between rounded-xl border p-3 cursor-pointer ${
                      !selectedDay.evening?.available
                        ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                        : slotWindow === 'EVENING'
                          ? 'border-[#2E37A4] bg-indigo-50/50'
                          : 'border-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="slotWindow"
                        disabled={!selectedDay.evening?.available}
                        checked={slotWindow === 'EVENING'}
                        onChange={() => syncWindowAndTime('EVENING')}
                      />
                      <span className="font-semibold">
                        {formatSlotWindowLabel('EVENING')}
                      </span>
                    </span>
                    <span>
                      {selectedDay.evening?.available
                        ? 'Trống ✓'
                        : selectedDay.evening
                          ? 'Kín'
                          : 'Không có ca tối'}
                    </span>
                  </label>
                )}

                {isVideo && (
                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor="video-reschedule-time" className="font-semibold text-slate-700">
                      Giờ gọi Video mong muốn
                    </Label>
                    <select
                      id="video-reschedule-time"
                      aria-label="Giờ Tư vấn Video mới"
                      value={videoTime}
                      onChange={(e) => setVideoTime(e.target.value)}
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900"
                    >
                      {videoTimeOptions.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="font-semibold text-slate-700">Lý do đổi lịch (*)</Label>
              <Textarea
                rows={3}
                maxLength={500}
                aria-invalid={Boolean(reasonError)}
                value={reason}
                onChange={(e) => {
                  const next = e.target.value;
                  setReason(next);
                  if (reasonError) {
                    setReasonError(validateRescheduleReason(next));
                  }
                  if (alertMessage) setAlertMessage(null);
                }}
                onBlur={() => setReasonError(validateRescheduleReason(reason))}
                placeholder={
                  isDoctor
                    ? 'VD: Bác sĩ có ca hội chẩn đột xuất buổi sáng...'
                    : 'VD: Sáng thứ 5 gia đình có việc bận, xin đổi sang thứ 7...'
                }
                className="rounded-xl text-xs aria-invalid:border-rose-400 aria-invalid:bg-rose-50/40"
              />
              {reasonError && (
                <p className="text-[11px] font-medium text-rose-600">{reasonError}</p>
              )}
            </div>

            <Button
              type="submit"
              disabled={Boolean(ineligibleReason) || !selectedDay || !isSelectedSlotAvailable || submitting}
              className="w-full rounded-xl font-semibold"
            >
              {submitting
                ? 'Đang gửi...'
                : isDoctor
                  ? 'Gửi đề xuất tới Gia đình'
                  : 'Gửi đề xuất tới Bác sĩ'}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
