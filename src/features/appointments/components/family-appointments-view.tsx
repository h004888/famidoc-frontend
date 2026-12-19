'use client';

import { needsRescheduleLabel } from '@/lib/utils/reschedule-notice';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Home,
  MapPin,
  Stethoscope,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  contractsApi,
  type FamilyGateActiveContractDto,
} from '@/lib/api/contracts.api';
import {
  getGateActiveContracts,
  useFamilySubscriptionGate,
} from '@/components/layout/family-subscription-gate';
import { useAuth } from '@/features/auth/context/auth-context';
import {
  encountersApi,
  type EncounterItem,
  type EncounterRescheduleRequestItem,
} from '@/lib/api/encounters.api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  canEnterTelehealthRoom,
  canFamilyConfirmAttendance,
  canFamilyReportDoctorAbsent,
  canFamilyReviewEncounter,
  deriveDualLaneState,
  formatEncounterTime,
  isTelehealthJoinWindowExpired,
} from '@/lib/encounter-dual-lane';
import { FamilyVisitConfirmModal } from './family-visit-confirm-modal';
import { formatVnDate } from '@/lib/calendar-dates';
import {
  canRequestRescheduleByDeadline,
  formatRescheduleScheduleText,
  getRescheduleUsage,
  isVideoType,
  mapEncounterToAppointment,
  type Appointment,
} from './family-appointments.utils';
import { FamilyAppointmentsCalendar } from './family-appointments-calendar';
import { AppointmentDetailDialog } from './family-appointment-modals';

function getVnTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const CLOSED_ENCOUNTER_STATUSES = new Set([
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
  'WRAP_UP',
]);

