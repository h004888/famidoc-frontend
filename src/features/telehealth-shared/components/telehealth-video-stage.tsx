'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ConnectionState, Track } from 'livekit-client';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Maximize,
  Maximize2,
  Mic,
  MicOff,
  Minimize,
  Minimize2,
  MonitorUp,
  MoreHorizontal,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ReportIssueButton } from '@/features/technical-issues/components/report-issue-button';
import { LivekitTelehealthRoomState } from '../hooks/use-livekit-telehealth-room';

function TrackVideo({
  track,
  muted = false,
  className = '',
}: {
  track: Track;
  muted?: boolean;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);

  return <video ref={videoRef} autoPlay playsInline muted={muted} className={className} />;
}

function TrackAudio({ track }: { track: Track }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);

  return <audio ref={audioRef} autoPlay />;
}

export function formatDurationClock(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

type StageViewMode = 'normal' | 'fullscreen' | 'mini';

export interface TelehealthVideoStageProps {
  roomState: LivekitTelehealthRoomState;
  remoteLabel: string;
  allowScreenShare?: boolean;
  endCallLabel?: string;
  onEndCall: () => void;
  sessionEndedMessage?: string;
  /** Nút hành động trên màn hình "đã kết thúc" (VD: bác sĩ → Hoàn tất hồ sơ). */
  sessionEndedAction?: ReactNode;
}

export function TelehealthVideoStage({
  roomState,
  remoteLabel,
  allowScreenShare = false,
  endCallLabel = 'Rời phòng',
  onEndCall,
  sessionEndedMessage,
  sessionEndedAction,
}: TelehealthVideoStageProps) {
  const mainTrack = roomState.remoteScreenTrack ?? roomState.remoteCameraTrack;
  const isConnected = roomState.connectionState === ConnectionState.Connected;
  const isConnecting =
    !roomState.error &&
    (roomState.connectionState === ConnectionState.Connecting ||
      roomState.connectionState === ConnectionState.SignalReconnecting);

  // Chỉ coi là "bị ngắt" khi đã từng vào phòng (đã có phiên) — tránh nháy cảnh báo lúc mới mở.
  const isDropped =
    Boolean(roomState.session) &&
    !roomState.error &&
    roomState.connectionState === ConnectionState.Disconnected;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [viewMode, setViewMode] = useState<StageViewMode>('normal');
  const [toolsOpen, setToolsOpen] = useState(false);
  const isFullscreen = viewMode === 'fullscreen';
  const isMini = viewMode === 'mini';

  // Phím tắt M / V (hoặc Alt+M / Alt+V ngay cả khi đang gõ trong ô ghi chú) khi đang kết nối.
  useEffect(() => {
    if (!isConnected) return;
    function onShortcutKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const isTyping =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);
      if (isTyping && !event.altKey) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'm') {
        event.preventDefault();
        void roomState.toggleMic();
      } else if (key === 'v') {
        event.preventDefault();
        void roomState.toggleCam();
      }
    }
    window.addEventListener('keydown', onShortcutKey);
    return () => window.removeEventListener('keydown', onShortcutKey);
  }, [isConnected, roomState]);

  // Đồng bộ khi người dùng thoát toàn màn hình bằng Esc / nút của trình duyệt.
  useEffect(() => {
    function onFullscreenChange() {
      if (!document.fullscreenElement) {
        setViewMode((mode) => (mode === 'fullscreen' ? 'normal' : mode));
      }
    }
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Chế độ toàn màn hình dự phòng (iOS Safari không hỗ trợ Fullscreen API cho thẻ div): Esc để thoát.
  useEffect(() => {
    if (!isFullscreen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.fullscreenElement) setViewMode('normal');
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  function leaveNativeFullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }

  function toggleFullscreen() {
    if (isFullscreen) {
      setViewMode('normal');
      leaveNativeFullscreen();
      return;
    }
    // Phủ kín cửa sổ ngay, không chờ trình duyệt: nếu Fullscreen API bị từ chối, treo hoặc
    // không hỗ trợ (iOS Safari) thì khung gọi vẫn chiếm toàn bộ khung nhìn.
    setViewMode('fullscreen');
    const el = stageRef.current;
    if (el && document.fullscreenEnabled && typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen().catch(() => undefined);
    }
  }

  function minimize() {
    setViewMode('mini');
    leaveNativeFullscreen();
  }

  // Thoát toàn màn hình khi buổi gọi kết thúc hoặc component bị gỡ.
  useEffect(() => {
    if (roomState.sessionEnded) leaveNativeFullscreen();
  }, [roomState.sessionEnded]);
  useEffect(() => () => leaveNativeFullscreen(), []);

  if (roomState.sessionEnded) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" />
        <p className="text-base font-bold text-slate-900">Buổi Tư vấn Video đã kết thúc</p>
        <p className="max-w-md text-sm text-slate-600">
          {sessionEndedMessage ??
            'Cảm ơn bạn đã tham gia. Lời dặn của bác sĩ sẽ hiển thị ngay khi bác sĩ gửi.'}
        </p>
        {sessionEndedAction}
      </div>
    );
  }

  const rootClass = isFullscreen
    ? 'fixed inset-0 z-[60] flex h-dvh w-screen flex-col overflow-hidden bg-slate-950 text-white'
    : isMini
      ? 'fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-3 z-[60] flex w-56 sm:w-80 flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-white shadow-2xl sm:right-4 lg:bottom-4'
      : 'relative flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-lg';
  const videoAreaClass = isFullscreen
    ? 'relative min-h-0 w-full flex-1 bg-slate-900'
    : isMini
      ? 'relative aspect-video w-full bg-slate-900'
      : 'relative aspect-[3/4] max-h-[65dvh] w-full bg-slate-900 sm:aspect-video sm:max-h-none';
  const pipClass = isMini
    ? 'absolute bottom-1.5 right-1.5 h-14 w-10 overflow-hidden rounded-lg border border-slate-700 bg-slate-950 shadow-md'
    : isFullscreen
      ? 'absolute bottom-3 right-3 h-32 w-24 overflow-hidden rounded-xl border border-slate-700 bg-slate-950 shadow-md sm:bottom-4 sm:right-4 sm:h-36 sm:w-56'
      : 'absolute bottom-2 right-2 h-28 w-20 overflow-hidden rounded-xl border border-slate-700 bg-slate-950 shadow-md sm:bottom-3 sm:right-3 sm:h-28 sm:w-40';

  return (
    <>
      {/* Giữ chỗ trên trang khi khung gọi đang thu nhỏ, để bố cục không bị nhảy. */}
      {isMini && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <span className="inline-flex items-center gap-2">
            <Video className="h-4 w-4 shrink-0 text-primary" />
            <span>
              Cuộc gọi đang thu nhỏ ở góc màn hình{' '}
              <span className="whitespace-nowrap tabular-nums text-slate-500">
                · {formatDurationClock(roomState.elapsedSeconds)}
              </span>
            </span>
          </span>
          <Button type="button" size="sm" variant="outline" onClick={() => setViewMode('normal')}>
            <Maximize2 className="mr-1.5 h-4 w-4" />
            Mở lại khung gọi
          </Button>
        </div>
      )}
    <div
      ref={stageRef}
      data-testid="telehealth-video-stage"
      data-view-mode={viewMode}
      role={isMini ? 'region' : undefined}
      aria-label={isMini ? 'Cuộc gọi video thu nhỏ' : undefined}
      className={rootClass}
    >
      {/* Top status bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/90 text-xs ${
          isMini ? 'px-2.5 py-1.5' : 'px-3 py-2 sm:px-4 sm:py-2.5'
        }`}
      >
        <div className="flex items-center gap-2">
          {isConnected ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
              <Wifi className="h-3.5 w-3.5" />
              Đã kết nối ({roomState.networkQuality})
            </span>
          ) : isConnecting ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 font-medium text-sky-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Đang kết nối phòng khám...
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-medium text-amber-300">
              <WifiOff className="h-3.5 w-3.5" />
              {roomState.connectionState === ConnectionState.Reconnecting
                ? 'Đang kết nối lại...'
                : roomState.error
                  ? 'Chưa kết nối được'
                  : 'Mất kết nối'}
            </span>
          )}
          <span className="tabular-nums text-slate-300">
            {formatDurationClock(roomState.elapsedSeconds)}
          </span>
        </div>

        {roomState.remoteParticipant && !isMini && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-slate-300 sm:gap-2">
            <span className="max-w-[10rem] truncate sm:max-w-[16rem]">{remoteLabel}</span>
            {roomState.isRemoteSpeaking && !roomState.remoteMicMuted && (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                <Volume2 className="h-3 w-3" /> Đang nói
              </span>
            )}
            {roomState.remoteMicMuted && (
              <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-300">
                <MicOff className="h-3 w-3" /> Tắt mic
              </span>
            )}
            {roomState.remoteCamMuted && (
              <span className="inline-flex items-center gap-1 rounded bg-slate-700 px-1.5 py-0.5 text-slate-300">
                <VideoOff className="h-3 w-3" /> Tắt cam
              </span>
            )}
          </div>
        )}
      </div>

      {/* Blocking connection error (chỉ hiện thanh trên khi đang có video; khi trống thì gom vào giữa khung) */}
      {roomState.error && mainTrack && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 bg-rose-500/15 px-3 py-2 text-xs text-rose-100 sm:px-4"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
          <span className="flex-1">{roomState.error}</span>
          <Button type="button" size="sm" variant="secondary" onClick={roomState.retry}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Thử kết nối lại
          </Button>
        </div>
      )}

      {/* Rớt hẳn khỏi phòng (chuyển app, khóa màn hình, mất mạng): cho vào lại ngay. */}
      {isDropped && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 bg-amber-500/15 px-3 py-2.5 text-xs text-amber-100 sm:px-4"
        >
          <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
          <span className="flex-1">
            Bạn đã bị ngắt khỏi phòng khám. Buổi gọi vẫn còn mở — bấm để vào lại.
          </span>
          <Button type="button" size="sm" variant="secondary" onClick={roomState.retry}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Kết nối lại
          </Button>
        </div>
      )}

      {/* Autoplay blocked */}
      {roomState.audioBlocked && isConnected && (
        <div className="flex flex-wrap items-center gap-3 bg-sky-500/15 px-3 py-2 text-xs text-sky-100 sm:px-4">
          <Volume2 className="h-4 w-4 shrink-0 text-sky-300" />
          <span className="flex-1">Trình duyệt đang chặn âm thanh tự phát.</span>
          <Button type="button" size="sm" variant="secondary" onClick={() => void roomState.startAudio()}>
            Bật âm thanh
          </Button>
        </div>
      )}

      {/* Device warning (mic/cam) */}
      {roomState.mediaWarning && !isMini && (
        <div className="flex items-start gap-2 bg-amber-500/10 px-3 py-2 text-xs text-amber-100 sm:px-4">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
          <span>{roomState.mediaWarning}</span>
        </div>
      )}

      {/* Fallback warning */}
      {roomState.isFallbackChat && !roomState.error && !isMini && (
        <div className="flex items-start gap-2 bg-amber-500/15 px-3 py-2 text-xs text-amber-200 sm:px-4">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Đường truyền video không ổn định. Kênh chat y tế đã tự động chuyển sang chế độ dự phòng
            và sẽ tiếp tục hoạt động bình thường.
          </span>
        </div>
      )}

      {/* Main video area */}
      <div className={videoAreaClass}>
        {mainTrack ? (
          <TrackVideo track={mainTrack} className="h-full w-full object-contain" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-6 text-center text-slate-400">
            {roomState.error ? (
              <>
                <AlertTriangle className="h-9 w-9 text-rose-400" />
                <p className="max-w-sm text-xs leading-relaxed text-rose-100" role="alert">
                  {roomState.error}
                </p>
                <Button type="button" size="sm" variant="secondary" onClick={roomState.retry}>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Thử kết nối lại
                </Button>
              </>
            ) : (
              <>
                <VideoOff className="h-10 w-10 text-slate-500" />
                <p className="text-sm font-medium text-slate-200">
                  {isConnecting
                    ? 'Đang thiết lập kết nối Video với hộ gia đình...'
                    : isDropped
                      ? 'Đã ngắt khỏi phòng khám'
                      : roomState.remoteParticipant
                        ? `${remoteLabel} đang tắt camera`
                        : roomState.remoteLeft
                          ? `${remoteLabel} đã rời phòng hoặc mất kết nối — đang chờ vào lại...`
                          : `Đang chờ ${remoteLabel} tham gia phòng...`}
                </p>
              </>
            )}
          </div>
        )}

        {/* Phát tiếng của MỌI người tham gia từ xa (không chỉ người đầu tiên). */}
        {(roomState.remoteAudioTracks.length > 0
          ? roomState.remoteAudioTracks
          : roomState.remoteAudioTrack
            ? [roomState.remoteAudioTrack]
            : []
        ).map((track) => (
          <TrackAudio key={track.sid ?? track.mediaStreamTrack.id} track={track} />
        ))}

        {/* Local PiP */}
        {roomState.localCameraTrack && roomState.isCamEnabled && (
          <div className={pipClass}>
            <TrackVideo
              track={roomState.localCameraTrack}
              muted
              className="h-full w-full object-cover"
            />
          </div>
        )}
      </div>

      {/* Controls — luôn gọn trong 1 hàng: Media (2-3) + Menu thêm (1) + Kết thúc (1) */}
      <div
        className={`flex items-center justify-between gap-2 border-t border-slate-800/80 bg-slate-900/95 ${
          isMini ? 'px-2 py-2' : 'px-3 py-2.5 sm:px-4'
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant={roomState.isMicEnabled ? 'secondary' : 'outline'}
            size="sm"
            className={`min-h-11 min-w-11 sm:min-h-9 sm:min-w-0 ${
              !roomState.isMicEnabled
                ? 'border-rose-500/40 bg-slate-800 text-rose-300 hover:bg-slate-700 hover:text-rose-200'
                : ''
            }`}
            onClick={() => void roomState.toggleMic()}
            aria-label={roomState.isMicEnabled ? 'Tắt micro' : 'Bật micro'}
            title={roomState.isMicEnabled ? 'Tắt micro (M / Alt+M)' : 'Bật micro (M / Alt+M)'}
          >
            {roomState.isMicEnabled ? <Mic className="h-4 w-4 sm:mr-1.5" /> : <MicOff className="h-4 w-4 sm:mr-1.5" />}
            {!isMini && <span className="hidden sm:inline">{roomState.isMicEnabled ? 'Micro' : 'Đang tắt mic'}</span>}
          </Button>

          <Button
            type="button"
            variant={roomState.isCamEnabled ? 'secondary' : 'outline'}
            size="sm"
            className={`min-h-11 min-w-11 sm:min-h-9 sm:min-w-0 ${
              !roomState.isCamEnabled
                ? 'border-rose-500/40 bg-slate-800 text-rose-300 hover:bg-slate-700 hover:text-rose-200'
                : ''
            }`}
            onClick={() => void roomState.toggleCam()}
            aria-label={roomState.isCamEnabled ? 'Tắt camera' : 'Bật camera'}
            title={roomState.isCamEnabled ? 'Tắt camera (V / Alt+V)' : 'Bật camera (V / Alt+V)'}
          >
            {roomState.isCamEnabled ? <Video className="h-4 w-4 sm:mr-1.5" /> : <VideoOff className="h-4 w-4 sm:mr-1.5" />}
            {!isMini && <span className="hidden sm:inline">{roomState.isCamEnabled ? 'Camera' : 'Đang tắt cam'}</span>}
          </Button>

          {allowScreenShare && !isMini && (
            <Button
              type="button"
              variant={roomState.isScreenSharing ? 'default' : 'secondary'}
              size="sm"
              onClick={() => void roomState.toggleScreenShare()}
              aria-label={roomState.isScreenSharing ? 'Dừng chia sẻ' : 'Chia sẻ màn hình'}
              className="hidden min-h-9 md:inline-flex"
            >
              <MonitorUp className="mr-1.5 h-4 w-4" />
              {roomState.isScreenSharing ? 'Dừng chia sẻ' : 'Chia sẻ'}
            </Button>
          )}

          {isMini ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-0"
              onClick={() => setViewMode('normal')}
              aria-label="Phóng to khung gọi"
              title="Phóng to khung gọi"
            >
              <Maximize2 className="h-4 w-4" />
            </Button>
          ) : (
            <Popover open={toolsOpen} onOpenChange={setToolsOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant={toolsOpen ? 'default' : 'secondary'}
                  size="sm"
                  className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-0"
                  aria-expanded={toolsOpen}
                  aria-label="Thiết bị và hỗ trợ"
                  title="Chế độ xem, chọn micro & báo lỗi"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                side="top"
                className="z-[70] w-72 space-y-3 border-slate-700 bg-slate-900 p-3 text-xs text-white shadow-xl"
              >
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      toggleFullscreen();
                      setToolsOpen(false);
                    }}
                    aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                  >
                    {isFullscreen ? (
                      <Minimize className="mr-1.5 h-3.5 w-3.5" />
                    ) : (
                      <Maximize className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      minimize();
                      setToolsOpen(false);
                    }}
                    aria-label="Thu nhỏ khung gọi"
                  >
                    <Minimize2 className="mr-1.5 h-3.5 w-3.5" />
                    Thu nhỏ
                  </Button>
                </div>

                {roomState.audioInputs.length > 0 && (
                  <label className="block space-y-1 text-slate-200">
                    <span className="font-medium">Chọn micro</span>
                    <select
                      aria-label="Chọn micro"
                      className="h-8 w-full truncate rounded-md border border-slate-700 bg-slate-800 px-2 text-xs text-white"
                      value={roomState.activeMicId ?? ''}
                      onChange={(e) => void roomState.switchMic(e.target.value)}
                    >
                      {roomState.audioInputs.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Micro ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="border-t border-slate-800 pt-2">
                  <ReportIssueButton
                    area="VIDEO_CALL"
                    encounterId={roomState.session?.encounterId}
                    defaultIssueType={
                      roomState.error || isDropped
                        ? 'CONNECTION_DROPPED'
                        : !roomState.isMicEnabled
                          ? 'NO_AUDIO'
                          : undefined
                    }
                    defaultDescription={roomState.error ?? ''}
                    getContext={() => ({
                      connectionState: String(roomState.connectionState),
                      networkQuality: String(roomState.networkQuality),
                      micEnabled: roomState.isMicEnabled,
                      camEnabled: roomState.isCamEnabled,
                      remoteConnected: Boolean(roomState.remoteParticipant),
                      audioBlocked: roomState.audioBlocked,
                      fallbackChat: roomState.isFallbackChat,
                      mediaWarning: roomState.mediaWarning ?? null,
                      connectError: roomState.error ?? null,
                    })}
                  />
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>

        <Button
          type="button"
          variant="destructive"
          size="sm"
          className="min-h-11 min-w-11 shrink-0 sm:min-h-9 sm:min-w-0"
          onClick={onEndCall}
          aria-label={endCallLabel}
        >
          <PhoneOff className={`h-4 w-4 ${isMini ? '' : 'sm:mr-1.5'}`} />
          {!isMini && <span className="hidden sm:inline">{endCallLabel}</span>}
        </Button>
      </div>

      {/* Trạng thái mic & phím tắt cố định chiều cao (tránh nhảy bố cục khi vừa kết nối) */}
      {!isMini && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/60 bg-slate-900/70 px-3 py-1.5 text-xs sm:px-4">
          {!isConnected ? (
            <span className="text-slate-300">Phím tắt: M (mic) · V (camera)</span>
          ) : !roomState.isMicEnabled ? (
            <span className="text-rose-300">Micro đang tắt (nhấn M hoặc Alt+M để bật lại).</span>
          ) : roomState.isLocalSpeaking ? (
            <span data-testid="mic-activity" className="inline-flex items-center gap-1.5 text-emerald-300">
              <Mic className="h-3 w-3" /> Micro đang thu tiếng
            </span>
          ) : (
            <span data-testid="mic-activity" className="inline-flex items-center gap-1.5 text-slate-300">
              <Mic className="h-3 w-3" /> Micro đang bật · Phím tắt M / V (Alt+M / Alt+V khi gõ)
            </span>
          )}
        </div>
      )}
    </div>
    </>
  );
}
