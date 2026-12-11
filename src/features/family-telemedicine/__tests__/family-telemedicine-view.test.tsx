import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { FamilyTelemedicineView } from '../components/family-telemedicine-view';
import { encountersApi } from '@/lib/api/encounters.api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}));

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    getEncounterDetail: vi.fn(),
    getFamilyTimetable: vi.fn(),
  },
}));

vi.mock('@/lib/api/telehealth.api', () => ({
  telehealthApi: {
    listConsultNotes: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/lib/api/patients.api', () => ({
  patientsApi: {
    getMemberVitalSigns: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/features/telehealth-shared', () => ({
  useLivekitTelehealthRoom: () => ({
    connectionState: 'disconnected',
    networkQuality: 'GOOD',
    isFallbackChat: false,
    session: null,
    elapsedSeconds: 0,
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
    endCall: vi.fn(),
  }),
  TelehealthVideoStage: () => <div data-testid="video-stage" />,
  TelehealthChatPanel: () => <div data-testid="chat-panel" />,
  ConsultNoteCard: ({ note }: any) => <div data-testid="note-card">{note.medicationAdvice}</div>,
}));

describe('FamilyTelemedicineView', () => {
  it('hiển thị trạng thái trống rõ ràng khi không có ca khám Telehealth khả dụng', async () => {
    (encountersApi.getFamilyTimetable as any).mockResolvedValue([]);

    render(<FamilyTelemedicineView />);

    await waitFor(() => {
      expect(screen.getByText('Chưa có buổi khám Telehealth khả dụng')).toBeTruthy();
    });
    expect(screen.queryByText(/mem-01/)).toBeNull();
  });

  it('khóa nút Tham gia phòng ngay trước giờ mở (-30p) và ẩn tab Sinh hiệu', async () => {
    (encountersApi.getFamilyTimetable as any).mockResolvedValue([
      {
        id: 'enc-fam-future',
        encounterType: 'TELEHEALTH',
        encounterStatus: 'CONFIRMED',
        scheduledDate: '2099-12-09',
        scheduledTime: '14:00',
        doctor: { doctorName: 'BS. Minh' },
      },
    ]);

    render(<FamilyTelemedicineView />);

    await waitFor(() => {
      expect(screen.getByText(/Phòng gọi Video chưa mở/i)).toBeTruthy();
    });
    expect(screen.getByText(/13:30 ngày 09\/12\/2099/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tham gia phòng ngay' })).toBeDisabled();
    expect(screen.queryByRole('tab', { name: /Sinh hiệu/i })).toBeNull();
  });
});
