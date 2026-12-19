'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface PreJoinPreferences {
  micEnabled: boolean;
  camEnabled: boolean;
  micDeviceId: string | null;
}

export interface TelehealthPreJoinPreviewProps {
  onPreferencesChange?: (prefs: PreJoinPreferences) => void;
}

/**
 * Kiểm tra camera, micro và mức âm thanh cục bộ trước khi bác sĩ bấm vào phòng Video.
 * Thiết kế gọn kiểu phòng chờ: nút Mic/Cam nổi trên góc dưới khung hình để tiết kiệm chiều cao.
 */
export function TelehealthPreJoinPreview({
  onPreferencesChange,
}: TelehealthPreJoinPreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [deviceError, setDeviceError] = useState<string | null>(null);

  useEffect(() => {
    onPreferencesChange?.({
      micEnabled,
      camEnabled,
      micDeviceId: selectedMicId || null,
    });
  }, [micEnabled, camEnabled, selectedMicId, onPreferencesChange]);

  useEffect(() => {
    let cancelled = false;
    let audioCtx: AudioContext | null = null;
    let rafId = 0;

    const stopCurrentStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    const startPreview = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        return;
      }

      stopCurrentStream();
      setDeviceError(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: selectedMicId ? { deviceId: { exact: selectedMicId } } : true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        stream.getAudioTracks().forEach((t) => {
          t.enabled = micEnabled;
        });
        stream.getVideoTracks().forEach((t) => {
          t.enabled = camEnabled;
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

        if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
          const devices = await navigator.mediaDevices.enumerateDevices();
          if (!cancelled) {
            const mics = devices.filter((d) => d.kind === 'audioinput' && d.deviceId);
            setAudioInputs(mics);
            if (!selectedMicId && mics[0]?.deviceId) {
              setSelectedMicId(mics[0].deviceId);
            }
          }
        }

        if (typeof AudioContext !== 'undefined' && stream.getAudioTracks().length > 0) {
          try {
            audioCtx = new AudioContext();
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);
            let lastEmit = 0;
            const tick = (ts: number) => {
              if (cancelled) return;
              if (ts - lastEmit >= 90) {
                lastEmit = ts;
                analyser.getByteFrequencyData(data);
                const avg = data.reduce((acc, v) => acc + v, 0) / data.length;
                setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
              }
              rafId = requestAnimationFrame(tick);
            };
            rafId = requestAnimationFrame(tick);
          } catch {
            // Bỏ qua nếu trình duyệt chặn AudioContext trước khi tương tác.
          }
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error && err.name === 'NotAllowedError'
              ? 'Trình duyệt chưa được cấp quyền Camera/Micro. Hãy cho phép trên thanh địa chỉ.'
              : 'Chưa truy cập được Camera hoặc Micro. Bạn vẫn có thể vào phòng và bật lại sau.';
          setDeviceError(msg);
        }
      }
    };

    void startPreview();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (audioCtx) void audioCtx.close().catch(() => undefined);
      stopCurrentStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMicId]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = micEnabled;
    });
    if (!micEnabled) setAudioLevel(0);
  }, [micEnabled]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = camEnabled;
    });
  }, [camEnabled]);

  const effectiveLevel = micEnabled ? audioLevel : 0;

  return (
    <div className="space-y-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover ${camEnabled && !deviceError ? '' : 'hidden'}`}
        />
        {(!camEnabled || deviceError) && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-slate-300">
            <VideoOff className="h-8 w-8 text-slate-400" />
            <p className="max-w-xs text-xs">
              {deviceError ?? 'Camera đang tắt — bạn có thể bật lại bất cứ lúc nào.'}
            </p>
          </div>
        )}

        {/* Thanh điều khiển nổi gọn gàng trên đáy khung preview */}
        <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-2 px-3">
          <Button
            type="button"
            size="sm"
            variant={micEnabled ? 'secondary' : 'destructive'}
            className="h-9 rounded-full px-3.5 shadow-md"
            onClick={() => setMicEnabled((v) => !v)}
            aria-label={micEnabled ? 'Tắt micro trước khi vào' : 'Bật micro trước khi vào'}
          >
            {micEnabled ? <Mic className="mr-1.5 h-3.5 w-3.5" /> : <MicOff className="mr-1.5 h-3.5 w-3.5" />}
            {micEnabled ? 'Micro bật' : 'Micro tắt'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={camEnabled ? 'secondary' : 'destructive'}
            className="h-9 rounded-full px-3.5 shadow-md"
            onClick={() => setCamEnabled((v) => !v)}
            aria-label={camEnabled ? 'Tắt camera trước khi vào' : 'Bật camera trước khi vào'}
          >
            {camEnabled ? <Video className="mr-1.5 h-3.5 w-3.5" /> : <VideoOff className="mr-1.5 h-3.5 w-3.5" />}
            {camEnabled ? 'Camera bật' : 'Camera tắt'}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>Mức âm:</span>
          <div
            role="progressbar"
            aria-label="Mức âm thanh micro"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={effectiveLevel}
            className="h-2 w-24 overflow-hidden rounded-full bg-slate-200"
          >
            <div
              className="h-full bg-emerald-500 transition-all duration-100"
              style={{ width: `${effectiveLevel}%` }}
            />
          </div>
        </div>

        {audioInputs.length > 1 && (
          <label className="flex min-w-0 flex-1 items-center justify-end gap-2 text-xs text-slate-700">
            <span className="shrink-0 font-medium">Micro:</span>
            <select
              aria-label="Chọn micro trước khi vào phòng"
              value={selectedMicId}
              onChange={(e) => setSelectedMicId(e.target.value)}
              className="h-8 max-w-[14rem] truncate rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800"
            >
              {audioInputs.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Micro ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}
