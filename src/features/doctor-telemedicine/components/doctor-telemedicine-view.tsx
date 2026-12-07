'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Calendar, ClipboardEdit, VideoOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EncounterItem, encountersApi } from '@/lib/api/encounters.api';
import {
  ConsultNoteEditor,
  FamilyClinicalSnapshotPanel,
  TelehealthChatPanel,
  TelehealthVideoStage,
  useLivekitTelehealthRoom,
} from '@/features/telehealth-shared';

function extractList(res: unknown): EncounterItem[] {
  if (Array.isArray(res)) return res as EncounterItem[];
  const obj = res as { data?: EncounterItem[]; items?: EncounterItem[] } | null;
  return obj?.data ?? obj?.items ?? [];
}

export function DoctorTelemedicineView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const encounterIdParam = searchParams.get('encounterId');

  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasJoined, setHasJoined] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);

  useEffect(() => {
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
          const list = extractList(
            await encountersApi.getDoctorTimetable({ encounterType: 'TELEHEALTH' }),
          );
          selected =
            list.find((e) => e.encounterStatus === 'IN_PROGRESS') ??
            list.find((e) => e.encounterStatus === 'CONFIRMED') ??
            null;
        }
        if (!cancelled) setEncounter(selected);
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

  const activeEncounterId = encounter?.id ?? null;
  const isJoinable =
    encounter?.encounterType === 'TELEHEALTH' &&
    (encounter?.encounterStatus === 'CONFIRMED' || encounter?.encounterStatus === 'IN_PROGRESS');
  const canTakeNotes =
    encounter?.encounterType === 'TELEHEALTH' &&
    ['CONFIRMED', 'IN_PROGRESS', 'WRAP_UP'].includes(encounter?.encounterStatus ?? '');

  const roomState = useLivekitTelehealthRoom({
    encounterId: activeEncounterId,
    enabled: Boolean(activeEncounterId && isJoinable && hasJoined),
  });

  const handleConfirmDefinitiveEnd = async () => {
    setEnding(true);
    setEndError(null);
    try {
      await roomState.endCall();
      router.push(`/doctor/encounters/${encounter?.id ?? ''}/wrap-up`);
    } catch (err) {
      setEndError(err instanceof Error ? err.message : 'Không thể kết thúc phiên khám.');
    } finally {
      setEnding(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">Đang tải phòng khám bác sĩ...</div>
    );
  }

  if (loadError || !encounter) {
    return (
      <Card className="mx-auto mt-8 max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <VideoOff className="h-5 w-5 text-muted-foreground" />
            Chưa có ca khám Telehealth khả dụng
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>{loadError ?? 'Hiện không có ca khám trực tuyến nào đang chờ hoặc đang diễn ra.'}</p>
          <Button asChild>
            <Link href="/doctor/encounters">
              <Calendar className="mr-2 h-4 w-4" />
              Quay lại danh sách ca khám
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const careGroupName = encounter.contract?.careGroupName?.trim() || null;
  const patientName =
    encounter.patient?.fullName ??
    encounter.participants?.[0]?.patient?.fullName ??
    careGroupName ??
    'Đại diện gia đình';

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 p-3 sm:p-4 lg:gap-6 lg:p-6 xl:grid-cols-12">
      <div className="min-w-0 space-y-4 xl:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">
              Phòng Khám Bác Sĩ (Telehealth)
              {careGroupName ? ` · ${careGroupName}` : ''}
            </h1>
            <p className="text-xs text-muted-foreground">
              Bệnh nhân: {patientName}
              {encounter.contract?.contractNumber ? ` • HĐ #${encounter.contract.contractNumber}` : ''}
              <span className="hidden break-all sm:inline"> • Mã ca: {encounter.id}</span>
            </p>
          </div>
          {hasJoined && !roomState.sessionEnded && (
            <Button variant="destructive" size="sm" onClick={() => setEndConfirmOpen(true)}>
              Kết Thúc Ca Khám
            </Button>
          )}
          {encounter.encounterStatus === 'WRAP_UP' && (
            <Button asChild size="sm">
              <Link href={`/doctor/encounters/${encounter.id}/wrap-up`}>
                <ClipboardEdit className="mr-1.5 h-4 w-4" />
                Hoàn tất hồ sơ
              </Link>
            </Button>
          )}
        </div>

        {!isJoinable ? (
          <Card className="space-y-2 p-4 sm:p-6">
            <h2 className="text-base font-bold">Ca khám không ở trạng thái vào phòng</h2>
            <p className="text-xs text-muted-foreground">
              Trạng thái hiện tại: {encounter.encounterStatus}. Bạn vẫn có thể hoàn thiện ghi chú
              tư vấn ở thẻ “Ghi chú khám”.
            </p>
          </Card>
        ) : !hasJoined ? (
          <Card className="space-y-4 p-4 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-base font-bold">Phòng chờ Bác sĩ (Pre-Join)</h2>
              <p className="text-xs text-muted-foreground">
                Bệnh nhân: {patientName} · Trình duyệt sẽ hỏi quyền Micro &amp; Camera khi vào
                phòng. Bạn có thể ghi chú cho bệnh nhân ngay trong lúc gọi ở thẻ “Ghi chú khám”.
              </p>
            </div>
            <Button type="button" className="w-full sm:w-auto" onClick={() => setHasJoined(true)}>
              Tham gia phòng ngay
            </Button>
          </Card>
        ) : (
          <TelehealthVideoStage
            roomState={roomState}
            remoteLabel={patientName}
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
              Khi kết thúc hẳn, các ghi chú tư vấn sẽ tự động được gửi cho gia đình.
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

      <div className="min-w-0 xl:col-span-4">
        <Tabs defaultValue={canTakeNotes ? 'notes' : 'chat'} className="flex h-[75dvh] min-h-[460px] flex-col xl:h-[680px]">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="notes" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Ghi chú khám</TabsTrigger>
            <TabsTrigger value="chat" className="px-1 text-xs sm:text-sm xl:text-xs 2xl:text-sm">Chat y tế</TabsTrigger>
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

          <TabsContent value="snapshot" className="mt-3 flex-1 overflow-y-auto">
            <FamilyClinicalSnapshotPanel encounterId={encounter.id} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
