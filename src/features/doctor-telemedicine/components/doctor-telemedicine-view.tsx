'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Calendar, ClipboardEdit, Video, VideoOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EncounterItem, encountersApi } from '@/lib/api/encounters.api';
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
  TelehealthVideoStage,
  useLivekitTelehealthRoom,
} from '@/features/telehealth-shared';
import { VideoPrescriptionSection } from '@/features/doctor-encounters/components/video-prescription-section';
import type { VideoPrescriptionDraft } from '@/features/doctor-encounters/components/video-prescription-section';
import {
  prescriptionErrorMessage,
  prescriptionsApi,
} from '@/lib/api/prescriptions.api';
import { writeVideoPrescriptionDraft } from '@/features/doctor-encounters/lib/video-prescription-draft';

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

export function DoctorTelemedicineView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const encounterIdParam = searchParams.get('encounterId');

  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [telehealthQueue, setTelehealthQueue] = useState<EncounterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasJoined, setHasJoined] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [prescriptionDraft, setPrescriptionDraft] =
    useState<VideoPrescriptionDraft | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      setHasJoined(false);
      setEndConfirmOpen(false);
      setEndError(null);
      setPrescriptionDraft(null);
      try {
        if (encounterIdParam) {
          // Link trực tiếp: lấy đúng ca theo ID để mở phòng khám.
          const selected = await encountersApi.getEncounterDetail(encounterIdParam);
          if (!cancelled) {
            setTelehealthQueue([]);
            setEncounter(selected);
          }
        } else {
          // Mở từ menu Tư vấn qua video (chưa chọn ca): chỉ hiện danh sách ca Video để bác sĩ chủ động chọn mở phòng.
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
  });

  const handlePrescriptionDraftChange = useCallback(
    (draft: VideoPrescriptionDraft | null) => {
      setPrescriptionDraft(draft);
      if (encounter) writeVideoPrescriptionDraft(encounter.id, draft);
    },
    [encounter],
  );

  const commitPrescriptionDraft = async () => {
    if (!encounter) return;
    if (!prescriptionDraft) {
      writeVideoPrescriptionDraft(encounter.id, null);
      return;
    }
    // Chỉ lưu đơn khi bác sĩ kết thúc ca: gia đình chưa thấy gì trước đó.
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
    setPrescriptionDraft(null);
    writeVideoPrescriptionDraft(encounter.id, null);
  };

  const handleConfirmDefinitiveEnd = async () => {
    setEnding(true);
    setEndError(null);
    try {
      await commitPrescriptionDraft();
      await roomState.endCall();
      router.push(`/doctor/encounters/${encounter?.id ?? ''}/wrap-up`);
    } catch (err) {
      setEndError(err instanceof Error ? err.message : 'Không thể kết thúc phiên khám.');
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
            Không tải được phòng khám Telehealth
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
              Tư vấn qua Video (Telehealth)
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
                Chưa có ca khám Telehealth khả dụng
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
                    <p className="text-xs text-muted-foreground break-all">
                      {item.contract?.contractNumber
                        ? `HĐ #${item.contract.contractNumber} • `
                        : ''}
                      Mã ca: {item.id}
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

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 p-3 sm:p-4 lg:gap-6 lg:p-6 xl:grid-cols-12">
      <div className="min-w-0 space-y-4 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">
              Phòng Khám Bác Sĩ (Telehealth)
              {careGroupName ? ` · ${careGroupName}` : ''}
            </h1>
            <p className="text-xs text-muted-foreground">
              Hộ gia đình: {householdName}
              {encounter.contract?.contractNumber ? ` • HĐ #${encounter.contract.contractNumber}` : ''}
            </p>
          </div>
          {hasJoined && !roomState.sessionEnded && (
            <Button variant="destructive" size="sm" onClick={() => setEndConfirmOpen(true)}>
              Kết Thúc Ca Khám
            </Button>
          )}
          {['IN_PROGRESS', 'WRAP_UP'].includes(String(encounter.encounterStatus || '').toUpperCase()) &&
            (!hasJoined || roomState.sessionEnded) && (
              <Button type="button" size="sm" onClick={() => void handleGoWrapUp()}>
                <ClipboardEdit className="mr-1.5 h-4 w-4" />
                Hoàn tất hồ sơ
              </Button>
            )}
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
        ) : !hasJoined ? (
          <Card className="space-y-4 p-4 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-base font-bold">Phòng chờ Bác sĩ (Pre-Join)</h2>
              <p className="text-xs text-muted-foreground">
                Hộ gia đình: {householdName} · Trình duyệt sẽ hỏi quyền Micro &amp; Camera khi vào
                phòng. Bạn có thể ghi chú cho gia đình ngay trong lúc gọi ở thẻ “Ghi chú khám”.
              </p>
            </div>
            {isBeforeOpenWindow && roomOpenAt && (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                Phòng gọi Video chưa mở. Phòng sẽ mở lúc{' '}
                <strong>{formatTelehealthOpenAtText(roomOpenAt)}</strong> (trước giờ hẹn 30 phút).
                Bạn vẫn có thể xem hồ sơ hoặc soạn ghi chú chuẩn bị trước buổi khám.
              </div>
            )}
            <Button
              type="button"
              className="w-full sm:w-auto"
              disabled={isBeforeOpenWindow}
              onClick={() => setHasJoined(true)}
            >
              {isOpeningNewCall ? 'Mở cuộc gọi Video' : 'Tham gia phòng ngay'}
            </Button>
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

        {endConfirmOpen && (
          <Card className="space-y-3 border-rose-200 bg-rose-50/70 p-4">
            <p className="text-xs font-bold text-slate-900">
              Bạn muốn xử lý phiên Video này như thế nào?
            </p>
            <p className="text-xs text-slate-600">
              Khi kết thúc hẳn, ghi chú tư vấn và đơn thuốc nháp sẽ được lưu, gửi cho gia đình.
            </p>
            {endError && (
              <p role="alert" className="text-xs text-rose-700">
                {endError}
              </p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setEndConfirmOpen(false);
                  setHasJoined(false);
                }}
              >
                Tạm rời phòng (Giữ phòng mở)
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={ending}
                onClick={() => void handleConfirmDefinitiveEnd()}
              >
                Kết thúc hẳn &amp; Ghi hồ sơ
              </Button>
            </div>
          </Card>
        )}
      </div>

      <div className="min-w-0 xl:col-span-5">
        <Tabs defaultValue={canTakeNotes ? 'notes' : 'chat'} className="flex h-[75dvh] min-h-[480px] flex-col xl:h-[720px]">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="notes" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Ghi chú khám</TabsTrigger>
            <TabsTrigger value="chat" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Chat y tế</TabsTrigger>
            <TabsTrigger value="prescription" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Đơn thuốc</TabsTrigger>
            <TabsTrigger value="snapshot" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Hồ sơ</TabsTrigger>
          </TabsList>

          <TabsContent value="notes" className="mt-3 flex-1 overflow-hidden">
            <ConsultNoteEditor
              encounterId={encounter.id}
              readOnly={!canTakeNotes}
              className="h-full"
            />
          </TabsContent>

          <TabsContent value="chat" className="mt-3 flex-1 overflow-hidden">
            <TelehealthChatPanel
              encounterId={encounter.id}
              currentRole="DOCTOR"
              messages={roomState.messages}
              isFallbackChat={roomState.isFallbackChat}
              onSendMessage={roomState.sendMessage}
              onUploadAttachment={roomState.uploadAttachment}
            />
          </TabsContent>

          <TabsContent value="prescription" className="mt-3 flex-1 overflow-y-auto">
            <VideoPrescriptionSection
              encounter={encounter}
              mode="draft"
              initialDraft={prescriptionDraft}
              onDraftChange={handlePrescriptionDraftChange}
            />
          </TabsContent>

          <TabsContent value="snapshot" className="mt-3 flex-1 overflow-y-auto">
            <FamilyClinicalSnapshotPanel
              encounterId={encounter.id}
              familyId={encounter.contract?.familyUnit?.id}
              contractId={encounter.contractId || encounter.contract?.id}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
