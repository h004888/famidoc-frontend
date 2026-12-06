'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronLeft, Eye } from 'lucide-react';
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

  const lane = deriveDualLaneState(encounter);
  const activeMember = members.find((m) => m.id === activePatientId) ?? members[0];
  const isLocked = LOCKED_STATUSES.has(String(encounter.encounterStatus));
  const isWaitingFamilyArrival =
    !isLocked &&
    String(encounter.encounterType || '').toUpperCase() === 'HOME_VISIT' &&
    !encounter.familyConfirmedArrivalAt;
  const beforeStartMessage =
    !isLocked &&
    encounter.encounterStatus === 'CONFIRMED' &&
    !isVisitDayReached(encounter.scheduledDate)
      ? `Chưa đến ngày khám ${formatScheduledDateVn(encounter.scheduledDate)}`
      : isWaitingFamilyArrival
        ? 'Sổ khám đang khóa: Vui lòng yêu cầu gia đình xác nhận bác sĩ đã đến thăm khám để mở khóa Sổ khám.'
        : null;

  const handleStartExam = (patientId: string) => {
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
          hasHomeEnvironment: true,
          finalizedCount: (encounter.clinicalEmrs ?? []).filter((e) => e.isFinalized).length,
          presentCount: (encounter.participants ?? []).filter(
            (p) => p.attendanceStatus !== 'ABSENT',
          ).length,
          hasPrescriptionPending: false,
          doctorCompletedAt: encounter.doctorCompletedAt ?? null,
        })}
      />

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-slate-900">
            CA KHÁM • {formatScheduledDateVn(encounter.scheduledDate)} (
            {formatEncounterTime(encounter.scheduledTime)})
          </h1>
          {(encounter.encounterStatus === 'COMPLETED' ||
            Boolean(encounter.doctorCompletedAt) ||
            isLocked) && (
            <div className="flex flex-wrap items-center gap-2">
              {(encounter.encounterStatus === 'COMPLETED' ||
                Boolean(encounter.doctorCompletedAt)) && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Đã hoàn tất ca khám tại nhà
                </span>
              )}
              {isLocked && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Chỉ xem
                </span>
              )}
            </div>
          )}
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
            const isAbsent = participant?.attendanceStatus === 'ABSENT';
            const isMemberDisabled = isAbsent || Boolean(beforeStartMessage);
            const symbol = isExamining
              ? '●'
              : isFinalized
                ? '✓'
                : isAbsent
                  ? '─'
                  : '○';

            return (
              <button
                key={m.id}
                type="button"
                disabled={isMemberDisabled}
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
                <span aria-hidden="true" className="w-3 text-center font-bold">
                  {symbol}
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