export function FamilyAppointmentsView() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [rawEncounters, setRawEncounters] = useState<EncounterItem[]>([]);
  const [confirmModal, setConfirmModal] = useState<{
    encounter: EncounterItem;
    mode: 'ARRIVED' | 'NO_SHOW' | 'REVIEW';
  } | null>(null);
  const [pendingReschedules, setPendingReschedules] = useState<EncounterRescheduleRequestItem[]>(
    []
  );
  const [outgoingReschedules, setOutgoingReschedules] = useState<EncounterRescheduleRequestItem[]>(
    []
  );
  const { isLoading: authLoading } = useAuth();
  const {
    hasProvider: hasGateProvider,
    activeContracts: gateContracts,
    isLoadingGate,
    selectedContractId: gateSelectedContractId,
  } = useFamilySubscriptionGate();
  const [isLoading, setIsLoading] = useState(true);
  const [quotasLoading, setQuotasLoading] = useState(true);
  const [quotas, setQuotas] = useState<{
    home: number;
    totalHome: number;
    telehealth: number;
    totalTelehealth: number;
    videoPolicy: string;
    quotaPeriod: string;
    packageName: string;
    endDate: string;
    doctorName: string;
  }>({
    home: 0,
    totalHome: 0,
    telehealth: 0,
    totalTelehealth: 0,
    videoPolicy: 'FIXED',
    quotaPeriod: 'PER_TERM',
    packageName: '',
    endDate: '',
    doctorName: '',
  });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [decidingRescheduleId, setDecidingRescheduleId] = useState<string | null>(null);
  const [rejectRescheduleTarget, setRejectRescheduleTarget] =
    useState<EncounterRescheduleRequestItem | null>(null);
  const [rejectRescheduleNote, setRejectRescheduleNote] = useState('');
  const [cancelEncounterTarget, setCancelEncounterTarget] = useState<EncounterItem | null>(null);
  const [cancelEncounterReason, setCancelEncounterReason] = useState('');
  const [cancellingEncounter, setCancellingEncounter] = useState(false);

  const [viewMode, setViewMode] = useState<'week' | 'month'>('month');
  const [statusTab, setStatusTab] = useState<'today' | 'upcoming' | 'history'>('today');
  const [statusPage, setStatusPage] = useState(1);
  const [selectedTimetableApt, setSelectedTimetableApt] = useState<Appointment | null>(null);

  const todayIso = getVnTodayIso();
  const [calendarAnchorIso, setCalendarAnchorIso] = useState(todayIso);
  const [mobileSelectedDate, setMobileSelectedDate] = useState(todayIso);
  const [activeContractId, setActiveContractId] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('contractId')?.trim() || '';
  });

  const effectiveContractId = gateSelectedContractId || activeContractId;

  const loadTimetable = useCallback(async () => {
    setLoadError(null);
    try {
      const [res, pendingList] = await Promise.all([
        encountersApi.getFamilyTimetable({
          ...(effectiveContractId ? { contractId: effectiveContractId } : {}),
          pageSize: 50,
        }),
        encountersApi.getPendingRescheduleRequests(effectiveContractId || undefined).catch(() => []),
      ]);
      const pendingOnly = (pendingList ?? []).filter((r) => r.status === 'PENDING');
      const pendingByEncounter = new Map(pendingOnly.map((r) => [r.encounterId, r]));
      if (Array.isArray(res.data)) {
        setRawEncounters(res.data);
        setAppointments(
          res.data.map((enc) => {
            const mapped = mapEncounterToAppointment(enc);
            const matchedPending = mapped.pendingReschedule ?? pendingByEncounter.get(enc.id) ?? null;
            return matchedPending ? { ...mapped, pendingReschedule: matchedPending } : mapped;
          })
        );
      }
      setPendingReschedules(
        pendingOnly.filter((r) => r.familyDecision === 'PENDING')
      );
      setOutgoingReschedules(
        pendingOnly.filter((r) => r.familyDecision === 'APPROVED')
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể tải danh sách lịch hẹn khám.');
    } finally {
      setIsLoading(false);
    }
  }, [effectiveContractId]);

  const loadContractQuotas = useCallback(async (targetContractId: string) => {
    if (!targetContractId) {
      setQuotasLoading(false);
      return;
    }
    setQuotasLoading(true);
    const applyDetail = (detail: Awaited<ReturnType<typeof contractsApi.getMedicalContractDetail>>) => {
      if (!detail) return false;
      setQuotas({
        home: Number(detail.remainingHomeVisits ?? 0),
        totalHome: Number(detail.servicePackage?.periodicVisitsQuota ?? 0),
        telehealth: Number(detail.remainingTelehealth ?? 0),
        totalTelehealth: Number(detail.servicePackage?.telehealthQuota ?? 0),
        videoPolicy: detail.servicePackage?.videoQuotaPolicy ?? 'FIXED',
        quotaPeriod: detail.servicePackage?.quotaPeriod ?? 'PER_TERM',
        packageName:
          detail.careGroupName || detail.servicePackage?.packageName || '',
        endDate: detail.endDate ? detail.endDate.slice(0, 10) : '',
        doctorName:
          detail.doctor?.doctorName || detail.doctor?.user?.fullName || '',
      });
      return true;
    };

    try {
      const detail = await contractsApi.getMedicalContractDetail(targetContractId);
      if (!applyDetail(detail)) {
        // Giữ nguyên nếu payload rỗng
      }
    } catch {
      try {
        await new Promise((r) => setTimeout(r, 250));
        const retryDetail = await contractsApi.getMedicalContractDetail(targetContractId);
        applyDetail(retryDetail);
      } catch {
        // Keep previous quotas if retry fails
      }
    } finally {
      setQuotasLoading(false);
    }
  }, []);

  const loadedQuotaContractRef = React.useRef('');

  useEffect(() => {
    if (authLoading || (hasGateProvider && isLoadingGate)) return;
    void loadTimetable();
  }, [authLoading, hasGateProvider, isLoadingGate, loadTimetable]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    const applyContractList = async (list: FamilyGateActiveContractDto[]) => {
      if (cancelled) return;
      const queryTarget =
        (gateSelectedContractId && list.some((c) => c.id === gateSelectedContractId)
          ? gateSelectedContractId
          : undefined) ||
        (activeContractId && list.some((c) => c.id === activeContractId)
          ? activeContractId
          : undefined) ||
        list[0]?.id ||
        '';
      if (!queryTarget) {
        setQuotasLoading(false);
        return;
      }
      setActiveContractId(queryTarget);
      if (loadedQuotaContractRef.current !== queryTarget) {
        loadedQuotaContractRef.current = queryTarget;
        await loadContractQuotas(queryTarget);
      }
    };

    if (hasGateProvider && gateContracts.length > 0) {
      void applyContractList(gateContracts);
      return () => {
        cancelled = true;
      };
    }

    if (hasGateProvider && isLoadingGate) {
      return () => {
        cancelled = true;
      };
    }

    contractsApi
      .getFamilyGateStatus()
      .then((gate) => applyContractList(getGateActiveContracts(gate)))
      .catch(() => {
        if (!cancelled) {
          setQuotasLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, hasGateProvider, isLoadingGate, gateContracts, gateSelectedContractId, activeContractId, loadContractQuotas]);

  const refreshScheduleAndQuotas = useCallback(async () => {
    const quotaTarget = effectiveContractId || activeContractId;
    await Promise.all([
      loadTimetable(),
      quotaTarget ? loadContractQuotas(quotaTarget) : Promise.resolve(),
    ]);
  }, [effectiveContractId, activeContractId, loadTimetable, loadContractQuotas]);

  const handleDecideReschedule = async (
    encounterId: string,
    requestId: string,
    decision: 'APPROVE' | 'REJECT',
    note?: string,
  ) => {
    setDecidingRescheduleId(requestId);
    try {
      await encountersApi.decideRescheduleRequest(encounterId, requestId, {
        decision,
        ...(note?.trim() ? { note: note.trim() } : {}),
      });
      toast.success(
        decision === 'APPROVE'
          ? 'Đã đồng ý đề xuất đổi lịch.'
          : 'Đã giữ nguyên lịch khám cũ.'
      );
      setRejectRescheduleTarget(null);
      setRejectRescheduleNote('');
      await refreshScheduleAndQuotas();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể phản hồi yêu cầu đổi lịch.');
    } finally {
      setDecidingRescheduleId(null);
    }
  };

  const handleConfirmCancelEncounter = async () => {
    if (!cancelEncounterTarget) return;
    const trimmed = cancelEncounterReason.trim();
    if (trimmed.length < 3) {
      toast.error('Vui lòng nhập lý do hủy lịch (tối thiểu 3 ký tự).');
      return;
    }
    setCancellingEncounter(true);
    try {
      await encountersApi.cancelEncounter(cancelEncounterTarget.id, trimmed);
      toast.success('Đã hủy lịch khám và cập nhật bảng lịch.');
      setCancelEncounterTarget(null);
      setCancelEncounterReason('');
      await refreshScheduleAndQuotas();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy lịch khám.');
    } finally {
      setCancellingEncounter(false);
    }
  };

  const handleWithdrawReschedule = async (encounterId: string, requestId: string) => {
    setDecidingRescheduleId(requestId);
    try {
      await encountersApi.withdrawRescheduleRequest(encounterId, requestId);
      toast.success('Đã thu hồi đề xuất đổi lịch. Lịch khám cũ vẫn được giữ nguyên.');
      await refreshScheduleAndQuotas();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thu hồi đề xuất đổi lịch.');
    } finally {
      setDecidingRescheduleId(null);
    }
  };

  const canBookTelehealth =
    Boolean(effectiveContractId) &&
    (quotas.videoPolicy === 'UNLIMITED' ||
      quotas.videoPolicy === 'CONTRACT' ||
      quotas.telehealth > 0);

  const visibleAppointments = effectiveContractId
    ? appointments.filter((a) => !a.contractId || a.contractId === effectiveContractId)
    : appointments;

  const visibleRawEncounters = effectiveContractId
    ? rawEncounters.filter((e) => !e.contractId || e.contractId === effectiveContractId)
    : rawEncounters;

  const hasUpcomingOrActiveTelehealth = visibleRawEncounters.some(
    (enc) =>
      isVideoType(enc.encounterType) &&
      !CLOSED_ENCOUNTER_STATUSES.has(String(enc.encounterStatus || '').toUpperCase()),
  );

  const visibleEncounterIds = new Set(visibleRawEncounters.map((e) => e.id));
  const visibleOutgoingReschedules = effectiveContractId
    ? outgoingReschedules.filter((r) => visibleEncounterIds.has(r.encounterId))
    : outgoingReschedules;
  const visiblePendingReschedules = effectiveContractId
    ? pendingReschedules.filter((r) => visibleEncounterIds.has(r.encounterId))
    : pendingReschedules;

  const filteredAppointments = visibleAppointments
    .filter((a) => a.status !== 'cancelled')
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const pendingRescheduleEncounterIds = new Set([
    ...visiblePendingReschedules.map((r) => r.encounterId),
    ...visibleOutgoingReschedules.map((r) => r.encounterId),
  ]);
  const hasPendingReschedule = (enc: EncounterItem) =>
    pendingRescheduleEncounterIds.has(enc.id) ||
    Boolean(enc.rescheduleRequests?.some((r) => r.status === 'PENDING'));
  const isActionableNeedsReschedule = (enc: EncounterItem) =>
    Boolean(enc.needsReschedule) &&
    !CLOSED_ENCOUNTER_STATUSES.has(String(enc.encounterStatus || '').toUpperCase()) &&
    !hasPendingReschedule(enc);

  const arrivedEncounters = visibleAppointments.filter((a) => a.status === 'arrived');
  const onTheWayEncounters = visibleAppointments.filter((a) => a.status === 'on_the_way');
  const bookVideoHref = activeContractId
    ? `/family/appointments/book-video?contractId=${encodeURIComponent(activeContractId)}`
    : '/family/appointments/book-video';

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 font-sans antialiased">
      <main className="w-full max-w-7xl mx-auto py-5 sm:py-7 px-4 sm:px-6 lg:px-8 space-y-5">
        {/* 1. COMPACT HEADER */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Lịch Hẹn Tư Vấn Gia Đình
            </h1>
            {quotas.packageName && (
              <p className="text-xs text-slate-500">
                Gói đang sử dụng:{' '}
                <span className="font-semibold text-slate-700">{quotas.packageName}</span>
                {quotas.endDate ? ` · HSD: ${formatVnDate(quotas.endDate)}` : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {canBookTelehealth ? (
              <Button asChild size="sm" className="rounded-xl text-xs font-semibold gap-1.5">
                <Link href={bookVideoHref}>
                  <span className="material-symbols-outlined text-[16px]">video_call</span>
                  <span>+ Đặt Tư vấn Video</span>
                </Link>
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled
                className="rounded-xl text-xs font-semibold gap-1.5"
                title="Hết lượt Tư vấn Video trong gói hoặc chưa có hợp đồng hoạt động"
              >
                <span className="material-symbols-outlined text-[16px]">video_call</span>
                <span>+ Đặt Tư vấn Video</span>
              </Button>
            )}

            {(canBookTelehealth || hasUpcomingOrActiveTelehealth) && (
              <Button asChild variant="outline" size="sm" className="rounded-xl text-xs font-semibold gap-1.5">
                <Link
                  href={
                    activeContractId
                      ? `/family/telemedicine?contractId=${encodeURIComponent(activeContractId)}`
                      : '/family/telemedicine'
                  }
                >
                  <span className="material-symbols-outlined text-[16px] text-sky-600">videocam</span>
                  <span>Phòng tư vấn Video</span>
                </Link>
              </Button>
            )}
          </div>
        </header>

        {/* 2. COMPACT QUOTA STRIP */}
        <section
          aria-label="Hạn mức gói khám"
          className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-primary">home_health</span>
              <span className="text-slate-600">Khám tại nhà:</span>
              {quotasLoading ? (
                <strong className="font-medium text-slate-400">Đang tải...</strong>
              ) : (
                <strong
                  className={`tabular-nums font-bold ${
                    quotas.home === 0 ? 'text-amber-700' : 'text-slate-900'
                  }`}
                >
                  {quotas.totalHome > 0
                    ? `${quotas.home}/${quotas.totalHome} lượt còn lại`
                    : `${quotas.home} lượt còn lại`}
                </strong>
              )}
            </div>

            <span aria-hidden="true" className="hidden sm:inline text-slate-300">
              •
            </span>

            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-sky-600">videocam</span>
              <span className="text-slate-600">Tư vấn Video:</span>
              {quotasLoading ? (
                <strong className="font-medium text-slate-400">Đang tải...</strong>
              ) : quotas.videoPolicy === 'UNLIMITED' ? (
                <strong className="font-bold text-emerald-700">Không giới hạn</strong>
              ) : quotas.videoPolicy === 'CONTRACT' ? (
                <strong className="font-bold text-emerald-700">Theo hợp đồng</strong>
              ) : (
                <strong className="tabular-nums font-bold text-slate-900">
                  {quotas.totalTelehealth > 0
                    ? `${quotas.telehealth}/${quotas.totalTelehealth} lượt còn lại`
                    : `${quotas.telehealth} lượt còn lại`}
                </strong>
              )}
            </div>
          </div>

          <span className="text-[11px] text-slate-500">
            Khám tại nhà: tự xếp định kỳ · Tư vấn Video: gia đình chủ động đặt với bác sĩ
          </span>
        </section>

        {/* 3. PRIORITY ACTION BANNERS (Needs Reschedule + 1-Tap Arrival Confirmation + Tripartite Reschedule Decisions) */}
        {(() => {
          const needsRescheduleEncounters = visibleRawEncounters.filter(isActionableNeedsReschedule);
          if (needsRescheduleEncounters.length === 0) return null;
          return (
            <section
              aria-label="Lịch hẹn cần dời"
              data-testid="family-needs-reschedule-banner"
              className="space-y-2.5"
            >
              {needsRescheduleEncounters.map((enc) => {
                const dateLabel = formatVnDate(
                  String(enc.scheduledDate || '').slice(0, 10)
                );
                const timeLabel = formatEncounterTime(enc.scheduledTime);
                return (
                  <div
                    key={`needs-reschedule-${enc.id}`}
                    className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[11px] font-bold">
                          {needsRescheduleLabel(enc.rescheduleNotice)}
                        </Badge>
                        <span className="font-bold tabular-nums">
                          {dateLabel} · {timeLabel}
                        </span>
                      </div>
                      <p className="text-amber-900">
                        {enc.rescheduleNotice ||
                          'Lịch hẹn bị trùng khung giờ với bác sĩ thay thế, vui lòng chọn lại khung giờ phù hợp.'}
                      </p>
                    </div>
                    <Button
                      asChild
                      size="sm"
                      className="h-8 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
                    >
                      <Link href={`/family/appointments/${enc.id}/reschedule`}>
                        Đề xuất đổi lịch
                      </Link>
                    </Button>
                  </div>
                );
              })}
            </section>
          );
        })()}

        {(arrivedEncounters.length > 0 ||
          onTheWayEncounters.length > 0 ||
          visiblePendingReschedules.length > 0 ||
          visibleOutgoingReschedules.length > 0) && (
          <section aria-label="Việc cần xác nhận ngay" className="space-y-3">
            {visibleOutgoingReschedules.map((req) => {
              const targetText = formatRescheduleScheduleText({
                encounterType: req.encounter?.encounterType,
                date: req.proposedDate,
                time: req.proposedTime,
              });
              const originalText = req.encounter?.scheduledDate
                ? formatRescheduleScheduleText({
                    encounterType: req.encounter?.encounterType,
                    date: req.encounter?.scheduledDate,
                    time: req.encounter?.scheduledTime,
                  })
                : '';
              const encounterTypeLabel = isVideoType(req.encounter?.encounterType)
                ? 'Tư vấn Video'
                : 'Khám tại nhà';
              return (
                <div
                  key={`outgoing-${req.id}`}
                  className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-sky-950"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-sky-900">
                      <span className="material-symbols-outlined text-[18px] text-sky-700">
                        hourglass_top
                      </span>
                      <span>Đang chờ Bác sĩ duyệt đề xuất đổi lịch ({encounterTypeLabel})</span>
                    </div>
                    <p>
                      {originalText && (
                        <>
                          Lịch cũ: <span className="tabular-nums">{originalText}</span> →{' '}
                        </>
                      )}
                      Đổi sang: <strong className="tabular-nums">{targetText}</strong>
                    </p>
                    <p className="text-sky-800">
                      {req.encounter?.doctor?.doctorName
                        ? `${req.encounter.doctor.doctorName} · `
                        : ''}
                      Tiến độ: Gia đình ✓ · Bác sĩ ⏳ (tạm giữ khung tối đa 24 giờ){' '}
                      {req.reason ? `· Lý do: ${req.reason}` : ''}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={decidingRescheduleId === req.id}
                    onClick={() => void handleWithdrawReschedule(req.encounterId, req.id)}
                    className="h-8 rounded-xl border-sky-300 bg-white text-sky-900 hover:bg-sky-100 text-xs font-semibold shrink-0"
                  >
                    {decidingRescheduleId === req.id ? 'Đang thu hồi...' : 'Thu hồi đề xuất'}
                  </Button>
                </div>
              );
            })}
            {visiblePendingReschedules.map((req) => {
              const initiatorLabel =
                req.requestedByRole === 'HEALTHCARE_FACILITY'
                  ? 'Cơ sở y tế'
                  : req.requestedByRole === 'DOCTOR'
                    ? 'Bác sĩ phụ trách'
                    : 'Gia đình';
              const targetText = formatRescheduleScheduleText({
                encounterType: req.encounter?.encounterType,
                date: req.proposedDate,
                time: req.proposedTime,
              });
              const originalText = req.encounter?.scheduledDate
                ? formatRescheduleScheduleText({
                    encounterType: req.encounter?.encounterType,
                    date: req.encounter?.scheduledDate,
                    time: req.encounter?.scheduledTime,
                  })
                : '';
              const encounterTypeLabel = isVideoType(req.encounter?.encounterType)
                ? 'Tư vấn Video'
                : 'Khám tại nhà';
              return (
                <div
                  key={`resched-${req.id}`}
                  className="rounded-2xl border border-amber-300 bg-amber-50/85 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                      <span className="material-symbols-outlined text-[18px] text-amber-700">
                        edit_calendar
                      </span>
                      <span>
                        {initiatorLabel} đề xuất đổi lịch ({encounterTypeLabel}) sang {targetText}
                      </span>
                    </div>
                    {originalText && (
                      <p className="text-amber-900/90 tabular-nums">
                        Đổi từ lịch gốc: <strong>{originalText}</strong>
                        {req.encounter?.doctor?.doctorName
                          ? ` · ${req.encounter.doctor.doctorName}`
                          : ''}
                      </p>
                    )}
                    <p className="text-amber-900">Lý do: {req.reason}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      disabled={decidingRescheduleId === req.id}
                      onClick={() =>
                        void handleDecideReschedule(req.encounterId, req.id, 'APPROVE')
                      }
                      className="h-9 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                    >
                      Đồng ý lịch mới
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={decidingRescheduleId === req.id}
                      onClick={() => {
                        setRejectRescheduleTarget(req);
                        setRejectRescheduleNote('');
                      }}
                      className="h-9 rounded-xl border-amber-300 bg-white text-amber-900 hover:bg-amber-100 text-xs font-semibold"
                    >
                      Giữ lịch cũ
                    </Button>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* 3B. DANH SÁCH CA KHÁM 2 LÀN (3 TAB RÕ VIỆC CẦN LÀM) */}
        {(() => {
          const now = new Date();
          const enriched = visibleRawEncounters.map((enc) => ({
            enc,
            lane: deriveDualLaneState(enc, now, {
              treatWrapUpWithRecordAsCompleted: true,
            }),
            canConfirm: canFamilyConfirmAttendance(enc, now),
            canReportNoShow: canFamilyReportDoctorAbsent(enc, now),
          }));
          const getCreatedTs = (enc: EncounterItem) => {
            if (!enc.createdAt) return 0;
            const ms = Date.parse(enc.createdAt);
            return Number.isFinite(ms) ? ms : 0;
          };
          const sortNewestFirst = (
            a: (typeof enriched)[number],
            b: (typeof enriched)[number],
          ) => {
            const tsDiff = getCreatedTs(b.enc) - getCreatedTs(a.enc);
            if (tsDiff !== 0) return tsDiff;
            const aKey = `${String(a.enc.scheduledDate || '').slice(0, 10)} ${formatEncounterTime(a.enc.scheduledTime)}`;
            const bKey = `${String(b.enc.scheduledDate || '').slice(0, 10)} ${formatEncounterTime(b.enc.scheduledTime)}`;
            return bKey.localeCompare(aKey);
          };
          const todayOrNeedConfirm = enriched
            .filter(
              (x) =>
                x.lane.reconciledStatus === 'ACTIVE' ||
                x.lane.reconciledStatus === 'PENDING_RECORD' ||
                x.canConfirm,
            )
            .sort(sortNewestFirst);
          const upcomingList = enriched
            .filter((x) => x.lane.reconciledStatus === 'UPCOMING')
            .sort(sortNewestFirst);
          const historyList = enriched
            .filter(
              (x) =>
                x.lane.reconciledStatus === 'COMPLETED' ||
                x.lane.reconciledStatus === 'DISPUTED' ||
                x.lane.reconciledStatus === 'NO_SHOW' ||
                x.lane.reconciledStatus === 'CANCELLED',
            )
            .sort(sortNewestFirst);

          const STATUS_BADGE_CLASS: Record<string, string> = {
            ACTIVE: 'border-sky-200 bg-sky-50 text-sky-800',
            PENDING_RECORD: 'border-amber-200 bg-amber-50 text-amber-800',
            UPCOMING: 'border-indigo-200 bg-indigo-50 text-indigo-800',
            COMPLETED: 'border-emerald-200 bg-emerald-50 text-emerald-800',
            DISPUTED: 'border-rose-200 bg-rose-50 text-rose-800',
            NO_SHOW: 'border-rose-200 bg-rose-50 text-rose-800',
            CANCELLED: 'border-slate-200 bg-slate-100 text-slate-600',
          };

          const renderEncounterCard = (item: (typeof enriched)[number]) => {
            const { enc, lane, canConfirm, canReportNoShow } = item;
            const doctorName =
              enc.doctor?.doctorName || enc.doctor?.user?.name || 'Bác sĩ phụ trách';
            const dateLabel = formatVnDate(String(enc.scheduledDate || '').slice(0, 10));
            const timeLabel = formatEncounterTime(enc.scheduledTime);
            const isHome =
              String(enc.encounterType || '').toUpperCase() === 'HOME_VISIT';
            const showNeedsReschedule = isActionableNeedsReschedule(enc);
            const visitAddress =
              enc.contract?.homeVisitAddress || enc.contract?.familyUnit?.homeAddress;
            const statusClass =
              STATUS_BADGE_CLASS[lane.reconciledStatus] ??
              'border-slate-200 bg-slate-50 text-slate-700';

            return (
              <Card
                key={enc.id}
                className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs flex flex-col justify-between gap-3.5 transition-colors hover:border-slate-300"
              >
                <div className="space-y-3">
                  {/* Header: Loại khám + Ngày giờ + Trạng thái */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          isHome
                            ? 'bg-teal-50 text-teal-700'
                            : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {isHome ? (
                          <Home className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Video className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-bold text-slate-900 tabular-nums leading-snug">
                          {timeLabel} • {isHome ? 'Khám tại nhà' : 'Tư vấn trực tuyến'}
                        </div>
                        <div className="flex items-center gap-1 text-xs font-medium text-slate-500 tabular-nums">
                          <Calendar className="h-3 w-3 text-slate-400" aria-hidden="true" />
                          <span>{dateLabel}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                      {showNeedsReschedule && (
                        <Badge
                          data-testid={`family-needs-reschedule-badge-${enc.id}`}
                          className="bg-amber-100 text-amber-900 border-amber-300 text-[11px]"
                        >
                          {needsRescheduleLabel(enc.rescheduleNotice)}
                        </Badge>
                      )}
                      <Badge
                        variant="outline"
                        className={`text-[11px] font-semibold ${statusClass}`}
                      >
                        {lane.familyStatusLabel}
                      </Badge>
                    </div>
                  </div>

                  {showNeedsReschedule && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {enc.rescheduleNotice ||
                          'Lịch hẹn bị trùng khung giờ với bác sĩ thay thế, vui lòng chọn lại khung giờ phù hợp.'}
                      </span>
                      <Link
                        href={`/family/appointments/${enc.id}/reschedule`}
                        className="font-semibold text-amber-950 underline underline-offset-2 shrink-0"
                      >
                        Đề xuất đổi lịch
                      </Link>
                    </div>
                  )}

                  {/* Bác sĩ & Địa chỉ */}
                  <div className="space-y-1.5 text-xs text-slate-700">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Stethoscope
                        className="h-3.5 w-3.5 text-slate-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-slate-500">Bác sĩ:</span>
                      <strong className="font-semibold text-slate-900 text-sm">
                        {doctorName}
                      </strong>
                      {enc.contract?.careGroupName && (
                        <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 border border-indigo-200/70">
                          {enc.contract.careGroupName}
                        </span>
                      )}
                    </div>
                    {isHome && visitAddress && (
                      <p className="text-xs text-slate-600 flex items-start gap-1.5">
                        <MapPin
                          className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>
                          Địa chỉ khám:{' '}
                          <strong className="font-medium text-slate-800">
                            {visitAddress}
                          </strong>
                        </span>
                      </p>
                    )}
                  </div>

                  {lane.reconciledStatus === 'CANCELLED' &&
                    enc.cancelReason &&
                    !enc.cancelReason.trim().startsWith('[SCHEDULE_META:') && (
                      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                        <span className="font-semibold">Lý do hủy / từ chối:</span>{' '}
                        {enc.cancelReason}
                      </p>
                    )}

                  {/* Trạng thái 2 làn */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5 text-xs text-slate-700">
                    <div className="space-y-0.5">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        Phía Gia đình:
                      </span>
                      <span className="font-medium text-slate-800">
                        {!isHome
                          ? 'Tư vấn trực tuyến qua phòng Video'
                          : lane.familyReportedNoShow
                            ? 'Đã báo không đến'
                            : lane.familyConfirmed
                              ? 'Đã xác nhận bác sĩ có đến'
                              : canConfirm
                                ? 'Chờ xác nhận bác sĩ có đến không'
                                : 'Chưa đến giờ xác nhận'}
                      </span>
                    </div>
                    <div className="space-y-0.5 sm:border-l sm:border-slate-200/80 sm:pl-3">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        Phía Bác sĩ:
                      </span>
                      <span
                        className={`font-medium ${
                          lane.hasFinalizedRecord
                            ? 'text-emerald-700'
                            : lane.familyReportedNoShow
                              ? 'text-rose-700'
                              : 'text-slate-800'
                        }`}
                      >
                        {lane.hasFinalizedRecord
                          ? isHome
                            ? 'Đã gửi hồ sơ khám'
                            : 'Đã gửi lời dặn bác sĩ'
                          : lane.familyReportedNoShow
                            ? 'Đang kiểm tra sự cố'
                            : isHome
                              ? 'Chưa gửi hồ sơ khám'
                              : 'Chưa gửi lời dặn'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Thanh hành động */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {!isHome &&
                    !lane.hasFinalizedRecord &&
                    canEnterTelehealthRoom(enc, now) && (
                      <Button
                        asChild
                        size="sm"
                        className="rounded-lg bg-sky-600 text-white hover:bg-sky-700 font-semibold"
                      >
                        <Link href={`/family/telemedicine?encounterId=${enc.id}`}>
                          <Video className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                          Vào phòng khám Video
                        </Link>
                      </Button>
                    )}
                  {!isHome && isTelehealthJoinWindowExpired(enc, now) && (
                    <>
                      <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                        Đã đóng phòng (quá giờ hẹn)
                      </span>
                      <Button asChild size="sm" variant="outline" className="rounded-lg">
                        <Link href={`/family/telemedicine?encounterId=${enc.id}`}>
                          Xem ca Tư vấn Video
                        </Link>
                      </Button>
                    </>
                  )}
                  {canConfirm && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        className="rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
                        onClick={() => setConfirmModal({ encounter: enc, mode: 'ARRIVED' })}
                      >
                        Bác sĩ ĐÃ ĐẾN
                      </Button>
                      {canReportNoShow && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="rounded-lg border-red-300 text-red-700 hover:bg-red-50"
                          onClick={() => setConfirmModal({ encounter: enc, mode: 'NO_SHOW' })}
                        >
                          Bác sĩ KHÔNG ĐẾN
                        </Button>
                      )}
                    </>
                  )}
                  {(() => {
                    const statusUpper = String(enc.encounterStatus || '').toUpperCase();
                    const contractStatus = enc.contractStatus ?? enc.contract?.contractStatus;
                    const isPendingActivation = contractStatus === 'PENDING_ACTIVATION';
                    const unlockDateRaw = enc.contractStartDate ?? enc.contract?.startDate;
                    const unlockDateLabel = unlockDateRaw
                      ? formatVnDate(String(unlockDateRaw).slice(0, 10))
                      : 'ngày có hiệu lực';
                    const canRescheduleStatus =
                      statusUpper === 'CONFIRMED' ||
                      (statusUpper === 'REQUESTED' && Boolean(enc.needsReschedule));
                    const isWithinDeadline =
                      Boolean(enc.needsReschedule) ||
                      canRequestRescheduleByDeadline(String(enc.scheduledDate || '').slice(0, 10));
                    const rescheduleUsage = getRescheduleUsage(enc);
                    const isLimitReached =
                      !enc.needsReschedule &&
                      rescheduleUsage.familyUsed >= rescheduleUsage.familyLimit;
                    if (!canRescheduleStatus || showNeedsReschedule || hasPendingReschedule(enc)) {
                      return null;
                    }
                    if (isPendingActivation && !enc.needsReschedule) {
                      return (
                        <span
                          data-testid="pending-activation-lock-notice"
                          className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1"
                        >
                          Lịch kỳ gia hạn đã giữ chỗ · Mở khóa đổi/hủy từ {unlockDateLabel}
                        </span>
                      );
                    }
                    if (isLimitReached) {
                      return (
                        <span className="text-[11px] font-medium text-slate-500">
                          Đã hết lượt đổi lịch ({rescheduleUsage.familyUsed}/
                          {rescheduleUsage.familyLimit})
                        </span>
                      );
                    }
                    if (isWithinDeadline) {
                      return (
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-lg border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Link href={`/family/appointments/${enc.id}/reschedule`}>
                            Đề xuất đổi lịch
                          </Link>
                        </Button>
                      );
                    }
                    return (
                      <span className="text-[11px] text-slate-500">
                        Đã quá hạn đổi lịch (trước 20:00 hôm trước)
                      </span>
                    );
                  })()}
                  {(() => {
                    const statusUpper = String(enc.encounterStatus || '').toUpperCase();
                    const contractStatus = enc.contractStatus ?? enc.contract?.contractStatus;
                    const isPendingActivation = contractStatus === 'PENDING_ACTIVATION';
                    const canCancelCard =
                      !isPendingActivation &&
                      !lane.hasFinalizedRecord &&
                      !lane.familyConfirmed &&
                      !lane.familyReportedNoShow &&
                      (statusUpper === 'REQUESTED' ||
                        (statusUpper === 'CONFIRMED' &&
                          (isHome || !isTelehealthJoinWindowExpired(enc, now))));
                    if (!canCancelCard) return null;
                    return (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-lg border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        onClick={() => {
                          setCancelEncounterTarget(enc);
                          setCancelEncounterReason('');
                        }}
                      >
                        Hủy lịch
                      </Button>
                    );
                  })()}
                  {lane.hasFinalizedRecord && !lane.familyReportedNoShow && (
                    <Link
                      href={isHome ? '/family/medical-book' : '/family/doctor-notes'}
                      className="inline-flex h-8 items-center rounded-lg border border-teal-300 bg-teal-50 px-3 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                    >
                      {isHome ? 'Xem kết quả & Đơn thuốc' : 'Xem lời dặn của bác sĩ'}
                    </Link>
                  )}
                  {enc.doctorReview && lane.allowReview ? (
                    <Badge
                      variant="outline"
                      className="border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold"
                    >
                      ✓ Đã đánh giá ({enc.doctorReview.ratingStars}★)
                    </Badge>
                  ) : canFamilyReviewEncounter(enc, lane) ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-lg border-amber-300 bg-amber-50/60 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      onClick={() => setConfirmModal({ encounter: enc, mode: 'REVIEW' })}
                    >
                      Đánh giá bác sĩ
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          };

          const STATUS_PAGE_SIZE = 4;
          const renderTabList = (
            items: (typeof enriched),
            emptyMessage: string,
          ) => {
            if (items.length === 0) {
              return (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center text-sm text-slate-500">
                  {emptyMessage}
                </div>
              );
            }
            const totalPages = Math.max(1, Math.ceil(items.length / STATUS_PAGE_SIZE));
            const currentPage = Math.min(statusPage, totalPages);
            const startIdx = (currentPage - 1) * STATUS_PAGE_SIZE;
            const visibleItems = items.slice(startIdx, startIdx + STATUS_PAGE_SIZE);
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {visibleItems.map(renderEncounterCard)}
                </div>
                {items.length > STATUS_PAGE_SIZE && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <span className="tabular-nums">
                      Hiển thị {startIdx + 1}–{Math.min(startIdx + STATUS_PAGE_SIZE, items.length)} / {items.length} ca khám
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={currentPage <= 1}
                        onClick={() => setStatusPage((p) => Math.max(1, p - 1))}
                        className="h-8 rounded-lg px-2.5 text-xs"
                      >
                        <ChevronLeft className="h-3.5 w-3.5 mr-0.5" aria-hidden="true" />
                        Trước
                      </Button>
                      <span className="px-2 font-semibold text-slate-700 tabular-nums">
                        {currentPage} / {totalPages}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={currentPage >= totalPages}
                        onClick={() => setStatusPage((p) => Math.min(totalPages, p + 1))}
                        className="h-8 rounded-lg px-2.5 text-xs"
                      >
                        Sau
                        <ChevronRight className="h-3.5 w-3.5 ml-0.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          };

          return (
            <section
              aria-label="Danh sách ca khám theo trạng thái"
              className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs"
            >
              <Tabs
                value={statusTab}
                onValueChange={(val) => {
                  setStatusTab(val as 'today' | 'upcoming' | 'history');
                  setStatusPage(1);
                }}
                className="space-y-4"
              >
                <TabsList className="grid h-auto w-full grid-cols-1 gap-1 rounded-xl bg-slate-100/90 p-1 sm:grid-cols-3">
                  <TabsTrigger
                    value="today"
                    className="rounded-lg py-2 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-2xs"
                  >
                    Hôm nay / Cần xác nhận ({todayOrNeedConfirm.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="upcoming"
                    className="rounded-lg py-2 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-2xs"
                  >
                    Sắp tới ({upcomingList.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="history"
                    className="rounded-lg py-2 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-2xs"
                  >
                    Đã hoàn tất ({historyList.length})
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="today">
                  {renderTabList(
                    todayOrNeedConfirm,
                    'Không có ca khám nào cần xác nhận hôm nay.',
                  )}
                </TabsContent>
                <TabsContent value="upcoming">
                  {renderTabList(upcomingList, 'Chưa có lịch khám sắp tới.')}
                </TabsContent>
                <TabsContent value="history">
                  {renderTabList(historyList, 'Chưa có lịch sử ca khám.')}
                </TabsContent>
              </Tabs>
              <FamilyVisitConfirmModal
                open={confirmModal !== null}
                mode={confirmModal?.mode ?? 'ARRIVED'}
                encounter={confirmModal?.encounter ?? null}
                onClose={() => setConfirmModal(null)}
                onCompleted={() => {
                  setConfirmModal(null);
                  void refreshScheduleAndQuotas();
                }}
              />
            </section>
          );
        })()}

        <FamilyAppointmentsCalendar
          todayIso={todayIso}
          calendarAnchorIso={calendarAnchorIso}
          mobileSelectedDate={mobileSelectedDate}
          viewMode={viewMode}
          isLoading={isLoading}
          loadError={loadError}
          filteredAppointments={filteredAppointments}
          onAnchorChange={setCalendarAnchorIso}
          onResetToday={() => setCalendarAnchorIso(todayIso)}
          onViewModeChange={setViewMode}
          onSelectMobileDate={setMobileSelectedDate}
          onSelectAppointment={setSelectedTimetableApt}
          onRetry={() => void refreshScheduleAndQuotas()}
        />
      </main>

      <AppointmentDetailDialog
        appointment={selectedTimetableApt}
        rawEncounters={rawEncounters}
        onClose={() => setSelectedTimetableApt(null)}
        onConfirmArrival={(encounter) => setConfirmModal({ encounter, mode: 'ARRIVED' })}
        onReload={refreshScheduleAndQuotas}
      />

      {/* Dialog: Hủy lịch khám (bắt buộc nhập lý do) */}
      <Dialog
        open={Boolean(cancelEncounterTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setCancelEncounterTarget(null);
            setCancelEncounterReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Hủy lịch khám
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Vui lòng nhập lý do hủy để bác sĩ nắm thông tin và cập nhật lại bảng lịch.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <Label htmlFor="family-cancel-reason" className="text-xs font-semibold text-slate-800">
                Lý do hủy lịch *
              </Label>
              <Textarea
                id="family-cancel-reason"
                rows={3}
                value={cancelEncounterReason}
                onChange={(e) => setCancelEncounterReason(e.target.value)}
                placeholder="VD: Gia đình có việc bận đột xuất, xin phép hủy để đặt lại khung giờ khác..."
                className="text-xs"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={cancellingEncounter}
                onClick={() => {
                  setCancelEncounterTarget(null);
                  setCancelEncounterReason('');
                }}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={cancellingEncounter || cancelEncounterReason.trim().length < 3}
                onClick={() => void handleConfirmCancelEncounter()}
              >
                {cancellingEncounter ? 'Đang hủy...' : 'Xác nhận hủy lịch'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Từ chối đề xuất đổi lịch & giữ lịch cũ (bắt buộc nhập lý do) */}
      <Dialog
        open={Boolean(rejectRescheduleTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectRescheduleTarget(null);
            setRejectRescheduleNote('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Từ chối đề xuất đổi lịch
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Lịch khám cũ vẫn được giữ nguyên. Vui lòng nhập lý do để bác sĩ biết.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <Label
                htmlFor="family-reject-reschedule-note"
                className="text-xs font-semibold text-slate-800"
              >
                Lý do từ chối *
              </Label>
              <Textarea
                id="family-reject-reschedule-note"
                rows={3}
                value={rejectRescheduleNote}
                onChange={(e) => setRejectRescheduleNote(e.target.value)}
                placeholder="VD: Gia đình không sắp xếp được thời gian ở khung giờ mới..."
                className="text-xs"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={Boolean(decidingRescheduleId)}
                onClick={() => {
                  setRejectRescheduleTarget(null);
                  setRejectRescheduleNote('');
                }}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={
                  Boolean(decidingRescheduleId) ||
                  rejectRescheduleNote.trim().length < 3
                }
                onClick={() => {
                  if (!rejectRescheduleTarget) return;
                  void handleDecideReschedule(
                    rejectRescheduleTarget.encounterId,
                    rejectRescheduleTarget.id,
                    'REJECT',
                    rejectRescheduleNote.trim(),
                  );
                }}
              >
                {decidingRescheduleId ? 'Đang gửi...' : 'Xác nhận giữ lịch cũ'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
