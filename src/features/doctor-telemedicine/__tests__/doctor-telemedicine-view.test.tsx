import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DoctorTelemedicineView } from '../components/doctor-telemedicine-view';
import { encountersApi } from '@/lib/api/encounters.api';

const pushMock = vi.fn();
const endCallMock = vi.fn().mockResolvedValue(null);

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams('encounterId=enc-doc-1'),
}));

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    getEncounterDetail: vi.fn(),
    getDoctorTimetable: vi.fn(),
  },
}));

vi.mock('@/features/telehealth-shared', () => ({
  useLivekitTelehealthRoom: () => ({
    connectionState: 'connected',
    networkQuality: 'EXCELLENT',
    isFallbackChat: false,
    session: null,
    elapsedSeconds: 10,
    isMicEnabled: true,
    isCamEnabled: true,
    isScreenSharing: false,
    remoteParticipant: null,
    localCameraTrack: null,
    remoteCameraTrack: null,
    remoteScreenTrack: null,
    remoteAudioTrack: null,
    remoteAudioTracks: [],
    isLocalSpeaking: false,
    isRemoteSpeaking: false,
    audioInputs: [],
    activeMicId: null,
    switchMic: vi.fn(),
    remoteMicMuted: false,
    remoteCamMuted: false,
    remoteLeft: false,
    messages: [],
    error: null,
    toggleMic: vi.fn(),
    toggleCam: vi.fn(),
    toggleScreenShare: vi.fn(),
    sendMessage: vi.fn(),
    uploadAttachment: vi.fn(),
    mediaWarning: null,
    audioBlocked: false,
    sessionEnded: false,
    startAudio: vi.fn(),
    retry: vi.fn(),
    endCall: endCallMock,
  }),
  TelehealthVideoStage: () => <div data-testid="doctor-video-stage" />,
  TelehealthChatPanel: () => <div data-testid="doctor-chat-panel" />,
  ConsultNoteEditor: () => <div data-testid="doctor-note-editor" />,
  FamilyClinicalSnapshotPanel: () => <div data-testid="doctor-snapshot" />,
}));

describe('DoctorTelemedicineView', () => {
  it('không hiển thị REC giả và gọi endCall khi bấm Kết Thúc Ca Khám', async () => {
    (encountersApi.getEncounterDetail as any).mockResolvedValue({
      id: 'enc-doc-1',
      encounterType: 'TELEHEALTH',
      encounterStatus: 'IN_PROGRESS',
      patient: { fullName: 'Nguyễn Văn B' },
    });

    render(<DoctorTelemedicineView />);

    await waitFor(() => {
      expect(screen.getByText('Phòng Khám Bác Sĩ (Telehealth)')).toBeTruthy();
    });

    expect(screen.queryByText('REC')).toBeNull();
    expect(screen.queryByText('00:14:32')).toBeNull();
    expect(encountersApi.getEncounterDetail).toHaveBeenCalledWith('enc-doc-1');
    expect(encountersApi.getDoctorTimetable).not.toHaveBeenCalled();
    // Bảng ghi chú khám hiển thị ngay cạnh phòng Video.
    expect(screen.getByTestId('doctor-note-editor')).toBeTruthy();

    // Chưa vào phòng thì không có nút kết thúc (tránh POST /end khi chưa có phiên → 404).
    expect(screen.queryByRole('button', { name: 'Kết Thúc Ca Khám' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tham gia phòng ngay' }));

    fireEvent.click(screen.getByRole('button', { name: 'Kết Thúc Ca Khám' }));
    const confirmEndBtn = await screen.findByRole('button', {
      name: /Kết thúc hẳn & Ghi hồ sơ/i,
    });
    fireEvent.click(confirmEndBtn);
    await waitFor(() => {
      expect(endCallMock).toHaveBeenCalled();
      expect(pushMock).toHaveBeenCalledWith('/doctor/encounters/enc-doc-1/wrap-up');
    });
  });
});
