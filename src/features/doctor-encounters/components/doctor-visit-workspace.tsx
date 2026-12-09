'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  Circle,
  CircleDot,
  Clock,
  Home,
  UserX,
  Video,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { getApiErrorCode } from '@/lib/api/api-error-code';
import {
  encountersApi,
  type EncounterItem,
  type EncounterPatient,
  type ParticipantAttendanceStatus,
} from '@/lib/api/encounters.api';
import { medicalBooksApi, type BookVisitDetail } from '@/lib/api/medical-books.api';
import {
  deriveDualLaneState,
  formatEncounterTime,
  formatRemainingRecordDeadline,
} from '@/lib/encounter-dual-lane';
import { resolveEncounterMembers } from '../lib/resolve-encounter-members';
import { isVisitDayReached, resolveVisitStep } from '../lib/visit-flow';
import { VisitStepper } from './visit-stepper';
import { HouseholdVisitOverview } from './household-visit-overview';
import { MemberExamWizard } from './member-exam-wizard';
import { MemberVisitRecordView } from './member-visit-record-view';
import {
  VisitCompletionSummary,
  type MemberCompletionSummary,
} from './visit-completion-summary';

export function resolveWorkspaceMembers(encounter: EncounterItem | null): EncounterPatient[] {
  return resolveEncounterMembers(encounter);
}

function formatScheduledDateVn(rawDate?: string): string {
  if (!rawDate) return '';
  const datePart = String(rawDate).slice(0, 10);
  const [yyyy, mm, dd] = datePart.split('-');
  if (yyyy && mm && dd) return `${dd}/${mm}/${yyyy}`;
  return datePart;
}

type WorkspaceViewMode = 'overview' | 'member-exam' | 'summary';
type VisitDetailStatus = 'idle' | 'loading' | 'ready' | 'error';

const LOCKED_STATUSES = new Set(['DISPUTED', 'NO_SHOW', 'CANCELLED', 'COMPLETED']);

