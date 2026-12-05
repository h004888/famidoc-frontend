'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { contractsApi } from '@/lib/api/contracts.api';
import {
  encountersApi,
  type EncounterItem,
  type EncounterRescheduleRequestItem,
} from '@/lib/api/encounters.api';
import { patientsApi, type PatientDto } from '@/lib/api/patients.api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  canFamilyConfirmAttendance,
  canFamilyReportDoctorAbsent,
  canFamilyReviewEncounter,
  deriveDualLaneState,
  formatEncounterTime,
} from '@/lib/encounter-dual-lane';
import { FamilyVisitConfirmModal } from './family-visit-confirm-modal';
import { TelehealthQuotaCallout } from './telehealth-quota-callout';
import { formatVnDate } from '@/lib/calendar-dates';
import {
  mapEncounterToAppointment,
  type Appointment,
} from './family-appointments.utils';
import { FamilyAppointmentsCalendar } from './family-appointments-calendar';
import {
  AppointmentDetailDialog,
  TelehealthBookingDialog,
} from './family-appointment-modals';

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
  const [isLoading, setIsLoading] = useState(true);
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
  const [familyMembers, setFamilyMembers] = useState<PatientDto[]>([]);
  const [decidingRescheduleId, setDecidingRescheduleId] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'week' | 'month'>('month');
  const [selectedTimetableApt, setSelectedTimetableApt] = useState<Appointment | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [calendarAnchorIso, setCalendarAnchorIso] = useState(todayIso);
  const [mobileSelectedDate, setMobileSelectedDate] = useState(todayIso);
  const [activeContractId, setActiveContractId] = useState('');
  const [telehealthModalOpen, setTelehealthModalOpen] = useState(false);
  const [telehealthPatientId, setTelehealthPatientId] = useState('');
  const [telehealthDate, setTelehealthDate] = useState(todayIso);
  const [telehealthTime, setTelehealthTime] = useState('09:00');
  const [telehealthReason, setTelehealthReason] = useState('');
  const [telehealthError, setTelehealthError] = useState('');
  const [submittingTelehealth, setSubmittingTelehealth] = useState(false);

  const loadTimetable = useCallback(async () => {
    setLoadError(null);
    try {
      const [res, pendingList] = await Promise.all([
        encountersApi.getFamilyTimetable({ pageSize: 50 }),
        encountersApi.getPendingRescheduleRequests().catch(() => []),
      ]);
      if (Array.isArray(res.data)) {
        setRawEncounters(res.data);
        setAppointments(res.data.map(mapEncounterToAppointment));
      }
      setPendingReschedules(
        (pendingList ?? []).filter(
          (r) => r.status === 'PENDING' && r.familyDecision === 'PENDING'
        )
      );
      setOutgoingReschedules(
        (pendingList ?? []).filter(
          (r) => r.status === 'PENDING' && r.familyDecision === 'APPROVED'
        )
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể tải danh sách lịch hẹn khám.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTimetable();
    contractsApi
      .getFamilyGateStatus()
      .then(async (gate) => {
        if (gate?.activeContract) {
          setActiveContractId(gate.activeContract.id);
          try {
            const detail = await contractsApi.getMedicalContractDetail(gate.activeContract.id);
            setQuotas({
              home: detail?.remainingHomeVisits ?? 0,
              totalHome: detail?.servicePackage?.periodicVisitsQuota ?? 0,
              telehealth: detail?.remainingTelehealth ?? 0,
              totalTelehealth: detail?.servicePackage?.telehealthQuota ?? 0,
              videoPolicy: detail?.servicePackage?.videoQuotaPolicy ?? 'FIXED',
              quotaPeriod: detail?.servicePackage?.quotaPeriod ?? 'PER_TERM',
              packageName: detail?.servicePackage?.packageName ?? '',
              endDate: detail?.endDate ? detail.endDate.slice(0, 10) : '',
              doctorName:
                detail?.doctor?.doctorName || detail?.doctor?.user?.fullName || '',
            });
          } catch {
            // Keep default quotas if detail fetch fails
          }
        }
      })
      .catch(() => {});

    patientsApi
      .getFamilyMembers()
      .then((res) => {
        const list = Array.isArray(res) ? res : ((res as { data?: PatientDto[] })?.data ?? []);
        if (Array.isArray(list)) {
          const activeMembers = list.filter((p: PatientDto) => !p.status || p.status === 'ACTIVE');
          setFamilyMembers(activeMembers);
          if (activeMembers[0]?.id) {
            setTelehealthPatientId((prev) => prev || activeMembers[0].id);
          }
        }
      })
      .catch(() => {});
  }, [loadTimetable]);

  const handleDecideReschedule = async (
    encounterId: string,
    requestId: string,
    decision: 'APPROVE' | 'REJECT'
  ) => {
    setDecidingRescheduleId(requestId);
    try {
      await encountersApi.decideRescheduleRequest(encounterId, requestId, { decision });
      toast.success(
        decision === 'APPROVE'
          ? 'Đã đồng ý đề xuất đổi lịch.'
          : 'Đã giữ nguyên lịch khám cũ.'
      );
      await loadTimetable();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể phản hồi yêu cầu đổi lịch.');
    } finally {
      setDecidingRescheduleId(null);
    }
  };

  const handleWithdrawReschedule = async (encounterId: string, requestId: string) => {
    setDecidingRescheduleId(requestId);
    try {
      await encountersApi.withdrawRescheduleRequest(encounterId, requestId);
      toast.success('Đã thu hồi đề xuất đổi lịch. Lịch khám cũ vẫn được giữ nguyên.');
      await loadTimetable();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thu hồi đề xuất đổi lịch.');
    } finally {
      setDecidingRescheduleId(null);
    }
  };

  const handleSubmitTelehealth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContractId) {
      setTelehealthError('Không tìm thấy hợp đồng đang hoạt động để đặt lịch.');
      return;
    }
    if (!telehealthReason.trim()) {
      setTelehealthError('Vui lòng mô tả lý do hoặc triệu chứng cần bác sĩ tư vấn.');
      return;
    }
    setTelehealthError('');
    setSubmittingTelehealth(true);
    try {
      await encountersApi.createAdHocEncounter({
        contractId: activeContractId,
        patientId: telehealthPatientId || undefined,
        encounterType: 'TELEHEALTH',
        desiredDate: telehealthDate,
        desiredTime: telehealthTime,
        reason: telehealthReason.trim(),
      });
      await loadTimetable();
      toast.success('Đã gửi yêu cầu Tư vấn Video tới Bác sĩ phụ trách.');
      setTelehealthReason('');
      setTelehealthModalOpen(false);
    } catch (err) {
      setTelehealthError(
        err instanceof Error ? err.message : 'Không thể gửi yêu cầu Tư vấn Video.'
      );
    } finally {
      setSubmittingTelehealth(false);
    }
  };

  const canBookTelehealth =
    Boolean(activeContractId) &&
    (quotas.videoPolicy === 'UNLIMITED' ||
      quotas.videoPolicy === 'CONTRACT' ||
      quotas.telehealth > 0);

  const isActiveVisitStatus = (s: Appointment['status']) =>
    s === 'requested' ||
    s === 'confirmed' ||
    s === 'on_the_way' ||
    s === 'arrived' ||
    s === 'in_progress' ||
    s === 'pending_record';

  const filteredAppointments = [...appointments].sort((a, b) =>
    `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`),
  );

  const arrivedEncounters = appointments.filter((a) => a.status === 'arrived');
  const onTheWayEncounters = appointments.filter((a) => a.status === 'on_the_way');
  const hasActiveTelehealthEncounter = appointments.some(
    (a) => a.type === 'telehealth' && isActiveVisitStatus(a.status),
  );

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 font-sans antialiased">
      <main className="w-full max-w-7xl mx-auto py-5 sm:py-7 px-4 sm:px-6 lg:px-8 space-y-5">
        {/* 1. COMPACT HEADER */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Lịch Hẹn Khám Gia Đình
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
                <Link href="/family/appointments/book-video">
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

            <Button asChild variant="outline" size="sm" className="rounded-xl text-xs font-semibold gap-1.5">
              <Link href="/family/telemedicine">
                <span className="material-symbols-outlined text-[16px] text-sky-600">videocam</span>
                <span>Phòng khám Video</span>
              </Link>
            </Button>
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
              <strong
                className={`tabular-nums font-bold ${
                  quotas.home === 0 ? 'text-amber-700' : 'text-slate-900'
                }`}
              >
                {quotas.totalHome > 0
                  ? `${quotas.home}/${quotas.totalHome} lượt còn lại`
                  : `${quotas.home} lượt còn lại`}
              </strong>
            </div>

            <span aria-hidden="true" className="hidden sm:inline text-slate-300">
              •
            </span>

            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-sky-600">videocam</span>
              <span className="text-slate-600">Tư vấn Video:</span>
              {quotas.videoPolicy === 'UNLIMITED' ? (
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

        {!hasActiveTelehealthEncounter && canBookTelehealth && (
          <TelehealthQuotaCallout
            videoPolicy={quotas.videoPolicy}
            remainingTelehealth={quotas.telehealth}
            totalTelehealth={quotas.totalTelehealth}
            doctorName={quotas.doctorName}
            canBook
          />
        )}

        {/* 3. PRIORITY ACTION BANNERS (Needs Reschedule + 1-Tap Arrival Confirmation + Tripartite Reschedule Decisions) */}
        {(() => {
          const needsRescheduleEncounters = rawEncounters.filter(
            (e) =>
              Boolean(e.needsReschedule) &&
              !['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(
                String(e.encounterStatus || '').toUpperCase()
              )
          );
          if (needsRescheduleEncounters.length === 0) return null;
          return (
            <section
              aria-label="Lịch hẹn cần dời do trùng lịch bác sĩ thay thế"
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
                          Cần dời lịch (trùng lịch BS thay thế)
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
          pendingReschedules.length > 0 ||
          outgoingReschedules.length > 0) && (
          <section aria-label="Việc cần xác nhận ngay" className="space-y-3">
            {outgoingReschedules.map((req) => {
              const newDate = formatVnDate(req.proposedDate.slice(0, 10));
              const newTime = req.proposedTime.includes('T')
                ? req.proposedTime.slice(11, 16)
                : req.proposedTime.slice(0, 5);
              const hour = Number.parseInt(newTime.split(':')[0] || '8', 10);
              const slotLabel =
                hour < 12 ? 'Khung Sáng (08:00 - 11:30)' : 'Khung Chiều (13:30 - 17:30)';
              return (
                <div
                  key={`outgoing-${req.id}`}
                  className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-sky-950"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-sky-900">
                      <span className="material-symbols-outlined text-[18px] text-sky-700">
                        hourglass_top
                      </span>
                      <span>Đang chờ Bác sĩ duyệt đề xuất đổi lịch</span>
                    </div>
                    <p>
                      Đổi sang: <strong className="tabular-nums">{newDate}</strong> ·{' '}
                      <strong>{slotLabel}</strong>
                    </p>
                    <p className="text-sky-800">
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
            {pendingReschedules.map((req) => {
              const initiatorLabel =
                req.requestedByRole === 'HEALTHCARE_FACILITY'
                  ? 'Cơ sở y tế'
                  : req.requestedByRole === 'DOCTOR'
                    ? 'Bác sĩ phụ trách'
                    : 'Gia đình';
              const newDate = formatVnDate(req.proposedDate.slice(0, 10));
              const newTime = req.proposedTime.includes('T')
                ? req.proposedTime.slice(11, 16)
                : req.proposedTime.slice(0, 5);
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
                        {initiatorLabel} đề xuất đổi lịch sang {newTime} ngày {newDate}
                      </span>
                    </div>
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
                      onClick={() =>
                        void handleDecideReschedule(req.encounterId, req.id, 'REJECT')
                      }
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
          const enriched = rawEncounters.map((enc) => ({
            enc,
            lane: deriveDualLaneState(enc, now),
            canConfirm: canFamilyConfirmAttendance(enc, now),
            canReportNoShow: canFamilyReportDoctorAbsent(enc, now),
          }));
          const todayOrNeedConfirm = enriched.filter(
            (x) =>
              x.lane.reconciledStatus === 'ACTIVE' ||
              x.lane.reconciledStatus === 'PENDING_RECORD' ||
              x.canConfirm,
          );
          const upcomingList = enriched.filter((x) => x.lane.reconciledStatus === 'UPCOMING');
          const historyList = enriched.filter(
            (x) =>
              x.lane.reconciledStatus === 'COMPLETED' ||
              x.lane.reconciledStatus === 'DISPUTED' ||
              x.lane.reconciledStatus === 'CANCELLED',
          );

          const renderEncounterCard = (item: (typeof enriched)[number]) => {
            const { enc, lane, canConfirm, canReportNoShow } = item;
            const doctorName =
              enc.doctor?.doctorName || enc.doctor?.user?.name || 'Bác sĩ phụ trách';
            const dateLabel = formatVnDate(String(enc.scheduledDate || '').slice(0, 10));
            const timeLabel = formatEncounterTime(enc.scheduledTime);
            const isHome =
              String(enc.encounterType || '').toUpperCase() === 'HOME_VISIT';
            return (
              <Card key={enc.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">
                    {dateLabel} • {timeLabel} • {isHome ? 'Khám tại nhà' : 'Khám trực tuyến'}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {enc.needsReschedule && (
                      <Badge
                        data-testid={`family-needs-reschedule-badge-${enc.id}`}
                        className="bg-amber-100 text-amber-900 border-amber-300 text-[11px]"
                      >
                        Cần dời lịch (trùng lịch BS thay thế)
                      </Badge>
                    )}
                    <Badge variant="outline">{lane.familyStatusLabel}</Badge>
                  </div>
                </div>
                {enc.needsReschedule && (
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
                <p className="text-sm text-slate-700">Bác sĩ: {doctorName}</p>
                <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                  <div>
                    <span className="font-semibold">Phía Gia đình:</span>{' '}
                    {!isHome
                      ? 'Khám trực tuyến qua phòng Video'
                      : lane.familyReportedNoShow
                        ? 'Đã báo không đến'
                        : lane.familyConfirmed
                          ? 'Đã xác nhận bác sĩ có đến'
                          : canConfirm
                            ? 'Chờ xác nhận bác sĩ có đến không'
                            : 'Chưa đến giờ xác nhận'}
                  </div>
                  <div>
                    <span className="font-semibold">Phía Bác sĩ:</span>{' '}
                    {lane.hasFinalizedRecord
                      ? 'Đã gửi hồ sơ khám'
                      : lane.familyReportedNoShow
                        ? 'Đang kiểm tra sự cố'
                        : 'Chưa gửi hồ sơ khám'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canConfirm && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        className="bg-emerald-700 text-white hover:bg-emerald-800"
                        onClick={() => setConfirmModal({ encounter: enc, mode: 'ARRIVED' })}
                      >
                        Bác sĩ ĐÃ ĐẾN
                      </Button>
                      {canReportNoShow && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="border-red-300 text-red-700 hover:bg-red-50"
                          onClick={() => setConfirmModal({ encounter: enc, mode: 'NO_SHOW' })}
                        >
                          Bác sĩ KHÔNG ĐẾN
                        </Button>
                      )}
                    </>
                  )}
                  {lane.hasFinalizedRecord && !lane.familyReportedNoShow && (
                    <Link
                      href="/family/medical-book"
                      className="inline-flex h-8 items-center rounded-lg border border-teal-300 bg-teal-50 px-3 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                    >
                      Xem kết quả &amp; Đơn thuốc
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
                      className="h-8 border-amber-300 bg-amber-50/60 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      onClick={() => setConfirmModal({ encounter: enc, mode: 'REVIEW' })}
                    >
                      Đánh giá bác sĩ
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          };

          return (
            <section aria-label="Danh sách ca khám theo trạng thái" className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs">
              <Tabs defaultValue="today" className="space-y-4">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="today">
                    Hôm nay / Cần xác nhận ({todayOrNeedConfirm.length})
                  </TabsTrigger>
                  <TabsTrigger value="upcoming">Sắp tới ({upcomingList.length})</TabsTrigger>
                  <TabsTrigger value="history">Đã hoàn tất ({historyList.length})</TabsTrigger>
                </TabsList>
                <TabsContent value="today" className="space-y-3">
                  {todayOrNeedConfirm.length === 0 ? (
                    <p className="text-sm text-slate-600">Không có ca khám nào cần xác nhận hôm nay.</p>
                  ) : (
                    todayOrNeedConfirm.map(renderEncounterCard)
                  )}
                </TabsContent>
                <TabsContent value="upcoming" className="space-y-3">
                  {upcomingList.length === 0 ? (
                    <p className="text-sm text-slate-600">Chưa có lịch khám sắp tới.</p>
                  ) : (
                    upcomingList.map(renderEncounterCard)
                  )}
                </TabsContent>
                <TabsContent value="history" className="space-y-3">
                  {historyList.length === 0 ? (
                    <p className="text-sm text-slate-600">Chưa có lịch sử ca khám.</p>
                  ) : (
                    historyList.map(renderEncounterCard)
                  )}
                </TabsContent>
              </Tabs>
              <FamilyVisitConfirmModal
                open={confirmModal !== null}
                mode={confirmModal?.mode ?? 'ARRIVED'}
                encounter={confirmModal?.encounter ?? null}
                onClose={() => setConfirmModal(null)}
                onCompleted={() => {
                  setConfirmModal(null);
                  void loadTimetable();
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
          onRetry={() => void loadTimetable()}
        />
      </main>

      <AppointmentDetailDialog
        appointment={selectedTimetableApt}
        rawEncounters={rawEncounters}
        onClose={() => setSelectedTimetableApt(null)}
        onConfirmArrival={(encounter) => setConfirmModal({ encounter, mode: 'ARRIVED' })}
        onReload={loadTimetable}
      />

      <TelehealthBookingDialog
        open={telehealthModalOpen}
        todayIso={todayIso}
        familyMembers={familyMembers}
        patientId={telehealthPatientId}
        date={telehealthDate}
        time={telehealthTime}
        reason={telehealthReason}
        error={telehealthError}
        submitting={submittingTelehealth}
        onOpenChange={setTelehealthModalOpen}
        onPatientChange={setTelehealthPatientId}
        onDateChange={setTelehealthDate}
        onTimeChange={setTelehealthTime}
        onReasonChange={setTelehealthReason}
        onSubmit={(e) => void handleSubmitTelehealth(e)}
      />
    </div>
  );
}
