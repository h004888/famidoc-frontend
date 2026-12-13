'use client';

import { needsRescheduleLabel } from '@/lib/utils/reschedule-notice';
import { Button } from '@/components/ui/button';
import {
  formatMonthYearLabel,
  getMonthGridDays,
  getSessionBucket,
  getSundayWeekDays,
  shiftIsoDate,
} from '@/lib/calendar-dates';
import {
  formatTimelineDayHeading,
  getCalendarPillStyle,
  type Appointment,
} from './family-appointments.utils';

interface FamilyAppointmentsCalendarProps {
  todayIso: string;
  calendarAnchorIso: string;
  mobileSelectedDate: string;
  viewMode: 'week' | 'month';
  isLoading: boolean;
  loadError: string | null;
  filteredAppointments: Appointment[];
  onAnchorChange: (updater: (prev: string) => string) => void;
  onResetToday: () => void;
  onViewModeChange: (mode: 'week' | 'month') => void;
  onSelectMobileDate: (iso: string) => void;
  onSelectAppointment: (apt: Appointment) => void;
  onRetry: () => void;
}

export function FamilyAppointmentsCalendar({
  todayIso,
  calendarAnchorIso,
  mobileSelectedDate,
  viewMode,
  isLoading,
  loadError,
  filteredAppointments,
  onAnchorChange,
  onResetToday,
  onViewModeChange,
  onSelectMobileDate,
  onSelectAppointment,
  onRetry,
}: FamilyAppointmentsCalendarProps) {
  const shouldHighlightNeedsReschedule = (apt: Appointment) =>
    Boolean(apt.needsReschedule) &&
    apt.status !== 'completed' &&
    apt.status !== 'cancelled' &&
    !apt.pendingReschedule;

  const renderMobileAgenda = (dateIso: string, items: Appointment[]) => (
    <div className="space-y-2 border-t border-slate-100 pt-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-slate-800">
          {formatTimelineDayHeading(dateIso, todayIso)}
        </span>
        <span className="text-[11px] text-slate-500 tabular-nums">
          {items.length} lịch hẹn
        </span>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-center text-xs text-slate-500">
          Không có lịch khám trong ngày này.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((apt) => (
            <button
              key={apt.id}
              type="button"
              onClick={() => onSelectAppointment(apt)}
              className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${getCalendarPillStyle(
                apt,
              )}`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span>
                  {apt.type === 'home' ? 'Khám tại nhà' : 'Tư vấn Video'}
                </span>
                <span className="tabular-nums">{apt.time}</span>
              </div>
              <div className="text-xs font-medium mt-1">
                {apt.doctorName} · {apt.patientName}
              </div>
              {shouldHighlightNeedsReschedule(apt) && (
                <div className="mt-1 inline-flex items-center rounded-md bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
                  {needsRescheduleLabel(apt.rescheduleNotice)}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
      <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-slate-100 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              Lịch khám
            </h2>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onResetToday}
              className="h-8 rounded-lg text-xs font-medium px-3"
            >
              Hôm nay
            </Button>
            <div className="inline-flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Khoảng thời gian trước"
                onClick={() =>
                  onAnchorChange((prev) =>
                    viewMode === 'month'
                      ? shiftIsoDate(prev, 0, -1)
                      : shiftIsoDate(prev, -7),
                  )
                }
                className="h-8 w-8 rounded-lg"
              >
                <span className="material-symbols-outlined text-[16px]">
                  chevron_left
                </span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Khoảng thời gian sau"
                onClick={() =>
                  onAnchorChange((prev) =>
                    viewMode === 'month'
                      ? shiftIsoDate(prev, 0, 1)
                      : shiftIsoDate(prev, 7),
                  )
                }
                className="h-8 w-8 rounded-lg"
              >
                <span className="material-symbols-outlined text-[16px]">
                  chevron_right
                </span>
              </Button>
            </div>
            <span className="text-sm font-semibold text-slate-900 tabular-nums pl-1 min-w-[118px]">
              {viewMode === 'month'
                ? formatMonthYearLabel(calendarAnchorIso)
                : (() => {
                    const wd = getSundayWeekDays(calendarAnchorIso);
                    return `${wd[0].shortDate} – ${wd[6].shortDate}`;
                  })()}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center gap-0.5 rounded-xl bg-slate-100 p-1 text-xs"
            role="group"
            aria-label="Chế độ xem lịch"
          >
            {[
              { id: 'week', label: 'Tuần' },
              { id: 'month', label: 'Tháng' },
            ].map((mode) => {
              const active = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onViewModeChange(mode.id as 'week' | 'month')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2" />
        </div>
      </div>

      {loadError ? (
        <div className="p-8 text-center space-y-3">
          <p role="alert" className="text-sm font-medium text-rose-700">
            {loadError}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Thử tải lại
          </Button>
        </div>
      ) : isLoading ? (
        <div className="p-12 text-center space-y-3">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
          <p className="text-xs font-medium text-slate-500">
            Đang tải lịch khám gia đình...
          </p>
        </div>
      ) : viewMode === 'month' ? (
        (() => {
          const monthCells = getMonthGridDays(calendarAnchorIso);
          const weekdayHeaders = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
          const byDate = new Map<string, Appointment[]>();
          for (const apt of filteredAppointments) {
            const list = byDate.get(apt.date) ?? [];
            list.push(apt);
            byDate.set(apt.date, list);
          }

          const selectedDayApts = byDate.get(mobileSelectedDate) ?? [];

          return (
            <>
              <div className="md:hidden p-3 space-y-4">
                <div data-testid="mobile-month-calendar" className="space-y-1.5">
                  <div className="grid grid-cols-7 gap-1">
                    {weekdayHeaders.map((label) => (
                      <div
                        key={label}
                        className="text-center text-[11px] font-semibold text-slate-500 py-1"
                      >
                        {label}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {monthCells.map((cell) => {
                      const dayApts = byDate.get(cell.iso) ?? [];
                      const isToday = cell.iso === todayIso;
                      const isSelected = cell.iso === mobileSelectedDate;
                      const hasHome = dayApts.some((a) => a.type === 'home');
                      const hasVideo = dayApts.some(
                        (a) => a.type === 'telehealth',
                      );
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => onSelectMobileDate(cell.iso)}
                          className={`h-11 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[#2E37A4] bg-indigo-50/70 ring-1 ring-[#2E37A4]/30'
                              : isToday
                                ? 'border-indigo-300 bg-indigo-50/20'
                                : cell.isCurrentMonth
                                  ? 'border-slate-200/80 bg-white'
                                  : 'border-slate-100 bg-slate-50/60 opacity-50'
                          }`}
                        >
                          <span
                            className={`text-xs font-semibold tabular-nums leading-none ${
                              isToday
                                ? 'inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#2E37A4] text-white text-[11px]'
                                : isSelected
                                  ? 'text-[#2E37A4]'
                                  : cell.isCurrentMonth
                                    ? 'text-slate-800'
                                    : 'text-slate-400'
                            }`}
                          >
                            {cell.dayNumber}
                          </span>
                          <div className="flex items-center justify-center gap-0.5 h-1.5">
                            {hasHome && (
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                            )}
                            {hasVideo && (
                              <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div data-testid="mobile-agenda-list">
                  {renderMobileAgenda(mobileSelectedDate, selectedDayApts)}
                </div>
              </div>

              <div className="hidden md:block p-3 sm:p-5 overflow-x-auto">
                <div className="min-w-[720px]">
                  <div className="grid grid-cols-7 gap-2 mb-2">
                    {weekdayHeaders.map((label) => (
                      <div
                        key={label}
                        className="text-center text-xs font-semibold text-slate-600 py-1"
                      >
                        {label}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {monthCells.map((cell) => {
                      const dayApts = byDate.get(cell.iso) ?? [];
                      const isToday = cell.iso === todayIso;
                      const isPast = cell.iso < todayIso;
                      return (
                        <div
                          key={cell.iso}
                          className={`h-[120px] rounded-xl border p-2 flex flex-col transition-colors ${
                            isToday
                              ? 'border-indigo-300 bg-indigo-50/20 ring-1 ring-indigo-200/70'
                              : isPast
                                ? 'border-slate-100 bg-slate-100/70 opacity-60'
                                : cell.isCurrentMonth
                                  ? 'border-slate-200/80 bg-white hover:border-slate-300'
                                  : 'border-slate-100 bg-slate-50/50'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5 shrink-0">
                            {dayApts.length > 0 ? (
                              <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                                {dayApts.length} lịch
                              </span>
                            ) : (
                              <span />
                            )}
                            <span
                              className={`text-xs font-semibold tabular-nums leading-none ${
                                isToday
                                  ? 'inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#2E37A4] text-white'
                                  : cell.isCurrentMonth
                                    ? 'text-slate-700'
                                    : 'text-slate-300'
                              }`}
                            >
                              {cell.dayNumber}
                            </span>
                          </div>

                          <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
                            {dayApts.map((apt) => (
                              <button
                                key={apt.id}
                                type="button"
                                onClick={() => onSelectAppointment(apt)}
                                title={`${apt.time} - ${apt.patientName} (${apt.doctorName})`}
                                className={`w-full text-left rounded-md border px-2 py-1 text-[11px] font-medium truncate transition-colors cursor-pointer ${getCalendarPillStyle(
                                  apt,
                                )}`}
                              >
                                <span className="tabular-nums font-semibold">
                                  {apt.time}
                                </span>
                                <span> - </span>
                                <span>
                                  {shouldHighlightNeedsReschedule(apt) ? '⚠ Cần dời lịch · ' : ''}
                                  {apt.type === 'home' ? 'Tại nhà' : 'Video'} ·{' '}
                                  {apt.patientName}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          );
        })()
      ) : (
        (() => {
          const weekDays = getSundayWeekDays(calendarAnchorIso);
          const sessions: {
            key: 'morning' | 'afternoon';
            label: string;
            range: string;
          }[] = [
            { key: 'morning', label: 'Sáng', range: '08:00 – 11:30' },
            { key: 'afternoon', label: 'Chiều', range: '13:30 – 17:30' },
          ];

          const weekSelectedIso = weekDays.some(
            (d) => d.iso === mobileSelectedDate,
          )
            ? mobileSelectedDate
            : (weekDays[0]?.iso ?? todayIso);
          const mobileWeekApts = filteredAppointments.filter(
            (a) => a.date === weekSelectedIso,
          );

          return (
            <>
              <div className="md:hidden p-3 space-y-4">
                <div className="grid grid-cols-7 gap-1">
                  {weekDays.map((day) => {
                    const isSelected = day.iso === weekSelectedIso;
                    const isToday = day.iso === todayIso;
                    const count = filteredAppointments.filter(
                      (a) => a.date === day.iso,
                    ).length;
                    return (
                      <button
                        key={day.iso}
                        type="button"
                        onClick={() => onSelectMobileDate(day.iso)}
                        className={`rounded-xl border py-2 px-1 flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#2E37A4] bg-indigo-50/70 text-[#2E37A4]'
                            : isToday
                              ? 'border-indigo-300 bg-indigo-50/20 text-slate-800'
                              : 'border-slate-200/80 bg-white text-slate-700'
                        }`}
                      >
                        <span className="text-[10px] font-semibold uppercase">
                          {day.dayLabel}
                        </span>
                        <span className="text-xs font-bold tabular-nums">
                          {day.shortDate.slice(0, 2)}
                        </span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            count > 0 ? 'bg-sky-500' : 'bg-transparent'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                {renderMobileAgenda(weekSelectedIso, mobileWeekApts)}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/40">
                      <th className="w-28 px-3 py-2.5 text-left font-semibold text-slate-500 uppercase tracking-wider">
                        Buổi
                      </th>
                      {weekDays.map((day) => (
                        <th
                          key={day.iso}
                          className={`px-2.5 py-2.5 text-center font-semibold border-l border-slate-100 ${
                            day.iso === todayIso
                              ? 'bg-indigo-50/70 text-[#2E37A4]'
                              : 'text-slate-700'
                          }`}
                        >
                          <span className="block text-[11px] uppercase">
                            {day.dayLabel}
                          </span>
                          <span className="block text-xs font-bold tabular-nums">
                            {day.shortDate}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sessions.map((session) => (
                      <tr key={session.key} className="align-top">
                        <td className="px-3 py-3 bg-slate-50/30 border-r border-slate-100">
                          <div className="font-bold text-slate-800">
                            {session.label}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {session.range}
                          </div>
                        </td>
                        {weekDays.map((day) => {
                          const cellItems = filteredAppointments.filter(
                            (a) =>
                              a.date === day.iso &&
                              getSessionBucket(a.time) === session.key,
                          );
                          return (
                            <td
                              key={`${day.iso}-${session.key}`}
                              className={`p-2 min-h-[76px] border-l border-slate-100 ${
                                day.iso === todayIso ? 'bg-indigo-50/20' : ''
                              }`}
                            >
                              <div className="space-y-1.5 min-h-[60px]">
                                {cellItems.map((apt) => (
                                  <button
                                    key={apt.id}
                                    type="button"
                                    onClick={() => onSelectAppointment(apt)}
                                    className={`w-full text-left rounded-lg border p-2 transition-colors cursor-pointer ${getCalendarPillStyle(
                                      apt,
                                    )}`}
                                  >
                                    <div className="font-bold tabular-nums text-[11px]">
                                      {apt.time} ·{' '}
                                      {apt.type === 'home' ? 'Tại nhà' : 'Video'}
                                    </div>
                                    <div className="truncate font-semibold text-[11px] mt-0.5">
                                      {apt.patientName}
                                    </div>
                                    {shouldHighlightNeedsReschedule(apt) && (
                                      <div className="mt-1 text-[10px] font-bold text-amber-900">
                                        ⚠ Cần dời lịch
                                      </div>
                                    )}
                                  </button>
                                ))}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          );
        })()
      )}
    </section>
  );
}