export function DoctorVisitWorkspace({
  encounterId,
  initialPatientId,
}: {
  encounterId: string;
  initialPatientId?: string;
}) {
  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('overview');
  const [activePatientId, setActivePatientId] = useState<string>(initialPatientId ?? '');
  const [visitDetailsByPatient, setVisitDetailsByPatient] = useState<
    Record<string, BookVisitDetail>
  >({});
  const [visitDetailStatus, setVisitDetailStatus] = useState<VisitDetailStatus>('idle');
  const [visitDetailError, setVisitDetailError] = useState<string | null>(null);
  const [visitFetchNonce, setVisitFetchNonce] = useState(0);
  const [memberSummaries, setMemberSummaries] = useState<
    Record<string, MemberCompletionSummary>
  >({});
  const [completing, setCompleting] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const detail = await encountersApi.getEncounterDetail(encounterId);
      if (!detail) {
        throw new Error('Không tìm thấy ca khám.');
      }
      setEncounter(detail);
      if (detail.doctorCompletedAt || detail.encounterStatus === 'COMPLETED') {
        setViewMode('summary');
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể tải thông tin ca khám.',
      );
    } finally {
      setLoading(false);
    }
  }, [encounterId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const members = useMemo<EncounterPatient[]>(() => {
    return resolveWorkspaceMembers(encounter);
  }, [encounter]);

  const familyId = encounter?.contract?.familyUnit?.id ?? '';

  useEffect(() => {
    if (viewMode !== 'member-exam' || !familyId || !activePatientId) return;
    if (visitDetailsByPatient[activePatientId]) {
      setVisitDetailStatus('ready');
      setVisitDetailError(null);
      return;
    }

    const controller = new AbortController();
    setVisitDetailStatus('loading');
    setVisitDetailError(null);

    medicalBooksApi
      .visit(encounterId, controller.signal, activePatientId)
      .then((detail) => {
        if (controller.signal.aborted) return;
        setVisitDetailsByPatient((prev) => ({ ...prev, [activePatientId]: detail }));
        setVisitDetailStatus('ready');
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const code = getApiErrorCode(err);
        if (code === 'VISIT_LOCKED') {
          setEncounter((prev) =>
            prev ? { ...prev, encounterStatus: 'DISPUTED' } : prev,
          );
          setViewMode('overview');
          return;
        }
        setVisitDetailError(
          err instanceof Error && err.message
            ? err.message
            : 'Không thể tải trang khám của thành viên.',
        );
        setVisitDetailStatus('error');
      });

    return () => controller.abort();
  }, [
    viewMode,
    familyId,
    activePatientId,
    encounterId,
    visitDetailsByPatient,
    visitFetchNonce,
  ]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl p-6 text-sm text-slate-600">
        Đang tải không gian làm việc ca khám...
      </div>
    );
  }

  if (error || !encounter) {
    return (
      <div className="mx-auto max-w-3xl p-6 space-y-3">
        <Card className="p-5 border border-rose-200 bg-rose-50 text-sm text-rose-800">
          {error || 'Không tìm thấy ca khám.'}
        </Card>
        <Link href="/doctor/timetable" className="inline-flex items-center text-sm font-semibold text-teal-800 hover:underline">
          <ChevronLeft className="w-4 h-4 mr-1" />
          Quay về Lịch trực &amp; Ca khám
        </Link>
      </div>
    );
  }

  const isHomeVisit =
    !encounter.encounterType ||
    String(encounter.encounterType).toUpperCase() === 'HOME_VISIT';

  if (!isHomeVisit) {
    const statusUpper = String(encounter.encounterStatus || '').toUpperCase();
    const isCompletedOnline = statusUpper === 'COMPLETED';
    const canWrapUp = ['IN_PROGRESS', 'WRAP_UP', 'COMPLETED'].includes(statusUpper);
    return (
      <div className="mx-auto max-w-2xl p-6 space-y-4">
        <Link
          href="/doctor/timetable"
          className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:underline"
        >
          <ChevronLeft className="h-4 w-4" />
          Quay về Lịch trực &amp; Ca khám
        </Link>
        <Card className="p-6 border border-indigo-200 bg-indigo-50/40 space-y-3">
          <h1 className="text-base font-bold text-slate-900">
            Đây là ca Tư vấn trực tuyến (Video)
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Màn hình Sổ khám hộ gia đình chỉ áp dụng cho lịch khám tại nhà. Vui lòng mở đúng
            luồng Tư vấn Video để thực hiện cuộc gọi hoặc hoàn tất ghi chú &amp; lời dặn cho gia đình.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {!isCompletedOnline && (
              <Button asChild size="sm">
                <Link href={`/doctor/telemedicine?encounterId=${encodeURIComponent(encounterId)}`}>
                  Vào phòng Tư vấn Video
                </Link>
              </Button>
            )}
            {canWrapUp && (
              <Button asChild size="sm" variant={isCompletedOnline ? 'default' : 'outline'}>
                <Link href={`/doctor/encounters/${encodeURIComponent(encounterId)}/wrap-up`}>
                  {isCompletedOnline ? 'Xem hồ sơ Tư vấn Video' : 'Hoàn tất & ghi lời dặn'}
                </Link>
              </Button>
            )}
          </div>
        </Card>
      </div>
    );
  }

  const lane = deriveDualLaneState(encounter);
  const activeMember = members.find((m) => m.id === activePatientId) ?? members[0];
  const isLocked = LOCKED_STATUSES.has(String(encounter.encounterStatus));
  const isWaitingFamilyArrival =
    !isLocked &&
    String(encounter.encounterType || '').toUpperCase() === 'HOME_VISIT' &&
    !encounter.familyConfirmedArrivalAt;
  const sessionStartMs = encounter.sessionDeadlines?.sessionStartAt
    ? new Date(encounter.sessionDeadlines.sessionStartAt).getTime()
    : NaN;
  const isBeforeSessionStart =
    !Number.isNaN(sessionStartMs) && Date.now() < sessionStartMs;
  const sessionStartClock = isBeforeSessionStart
    ? new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(sessionStartMs))
    : null;
  const beforeStartMessage =
    !isLocked &&
    encounter.encounterStatus === 'CONFIRMED' &&
    !isVisitDayReached(encounter.scheduledDate)
      ? `Chưa đến ngày khám ${formatScheduledDateVn(encounter.scheduledDate)}`
      : isWaitingFamilyArrival
        ? isBeforeSessionStart
          ? `Sổ khám đang khóa: Chưa đến khung giờ ca khám (bắt đầu lúc ${sessionStartClock}). Gia đình sẽ xác nhận bác sĩ có mặt khi đến giờ khám.`
          : 'Sổ khám đang khóa: Vui lòng yêu cầu gia đình xác nhận bác sĩ đã đến thăm khám để mở khóa Sổ khám.'
        : null;

  const handleStartExam = (patientId: string) => {
    const participant = (encounter.participants ?? []).find((p) => p.patientId === patientId);
    const emr = (encounter.clinicalEmrs ?? []).find((e) => e.patientId === patientId);
    const isFinalized = Boolean(emr?.isFinalized);
    const attendanceStatus = participant?.attendanceStatus ?? 'PLANNED';
    if (!isFinalized && !isLocked && attendanceStatus === 'PLANNED') {
      toast.error('Vui lòng điểm danh Có mặt cho thành viên trước khi khám.');
      return;
    }
    if (!isFinalized && !isLocked && attendanceStatus === 'ABSENT') {
      toast.error('Thành viên đã được đánh dấu vắng mặt.');
      return;
    }
    setActivePatientId(patientId);
    setViewMode('member-exam');
  };

  const handleChangeAttendance = async (
    patientId: string,
    nextStatus: Exclude<ParticipantAttendanceStatus, 'EXAMINED'>,
    absenceReason?: string,
  ) => {
    const res = await encountersApi.updateParticipantAttendance(
      encounterId,
      patientId,
      nextStatus,
      absenceReason,
    );
    setEncounter((prev) => {
      if (!prev) return prev;
      const nextAbsenceReason =
        res.absenceReason ?? (nextStatus === 'ABSENT' ? absenceReason ?? null : null);
      const existingParticipants = prev.participants ?? [];
      const exists = existingParticipants.some((p) => p.patientId === patientId);
      const participants = exists
        ? existingParticipants.map((p) =>
            p.patientId === patientId
              ? {
                  ...p,
                  attendanceStatus: nextStatus,
                  absenceReason: nextAbsenceReason,
                }
              : p,
          )
        : [
            ...existingParticipants,
            {
              id: `local-${patientId}`,
              patientId,
              attendanceStatus: nextStatus,
              absenceReason: nextAbsenceReason,
              patient: resolveEncounterMembers(prev).find((m) => m.id === patientId),
            },
          ];
      return { ...prev, participants };
    });
  };

  const handleCompleteVisit = async (lateCompletionReason?: string) => {
    setCompleting(true);
    try {
      const updated = await encountersApi.completeEncounter(encounterId, {
        lateCompletionReason,
      });
      setEncounter((prev) => (prev ? { ...prev, ...updated } : updated));
      setViewMode('summary');
    } finally {
      setCompleting(false);
    }
  };

  const activeVisitDetail = activeMember
    ? visitDetailsByPatient[activeMember.id]
    : undefined;

  const participantStatusByPatient = new Map(
    (encounter.participants ?? []).map((p) => [p.patientId, p.attendanceStatus]),
  );
  const presentMemberCount =
    members.length > 0
      ? members.filter((m) => participantStatusByPatient.get(m.id) !== 'ABSENT').length
      : (encounter.participants ?? []).filter((p) => p.attendanceStatus !== 'ABSENT').length;
  const finalizedMemberCount = (encounter.clinicalEmrs ?? []).filter((e) => e.isFinalized).length;

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/doctor/timetable"
          className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:underline"
        >
          <ChevronLeft className="h-4 w-4" />
          Quay về Lịch trực &amp; Ca khám
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline">
            Xác nhận gia đình:{' '}
            {lane.familyConfirmed ? '✓ Đã xác nhận có đến' : 'Chờ gia đình xác nhận'}
          </Badge>
          {lane.remainingRecordHours !== null && !encounter.doctorCompletedAt && (
            <Badge
              variant="outline"
              className={
                lane.isOverdue
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }
            >
              {lane.isOverdue
                ? 'Đã quá hạn 23:59 ngày khám'
                : `Hạn chốt hồ sơ: ${formatRemainingRecordDeadline(lane.remainingRecordHours)}`}
            </Badge>
          )}
        </div>
      </div>

      <VisitStepper
        current={resolveVisitStep({
          encounterStatus: String(encounter.encounterStatus ?? ''),
          hasHomeEnvironment: !isWaitingFamilyArrival,
          finalizedCount: finalizedMemberCount,
          presentCount: presentMemberCount,
          hasPrescriptionPending: false,
          doctorCompletedAt: encounter.doctorCompletedAt ?? null,
        })}
      />

      <Card className="border-slate-200 bg-gradient-to-r from-teal-50/70 via-white to-white p-4 sm:px-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-teal-200/80 bg-teal-50 text-teal-700">
              {encounter.encounterType === 'TELEHEALTH' ? (
                <Video className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Home className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-teal-800">
                  {encounter.encounterType === 'TELEHEALTH'
                    ? 'Ca tư vấn trực tuyến'
                    : 'Ca khám tại nhà'}
                </span>
                {encounter.contract?.contractNumber && (
                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                    #{encounter.contract.contractNumber}
                  </span>
                )}
              </div>
              <h1 className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  {formatScheduledDateVn(encounter.scheduledDate)}
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-teal-800">
                  <Clock className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  {formatEncounterTime(encounter.scheduledTime)}
                </span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'member-exam' && activeMember && (
              <Badge
                variant="outline"
                className="border-teal-200 bg-teal-50/80 text-teal-900 font-semibold"
              >
                Đang khám: {activeMember.fullName}
              </Badge>
            )}
            <Badge
              variant="outline"
              className="border-slate-200 bg-slate-50 text-slate-700 tabular-nums"
            >
              Đã chốt: {finalizedMemberCount}/{presentMemberCount} thành viên
            </Badge>
          </div>
        </div>
      </Card>

      {beforeStartMessage && (
        <div
          role="alert"
          className="rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-900"
        >
          {beforeStartMessage}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[230px_1fr] items-start">
        <nav
          aria-label="Danh sách thành viên"
          className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5"
        >
          <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Thành viên ({members.length})
          </p>
          {members.map((m) => {
            const participant = (encounter.participants ?? []).find(
              (p) => p.patientId === m.id,
            );
            const emr = (encounter.clinicalEmrs ?? []).find(
              (e) => e.patientId === m.id,
            );
            const isExamining =
              viewMode === 'member-exam' && activeMember?.id === m.id;
            const isFinalized = Boolean(emr?.isFinalized);
            const attendanceStatus = participant?.attendanceStatus ?? 'PLANNED';
            const isAbsent = attendanceStatus === 'ABSENT';
            const needsAttendance =
              !isFinalized && !isLocked && attendanceStatus === 'PLANNED';
            const isMemberDisabled =
              isAbsent || needsAttendance || Boolean(beforeStartMessage);
            const memberStatus = isExamining
              ? 'examining'
              : isFinalized
                ? 'finalized'
                : isAbsent
                  ? 'absent'
                  : 'pending';

            return (
              <button
                key={m.id}
                type="button"
                disabled={isMemberDisabled}
                title={
                  needsAttendance
                    ? 'Vui lòng điểm danh Có mặt trước khi khám'
                    : undefined
                }
                onClick={() => {
                  if (!isMemberDisabled) {
                    handleStartExam(m.id);
                  }
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                  isExamining
                    ? 'bg-teal-50 text-teal-900 border border-teal-200'
                    : isMemberDisabled
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  aria-hidden="true"
                  data-status={memberStatus}
                  className="flex size-4 shrink-0 items-center justify-center"
                >
                  {memberStatus === 'examining' ? (
                    <CircleDot className="h-3.5 w-3.5 text-teal-700" />
                  ) : memberStatus === 'finalized' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : memberStatus === 'absent' ? (
                    <UserX className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </span>
                <span className="truncate">{m.fullName}</span>
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-4">
          {viewMode === 'overview' && (
            <HouseholdVisitOverview
              encounter={encounter}
              members={members}
              isOverdue={lane.isOverdue}
              isLocked={isLocked}
              beforeStartMessage={beforeStartMessage}
              completing={completing}
              onStartExam={handleStartExam}
              onChangeAttendance={handleChangeAttendance}
              onCompleteVisit={handleCompleteVisit}
            />
          )}

          {viewMode === 'member-exam' && activeMember && (
            <>
              {visitDetailStatus === 'loading' && (
                <Card
                  data-testid="wizard-skeleton"
                  className="p-6 border border-slate-200 bg-white space-y-3 animate-pulse"
                >
                  <div className="h-5 w-48 bg-slate-200 rounded" />
                  <div className="h-24 w-full bg-slate-100 rounded" />
                  <div className="h-10 w-32 bg-slate-200 rounded ml-auto" />
                </Card>
              )}

              {visitDetailStatus === 'error' && (
                <Card className="p-5 border border-rose-200 bg-rose-50 space-y-3 text-xs text-rose-800">
                  <div role="alert" className="font-semibold">
                    {visitDetailError}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setViewMode('overview')}
                    >
                      Quay lại
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setVisitFetchNonce((n) => n + 1)}
                    >
                      Tải lại
                    </Button>
                  </div>
                </Card>
              )}

              {visitDetailStatus === 'ready' && activeVisitDetail && (
                <div className="space-y-4">
                  {activeVisitDetail.isFinalized || isLocked ? (
                    <MemberVisitRecordView
                      detail={activeVisitDetail}
                      familyId={familyId}
                      member={activeMember}
                      onBackToOverview={() =>
                        setViewMode(
                          encounter.doctorCompletedAt ||
                            encounter.encounterStatus === 'COMPLETED'
                            ? 'summary'
                            : 'overview',
                        )
                      }
                    />
                  ) : (
                    <MemberExamWizard
                      key={activeMember.id}
                      encounterId={encounterId}
                      encounter={encounter}
                      member={activeMember}
                      initialVisitDetail={activeVisitDetail}
                      onBackToOverview={() => setViewMode('overview')}
                      onFinalized={async (summary) => {
                        setMemberSummaries((prev) => ({
                          ...prev,
                          [summary.patientId]: summary,
                        }));
                        setVisitDetailsByPatient((prev) => {
                          const copy = { ...prev };
                          delete copy[summary.patientId];
                          return copy;
                        });
                        await loadWorkspace();
                        setViewMode('overview');
                      }}
                    />
                  )}
                </div>
              )}
            </>
          )}

          {viewMode === 'summary' && (
            <VisitCompletionSummary
              encounter={encounter}
              members={members}
              memberSummaries={Object.values(memberSummaries)}
              onViewMember={handleStartExam}
            />
          )}
        </div>
      </div>
    </div>
  );
}
