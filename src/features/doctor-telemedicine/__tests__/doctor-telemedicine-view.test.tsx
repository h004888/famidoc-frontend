import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DoctorTelemedicineView } from '../components/doctor-telemedicine-view';
import { encountersApi } from '@/lib/api/encounters.api';

const pushMock = vi.fn();
const endCallMock = vi.fn().mockResolvedValue(null);
let mockSearchQuery = 'encounterId=enc-doc-1';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams(mockSearchQuery),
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
  TelehealthVideoStage: ({
    onEndCall,
    endCallLabel = 'Kết Thúc Ca Khám',
  }: {
    onEndCall?: () => void;
    endCallLabel?: string;
  }) => (
    <div data-testid="doctor-video-stage">
      {onEndCall && (
        <button type="button" onClick={onEndCall}>
          {endCallLabel}
        </button>
      )}
    </div>
  ),
  TelehealthPreJoinPreview: () => <div data-testid="doctor-prejoin-preview" />,
  TelehealthChatPanel: () => <div data-testid="doctor-chat-panel" />,
  ConsultNoteEditor: () => <div data-testid="doctor-note-editor" />,
  FamilyClinicalSnapshotPanel: () => <div data-testid="doctor-snapshot" />,
}));

describe('DoctorTelemedicineView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchQuery = 'encounterId=enc-doc-1';
  });

  it('không hiển thị REC giả và gọi endCall khi bấm Kết Thúc Ca Khám', async () => {
    (encountersApi.getEncounterDetail as any).mockResolvedValue({
      id: 'enc-doc-1',
      encounterType: 'TELEHEALTH',
      encounterStatus: 'IN_PROGRESS',
      patient: { fullName: 'Nguyễn Văn B' },
      contract: {
        id: 'con-1',
        contractNumber: 'MC-261124-TEST01',
        familyUnit: { id: 'fam-1', familyName: 'Gia đình Trần Minh Tuấn' },
      },
    });

    render(<DoctorTelemedicineView />);

    await waitFor(() => {
      expect(screen.getByText('Phòng chờ kiểm tra thiết bị')).toBeTruthy();
    });

    expect(screen.queryByText(/Bệnh nhân:/i)).toBeNull();
    expect(screen.getAllByText(/Hộ gia đình: Gia đình Trần Minh Tuấn/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/MC-261124-TEST01/i)).toBeNull();
    expect(screen.queryByText(/Mã ca:/i)).toBeNull();

    expect(screen.queryByText('REC')).toBeNull();
    expect(screen.queryByText('00:14:32')).toBeNull();
    expect(encountersApi.getEncounterDetail).toHaveBeenCalledWith('enc-doc-1');
    expect(encountersApi.getDoctorTimetable).not.toHaveBeenCalled();

    // Chưa vào phòng thì không có nút kết thúc (tránh POST /end khi chưa có phiên → 404).
    expect(screen.queryByRole('button', { name: 'Kết Thúc Ca Khám' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tham gia phòng ngay' }));

    await waitFor(() => {
      expect(screen.getByText('Phòng khám Video')).toBeTruthy();
    });
    expect(screen.getByRole('tab', { name: 'Đơn thuốc' })).toBeTruthy();
    expect(screen.getByTestId('doctor-note-editor')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Kết Thúc Ca Khám' }));
    const confirmEndBtn = await screen.findByRole('button', {
      name: /Đóng phòng, hoàn tất sau/i,
    });
    fireEvent.click(confirmEndBtn);
    await waitFor(() => {
      expect(endCallMock).toHaveBeenCalled();
      expect(pushMock).toHaveBeenCalledWith('/doctor/encounters/enc-doc-1/wrap-up');
    });
  });

  it('khi chưa có encounterId trên URL thì hiện danh sách các ca Video còn hạn và ẩn ca CONFIRMED đã quá hạn 120 phút', async () => {
    mockSearchQuery = '';
    (encountersApi.getDoctorTimetable as any).mockResolvedValue({
      data: [
        {
          id: 'enc-vid-expired',
          contractId: 'con-0',
          scheduledDate: '2026-11-25',
          scheduledTime: '14:00',
          encounterType: 'TELEHEALTH',
          encounterStatus: 'CONFIRMED',
          contract: {
            contractNumber: 'MC-EXPIRED',
            familyUnit: { id: 'fam-0', familyName: 'Gia đình Đã Quá Hạn' },
          },
          patient: { fullName: 'Người Quá Hạn' },
        },
        {
          id: 'enc-vid-1',
          contractId: 'con-1',
          scheduledDate: '2099-12-09',
          scheduledTime: '09:00',
          encounterType: 'TELEHEALTH',
          encounterStatus: 'CONFIRMED',
          contract: {
            contractNumber: 'MC-261209-01',
            familyUnit: { id: 'fam-1', familyName: 'Gia đình Trần Minh Tuấn' },
          },
          patient: { fullName: 'Trần Minh Tuấn' },
        },
        {
          id: 'enc-vid-2',
          contractId: 'con-2',
          scheduledDate: '2099-12-09',
          scheduledTime: '14:00',
          encounterType: 'TELEHEALTH',
          encounterStatus: 'IN_PROGRESS',
          contract: {
            contractNumber: 'MC-261209-02',
            familyUnit: { id: 'fam-2', familyName: 'Gia đình Lê Thị Mai' },
          },
          patient: { fullName: 'Lê Thị Mai' },
        },
      ],
    });

    render(<DoctorTelemedicineView />);

    await waitFor(() => {
      expect(screen.getByText('Tư vấn qua Video')).toBeTruthy();
    });

    expect(encountersApi.getEncounterDetail).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Tham gia phòng ngay' })).toBeNull();
    expect(screen.queryByText(/Gia đình Đã Quá Hạn/i)).toBeNull();
    expect(screen.getByText(/Hộ gia đình: Gia đình Lê Thị Mai/i)).toBeTruthy();
    expect(screen.getByText(/Hộ gia đình: Gia đình Trần Minh Tuấn/i)).toBeTruthy();

    const joinLinks = screen.getAllByRole('link', { name: /Vào phòng Video/i });
    expect(joinLinks[0]).toHaveAttribute('href', '/doctor/telemedicine?encounterId=enc-vid-2');
    expect(joinLinks[1]).toHaveAttribute('href', '/doctor/telemedicine?encounterId=enc-vid-1');
  });

  it('hiển thị Phòng Video đã đóng và ẩn nút Tham gia phòng ngay khi mở trực tiếp ca CONFIRMED đã quá giờ hẹn > 120 phút', async () => {
    mockSearchQuery = 'encounterId=enc-expired';
    (encountersApi.getEncounterDetail as any).mockResolvedValue({
      id: 'enc-expired',
      encounterType: 'TELEHEALTH',
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-11-25',
      scheduledTime: '14:00',
      patient: { fullName: 'Lê Thị Mai' },
    });

    render(<DoctorTelemedicineView />);

    await waitFor(() => {
      expect(screen.getByText('Phòng Video đã đóng')).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Tham gia phòng ngay' })).toBeNull();
  });

  it('khóa nút Mở cuộc gọi Video và báo giờ mở phòng khi chưa tới mốc -30 phút trước giờ hẹn', async () => {
    mockSearchQuery = 'encounterId=enc-future';
    (encountersApi.getEncounterDetail as any).mockResolvedValue({
      id: 'enc-future',
      encounterType: 'TELEHEALTH',
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2099-12-09',
      scheduledTime: '14:00',
      patient: { fullName: 'Trần Minh Tuấn' },
    });

    render(<DoctorTelemedicineView />);

    await waitFor(() => {
      expect(screen.getByText(/Phòng gọi Video chưa mở/i)).toBeTruthy();
    });
    expect(screen.getByText(/13:30 ngày 09\/12\/2099/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mở cuộc gọi Video' })).toBeDisabled();
  });
});
