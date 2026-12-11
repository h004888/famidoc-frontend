'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Activity, Calendar, NotebookPen, Stethoscope, User, VideoOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EncounterItem, encountersApi } from '@/lib/api/encounters.api';
import { telehealthApi, type ConsultNoteDto } from '@/lib/api/telehealth.api';
import { useFamilySubscriptionGate } from '@/components/layout/family-subscription-gate';
import {
  canEnterTelehealthRoom,
  formatEncounterTime,
  isTelehealthJoinWindowExpired,
} from '@/lib/encounter-dual-lane';
import { patientsApi, type VitalSignDto } from '@/lib/api/patients.api';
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
  const [vitals, setVitals] = useState<VitalSignDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [hasJoined, setHasJoined] = useState(false);
  const [notes, setNotes] = useState<ConsultNoteDto[]>([]);
  const [activeTab, setActiveTab] = useState('chat');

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

        const patientId = selected?.patientId ?? selected?.patient?.id;
        if (patientId) {
          const vitalRes = await patientsApi.getMemberVitalSigns(patientId, 30).catch(() => []);
          if (!cancelled) {
            setVitals(Array.isArray(vitalRes) ? vitalRes : []);
          }
        }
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

  const activeEncounterId = encounter?.id ?? null;
  const joinWindowClosed = encounter ? isTelehealthJoinWindowExpired(encounter) : false;
  const isJoinable =
    encounter?.encounterType === 'TELEHEALTH' &&
    !joinWindowClosed &&
    (encounter?.encounterStatus === 'CONFIRMED' || encounter?.encounterStatus === 'IN_PROGRESS');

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
    enabled: Boolean(activeEncounterId && isJoinable && hasJoined),
    onConsultNoteShared: handleNoteShared,
  });

  useEffect(() => {
    void reloadNotes();
  }, [reloadNotes]);

  // Khi bác sĩ kết thúc ca, ghi chú được chia sẻ tự động → tải lại và mở tab Lời dặn.
  useEffect(() => {
    if (roomState.sessionEnded) handleNoteShared();
  }, [roomState.sessionEnded, handleNoteShared]);

  const primaryPatientId = encounter?.patientId ?? encounter?.patient?.id;
  const doctorName =
    encounter?.doctor?.doctorName ?? encounter?.doctor?.user?.name ?? 'Bác sĩ phụ trách';
  const latestVital = useMemo(() => vitals[0] ?? null, [vitals]);

  const handleEndCall = async () => {
    setHasJoined(false);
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
              <span className="hidden break-all sm:inline">Mã buổi khám: {encounter.id} • </span>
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
                ? 'Xem lời dặn của bác sĩ ở thẻ "Lời dặn" (thuốc cần mua, ăn uống, vận động).'
                : joinWindowClosed
                  ? 'Đã quá thời gian vào phòng (cho phép trễ tối đa 120 phút sau giờ hẹn). Vui lòng đặt lại lịch tư vấn.'
                  : `Trạng thái hiện tại: ${encounter.encounterStatus}. Phòng chỉ mở khi bác sĩ đã xác nhận lịch.`}
            </p>
            <Button asChild variant="outline" size="sm" className="w-fit">
              <Link href={joinWindowClosed ? appointmentsHref : '/family/doctor-notes'}>
                {joinWindowClosed ? 'Về Lịch hẹn Gia đình' : 'Xem tất cả lời dặn của bác sĩ'}
              </Link>
            </Button>
          </Card>
        ) : !hasJoined ? (
          <Card className="space-y-4 p-4 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-base font-bold">Phòng chờ Tư vấn Video (Pre-Join)</h2>
              <p className="text-xs text-muted-foreground">
                Bác sĩ: {doctorName} · Trình duyệt sẽ hỏi quyền Micro &amp; Camera khi vào phòng.
                Nếu bạn rời phòng giữa chừng, phòng vẫn mở để quay lại.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button type="button" onClick={() => setHasJoined(true)}>
                Tham gia phòng ngay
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
            sessionEndedMessage="Bác sĩ đã kết thúc buổi tư vấn. Lời dặn của bác sĩ (thuốc, ăn uống, vận động) hiển thị ở thẻ “Lời dặn” bên cạnh."
          />
        )}
      </div>

      <div className="min-w-0 xl:col-span-4">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex h-[75dvh] min-h-[460px] flex-col xl:h-[620px]">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="chat" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Chat</TabsTrigger>
            <TabsTrigger value="notes" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">
              Lời dặn{notes.length > 0 ? ` (${notes.length})` : ''}
            </TabsTrigger>
            <TabsTrigger value="vitals" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Sinh hiệu</TabsTrigger>
            <TabsTrigger value="doctor" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Bác sĩ</TabsTrigger>
          </TabsList>

          <TabsContent value="notes" className="mt-3 flex-1 space-y-3 overflow-y-auto">
            {notes.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center gap-2 p-6 text-center">
                  <NotebookPen className="h-6 w-6 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    Bác sĩ chưa gửi lời dặn. Sau buổi tư vấn, bạn sẽ thấy tình trạng bác sĩ ghi
                    nhận, thuốc cần mua, cách ăn uống và vận động tại đây.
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

          <TabsContent value="vitals" className="mt-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Activity className="h-4 w-4 text-primary" />
                  Chỉ số sinh hiệu gần nhất
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {latestVital ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Huyết áp:</span>
                      <span className="font-medium tabular-nums">
                        {latestVital.systolicBp ?? '--'}/{latestVital.diastolicBp ?? '--'} mmHg
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Nhịp tim:</span>
                      <span className="font-medium tabular-nums">{latestVital.heartRate ?? '--'} bpm</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">SpO2:</span>
                      <span className="font-medium tabular-nums">{latestVital.spo2 ?? '--'} %</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Nhiệt độ:</span>
                      <span className="font-medium">{latestVital.temperature ?? '--'} °C</span>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Chưa có dữ liệu sinh hiệu nào được ghi nhận cho thành viên này.
                  </p>
                )}
              </CardContent>
            </Card>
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
