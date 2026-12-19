'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ConnectionQuality,
  ConnectionState,
  Participant,
  RemoteParticipant,
  Room,
  RoomEvent,
  Track,
} from 'livekit-client';
import {
  NetworkQualityScore,
  TelehealthMessageDto,
  TelehealthSessionDto,
  telehealthApi,
} from '@/lib/api/telehealth.api';

export interface UseLivekitTelehealthRoomOptions {
  encounterId?: string | null;
  enabled?: boolean;
  initialMicEnabled?: boolean;
  initialCamEnabled?: boolean;
  initialMicId?: string | null;
  /** Gọi khi bác sĩ chia sẻ ghi chú tư vấn trong lúc gọi (DataChannel CONSULT_NOTE_SHARED). */
  onConsultNoteShared?: () => void;
}

export interface LivekitTelehealthRoomState {
  connectionState: ConnectionState;
  networkQuality: NetworkQualityScore;
  isFallbackChat: boolean;
  session: TelehealthSessionDto | null;
  elapsedSeconds: number;
  isMicEnabled: boolean;
  isCamEnabled: boolean;
  isScreenSharing: boolean;
  remoteParticipant: RemoteParticipant | null;
  localCameraTrack: Track | null;
  remoteCameraTrack: Track | null;
  remoteScreenTrack: Track | null;
  remoteAudioTrack: Track | null;
  /** Tiếng của MỌI người tham gia từ xa — phát hết, tránh "nghe nhầm" kết nối thừa (tab cũ/tải lại trang). */
  remoteAudioTracks: Track[];
  remoteMicMuted: boolean;
  /** Micro của mình đang thu được tiếng nói (LiveKit active speaker). */
  isLocalSpeaking: boolean;
  /** Đầu bên kia đang nói. */
  isRemoteSpeaking: boolean;
  /** Danh sách micro trên máy — để chọn đúng thiết bị khi mặc định là micro câm. */
  audioInputs: MediaDeviceInfo[];
  activeMicId: string | null;
  switchMic: (deviceId: string) => Promise<void>;
  remoteCamMuted: boolean;
  /** Đầu bên kia đã từng vào phòng rồi rời đi / rớt mạng (khác với "chưa vào"). */
  remoteLeft: boolean;
  messages: TelehealthMessageDto[];
  /** Lỗi chặn kết nối (lấy token / kết nối LiveKit) — cần hiện cho người dùng. */
  error: string | null;
  /** Cảnh báo thiết bị (không có quyền mic/cam, thiết bị đang bận...). */
  mediaWarning: string | null;
  /** Trình duyệt chặn tự phát âm thanh → cần người dùng bấm "Bật âm thanh". */
  audioBlocked: boolean;
  /** Bác sĩ đã kết thúc hẳn buổi tư vấn. */
  sessionEnded: boolean;
  startAudio: () => Promise<void>;
  retry: () => void;
  toggleMic: () => Promise<void>;
  toggleCam: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  uploadAttachment: (file: File, caption?: string) => Promise<void>;
  endCall: () => Promise<TelehealthSessionDto | null>;
}

function mapConnectionQuality(q: ConnectionQuality): NetworkQualityScore {
  switch (q) {
    case ConnectionQuality.Excellent:
      return 'EXCELLENT';
    case ConnectionQuality.Good:
      return 'GOOD';
    case ConnectionQuality.Poor:
      return 'POOR';
    case ConnectionQuality.Lost:
      return 'LOST';
    default:
      return 'GOOD';
  }
}

function describeMediaError(kind: 'micro' | 'camera' | 'chia sẻ màn hình', err: unknown): string | null {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    if (kind === 'chia sẻ màn hình') return null; // Người dùng bấm Hủy — không phải lỗi.
    return `Trình duyệt chưa được cấp quyền ${kind}. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép.`;
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return `Không mở được ${kind}: thiết bị đang được ứng dụng/tab khác sử dụng.`;
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return `Không tìm thấy ${kind} trên máy này.`;
  }
  return `Không bật được ${kind}${err instanceof Error && err.message ? `: ${err.message}` : '.'}`;
}

/**
 * Xin micro + camera trong MỘT lần getUserMedia (khuyến nghị của LiveKit): trên iOS/Android,
 * xin camera ở lần gọi thứ hai có thể làm track micro vừa xin bị OS "mute" → đầu bên kia không
 * nghe thấy. Nếu xin chung thất bại (vd. webcam đang bận), bật riêng từng thiết bị để vẫn còn tiếng.
 */
