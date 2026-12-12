'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  contractsApi,
  encountersApi,
  type FamilyGateActiveContractDto,
} from '@/lib/api';
import {
  getGateActiveContracts,
  useFamilySubscriptionGate,
} from '@/components/layout/family-subscription-gate';
import { getMonthGridDays } from '@/lib/calendar-dates';
import {
  SLOT_WINDOWS,
  VIDEO_SLOT_WINDOWS,
  formatSlotWindowLabel,
  getLastStartMinutes,
  type SlotWindow,
} from '@/lib/slot-windows';

interface VideoSlotAvailability {
  available: boolean;
  candidateTimes: string[];
  reason?: string;
}

interface VideoDayAvailability {
  date: string;
  isDayOff: boolean;
  outOfRange: boolean;
  morning: VideoSlotAvailability;
  afternoon: VideoSlotAvailability;
  evening: VideoSlotAvailability;
}

function slotOf(day: VideoDayAvailability | undefined, win: SlotWindow): VideoSlotAvailability | undefined {
  if (!day) return undefined;
  if (win === 'MORNING') return day.morning;
  if (win === 'AFTERNOON') return day.afternoon;
  return day.evening;
}

function firstAvailableWindow(day: VideoDayAvailability | undefined): SlotWindow | null {
  if (!day) return null;
  return VIDEO_SLOT_WINDOWS.find((win) => slotOf(day, win)?.available) ?? null;
}

const QUICK_TAGS = [
  'Hỏi thuốc',
  'Chỉ số bất thường',
  'Tái khám',
  'Triệu chứng mới',
  'Tư vấn dinh dưỡng',
];

