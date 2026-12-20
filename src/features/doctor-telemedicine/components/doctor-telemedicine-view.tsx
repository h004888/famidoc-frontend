'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Calendar,
  ClipboardEdit,
  Clock,
  HeartPulse,
  Loader2,
  RefreshCw,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useOptionalSidebar } from '@/components/ui/sidebar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EncounterItem, encountersApi } from '@/lib/api/encounters.api';
import { telehealthApi, type FamilyClinicalSnapshotMember, type TelehealthMemberDto } from '@/lib/api/telehealth.api';
import { formatVnDate } from '@/lib/calendar-dates';
import {
  canEnterTelehealthRoom,
  formatEncounterTime,
  formatTelehealthOpenAtText,
  getTelehealthRoomOpenAt,
  isTelehealthJoinWindowExpired,
  isTelehealthRoomOpenYet,
} from '@/lib/encounter-dual-lane';
import {
  ConsultNoteEditor,
  FamilyClinicalSnapshotPanel,
  TelehealthChatPanel,
  TelehealthPreJoinPreview,
  TelehealthVideoStage,
  useLivekitTelehealthRoom,
  type PreJoinPreferences,
} from '@/features/telehealth-shared';
import { VideoPrescriptionSection } from '@/features/doctor-encounters/components/video-prescription-section';
import type {
  VideoPrescriptionDraft,
  VideoPrescriptionDraftStatus,
} from '@/features/doctor-encounters/components/video-prescription-section';
import {
  prescriptionErrorMessage,
  prescriptionsApi,
} from '@/lib/api/prescriptions.api';
import {
  writeVideoPrescriptionDraft,
  writeVideoPrescriptionUiDraft,
} from '@/features/doctor-encounters/lib/video-prescription-draft';

function extractList(res: unknown): EncounterItem[] {
  if (Array.isArray(res)) return res as EncounterItem[];
  const obj = res as { data?: EncounterItem[]; items?: EncounterItem[] } | null;
  return obj?.data ?? obj?.items ?? [];
}

function resolveHouseholdLabel(enc: EncounterItem): string {
  const careGroupName = enc.contract?.careGroupName?.trim() || null;
  const familyLabelName =
    enc.contract?.familyUnit?.familyName?.trim() ||
    enc.contract?.familyRepresentativeName?.trim() ||
    enc.contract?.familyUnit?.representativeUser?.fullName?.trim() ||
    enc.contract?.familyUnit?.representativeUser?.name?.trim() ||
    enc.contract?.onSiteContactName?.trim() ||
    null;
  return (
    careGroupName ??
    familyLabelName ??
    enc.patient?.fullName ??
    enc.participants?.[0]?.patient?.fullName ??
    'Đại diện gia đình'
  );
}

function sortTelehealthQueue(list: EncounterItem[]): EncounterItem[] {
  const getCreatedTs = (enc: EncounterItem) => {
    if (!enc.createdAt) return 0;
    const ms = Date.parse(enc.createdAt);
    return Number.isFinite(ms) ? ms : 0;
  };
  return [...list].sort((a, b) => {
    const aLive = a.encounterStatus === 'IN_PROGRESS' ? 0 : 1;
    const bLive = b.encounterStatus === 'IN_PROGRESS' ? 0 : 1;
    if (aLive !== bLive) return aLive - bLive;
    const tsDiff = getCreatedTs(b) - getCreatedTs(a);
    if (tsDiff !== 0) return tsDiff;
    const aKey = `${String(a.scheduledDate || '').slice(0, 10)} ${formatEncounterTime(a.scheduledTime)}`;
    const bKey = `${String(b.scheduledDate || '').slice(0, 10)} ${formatEncounterTime(b.scheduledTime)}`;
    return bKey.localeCompare(aKey);
  });
}

