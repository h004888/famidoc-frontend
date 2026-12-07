'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import {
  contractsApi,
  encountersApi,
  type FamilyGateActiveContractDto,
} from '@/lib/api';
import { getGateActiveContracts } from '@/components/layout/family-subscription-gate';
import { getMonthGridDays } from '@/lib/calendar-dates';

type SlotWindow = 'MORNING' | 'AFTERNOON';

interface VideoDayAvailability {
  date: string;
  isDayOff: boolean;
  outOfRange: boolean;
  morning: { available: boolean; candidateTimes: string[]; reason?: string };
  afternoon: { available: boolean; candidateTimes: string[]; reason?: string };
}

const QUICK_TAGS = [
  'Hỏi thuốc',
  'Chỉ số bất thường',
  'Tái khám',
  'Triệu chứng mới',
  'Tư vấn dinh dưỡng',
];

/** Ngày hôm nay theo giờ Việt Nam (toISOString() là UTC → lệch ngày trước 07:00). */
function vnTodayIso(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export default function BookVideoConsultationPage() {
  const router = useRouter();
  const [queryContractId] = useState(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('contractId')?.trim() || ''
      : '',
  );
  const [todayIso] = useState(vnTodayIso);

  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(true);
  const [activeContracts, setActiveContracts] = useState<FamilyGateActiveContractDto[]>([]);
  const [contractId, setContractId] = useState('');
  const [careGroupName, setCareGroupName] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [doctorName, setDoctorName] = useState('Bác sĩ phụ trách');
  const [remainingText, setRemainingText] = useState('');
  const [monthAnchor, setMonthAnchor] = useState(todayIso.slice(0, 7));
  const minMonth = todayIso.slice(0, 7);
  // Bác sĩ nhận lịch Video tối đa 30 ngày tới.
  const maxMonth = new Date(Date.now() + (7 + 30 * 24) * 60 * 60 * 1000).toISOString().slice(0, 7);
  const [days, setDays] = useState<VideoDayAvailability[]>([]);
  const [nearestSlot, setNearestSlot] = useState<{
    date: string;
    slotWindow: SlotWindow;
    suggestedTime: string;
  } | null>(null);

  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [selectedWindow, setSelectedWindow] = useState<SlotWindow>('MORNING');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadContractDetail = useCallback(async (targetId: string) => {
    const detail = await contractsApi.getMedicalContractDetail(targetId);
    setContractId(targetId);
    setCareGroupName(
      detail?.careGroupName ||
        detail?.servicePackage?.packageName ||
        detail?.contractNumber ||
        '',
    );
    setDoctorId(detail?.doctor?.id ?? '');
    setDoctorName(detail?.doctor?.doctorName ?? 'Bác sĩ phụ trách');
    const policy = detail?.servicePackage?.videoQuotaPolicy ?? 'FIXED';
    setRemainingText(
      policy === 'UNLIMITED'
        ? 'Không giới hạn'
        : policy === 'CONTRACT'
          ? 'Theo hợp đồng'
          : `Còn ${detail?.remainingTelehealth ?? 0} lượt`,
    );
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
          list[0] ||
          null;
        if (!initial) {
          if (!cancelled) setLoading(false);
          return;
        }
        await loadContractDetail(initial.id);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadContractDetail, queryContractId]);

  const handleSelectContract = async (nextContractId: string) => {
    if (!nextContractId || nextContractId === contractId) return;
    setStep(1);
    setLoading(true);
    try {
      await loadContractDetail(nextContractId);
    } finally {
      setLoading(false);
    }
  };

  const reloadAvailability = React.useCallback(async () => {
    if (!doctorId || !contractId) return;
    try {
      const res = await encountersApi.getDoctorVideoAvailability(
        doctorId,
        monthAnchor,
        contractId,
      );
      setDays(Array.isArray(res?.days) ? res.days : []);
      setNearestSlot(res?.nearestAvailableSlot ?? null);
    } catch {
      setDays([]);
    }
  }, [doctorId, contractId, monthAnchor]);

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

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const selectedSlot =
    selectedWindow === 'MORNING' ? selectedDayInfo?.morning : selectedDayInfo?.afternoon;
  const selectedTime = selectedSlot?.candidateTimes?.[0];

  const handleConfirmBooking = async () => {
    if (!contractId) return;
    setSubmitting(true);
    try {
      await encountersApi.createAdHocEncounter({
        contractId,
        encounterType: 'TELEHEALTH',
        visitScope: 'FAMILY',
        desiredDate: selectedDate,
        slotWindow: selectedWindow,
        // Ca trong ngày: giờ gợi ý (vd 14:15) thay vì mốc đầu buổi đã qua.
        ...(selectedTime ? { desiredTime: `${selectedTime}:00` } : {}),
        quickTags: selectedTags,
        reason: reason.trim() || undefined,
      } as any);
      toast.success('Đã gửi yêu cầu Tư vấn Video tới Bác sĩ phụ trách.');
      router.push('/family/appointments');
    } catch (err: any) {
      const code = err?.code ?? err?.data?.code ?? err?.response?.data?.code;
      if (code === 'SLOT_TAKEN' || (err instanceof Error && err.message.includes('Ca này vừa có người đặt'))) {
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
        ) : step === 1 ? (
          <div className="space-y-4">
            {nearestSlot && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  ⚡ Buổi trống gần nhất: <strong>{nearestSlot.date}</strong> ·{' '}
                  <strong>
                    {nearestSlot.slotWindow === 'MORNING'
                      ? 'Khung Sáng (08:00–11:30)'
                      : 'Khung Chiều (13:30–17:30)'}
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
                    const hasSlot = Boolean(info?.morning.available || info?.afternoon.available);
                    const isSelected = cell.iso === selectedDate;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={!cell.isCurrentMonth || !hasSlot}
                        onClick={() => setSelectedDate(cell.iso)}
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

                {(['MORNING', 'AFTERNOON'] as SlotWindow[]).map((win) => {
                  const slot = win === 'MORNING' ? selectedDayInfo?.morning : selectedDayInfo?.afternoon;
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
                          {win === 'MORNING' ? '☀ Khung Sáng (08:00 – 11:30)' : '🌤 Khung Chiều (13:30 – 17:30)'}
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
                    disabled={
                      !(
                        (selectedWindow === 'MORNING' && selectedDayInfo?.morning.available) ||
                        (selectedWindow === 'AFTERNOON' && selectedDayInfo?.afternoon.available)
                      )
                    }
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
                    : 'Khung Chiều (13:30 – 17:30)'}
                </strong>
                {selectedDate === todayIso && selectedTime && (
                  <> · gọi sớm nhất lúc <strong>{selectedTime}</strong> hôm nay</>
                )}
              </div>
              <div>
                Bác sĩ: <strong>{doctorName}</strong>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Chủ đề hỏi nhanh (tùy chọn):</div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TAGS.map((tag) => {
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
              <Button type="button" variant="outline" onClick={() => setStep(1)} className="flex-1">
                ← Đổi buổi
              </Button>
              <Button
                type="button"
                disabled={submitting}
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