/** Ngày hôm nay theo giờ Việt Nam (toISOString() là UTC → lệch ngày trước 07:00). */
function vnTodayIso(nowMs: number = Date.now()): string {
  return new Date(nowMs + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * Đồng bộ logic với backend (`buildVideoAvailabilityDays`):
 * cho phép đặt trong ngày nếu mốc 15 phút gần nhất sau (now + 15 phút)
 * chưa vượt quá mốc cuối nhận lịch của buổi (Sáng 11:30, Chiều 17:00).
 */
function computeFreshTodayCandidateTime(
  slotWindow: SlotWindow,
  nowMs: number = Date.now(),
): { time: string | null; expired: boolean } {
  const vnNow = new Date(nowMs + 7 * 60 * 60 * 1000);
  const nowMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
  const earliest = Math.ceil((nowMinutes + 15) / 15) * 15;
  const start = SLOT_WINDOWS[slotWindow].startMinutes;
  const lastStart = getLastStartMinutes(slotWindow);
  const minute = Math.max(start, earliest);
  if (minute > lastStart) {
    return { time: null, expired: true };
  }
  const hh = String(Math.floor(minute / 60)).padStart(2, '0');
  const mm = String(minute % 60).padStart(2, '0');
  return { time: `${hh}:${mm}`, expired: false };
}

export default function BookVideoConsultationPage() {
  const router = useRouter();
  const { selectedContractId: gateSelectedContractId, setSelectedContractId: setGateSelectedContractId } =
    useFamilySubscriptionGate();
  const [queryContractId] = useState(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('contractId')?.trim() || ''
      : '',
  );
  const [todayIso, setTodayIso] = useState(() => vnTodayIso());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(true);
  const [activeContracts, setActiveContracts] = useState<FamilyGateActiveContractDto[]>([]);
  const [contractId, setContractId] = useState('');
  const [careGroupName, setCareGroupName] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [doctorName, setDoctorName] = useState('Bác sĩ phụ trách');
  const [remainingText, setRemainingText] = useState('');
  const [bookingBlockedReason, setBookingBlockedReason] = useState<string | null>(null);
  const [monthAnchor, setMonthAnchor] = useState(() => vnTodayIso().slice(0, 7));
  const minMonth = todayIso.slice(0, 7);
  // Bác sĩ nhận lịch Video tối đa 30 ngày tới.
  const maxMonth = vnTodayIso(nowMs + 30 * 24 * 60 * 60 * 1000).slice(0, 7);
  const [days, setDays] = useState<VideoDayAvailability[]>([]);
  const [nearestSlot, setNearestSlot] = useState<{
    date: string;
    slotWindow: SlotWindow;
    suggestedTime: string;
  } | null>(null);

  const [selectedDate, setSelectedDate] = useState(() => vnTodayIso());
  const [selectedWindow, setSelectedWindow] = useState<SlotWindow>('MORNING');
  const selectedDateRef = useRef(selectedDate);
  const selectedWindowRef = useRef(selectedWindow);

  useEffect(() => {
    selectedDateRef.current = selectedDate;
    selectedWindowRef.current = selectedWindow;
  }, [selectedDate, selectedWindow]);

  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [customTagDraft, setCustomTagDraft] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Cập nhật mốc thời gian thực mỗi 30 giây để tránh gửi giờ hẹn đã trễ nếu mở trang lâu.
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const loadContractDetail = useCallback(async (targetId: string) => {
    const detail = await contractsApi.getMedicalContractDetail(targetId);
    const currentToday = vnTodayIso();
    setContractId(targetId);
    setCareGroupName(
      detail?.careGroupName ||
        detail?.servicePackage?.packageName ||
        detail?.contractNumber ||
        '',
    );
    const resolvedDoctorId = detail?.doctor?.id ?? '';
    setDoctorId(resolvedDoctorId);
    setDoctorName(detail?.doctor?.doctorName ?? 'Bác sĩ phụ trách');

    const policy = detail?.servicePackage?.videoQuotaPolicy ?? 'FIXED';
    const remaining = detail?.remainingTelehealth ?? 0;
    const held = detail?.heldTelehealth ?? 0;
    const availableQuota = Math.max(0, remaining - held);

    setRemainingText(
      policy === 'UNLIMITED'
        ? 'Không giới hạn'
        : policy === 'CONTRACT'
          ? 'Theo hợp đồng'
          : held > 0
            ? `Còn ${availableQuota} lượt khả dụng (${held} đang chờ duyệt)`
            : `Còn ${remaining} lượt`,
    );

    if (!resolvedDoctorId) {
      setBookingBlockedReason('Hợp đồng chưa có bác sĩ phụ trách để đặt Tư vấn Video.');
      return;
    }
    if (detail?.contractStatus && detail.contractStatus !== 'ACTIVE') {
      setBookingBlockedReason(
        'Hợp đồng hiện không ở trạng thái đang hoạt động nên không thể đặt Tư vấn Video.',
      );
      return;
    }
    if (detail?.endDate && String(detail.endDate).slice(0, 10) < currentToday) {
      setBookingBlockedReason('Hợp đồng đã hết hạn sử dụng.');
      return;
    }
    if (policy === 'FIXED' && availableQuota <= 0) {
      setBookingBlockedReason(
        held > 0
          ? 'Toàn bộ lượt Tư vấn Video còn lại của hợp đồng đang ở trạng thái chờ bác sĩ duyệt.'
          : 'Hợp đồng đã sử dụng hết lượt Tư vấn Video trong gói.',
      );
      return;
    }
    setBookingBlockedReason(null);
  }, []);

  const resetWizardState = useCallback(() => {
    const currentToday = vnTodayIso();
    setStep(1);
    setDays([]);
    setNearestSlot(null);
    setBookingBlockedReason(null);
    setTodayIso(currentToday);
    setSelectedDate(currentToday);
    setSelectedWindow('MORNING');
    setMonthAnchor(currentToday.slice(0, 7));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const gate = await contractsApi.getFamilyGateStatus();
        const list = getGateActiveContracts(gate);
        if (cancelled) return;
        setActiveContracts(list);
        const initial =
          (queryContractId && list.find((c) => c.id === queryContractId)) ||
          (gateSelectedContractId && list.find((c) => c.id === gateSelectedContractId)) ||
          list[0] ||
          null;
        if (!initial) {
          if (!cancelled) setLoading(false);
          return;
        }
        // Gate đổi hợp đồng từ bên ngoài (header/switcher) -> reset toàn bộ wizard để không rò slot cũ.
        if (!cancelled) resetWizardState();
        await loadContractDetail(initial.id);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadContractDetail, queryContractId, gateSelectedContractId, resetWizardState]);

  const handleSelectContract = async (nextContractId: string) => {
    if (!nextContractId || nextContractId === contractId) return;
    resetWizardState();
    // Đồng bộ ngược lên gate để các trang khác dùng cùng hợp đồng.
    setGateSelectedContractId(nextContractId);
    setLoading(true);
    try {
      await loadContractDetail(nextContractId);
    } finally {
      setLoading(false);
    }
  };

  const reloadAvailability = React.useCallback(async () => {
    if (!doctorId || !contractId || bookingBlockedReason) return;
    try {
      const res = await encountersApi.getDoctorVideoAvailability(
        doctorId,
        monthAnchor,
        contractId,
      );
      const nextDays: VideoDayAvailability[] = Array.isArray(res?.days) ? res.days : [];
      const nextNearest = res?.nearestAvailableSlot ?? null;
      setDays(nextDays);
      setNearestSlot(nextNearest);

      const curDate = selectedDateRef.current;
      const curWin = selectedWindowRef.current;
      const curDayInfo = nextDays.find((d) => d.date === curDate);

      if (curDayInfo && firstAvailableWindow(curDayInfo)) {
        // Nếu khung buổi đang chọn đã qua/kín nhưng buổi khác trong ngày vẫn trống -> tự chọn buổi còn trống
        if (!slotOf(curDayInfo, curWin)?.available) {
          const nextWin = firstAvailableWindow(curDayInfo);
          if (nextWin) setSelectedWindow(nextWin);
        }
      } else if (nextNearest) {
        // Ngày đang chọn đã hết slot -> tự động nhảy sang ngày & khung trống gần nhất
        setSelectedDate(nextNearest.date);
        setSelectedWindow(nextNearest.slotWindow);
        const nearestMonth = nextNearest.date.slice(0, 7);
        if (nearestMonth !== monthAnchor && nearestMonth >= minMonth && nearestMonth <= maxMonth) {
          setMonthAnchor(nearestMonth);
        }
      }
    } catch {
      setDays([]);
    }
  }, [doctorId, contractId, bookingBlockedReason, monthAnchor, minMonth, maxMonth]);

  useEffect(() => {
    void reloadAvailability();
  }, [reloadAvailability]);

  const dayMap = useMemo(() => {
    const m = new Map<string, VideoDayAvailability>();
    for (const d of days) m.set(d.date, d);
    return m;
  }, [days]);

  const selectedDayInfo = dayMap.get(selectedDate);
  const gridCells = useMemo(() => getMonthGridDays(`${monthAnchor}-01`), [monthAnchor]);

  const handleSelectDate = (iso: string) => {
    setSelectedDate(iso);
    const info = dayMap.get(iso);
    if (!info) return;
    if (!slotOf(info, selectedWindow)?.available) {
      const nextWin = firstAvailableWindow(info);
      if (nextWin) setSelectedWindow(nextWin);
    }
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const addCustomTag = () => {
    const tag = customTagDraft.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!tag) return;
    setSelectedTags((prev) => (prev.includes(tag) ? prev : [...prev, tag]));
    setCustomTagDraft('');
  };

  const visibleTags = useMemo(
    () => [...QUICK_TAGS, ...selectedTags.filter((t) => !QUICK_TAGS.includes(t))],
    [selectedTags],
  );

  const selectedSlot = slotOf(selectedDayInfo, selectedWindow);
  const backendSelectedTime = useMemo(
    () => slotOf(selectedDayInfo, selectedWindow)?.candidateTimes?.[0] ?? null,
    [selectedDayInfo, selectedWindow],
  );

  const liveTodayIso = vnTodayIso(nowMs);
  const liveTodayCandidate = useMemo(() => {
    if (selectedDate !== liveTodayIso) {
      return { time: backendSelectedTime ?? null, expired: false };
    }
    const fresh = computeFreshTodayCandidateTime(selectedWindow, nowMs);
    if (fresh.expired) {
      return { time: null, expired: true };
    }
    const effective =
      backendSelectedTime && fresh.time
        ? backendSelectedTime >= fresh.time
          ? backendSelectedTime
          : fresh.time
        : fresh.time ?? backendSelectedTime ?? null;
    return { time: effective, expired: false };
  }, [selectedDate, liveTodayIso, selectedWindow, nowMs, backendSelectedTime]);

  const selectedTime = liveTodayCandidate.time;
  const isTodayWindowExpired = selectedDate === liveTodayIso && liveTodayCandidate.expired;

  const handleConfirmBooking = async () => {
    if (!contractId || bookingBlockedReason) return;

    const submitNowMs = Date.now();
    const submitTodayIso = vnTodayIso(submitNowMs);
    if (submitTodayIso !== todayIso) {
      toast.error('Đã qua ngày mới, hệ thống đang cập nhật lại lịch trống.');
      setTodayIso(submitTodayIso);
      setNowMs(submitNowMs);
      setSelectedDate(submitTodayIso);
      setMonthAnchor(submitTodayIso.slice(0, 7));
      setStep(1);
      void reloadAvailability();
      return;
    }

    let resolvedTime = selectedTime;
    if (selectedDate === submitTodayIso) {
      const fresh = computeFreshTodayCandidateTime(selectedWindow, submitNowMs);
      if (fresh.expired || !fresh.time) {
        toast.error(
          'Đã quá giờ nhận lịch Tư vấn Video cho khung buổi hôm nay. Vui lòng chọn khung hoặc ngày khác.',
        );
        setNowMs(submitNowMs);
        setStep(1);
        void reloadAvailability();
        return;
      }
      resolvedTime =
        backendSelectedTime && backendSelectedTime >= fresh.time
          ? backendSelectedTime
          : fresh.time;
    }

    setSubmitting(true);
    try {
      await encountersApi.createAdHocEncounter({
        contractId,
        encounterType: 'TELEHEALTH',
        visitScope: 'FAMILY',
        desiredDate: selectedDate,
        slotWindow: selectedWindow,
        // Ca trong ngày: dùng giờ hợp lệ mới nhất (>= now + 15p) thay vì mốc cũ đã trôi qua.
        ...(resolvedTime ? { desiredTime: `${resolvedTime}:00` } : {}),
        quickTags: selectedTags,
        reason: reason.trim() || undefined,
      } as any);
      toast.success('Đã gửi yêu cầu Tư vấn Video tới Bác sĩ phụ trách.');
      router.push('/family/appointments');
    } catch (err: unknown) {
      const errObj = err as { code?: string; data?: { code?: string }; response?: { data?: { code?: string } } };
      const code = errObj?.code ?? errObj?.data?.code ?? errObj?.response?.data?.code;
      if (
        code === 'SLOT_TAKEN' ||
        (err instanceof Error && err.message.includes('Ca này vừa có người đặt'))
      ) {
        toast.error('Ca này vừa có người đặt, vui lòng chọn ca khác');
        setStep(1);
        void reloadAvailability();
      } else {
        toast.error(err instanceof Error ? err.message : 'Không thể đặt lịch Tư vấn Video.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <Button asChild variant="ghost" size="sm" className="-ml-2 text-xs">
              <Link href="/family/appointments">← Quay lại Lịch hẹn</Link>
            </Button>
            <h1 className="text-2xl font-bold tracking-tight">Đặt lịch Tư vấn Video</h1>
            <p className="text-xs text-slate-500">
              {careGroupName ? (
                <>
                  Nhóm chăm sóc: <strong>{careGroupName}</strong> ·{' '}
                </>
              ) : (
                <>
                  Đối tượng: <strong>Cả hộ gia đình (mặc định)</strong> ·{' '}
                </>
              )}
              {doctorName}
              {remainingText ? ` · ${remainingText}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className={step === 1 ? 'text-primary' : 'text-slate-400'}>
              1. Chọn ngày & buổi
            </span>
            <span className="text-slate-300">──</span>
            <span className={step === 2 ? 'text-primary' : 'text-slate-400'}>2. Xác nhận</span>
          </div>
        </div>

        {activeContracts.length > 1 && (
          <Card
            data-testid="book-video-contract-selector"
            className="p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-slate-800">
                Chọn gói chăm sóc để đặt Tư vấn Video
              </p>
              <p className="text-[11px] text-slate-500">
                Lượt Tư vấn Video sẽ được trừ trực tiếp từ gói và kết nối đúng bác sĩ phụ trách của gói đó.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeContracts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void handleSelectContract(c.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    contractId === c.id
                      ? 'border-primary bg-primary text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-primary/40'
                  }`}
                >
                  {c.careGroupName || c.packageName || c.contractNumber}
                  {c.doctor?.fullName ? ` · ${c.doctor.fullName}` : ''}
                </button>
              ))}
            </div>
          </Card>
        )}

        {loading ? (
          <Card className="p-10 text-center text-xs text-slate-500">
            Đang tải lịch trống của Bác sĩ...
          </Card>
        ) : !contractId ? (
          <Card role="alert" className="p-6 border border-amber-200 bg-amber-50/70 space-y-3">
            <p className="text-sm font-semibold text-amber-950">
              Hiện chưa có hợp đồng chăm sóc nào đang hoạt động để đặt Tư vấn Video.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href="/family/appointments">Quay lại Lịch hẹn</Link>
            </Button>
          </Card>
        ) : bookingBlockedReason ? (
          <Card role="alert" className="p-6 border border-amber-200 bg-amber-50/70 space-y-3">
            <p className="text-sm font-semibold text-amber-950">{bookingBlockedReason}</p>
            <p className="text-xs text-amber-900">
              {activeContracts.length > 1
                ? 'Bạn có thể chọn một gói chăm sóc khác ở phía trên hoặc quay lại trang lịch hẹn.'
                : 'Vui lòng kiểm tra lại hợp đồng hoặc quay lại trang lịch hẹn.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/family/appointments">Quay lại Lịch hẹn</Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href={`/family/contracts/${encodeURIComponent(contractId)}`}>
                  Xem chi tiết hợp đồng
                </Link>
              </Button>
            </div>
          </Card>
        ) : step === 1 ? (
          <div className="space-y-4">
            {nearestSlot && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  ⚡ Buổi trống gần nhất: <strong>{nearestSlot.date}</strong> ·{' '}
                  <strong>
                    {formatSlotWindowLabel(nearestSlot.slotWindow)}
                  </strong>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedDate(nearestSlot.date);
                    setSelectedWindow(nearestSlot.slotWindow);
                    setStep(2);
                  }}
                >
                  Chọn nhanh ►
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <Card className="lg:col-span-7 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Chọn ngày trên lịch</h2>
                  <div className="flex items-center gap-2 text-xs">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2"
                      aria-label="Tháng trước"
                      disabled={monthAnchor <= minMonth}
                      onClick={() => setMonthAnchor((m) => shiftMonth(m, -1))}
                    >
                      ‹
                    </Button>
                    <span className="font-semibold tabular-nums">{monthAnchor}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2"
                      aria-label="Tháng sau"
                      disabled={monthAnchor >= maxMonth}
                      onClick={() => setMonthAnchor((m) => shiftMonth(m, 1))}
                    >
                      ›
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500">
                  {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {gridCells.map((cell) => {
                    const info = dayMap.get(cell.iso);
                    const hasSlot = VIDEO_SLOT_WINDOWS.some(
                      (win) => slotOf(info, win)?.available,
                    );
                    const isSelected = cell.iso === selectedDate;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={!cell.isCurrentMonth || !hasSlot}
                        onClick={() => handleSelectDate(cell.iso)}
                        className={`h-12 rounded-lg border text-xs font-semibold flex flex-col items-center justify-center transition-colors ${
                          isSelected
                            ? 'border-primary bg-primary/10 text-primary'
                            : hasSlot && cell.isCurrentMonth
                              ? 'border-slate-200 bg-white hover:border-primary/50 cursor-pointer'
                              : 'border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed'
                        }`}
                      >
                        <span>{cell.dayNumber}</span>
                        {cell.isCurrentMonth && (
                          <span className="text-[10px]">{hasSlot ? '●' : '○'}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </Card>

              <Card className="lg:col-span-5 p-4 space-y-4">
                <div>
                  <h2 className="text-sm font-bold">Chọn khung buổi ({selectedDate})</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Bác sĩ sẽ duyệt 1 chạm và báo giờ gọi cụ thể trong buổi đã chọn.
                  </p>
                </div>

                {VIDEO_SLOT_WINDOWS.map((win) => {
                  const slot = slotOf(selectedDayInfo, win);
                  const available = Boolean(slot?.available);
                  const active = selectedWindow === win && available;
                  return (
                    <button
                      key={win}
                      type="button"
                      disabled={!available}
                      onClick={() => setSelectedWindow(win)}
                      className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                        active
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : available
                            ? 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                            : 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-xs">
                        <span>
                          {SLOT_WINDOWS[win].emoji} {SLOT_WINDOWS[win].label}
                        </span>
                        <span>{available ? '● Còn chỗ' : '○ Kín'}</span>
                      </div>
                      {!available && slot?.reason && (
                        <p className="text-[11px] mt-1">{slot.reason}</p>
                      )}
                    </button>
                  );
                })}

                <div className="pt-2 flex justify-end">
                  <Button
                    type="button"
                    disabled={!selectedSlot?.available}
                    onClick={() => setStep(2)}
                  >
                    Tiếp tục ►
                  </Button>
                </div>
              </Card>
            </div>
          </div>
        ) : (
          <Card className="p-6 max-w-xl mx-auto space-y-4">
            <h2 className="text-base font-bold">Xác nhận đặt Tư vấn Video</h2>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
              <div>
                Nhóm chăm sóc: <strong>{careGroupName || 'Cả hộ gia đình (mặc định)'}</strong>
              </div>
              <div>
                Thời gian: <strong>{selectedDate}</strong> ·{' '}
                <strong>
                  {selectedWindow === 'MORNING'
                    ? 'Khung Sáng (08:00 – 11:30)'
                    : selectedWindow === 'EVENING'
                      ? 'Khung Tối (19:00 – 22:00)'
                      : 'Khung Chiều (13:30 – 17:30)'}
                </strong>
                {selectedDate === liveTodayIso && selectedTime && (
                  <> · gọi sớm nhất lúc <strong>{selectedTime}</strong> hôm nay</>
                )}
              </div>
              <div>
                Bác sĩ: <strong>{doctorName}</strong>
              </div>
            </div>

            {isTodayWindowExpired && (
              <div
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                Đã quá giờ nhận lịch Tư vấn Video cho khung buổi hôm nay. Vui lòng quay lại để chọn khung hoặc ngày khác.
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold">Chủ đề hỏi nhanh (tùy chọn):</div>
              <div className="flex flex-wrap gap-1.5">
                {visibleTags.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`px-2.5 py-1 rounded-full text-xs border cursor-pointer ${
                        active
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  id="video-custom-tag"
                  value={customTagDraft}
                  maxLength={60}
                  onChange={(e) => setCustomTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomTag();
                    }
                  }}
                  placeholder="Hoặc tự nhập chủ đề khác..."
                  aria-label="Chủ đề hỏi khác"
                  className="h-8 flex-1 text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addCustomTag}
                  disabled={!customTagDraft.trim()}
                  className="h-8 text-xs"
                >
                  Thêm
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="video-reason" className="text-xs font-semibold block">
                Ghi chú triệu chứng cho Bác sĩ (không bắt buộc)
              </label>
              <Textarea
                id="video-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Có thể bỏ trống để đặt lịch ngay..."
                className="text-xs"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setStep(1);
                  if (isTodayWindowExpired) {
                    void reloadAvailability();
                  }
                }}
                className="flex-1"
              >
                ← Đổi buổi
              </Button>
              <Button
                type="button"
                disabled={submitting || isTodayWindowExpired}
                onClick={() => void handleConfirmBooking()}
                className="flex-1"
              >
                {submitting ? 'Đang gửi...' : '✓ Xác nhận đặt lịch'}
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