function TelemedicineWorkflowGuide() {
  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3 text-xs text-sky-950">
      <p className="font-semibold">Quy trình 3 bước khi khám Video:</p>
      <ol className="mt-1 list-inside list-decimal space-y-0.5 text-sky-900">
        <li>Ghi chú khám và đơn thuốc nháp chỉ lưu nội bộ trong lúc gọi (gia đình chưa thấy).</li>
        <li>Bấm <strong>Kết Thúc Ca Khám</strong> để đóng phòng Video và gửi ghi chú + đơn thuốc cho gia đình.</li>
        <li>Chuyển sang màn hình <strong>Hoàn tất hồ sơ</strong> để chốt chẩn đoán ICD-10.</li>
      </ol>
    </div>
  );
}

export function DoctorTelemedicineView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const encounterIdParam = searchParams.get('encounterId');
  const sidebar = useOptionalSidebar();

  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [telehealthQueue, setTelehealthQueue] = useState<EncounterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasJoined, setHasJoined] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const [rxCommitted, setRxCommitted] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [prescriptionDraft, setPrescriptionDraft] =
    useState<VideoPrescriptionDraft | null>(null);
  const [prescriptionDraftStatus, setPrescriptionDraftStatus] =
    useState<VideoPrescriptionDraftStatus>('empty');
  const [attendedPatientIds, setAttendedPatientIds] = useState<string[]>([]);
  const [preJoinPrefs, setPreJoinPrefs] = useState<PreJoinPreferences>({
    micEnabled: true,
    camEnabled: true,
    micDeviceId: null,
  });
  const [snapshotMembers, setSnapshotMembers] = useState<FamilyClinicalSnapshotMember[]>([]);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [snapshotReloadKey, setSnapshotReloadKey] = useState(0);
  const [activePatientId, setActivePatientId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<string>('notes');
  const [lastSeenMessageCount, setLastSeenMessageCount] = useState(0);
  const [guideOpen, setGuideOpen] = useState(false);

  // Tự thu gọn sidebar khi bác sĩ mở phòng khám trực tiếp để tối đa hóa không gian video + bệnh án.
  useEffect(() => {
    if (encounterIdParam) {
      sidebar?.setOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounterIdParam]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      setHasJoined(false);
      setEndConfirmOpen(false);
      setEndError(null);
      setRxCommitted(false);
      setPrescriptionDraft(null);
      setSnapshotMembers([]);
      setActivePatientId('');
      setLastSeenMessageCount(0);
      try {
        if (encounterIdParam) {
          const selected = await encountersApi.getEncounterDetail(encounterIdParam);
          if (!cancelled) {
            setTelehealthQueue([]);
            setEncounter(selected);
            const fallbackId =
              selected?.patient?.id ?? selected?.participants?.[0]?.patient?.id ?? '';
            if (fallbackId) setActivePatientId(fallbackId);
            const canNotes =
              selected?.encounterType === 'TELEHEALTH' &&
              ['CONFIRMED', 'IN_PROGRESS', 'WRAP_UP'].includes(selected?.encounterStatus ?? '');
            setActiveTab(canNotes ? 'notes' : 'chat');
          }
        } else {
          const list = extractList(
            await encountersApi.getDoctorTimetable({ encounterType: 'TELEHEALTH' }),
          );
          const joinable = sortTelehealthQueue(
            list.filter((e) => canEnterTelehealthRoom(e)),
          );
          if (!cancelled) {
            setEncounter(null);
            setTelehealthQueue(joinable);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Không thể tải thông tin ca khám.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [encounterIdParam]);

  useEffect(() => {
    const id = encounter?.id;
    if (!id) return;
    let cancelled = false;
    if (typeof telehealthApi?.getClinicalSnapshot === 'function') {
      setSnapshotLoading(true);
      setSnapshotError(null);
      telehealthApi
        .getClinicalSnapshot(id)
        .then((res) => {
          if (cancelled) return;
          const members = res?.members ?? [];
          setSnapshotMembers(members);
          const participants = members.filter((m) => m.isParticipant).map((m) => m.patientId);
          setAttendedPatientIds((prev) =>
            prev.length > 0
              ? prev
              : participants.length > 0
                ? participants
                : members[0]?.patientId
                  ? [members[0].patientId]
                  : [],
          );
          setActivePatientId((prev) => {
            if (prev && members.some((m) => m.patientId === prev)) return prev;
            return members.find((m) => m.isParticipant)?.patientId ?? members[0]?.patientId ?? prev;
          });
        })
        .catch((err) => {
          if (!cancelled) {
            setSnapshotError(err instanceof Error ? err.message : 'Không tải được hồ sơ thành viên.');
          }
        })
        .finally(() => {
          if (!cancelled) setSnapshotLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [encounter?.id, snapshotReloadKey]);

  const now = new Date(nowMs);
  const activeEncounterId = encounter?.id ?? null;
  const joinWindowClosed = encounter ? isTelehealthJoinWindowExpired(encounter, now) : false;
  const roomOpenAt = encounter ? getTelehealthRoomOpenAt(encounter) : null;
  const isBeforeOpenWindow = encounter ? !isTelehealthRoomOpenYet(encounter, now) : false;
  const isJoinable =
    encounter?.encounterType === 'TELEHEALTH' &&
    !joinWindowClosed &&
    (encounter?.encounterStatus === 'CONFIRMED' || encounter?.encounterStatus === 'IN_PROGRESS');
  const isOpeningNewCall =
    encounter?.encounterStatus === 'CONFIRMED' &&
    !encounter?.telehealthSession?.doctorJoinedAt;
  const canTakeNotes =
    encounter?.encounterType === 'TELEHEALTH' &&
    ['CONFIRMED', 'IN_PROGRESS', 'WRAP_UP'].includes(encounter?.encounterStatus ?? '');

  useEffect(() => {
    if (!isBeforeOpenWindow) return;
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [isBeforeOpenWindow]);

  const roomState = useLivekitTelehealthRoom({
    encounterId: activeEncounterId,
    enabled: Boolean(activeEncounterId && isJoinable && !isBeforeOpenWindow && hasJoined),
    initialMicEnabled: preJoinPrefs.micEnabled,
    initialCamEnabled: preJoinPrefs.camEnabled,
    initialMicId: preJoinPrefs.micDeviceId,
  });

  useEffect(() => {
    if (activeTab === 'chat') {
      setLastSeenMessageCount(roomState.messages.length);
    }
  }, [activeTab, roomState.messages.length]);

  const unreadChatCount =
    activeTab === 'chat' ? 0 : Math.max(0, roomState.messages.length - lastSeenMessageCount);

  const activeMember = useMemo(
    () =>
      snapshotMembers.find((m) => m.patientId === activePatientId) ??
      snapshotMembers[0] ??
      null,
    [snapshotMembers, activePatientId],
  );

  const initialMembers = useMemo<TelehealthMemberDto[]>(
    () =>
      snapshotMembers.map((m) => ({
        id: m.patientId,
        fullName: m.fullName,
        isParticipant: m.isParticipant,
        relationshipToHead: m.relationshipToHead ?? '',
        dateOfBirth: m.dateOfBirth,
        gender: m.gender,
      })),
    [snapshotMembers],
  );

  const handlePrescriptionDraftChange = useCallback(
    (draft: VideoPrescriptionDraft | null) => {
      setPrescriptionDraft(draft);
      if (encounter) writeVideoPrescriptionDraft(encounter.id, draft);
    },
    [encounter],
  );

  const commitPrescriptionDraft = async () => {
    if (!encounter || rxCommitted) return;
    if (!prescriptionDraft) {
      writeVideoPrescriptionDraft(encounter.id, null);
      return;
    }
    try {
      await prescriptionsApi.share(encounter.id, prescriptionDraft);
    } catch (err) {
      throw new Error(
        prescriptionErrorMessage(
          err,
          'Không thể gửi đơn thuốc. Vui lòng kiểm tra lại thông tin đơn.',
        ),
      );
    }
    setRxCommitted(true);
    if (prescriptionDraft.patientId) {
      writeVideoPrescriptionUiDraft(encounter.id, prescriptionDraft.patientId, null);
    }
    setPrescriptionDraft(null);
    writeVideoPrescriptionDraft(encounter.id, null);
  };

  const toggleAttendedMember = (patientId: string) => {
    setAttendedPatientIds((prev) =>
      prev.includes(patientId) ? prev.filter((id) => id !== patientId) : [...prev, patientId],
    );
  };

  const handleConfirmDefinitiveEnd = async () => {
    if (!encounter) return;
    if (attendedPatientIds.length === 0) {
      setEndError('Vui lòng chọn ít nhất 1 thành viên đã được tư vấn.');
      return;
    }
    setEnding(true);
    setEndError(null);
    try {
      // Đóng phòng Video trước (nếu đang mở) — lỗi đơn thuốc không bao giờ chặn tắt phòng.
      if ((roomState.session || hasJoined) && !roomState.sessionEnded && !roomState.error) {
        await roomState.endCall();
      }
      await commitPrescriptionDraft();
      await telehealthApi.completeEncounter(encounter.id, attendedPatientIds);
      writeVideoPrescriptionDraft(encounter.id, null);
      setEndConfirmOpen(false);
      toast.success('Đã hoàn tất buổi Tư vấn Video và gửi kết quả cho gia đình.');
      router.push('/doctor/encounters');
    } catch (err) {
      setEndError(err instanceof Error ? err.message : 'Không thể hoàn tất phiên khám.');
    } finally {
      setEnding(false);
    }
  };

  const handleEndOnlyToWrapUp = async () => {
    if (!encounter) return;
    setEnding(true);
    setEndError(null);
    try {
      if ((roomState.session || hasJoined) && !roomState.sessionEnded && !roomState.error) {
        await roomState.endCall();
      }
      setEndConfirmOpen(false);
      router.push(`/doctor/encounters/${encounter.id}/wrap-up`);
    } catch (err) {
      setEndError(err instanceof Error ? err.message : 'Không thể đóng phòng khám.');
    } finally {
      setEnding(false);
    }
  };

  const handleGoWrapUp = async () => {
    try {
      await commitPrescriptionDraft();
      router.push(`/doctor/encounters/${encounter?.id ?? ''}/wrap-up`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Không thể lưu đơn thuốc trước khi hoàn tất.',
      );
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">Đang tải phòng khám bác sĩ...</div>
    );
  }

  if (loadError) {
    return (
      <Card className="mx-auto mt-8 max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <VideoOff className="h-5 w-5 text-muted-foreground" />
            Không tải được phòng khám Video
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>{loadError}</p>
          <Button asChild>
            <Link href="/doctor/timetable">
              <Calendar className="mr-2 h-4 w-4" />
              Xem lịch tư vấn của tôi
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!encounter) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">
              Tư vấn qua Video
            </h1>
            <p className="text-xs text-muted-foreground">
              Chọn đúng hộ gia đình từ lịch hẹn Video rồi bấm &ldquo;Vào phòng Video&rdquo; để bắt đầu cuộc gọi.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/doctor/timetable">
              <Calendar className="mr-1.5 h-4 w-4" />
              Xem lịch tư vấn của tôi
            </Link>
          </Button>
        </div>

        {telehealthQueue.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <VideoOff className="h-5 w-5 text-muted-foreground" />
                Chưa có ca khám Video khả dụng
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>Hiện không có ca khám trực tuyến nào đang chờ hoặc đang diễn ra.</p>
              <Button asChild>
                <Link href="/doctor/timetable">
                  <Calendar className="mr-2 h-4 w-4" />
                  Quay lại lịch khám
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {telehealthQueue.map((item) => {
              const itemHousehold = resolveHouseholdLabel(item);
              const dateText = item.scheduledDate
                ? formatVnDate(String(item.scheduledDate).slice(0, 10))
                : '—';
              const timeText = formatEncounterTime(item.scheduledTime);
              const isLive = String(item.encounterStatus || '').toUpperCase() === 'IN_PROGRESS';
              const itemOpenAt = getTelehealthRoomOpenAt(item);
              const itemWaitingOpen = !isTelehealthRoomOpenYet(item, now);
              return (
                <Card
                  key={item.id}
                  className="flex flex-col justify-between gap-3 border-slate-200 p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge
                        variant="outline"
                        className={
                          isLive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : itemWaitingOpen
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-sky-200 bg-sky-50 text-sky-800'
                        }
                      >
                        {isLive
                          ? 'Đang trong phòng gọi'
                          : itemWaitingOpen && itemOpenAt
                            ? `Mở lúc ${new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }).format(itemOpenAt)}`
                            : 'Đã xếp lịch Video'}
                      </Badge>
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        {timeText} · {dateText}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      Hộ gia đình: {itemHousehold}
                    </p>
                  </div>
                  <Button asChild size="sm" className="w-full gap-1.5">
                    <Link href={`/doctor/telemedicine?encounterId=${item.id}`}>
                      <Video className="h-4 w-4" />
                      Vào phòng Video
                    </Link>
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const careGroupName = encounter.contract?.careGroupName?.trim() || null;
  const householdName = resolveHouseholdLabel(encounter);
  const rawContractNumber = encounter.contract?.contractNumber?.trim() || null;
  const shortContractNumber = rawContractNumber
    ? rawContractNumber.length > 12
      ? `${rawContractNumber.slice(0, 10)}…`
      : rawContractNumber
    : null;
  const fallbackPatientName =
    encounter.patient?.fullName ?? encounter.participants?.[0]?.patient?.fullName ?? null;
  const scheduledDateText = encounter.scheduledDate
    ? formatVnDate(String(encounter.scheduledDate).slice(0, 10))
    : null;
  const scheduledTimeText = encounter.scheduledTime
    ? formatEncounterTime(encounter.scheduledTime)
    : null;
  const familyWaiting =
    Boolean(encounter.telehealthSession?.familyJoinedAt) ||
    String(encounter.encounterStatus || '').toUpperCase() === 'IN_PROGRESS';
  const minsUntilOpen =
    isBeforeOpenWindow && roomOpenAt
      ? Math.max(1, Math.ceil((roomOpenAt.getTime() - nowMs) / 60_000))
      : 0;

  // Bố cục Split Lobby gọn gàng khi đang ở bước Pre-Join (tránh bày 6 ô ghi chú trước khi vào phòng).
  if (isJoinable && !hasJoined) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 p-3 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              Phòng chờ kiểm tra thiết bị
              {careGroupName ? ` · ${careGroupName}` : ''}
            </h1>
            <p className="text-xs text-muted-foreground">
              Hộ gia đình: {householdName}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <TelehealthPreJoinPreview onPreferencesChange={setPreJoinPrefs} />
          </div>

          <Card className="space-y-4 border-slate-200 p-4 sm:p-5 lg:col-span-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">Trạng thái phòng</span>
                <Badge
                  variant="outline"
                  className={
                    familyWaiting
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }
                >
                  {familyWaiting ? 'Gia đình đang chờ trong phòng' : 'Gia đình chưa vào phòng'}
                </Badge>
              </div>
              <p className="text-base font-bold text-slate-900">
                Hộ gia đình: {householdName}
              </p>
              {scheduledTimeText && scheduledDateText && (
                <p className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Lịch hẹn: <strong>{scheduledTimeText}</strong> ngày {scheduledDateText}
                </p>
              )}
            </div>

            {snapshotMembers.length > 0 && activeMember && (
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                <p className="font-semibold text-slate-700">
                  Thành viên tham gia ({snapshotMembers.length}): {activeMember.fullName}
                </p>
                {activeMember.allergies.length > 0 ? (
                  <p className="inline-flex items-center gap-1 text-rose-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Dị ứng: {activeMember.allergies.map((a) => a.allergenName).join(', ')}
                  </p>
                ) : (
                  <p className="text-slate-600">Dị ứng: Chưa ghi nhận</p>
                )}
              </div>
            )}

            {isBeforeOpenWindow && roomOpenAt && (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                Phòng gọi Video chưa mở. Phòng sẽ mở lúc{' '}
                <strong>{formatTelehealthOpenAtText(roomOpenAt)}</strong> (trước giờ hẹn 30 phút
                {minsUntilOpen > 0 ? `, còn khoảng ${minsUntilOpen} phút` : ''}).
              </div>
            )}

            <Button
              type="button"
              size="lg"
              className="w-full font-semibold"
              disabled={isBeforeOpenWindow}
              onClick={() => setHasJoined(true)}
            >
              <Video className="mr-2 h-4 w-4" />
              {isOpeningNewCall ? 'Mở cuộc gọi Video' : 'Tham gia phòng ngay'}
            </Button>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 p-3 sm:p-4 lg:gap-5 lg:p-5 xl:grid-cols-12">
      <div className="min-w-0 space-y-3 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">
              Phòng khám Video
              {careGroupName ? ` · ${careGroupName}` : ''}
            </h1>
            <p className="text-xs text-muted-foreground">
              Hộ gia đình: {householdName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {['IN_PROGRESS', 'WRAP_UP'].includes(String(encounter.encounterStatus || '').toUpperCase()) &&
              (!isJoinable || roomState.sessionEnded) && (
                <Button type="button" size="sm" onClick={() => void handleGoWrapUp()}>
                  <ClipboardEdit className="mr-1.5 h-4 w-4" />
                  Hoàn tất hồ sơ
                </Button>
              )}
          </div>
        </div>

        {!isJoinable ? (
          <Card className="space-y-3 p-4 sm:p-6">
            <h2 className="text-base font-bold">
              {joinWindowClosed ? 'Phòng Video đã đóng' : 'Ca khám không ở trạng thái vào phòng'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {joinWindowClosed
                ? 'Đã quá thời gian vào phòng (cho phép trễ tối đa 120 phút sau giờ hẹn). Vui lòng đặt lại lịch tư vấn.'
                : `Trạng thái hiện tại: ${encounter.encounterStatus}. Bạn vẫn có thể hoàn thiện ghi chú tư vấn ở thẻ “Ghi chú khám”.`}
            </p>
            {joinWindowClosed && (
              <Button asChild size="sm" variant="outline" className="w-fit">
                <Link href="/doctor/timetable">
                  <Calendar className="mr-1.5 h-4 w-4" />
                  Xem lịch tư vấn của tôi
                </Link>
              </Button>
            )}
          </Card>
        ) : (
          <TelehealthVideoStage
            roomState={roomState}
            remoteLabel={householdName}
            allowScreenShare
            endCallLabel="Kết Thúc Ca Khám"
            onEndCall={() => setEndConfirmOpen(true)}
            sessionEndedMessage="Phiên Video đã đóng. Ghi chú tư vấn đã được gửi cho gia đình — hãy hoàn tất hồ sơ để chốt ca."
            sessionEndedAction={
              <Button asChild size="sm">
                <Link href={`/doctor/encounters/${encounter.id}/wrap-up`}>
                  <ClipboardEdit className="mr-1.5 h-4 w-4" />
                  Hoàn tất hồ sơ
                </Link>
              </Button>
            }
          />
        )}

        <Dialog open={endConfirmOpen} onOpenChange={setEndConfirmOpen}>
          <DialogContent className="z-[70] sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base">
                Kết thúc &amp; hoàn tất buổi Tư vấn Video
              </DialogTitle>
              <DialogDescription className="text-xs">
                Phòng Video sẽ đóng và gửi lời dặn + đơn thuốc hợp lệ cho gia đình.
              </DialogDescription>
            </DialogHeader>
            {snapshotMembers.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  Thành viên đã được tư vấn (*bắt buộc ≥ 1):
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {snapshotMembers.map((m) => {
                    const checked = attendedPatientIds.includes(m.patientId);
                    return (
                      <label
                        key={m.patientId}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                          checked
                            ? 'border-primary bg-primary/5 text-primary'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAttendedMember(m.patientId)}
                        />
                        <span className="truncate">{m.fullName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {prescriptionDraftStatus === 'valid' ? (
                <span>
                  Đơn thuốc: <strong className="text-emerald-700">Hợp lệ — sẽ gửi khi hoàn tất</strong>
                </span>
              ) : prescriptionDraftStatus === 'incomplete' ? (
                <span className="text-amber-800">
                  Đơn thuốc đang nhập dở chưa đủ thông tin — sẽ <strong>không gửi</strong> khi đóng phòng (có thể hoàn tất sau).
                </span>
              ) : (
                <span>
                  Đơn thuốc: <strong className="text-slate-900">Chưa kê đơn</strong>
                </span>
              )}
            </div>
            {endError && (
              <div role="alert" className="space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
                <p>{endError}</p>
                {rxCommitted && (
                  <p className="font-medium text-rose-800">
                    Lưu ý: Đơn thuốc đã được gửi cho gia đình.
                  </p>
                )}
              </div>
            )}
            <DialogFooter className="flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEndConfirmOpen(false)}
              >
                Tiếp tục khám
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={ending}
                onClick={() => void handleEndOnlyToWrapUp()}
              >
                Đóng phòng, hoàn tất sau
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={ending || attendedPatientIds.length === 0}
                onClick={() => void handleConfirmDefinitiveEnd()}
              >
                {ending ? 'Đang hoàn tất...' : 'Kết thúc & Hoàn tất ca'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="min-w-0 space-y-3 xl:col-span-5">
        {snapshotMembers.length > 0 && activeMember ? (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Users className="h-3.5 w-3.5 text-primary" />
                Đang khám cho ({snapshotMembers.length} thành viên)
              </span>
              {activeMember.isParticipant && (
                <Badge variant="outline" className="border-primary/30 bg-primary/5 text-xs text-primary">
                  Tham gia ca này
                </Badge>
              )}
            </div>

            {snapshotMembers.length > 1 && (
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Đồng bộ thành viên đang khám">
                {snapshotMembers.map((m) => {
                  const isActive = m.patientId === activeMember.patientId;
                  return (
                    <button
                      key={m.patientId}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActivePatientId(m.patientId)}
                      className={`min-h-10 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 cursor-pointer sm:min-h-8 sm:py-1 ${
                        isActive
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {m.fullName}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {activeMember.allergies.length > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-medium text-rose-800">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  Dị ứng: {activeMember.allergies.map((a) => a.allergenName).join(', ')}
                </span>
              ) : (
                <span className="text-xs text-slate-600">Chưa ghi nhận dị ứng</span>
              )}

              {activeMember.latestVitals && (
                <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs text-sky-900">
                  <HeartPulse className="h-3 w-3 shrink-0 text-sky-700" />
                  {[
                    activeMember.latestVitals.systolicBp
                      ? `HA ${activeMember.latestVitals.systolicBp}/${activeMember.latestVitals.diastolicBp ?? '--'}`
                      : null,
                    activeMember.latestVitals.heartRate
                      ? `Mạch ${activeMember.latestVitals.heartRate}`
                      : null,
                    activeMember.latestVitals.spo2
                      ? `SpO2 ${activeMember.latestVitals.spo2}%`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Có sinh hiệu'}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              {snapshotLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  <span>
                    {fallbackPatientName
                      ? `Đang khám: ${fallbackPatientName} · Đang tải hồ sơ...`
                      : 'Đang tải thông tin bệnh nhân...'}
                  </span>
                </>
              ) : (
                <>
                  <Users className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {fallbackPatientName
                      ? `Đang khám: ${fallbackPatientName}`
                      : snapshotError ?? 'Chưa có thông tin thành viên'}
                  </span>
                </>
              )}
            </span>
            {snapshotError && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                onClick={() => setSnapshotReloadKey((k) => k + 1)}
              >
                <RefreshCw className="mr-1 h-3 w-3" />
                Thử lại
              </Button>
            )}
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex flex-col"
        >
          <TabsList className="flex w-full overflow-x-auto sm:grid sm:grid-cols-4">
            <TabsTrigger value="notes" className="shrink-0 px-2.5 text-xs sm:px-1 sm:text-sm xl:text-xs 2xl:text-sm">
              Ghi chú khám
            </TabsTrigger>
            <TabsTrigger value="chat" className="shrink-0 gap-1.5 px-2.5 text-xs sm:px-1 sm:text-sm xl:text-xs 2xl:text-sm">
              <span>Chat y tế</span>
              {unreadChatCount > 0 && (
                <span
                  aria-label={`${unreadChatCount} tin nhắn chưa đọc`}
                  className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white"
                >
                  {unreadChatCount}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="prescription" className="shrink-0 px-2.5 text-xs sm:px-1 sm:text-sm xl:text-xs 2xl:text-sm">
              Đơn thuốc
            </TabsTrigger>
            <TabsTrigger value="snapshot" className="shrink-0 px-2.5 text-xs sm:px-1 sm:text-sm xl:text-xs 2xl:text-sm">
              Hồ sơ
            </TabsTrigger>
          </TabsList>

          <TabsContent value="notes" className="mt-3">
            <ConsultNoteEditor
              encounterId={encounter.id}
              readOnly={!canTakeNotes}
              initialMembers={initialMembers}
              selectedPatientId={activePatientId || undefined}
              onPatientChange={setActivePatientId}
              hideMemberSelector={snapshotMembers.length > 0}
            />
          </TabsContent>

          <TabsContent value="chat" className="mt-3 h-[520px] overflow-hidden xl:h-[calc(100dvh-15rem)]">
            <TelehealthChatPanel
              encounterId={encounter.id}
              currentRole="DOCTOR"
              messages={roomState.messages}
              isFallbackChat={roomState.isFallbackChat}
              onSendMessage={roomState.sendMessage}
              onUploadAttachment={roomState.uploadAttachment}
            />
          </TabsContent>

          <TabsContent value="prescription" className="mt-3 max-h-[calc(100dvh-15rem)] overflow-y-auto">
            <VideoPrescriptionSection
              encounter={encounter}
              mode="draft"
              initialMembers={initialMembers}
              selectedPatientId={activePatientId || undefined}
              onPatientChange={setActivePatientId}
              hideMemberSelector={snapshotMembers.length > 0}
              initialDraft={prescriptionDraft}
              onDraftChange={handlePrescriptionDraftChange}
              onDraftStatusChange={setPrescriptionDraftStatus}
            />
          </TabsContent>

          <TabsContent value="snapshot" className="mt-3 max-h-[calc(100dvh-15rem)] overflow-y-auto">
            <FamilyClinicalSnapshotPanel
              encounterId={encounter.id}
              familyId={encounter.contract?.familyUnit?.id}
              contractId={encounter.contractId || encounter.contract?.id}
              initialSnapshotMembers={snapshotMembers}
              selectedPatientId={activePatientId || undefined}
              onPatientChange={setActivePatientId}
              hideMemberSelector={snapshotMembers.length > 0}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