export async function enableLocalMedia(room: Room): Promise<string[]> {
  try {
    await room.localParticipant.enableCameraAndMicrophone();
    return [];
  } catch {
    // Rơi xuống bật riêng từng thiết bị để biết chính xác thiết bị nào lỗi.
  }
  const warnings: string[] = [];
  if (!room.localParticipant.isMicrophoneEnabled) {
    try {
      await room.localParticipant.setMicrophoneEnabled(true);
    } catch (err) {
      const w = describeMediaError('micro', err);
      if (w) warnings.push(w);
    }
  }
  if (!room.localParticipant.isCameraEnabled) {
    try {
      await room.localParticipant.setCameraEnabled(true);
    } catch (err) {
      const w = describeMediaError('camera', err);
      if (w) warnings.push(w);
    }
  }
  return warnings;
}

export function describeConnectError(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (!message) return 'Không thể kết nối phòng khám. Vui lòng thử lại.';
  if (/could not establish|websocket|signal connection|failed to fetch/i.test(message)) {
    return `Không kết nối được máy chủ Video (${message}). Kiểm tra mạng hoặc cấu hình LIVEKIT_PUBLIC_URL.`;
  }
  return message;
}

export function useLivekitTelehealthRoom({
  encounterId,
  enabled = true,
  initialMicEnabled = true,
  initialCamEnabled = true,
  initialMicId = null,
  onConsultNoteShared,
}: UseLivekitTelehealthRoomOptions): LivekitTelehealthRoomState {
  const roomRef = useRef<Room | null>(null);
  const messagesRef = useRef<TelehealthMessageDto[]>([]);
  const noteSharedRef = useRef(onConsultNoteShared);
  useEffect(() => {
    noteSharedRef.current = onConsultNoteShared;
  }, [onConsultNoteShared]);

  const [connectionState, setConnectionState] = useState<ConnectionState>(
    ConnectionState.Disconnected,
  );
  const [networkQuality, setNetworkQuality] = useState<NetworkQualityScore>('GOOD');
  const [isFallbackChat, setIsFallbackChat] = useState(false);
  const [session, setSession] = useState<TelehealthSessionDto | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isMicEnabled, setIsMicEnabled] = useState(false);
  const [isCamEnabled, setIsCamEnabled] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteParticipant, setRemoteParticipant] = useState<RemoteParticipant | null>(null);
  const [localCameraTrack, setLocalCameraTrack] = useState<Track | null>(null);
  const [remoteCameraTrack, setRemoteCameraTrack] = useState<Track | null>(null);
  const [remoteScreenTrack, setRemoteScreenTrack] = useState<Track | null>(null);
  const [remoteAudioTrack, setRemoteAudioTrack] = useState<Track | null>(null);
  const [remoteAudioTracks, setRemoteAudioTracks] = useState<Track[]>([]);
  const [remoteMicMuted, setRemoteMicMuted] = useState(false);
  const [isLocalSpeaking, setIsLocalSpeaking] = useState(false);
  const [isRemoteSpeaking, setIsRemoteSpeaking] = useState(false);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [activeMicId, setActiveMicId] = useState<string | null>(null);
  const [remoteCamMuted, setRemoteCamMuted] = useState(false);
  const [messages, setMessages] = useState<TelehealthMessageDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [remoteLeft, setRemoteLeft] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const connectionStateRef = useRef(connectionState);
  const sessionEndedRef = useRef(sessionEnded);
  useEffect(() => {
    connectionStateRef.current = connectionState;
    sessionEndedRef.current = sessionEnded;
  }, [connectionState, sessionEnded]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Tải lịch sử tin nhắn ngay khi mở trang phòng khám (kể cả ở Pre-Join / trước giờ mở cuộc gọi).
  useEffect(() => {
    if (!encounterId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    telehealthApi
      .listMessages(encounterId)
      .then((initial) => {
        if (cancelled) return;
        setMessages((prev) => {
          const seen = new Set(initial.map((m) => m.id));
          const extra = prev.filter((m) => !seen.has(m.id));
          return [...initial, ...extra];
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [encounterId]);

  const syncTracks = useCallback((room: Room) => {
    const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    setLocalCameraTrack(camPub?.track ?? null);
    setIsMicEnabled(room.localParticipant.isMicrophoneEnabled);
    setIsCamEnabled(room.localParticipant.isCameraEnabled);
    setIsScreenSharing(room.localParticipant.isScreenShareEnabled);

    const remotes = Array.from(room.remoteParticipants.values());
    // Ưu tiên người đang thực sự phát mic/cam — kết nối thừa (tab cũ chưa timeout) không có track.
    const remote = remotes.find((p) => p.trackPublications.size > 0) ?? remotes[0] ?? null;
    setRemoteParticipant(remote);

    const allRemoteAudio: Track[] = [];
    for (const p of remotes) {
      const pub = p.getTrackPublication(Track.Source.Microphone);
      if (pub?.track) allRemoteAudio.push(pub.track);
    }
    setRemoteAudioTracks((prev) =>
      prev.length === allRemoteAudio.length && prev.every((t, i) => t === allRemoteAudio[i])
        ? prev
        : allRemoteAudio,
    );

    if (!remote) {
      setRemoteCameraTrack(null);
      setRemoteScreenTrack(null);
      setRemoteAudioTrack(null);
      setRemoteMicMuted(false);
      setRemoteCamMuted(false);
      return;
    }

    const rCam = remote.getTrackPublication(Track.Source.Camera);
    const rScreen = remote.getTrackPublication(Track.Source.ScreenShare);
    const rMic = remote.getTrackPublication(Track.Source.Microphone);

    setRemoteCameraTrack(rCam?.track && !rCam.isMuted ? rCam.track : null);
    setRemoteScreenTrack(rScreen?.track && !rScreen.isMuted ? rScreen.track : null);
    setRemoteAudioTrack(rMic?.track && !rMic.isMuted ? rMic.track : null);
    setRemoteCamMuted(rCam ? rCam.isMuted : true);
    setRemoteMicMuted(rMic ? rMic.isMuted : true);
  }, []);

  const refreshDevices = useCallback(async (room: Room) => {
    try {
      const devices = await Room.getLocalDevices('audioinput', false);
      setAudioInputs(devices.filter((d) => d.deviceId));
    } catch {
      setAudioInputs([]);
    }
    setActiveMicId(room.getActiveDevice('audioinput') ?? null);
  }, []);

  // Elapsed timer from real session.startedAt
  useEffect(() => {
    if (!session?.startedAt) {
      setElapsedSeconds(0);
      return;
    }
    const startMs = new Date(session.startedAt).getTime();
    const update = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [session?.startedAt]);

  // Connect to LiveKit & load initial messages
  useEffect(() => {
    if (!encounterId || !enabled) return;

    let cancelled = false;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    });
    roomRef.current = room;
    setError(null);
    setMediaWarning(null);
    setSessionEnded(false);
    setRemoteLeft(false);
    setConnectionState(ConnectionState.Connecting);

    const handleStateChange = (state: ConnectionState) => {
      if (cancelled) return;
      setConnectionState(state);
      if (state === ConnectionState.Reconnecting) {
        setIsFallbackChat(true);
        telehealthApi
          .reportTelemetry(encounterId, { isFallbackChat: true, networkQualityScore: 'LOST' })
          .catch(() => {});
      } else if (state === ConnectionState.Connected) {
        setIsFallbackChat(false);
        telehealthApi.reportTelemetry(encounterId, { isFallbackChat: false }).catch(() => {});
      }
    };

    room.on(RoomEvent.ConnectionStateChanged, handleStateChange);
    room.on(RoomEvent.Disconnected, () => {
      if (cancelled) return;
      setConnectionState(ConnectionState.Disconnected);
      syncTracks(room);
    });
    room.on(RoomEvent.ParticipantConnected, () => {
      if (!cancelled) setRemoteLeft(false);
      syncTracks(room);
    });
    room.on(RoomEvent.ParticipantDisconnected, () => {
      if (!cancelled && room.remoteParticipants.size === 0) setRemoteLeft(true);
      syncTracks(room);
    });
    room.on(RoomEvent.TrackSubscribed, () => syncTracks(room));
    room.on(RoomEvent.TrackUnsubscribed, () => syncTracks(room));
    room.on(RoomEvent.TrackMuted, () => syncTracks(room));
    room.on(RoomEvent.TrackUnmuted, () => syncTracks(room));
    room.on(RoomEvent.LocalTrackPublished, () => syncTracks(room));
    room.on(RoomEvent.LocalTrackUnpublished, () => syncTracks(room));
    room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
      if (!cancelled) setAudioBlocked(!room.canPlaybackAudio);
    });
    room.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
      if (cancelled) return;
      setIsLocalSpeaking(speakers.some((p) => p.isLocal));
      setIsRemoteSpeaking(speakers.some((p) => !p.isLocal));
    });
    // Lỗi thiết bị phát sinh SAU khi đã vào phòng (rút tai nghe, OS thu hồi micro...).
    room.on(RoomEvent.MediaDevicesError, (err: Error, kind?: MediaDeviceKind) => {
      if (cancelled) return;
      setMediaWarning(describeMediaError(kind === 'videoinput' ? 'camera' : 'micro', err));
    });
    room.on(RoomEvent.MediaDevicesChanged, () => {
      if (!cancelled) void refreshDevices(room);
    });
    room.on(RoomEvent.ActiveDeviceChanged, () => {
      if (!cancelled) void refreshDevices(room);
    });
    room.on(
      RoomEvent.ConnectionQualityChanged,
      (quality: ConnectionQuality, participant: Participant) => {
        if (participant.isLocal) {
          const score = mapConnectionQuality(quality);
          setNetworkQuality(score);
          const fallback = score === 'POOR' || score === 'LOST';
          setIsFallbackChat(fallback);
          telehealthApi
            .reportTelemetry(encounterId, {
              networkQualityScore: score,
              isFallbackChat: fallback,
            })
            .catch(() => {});
        }
      },
    );
    room.on(RoomEvent.DataReceived, (payload: Uint8Array) => {
      try {
        const parsed = JSON.parse(new TextDecoder().decode(payload));
        if (parsed?.type === 'chat_message_created' && parsed.message) {
          const incoming = parsed.message as TelehealthMessageDto;
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming],
          );
        } else if (parsed?.type === 'SESSION_ENDED') {
          setSessionEnded(true);
          setIsFallbackChat(false);
          room.disconnect().catch(() => {});
        } else if (parsed?.type === 'CONSULT_NOTE_SHARED') {
          noteSharedRef.current?.();
        }
      } catch {
        // Ignore malformed data packets
      }
    });

    (async () => {
      try {
        // Lấy token TRƯỚC (tạo phiên), rồi mới đọc chat — tránh 2 request cùng tạo phiên.
        const tokenRes = await telehealthApi.issueSessionToken(encounterId);
        if (cancelled) return;
        setSession(tokenRes.session);
        if (tokenRes.session?.endedAt) {
          setSessionEnded(true);
          return;
        }

        telehealthApi
          .listMessages(encounterId)
          .then((initial) => {
            if (!cancelled) setMessages(initial);
          })
          .catch(() => {});

        await room.connect(tokenRes.url, tokenRes.token);
        if (cancelled) {
          await room.disconnect();
          return;
        }

        const warnings = await enableLocalMedia(room);
        if (!cancelled) {
          if (initialMicId) {
            await room.switchActiveDevice('audioinput', initialMicId).catch(() => undefined);
          }
          if (!initialMicEnabled && room.localParticipant.isMicrophoneEnabled) {
            await room.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
          }
          if (!initialCamEnabled && room.localParticipant.isCameraEnabled) {
            await room.localParticipant.setCameraEnabled(false).catch(() => undefined);
          }
          setMediaWarning(warnings.length > 0 ? warnings.join(' ') : null);
          setAudioBlocked(!room.canPlaybackAudio);
          syncTracks(room);
          void refreshDevices(room);
        }
      } catch (err) {
        if (!cancelled) {
          setError(describeConnectError(err));
          setConnectionState(ConnectionState.Disconnected);
        }
      }
    })();

    return () => {
      cancelled = true;
      room.removeAllListeners();
      room.disconnect().catch(() => {});
      roomRef.current = null;
    };
  }, [encounterId, enabled, syncTracks, refreshDevices, attempt]);

  // HTTP polling fallback khi media/DataChannel không ổn định (không reset mỗi tin nhắn).
  useEffect(() => {
    if (!encounterId || !enabled || !isFallbackChat || !session) return;
    const interval = setInterval(async () => {
      try {
        const current = messagesRef.current;
        const lastId = current[current.length - 1]?.id;
        const newer = await telehealthApi.listMessages(encounterId, lastId);
        if (newer.length > 0) {
          setMessages((prev) => {
            const ids = new Set(prev.map((m) => m.id));
            const unique = newer.filter((m) => !ids.has(m.id));
            return unique.length > 0 ? [...prev, ...unique] : prev;
          });
        }
      } catch {
        // Silent retry on next poll
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [encounterId, enabled, isFallbackChat, session]);

  const retry = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  // Điện thoại: chuyển app / khóa màn hình làm rớt kết nối. Khi người dùng quay lại trang
  // (hoặc có mạng lại) mà phòng đã ngắt hẳn → tự vào lại, không bắt tải lại trang.
  useEffect(() => {
    if (!encounterId || !enabled) return;
    const reconnectIfDropped = () => {
      if (document.visibilityState !== 'visible') return;
      if (sessionEndedRef.current) return;
      if (connectionStateRef.current !== ConnectionState.Disconnected) return;
      retry();
    };
    document.addEventListener('visibilitychange', reconnectIfDropped);
    window.addEventListener('online', reconnectIfDropped);
    window.addEventListener('pageshow', reconnectIfDropped);
    return () => {
      document.removeEventListener('visibilitychange', reconnectIfDropped);
      window.removeEventListener('online', reconnectIfDropped);
      window.removeEventListener('pageshow', reconnectIfDropped);
    };
  }, [encounterId, enabled, retry]);

  const startAudio = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.startAudio();
    } finally {
      setAudioBlocked(!room.canPlaybackAudio);
    }
  }, []);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(!room.localParticipant.isMicrophoneEnabled);
      setMediaWarning(null);
    } catch (err) {
      setMediaWarning(describeMediaError('micro', err));
    }
    syncTracks(room);
  }, [syncTracks]);

  const switchMic = useCallback(
    async (deviceId: string) => {
      const room = roomRef.current;
      if (!room) return;
      try {
        await room.switchActiveDevice('audioinput', deviceId);
        if (!room.localParticipant.isMicrophoneEnabled) {
          await room.localParticipant.setMicrophoneEnabled(true);
        }
        setMediaWarning(null);
      } catch (err) {
        setMediaWarning(describeMediaError('micro', err));
      }
      syncTracks(room);
      void refreshDevices(room);
    },
    [syncTracks, refreshDevices],
  );

  const toggleCam = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.localParticipant.setCameraEnabled(!room.localParticipant.isCameraEnabled);
      setMediaWarning(null);
    } catch (err) {
      setMediaWarning(describeMediaError('camera', err));
    }
    syncTracks(room);
  }, [syncTracks]);

  const toggleScreenShare = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.localParticipant.setScreenShareEnabled(!room.localParticipant.isScreenShareEnabled);
    } catch (err) {
      const w = describeMediaError('chia sẻ màn hình', err);
      if (w) setMediaWarning(w);
    }
    syncTracks(room);
  }, [syncTracks]);

  const sendMessage = useCallback(
    async (content: string) => {
      if (!encounterId) return;
      const saved = await telehealthApi.sendMessage(encounterId, content);
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
    },
    [encounterId],
  );

  const uploadAttachment = useCallback(
    async (file: File, caption?: string) => {
      if (!encounterId) return;
      const saved = await telehealthApi.uploadAttachment(encounterId, file, caption);
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
    },
    [encounterId],
  );

  const endCall = useCallback(async () => {
    if (roomRef.current) {
      await roomRef.current.disconnect().catch(() => {});
    }
    if (!encounterId) return null;
    const ended = await telehealthApi.endSession(encounterId);
    setSessionEnded(true);
    return ended;
  }, [encounterId]);

  return {
    connectionState,
    networkQuality,
    isFallbackChat,
    session,
    elapsedSeconds,
    isMicEnabled,
    isCamEnabled,
    isScreenSharing,
    remoteParticipant,
    localCameraTrack,
    remoteCameraTrack,
    remoteScreenTrack,
    remoteAudioTrack,
    remoteAudioTracks,
    remoteMicMuted,
    isLocalSpeaking,
    isRemoteSpeaking,
    audioInputs,
    activeMicId,
    switchMic,
    remoteCamMuted,
    remoteLeft,
    messages,
    error,
    mediaWarning,
    audioBlocked,
    sessionEnded,
    startAudio,
    retry,
    toggleMic,
    toggleCam,
    toggleScreenShare,
    sendMessage,
    uploadAttachment,
    endCall,
  };
}
