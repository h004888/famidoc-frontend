'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Calendar, FileText, NotebookPen, Pill, Stethoscope, User, VideoOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EncounterItem, encountersApi } from '@/lib/api/encounters.api';
import { reviewsApi } from '@/lib/api/reviews.api';
import { telehealthApi, type ConsultNoteDto } from '@/lib/api/telehealth.api';
import { useFamilySubscriptionGate } from '@/components/layout/family-subscription-gate';
import {
  canEnterTelehealthRoom,
  canFamilyReportVideoDoctorAbsent,
  formatEncounterTime,
  formatTelehealthOpenAtText,
  getTelehealthRoomOpenAt,
  isTelehealthJoinWindowExpired,
  isTelehealthRoomOpenYet,
  isWaitingDoctorToOpenTelehealth,
} from '@/lib/encounter-dual-lane';
import {
  ConsultNoteCard,
  TelehealthChatPanel,
  TelehealthVideoStage,
  useLivekitTelehealthRoom,
} from '@/features/telehealth-shared';

export function FamilyTelemedicineView() {
  const searchParams = useSearchParams();
  const { hasProvider: hasGateProvider, isLoadingGate, selectedContractId } =
    useFamilySubscriptionGate();
  const encounterIdParam = searchParams.get('encounterId');
  const contractIdParam = searchParams.get('contractId');
  const effectiveContractId = contractIdParam || selectedContractId || undefined;
  const appointmentsHref = effectiveContractId
    ? `/family/appointments?contractId=${encodeURIComponent(effectiveContractId)}`
    : '/family/appointments';

  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [hasJoined, setHasJoined] = useState(false);
  const [notes, setNotes] = useState<ConsultNoteDto[]>([]);
  const [activeTab, setActiveTab] = useState('chat');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showAbsentForm, setShowAbsentForm] = useState(false);
  const [absentReason, setAbsentReason] = useState(
    'Đã hết thời hạn mở phòng Tư vấn Video nhưng bác sĩ không tham gia.',
  );
  const [absentSubmitting, setAbsentSubmitting] = useState(false);
  const [absentError, setAbsentError] = useState<string | null>(null);
  const [absentSubmitted, setAbsentSubmitted] = useState(false);

  useEffect(() => {
    if (!encounterIdParam && !contractIdParam && hasGateProvider && isLoadingGate) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        let selected: EncounterItem | null = null;
        if (encounterIdParam) {
          // Link trực tiếp: lấy đúng ca theo ID (không phụ thuộc trang 1 của lịch).
          selected = await encountersApi.getEncounterDetail(encounterIdParam);
        } else {
          const res = await encountersApi.getFamilyTimetable({
            encounterType: 'TELEHEALTH',
            ...(effectiveContractId ? { contractId: effectiveContractId } : {}),
          });
          const list: EncounterItem[] = Array.isArray(res)
            ? res
            : ((res as any).data ?? (res as any).items ?? []);
          selected =
            list.find(
              (e) =>
                e.encounterStatus === 'IN_PROGRESS' &&
                canEnterTelehealthRoom(e),
            ) ??
            list.find((e) => canEnterTelehealthRoom(e)) ??
            null;
        }

        if (cancelled) return;
        setEncounter(selected);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Không thể tải thông tin buổi khám.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [encounterIdParam, contractIdParam, hasGateProvider, isLoadingGate, effectiveContractId, reloadNonce]);

  const now = new Date(nowMs);
  const activeEncounterId = encounter?.id ?? null;
  const joinWindowClosed = encounter ? isTelehealthJoinWindowExpired(encounter, now) : false;
  const roomOpenAt = encounter ? getTelehealthRoomOpenAt(encounter) : null;
  const isBeforeOpenWindow = encounter ? !isTelehealthRoomOpenYet(encounter, now) : false;
  const isJoinable =
    encounter?.encounterType === 'TELEHEALTH' &&
    !joinWindowClosed &&
    (encounter?.encounterStatus === 'CONFIRMED' || encounter?.encounterStatus === 'IN_PROGRESS');
  const waitingDoctorToOpen = encounter
    ? isWaitingDoctorToOpenTelehealth(encounter)
    : false;
  const canReportVideoAbsent = encounter
    ? canFamilyReportVideoDoctorAbsent(encounter, now)
    : false;

  // Đồng hồ trạng thái chạy suốt thời gian mở trang để ca tự chuyển sang
  // "đã đóng phòng / được báo bác sĩ vắng mặt" mà không cần tải lại.
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // Tự động kiểm tra mỗi 5 giây khi gia đình đang chờ bác sĩ mở phòng Tư vấn Video.
  useEffect(() => {
    if (
      !activeEncounterId ||
      !isJoinable ||
      isBeforeOpenWindow ||
      !waitingDoctorToOpen ||
      hasJoined
    ) {
      return;
    }
    const timer = setInterval(() => {
      void (async () => {
        try {
          const fresh = await encountersApi.getEncounterDetail(activeEncounterId);
          setEncounter(fresh);
        } catch {
          // Bỏ qua lỗi mạng tạm thời, chu kỳ polling kế tiếp sẽ thử lại.
        }
      })();
    }, 5_000);
    return () => clearInterval(timer);
  }, [activeEncounterId, isJoinable, isBeforeOpenWindow, waitingDoctorToOpen, hasJoined]);

  const reloadNotes = useCallback(async () => {
    if (!activeEncounterId) return;
    try {
      setNotes(await telehealthApi.listConsultNotes(activeEncounterId));
    } catch {
      // Ghi chú là phần phụ — không chặn phòng khám nếu tải lỗi.
    }
  }, [activeEncounterId]);

  const handleNoteShared = useCallback(() => {
    void reloadNotes();
    setActiveTab('notes');
  }, [reloadNotes]);

  const roomState = useLivekitTelehealthRoom({
    encounterId: activeEncounterId,
    enabled: Boolean(
      activeEncounterId && isJoinable && !isBeforeOpenWindow && hasJoined,
    ),
    onConsultNoteShared: handleNoteShared,
  });

  useEffect(() => {
    void reloadNotes();
  }, [reloadNotes]);

  // Khi bác sĩ kết thúc ca, ghi chú được chia sẻ tự động → tải lại và mở tab Kết quả.
  useEffect(() => {
    if (roomState.sessionEnded) handleNoteShared();
  }, [roomState.sessionEnded, handleNoteShared]);

  // Dự phòng khi rớt DataChannel SESSION_ENDED: kiểm tra lại trạng thái ca khi bác sĩ rời phòng.
  useEffect(() => {
    if (!activeEncounterId || !roomState.remoteLeft || roomState.sessionEnded) return;
    let cancelled = false;
    encountersApi
      .getEncounterDetail(activeEncounterId)
      .then((fresh) => {
        if (cancelled) return;
        setEncounter(fresh);
        if (['WRAP_UP', 'COMPLETED'].includes(fresh.encounterStatus)) {
          handleNoteShared();
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeEncounterId, roomState.remoteLeft, roomState.sessionEnded, handleNoteShared]);

  const issuedPrescriptions = (encounter?.clinicalEmrs ?? []).flatMap(
    (emr) =>
      (emr.prescriptions ?? []) as Array<{
        id: string;
        prescriptionCode?: string;
      }>,
  );

  const primaryPatientId = encounter?.patientId ?? encounter?.patient?.id;
  const doctorName =
    encounter?.doctor?.doctorName ?? encounter?.doctor?.user?.name ?? 'Bác sĩ phụ trách';

  const handleEndCall = async () => {
    setHasJoined(false);
  };

  const handleSubmitDoctorAbsent = async () => {
    if (!encounter?.id || !encounter?.contractId || absentSubmitting) return;
    setAbsentSubmitting(true);
    setAbsentError(null);
    try {
      await reviewsApi.submitComplaint({
        contractId: encounter.contractId,
        encounterId: encounter.id,
        category: 'DOCTOR_ABSENT',
        description:
          absentReason.trim() ||
          'Đã hết thời hạn mở phòng Tư vấn Video nhưng bác sĩ không tham gia.',
      });
      setAbsentSubmitted(true);
      setShowAbsentForm(false);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setAbsentError(
        err instanceof Error ? err.message : 'Không thể gửi báo cáo vắng mặt.',
      );
    } finally {
      setAbsentSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">Đang tải phòng khám trực tuyến...</div>
    );
  }

  if (loadError) {
    return (
      <Card className="mx-auto mt-8 max-w-lg border-rose-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-rose-700">
            <VideoOff className="h-5 w-5" />
            Không thể tải phòng khám trực tuyến
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p role="alert">{loadError}</p>
          <Button type="button" variant="outline" onClick={() => setReloadNonce((n) => n + 1)}>
            Thử tải lại
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!encounter) {
    return (
      <Card className="mx-auto mt-8 max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <VideoOff className="h-5 w-5 text-muted-foreground" />
            Chưa có buổi khám Telehealth khả dụng
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>
            Hiện tại gia đình chưa có buổi khám trực tuyến nào đang diễn ra hoặc đã xác nhận.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link
                href={
                  effectiveContractId
                    ? `/family/appointments?contractId=${encodeURIComponent(effectiveContractId)}`
                    : '/family/appointments'
                }
              >
                <Calendar className="mr-2 h-4 w-4" />
                Đặt lịch tư vấn Video
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 p-3 sm:p-4 lg:gap-6 lg:p-6 xl:grid-cols-12">
      <div className="min-w-0 space-y-4 xl:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">
              Phòng Khám Telehealth
              {encounter.contract?.careGroupName ? ` · ${encounter.contract.careGroupName}` : ''}
            </h1>
            <p className="text-xs text-muted-foreground">
              {encounter.scheduledDate
                ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
                    new Date(encounter.scheduledDate),
                  )
                : '—'}{' '}
              {formatEncounterTime(encounter.scheduledTime)}
            </p>
          </div>
          {primaryPatientId && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/family/members/${primaryPatientId}`}>
                <User className="mr-1.5 h-4 w-4" />
                Hồ sơ thành viên
              </Link>
            </Button>
          )}
        </div>

        {!isJoinable ? (
          <Card className="space-y-3 p-4 sm:p-6">
            <h2 className="text-base font-bold">
              {['WRAP_UP', 'COMPLETED'].includes(encounter.encounterStatus)
                ? 'Buổi Tư vấn Video đã kết thúc'
                : joinWindowClosed
                  ? 'Phòng Video đã đóng'
                  : 'Buổi khám chưa sẵn sàng để vào phòng'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {['WRAP_UP', 'COMPLETED'].includes(encounter.encounterStatus)
                ? 'Xem lời dặn và đơn thuốc của bác sĩ ở thẻ "Kết quả" bên cạnh.'
                : joinWindowClosed
                  ? 'Đã quá thời gian vào phòng (cho phép trễ tối đa 120 phút sau giờ hẹn). Vui lòng đặt lại lịch tư vấn.'
                  : `Trạng thái hiện tại: ${encounter.encounterStatus}. Phòng chỉ mở khi bác sĩ đã xác nhận lịch.`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm" className="w-fit">
                <Link href={joinWindowClosed ? appointmentsHref : '/family/medical-book'}>
                  {joinWindowClosed ? 'Về Lịch hẹn Gia đình' : 'Xem trong Sổ khám bệnh'}
                </Link>
              </Button>
              {canReportVideoAbsent && !absentSubmitted && !showAbsentForm && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => setShowAbsentForm(true)}
                >
                  Báo bác sĩ không đến
                </Button>
              )}
            </div>
            {absentSubmitted && (
              <p role="status" className="text-xs font-medium text-emerald-800">
                Đã gửi khiếu nại bác sĩ vắng mặt lên Admin để xử lý &amp; bồi hoàn lượt khám.
              </p>
            )}
            {canReportVideoAbsent && showAbsentForm && (
              <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                <p className="text-xs font-semibold text-rose-900">
                  Báo bác sĩ không tham gia buổi Tư vấn Video
                </p>
                <textarea
                  rows={2}
                  value={absentReason}
                  onChange={(e) => setAbsentReason(e.target.value)}
                  className="w-full rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  placeholder="Mô tả thêm tình huống (tùy chọn)..."
                />
                {absentError && (
                  <p role="alert" className="text-xs text-rose-700">
                    {absentError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={absentSubmitting}
                    onClick={() => void handleSubmitDoctorAbsent()}
                  >
                    {absentSubmitting ? 'Đang gửi...' : 'Gửi báo cáo vắng mặt'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={absentSubmitting}
                    onClick={() => setShowAbsentForm(false)}
                  >
                    Hủy
                  </Button>
                </div>
              </div>
            )}
          </Card>
        ) : !hasJoined ? (
          <Card className="space-y-4 p-4 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-base font-bold">Phòng chờ Tư vấn Video</h2>
              <p className="text-xs text-muted-foreground">
                Bác sĩ: {doctorName} · Trình duyệt sẽ hỏi quyền Micro &amp; Camera khi vào phòng.
                Nếu bạn rời phòng giữa chừng, phòng vẫn mở để quay lại.
              </p>
            </div>
            {isBeforeOpenWindow && roomOpenAt ? (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                Phòng gọi Video chưa mở. Phòng sẽ mở lúc{' '}
                <strong>{formatTelehealthOpenAtText(roomOpenAt)}</strong> (trước giờ hẹn 30 phút).
                Bạn vẫn có thể nhắn tin chuẩn bị trước ở thẻ Chat bên cạnh.
              </div>
            ) : waitingDoctorToOpen ? (
              <div
                role="status"
                className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900"
              >
                Bác sĩ chưa vào phòng. Bạn có thể vào phòng chờ trước — khi bác sĩ tham gia, cuộc
                gọi sẽ tự kết nối.
              </div>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                type="button"
                disabled={isBeforeOpenWindow}
                onClick={() => setHasJoined(true)}
              >
                {waitingDoctorToOpen ? 'Vào phòng chờ' : 'Tham gia phòng ngay'}
              </Button>
              <Button asChild variant="outline">
                <Link href={appointmentsHref}>Quay lại Lịch hẹn</Link>
              </Button>
            </div>
          </Card>
        ) : (
          <TelehealthVideoStage
            roomState={roomState}
            remoteLabel={doctorName}
            endCallLabel="Rời phòng"
            onEndCall={() => void handleEndCall()}
            sessionEndedMessage="Bác sĩ đã kết thúc buổi tư vấn. Lời dặn và đơn thuốc của bác sĩ hiển thị ở thẻ “Kết quả” bên cạnh."
          />
        )}
      </div>

      <div className="min-w-0 xl:col-span-4">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex h-[75dvh] min-h-[460px] flex-col xl:h-[620px]">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="chat" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Chat</TabsTrigger>
            <TabsTrigger value="notes" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">
              Kết quả{notes.length + issuedPrescriptions.length > 0 ? ` (${notes.length + issuedPrescriptions.length})` : ''}
            </TabsTrigger>
            <TabsTrigger value="doctor" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Bác sĩ</TabsTrigger>
          </TabsList>

          <TabsContent value="notes" className="mt-3 flex-1 space-y-3 overflow-y-auto">
            {issuedPrescriptions.length > 0 && (
              <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-900">
                    <Pill className="h-4 w-4 text-teal-700" />
                    Đơn thuốc chính thức ({issuedPrescriptions.length})
                  </span>
                  <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                    <Link href="/family/medical-book">
                      <FileText className="mr-1 h-3.5 w-3.5" />
                      Mở Sổ khám
                    </Link>
                  </Button>
                </div>
                <div className="space-y-1">
                  {issuedPrescriptions.map((rx, idx) => (
                    <Link
                      key={rx.id}
                      href={`/family/prescriptions/${rx.id}`}
                      className="flex items-center justify-between rounded-lg border border-teal-200/80 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-teal-50"
                    >
                      <span>
                        {issuedPrescriptions.length > 1
                          ? `Đơn thuốc #${idx + 1}`
                          : 'Đơn thuốc đã kê'}
                      </span>
                      <span className="text-primary font-semibold">Xem chi tiết →</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {notes.length === 0 && issuedPrescriptions.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center gap-2 p-6 text-center">
                  <NotebookPen className="h-6 w-6 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    Bác sĩ chưa gửi kết quả. Sau buổi tư vấn, bạn sẽ thấy lời dặn và đơn thuốc tại đây.
                  </p>
                </CardContent>
              </Card>
            ) : (
              notes.map((note) => <ConsultNoteCard key={note.id} note={note} />)
            )}
          </TabsContent>

          <TabsContent value="chat" className="mt-3 flex-1 overflow-hidden">
            <TelehealthChatPanel
              encounterId={encounter.id}
              currentRole="FAMILY_REP"
              messages={roomState.messages}
              isFallbackChat={roomState.isFallbackChat}
              onSendMessage={roomState.sendMessage}
              onUploadAttachment={roomState.uploadAttachment}
            />
          </TabsContent>

          <TabsContent value="doctor" className="mt-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Stethoscope className="h-4 w-4 text-primary" />
                  Thông tin bác sĩ phụ trách
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Họ tên:</span>
                  <span className="font-medium">{doctorName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Chuyên khoa:</span>
                  <span className="font-medium">Bác sĩ gia đình</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cơ sở y tế:</span>
                  <span className="font-medium">
                    {encounter.doctor?.facility?.facilityName ?? 'Hệ thống FamiDoc'}
                  </span>
                </div>
                {primaryPatientId && (
                  <div className="pt-2">
                    <Button asChild variant="outline" size="sm" className="w-full">
                      <Link href={`/family/members/${primaryPatientId}`}>
                        Xem hồ sơ bệnh nhân
                      </Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
