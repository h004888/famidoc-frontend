import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ConnectionState } from 'livekit-client';
import { TelehealthVideoStage, formatDurationClock } from '../components/telehealth-video-stage';
import { TelehealthChatPanel } from '../components/telehealth-chat-panel';
import { ConsultNoteCard } from '../components/consult-note-card';
import { FamilyClinicalSnapshotPanel } from '../components/family-clinical-snapshot-panel';
import { telehealthApi } from '@/lib/api/telehealth.api';
import { doctorsApi } from '@/lib/api/doctors.api';
import {
  enableLocalMedia,
  type LivekitTelehealthRoomState,
} from '../hooks/use-livekit-telehealth-room';

function buildRoomState(overrides: Partial<LivekitTelehealthRoomState> = {}): LivekitTelehealthRoomState {
  return {
    connectionState: ConnectionState.Connected,
    networkQuality: 'EXCELLENT',
    isFallbackChat: false,
    session: null,
    elapsedSeconds: 125,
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
    mediaWarning: null,
    audioBlocked: false,
    sessionEnded: false,
    startAudio: vi.fn().mockResolvedValue(undefined),
    retry: vi.fn(),
    toggleMic: vi.fn().mockResolvedValue(undefined),
    toggleCam: vi.fn().mockResolvedValue(undefined),
    toggleScreenShare: vi.fn().mockResolvedValue(undefined),
    sendMessage: vi.fn(),
    uploadAttachment: vi.fn(),
    endCall: vi.fn(),
    ...overrides,
  };
}

describe('telehealth-shared components', () => {
  it('formatDurationClock formats seconds properly', () => {
    expect(formatDurationClock(65)).toBe('01:05');
    expect(formatDurationClock(3665)).toBe('01:01:05');
  });

  it('TelehealthVideoStage renders real status without REC badge and triggers controls', () => {
    const roomState = buildRoomState();
    render(
      <TelehealthVideoStage
        roomState={roomState}
        remoteLabel="BS. Minh"
        allowScreenShare
        onEndCall={vi.fn()}
      />,
    );

    expect(screen.queryByText('REC')).toBeNull();
    expect(screen.getByText('02:05')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tắt micro/i }));
    expect(roomState.toggleMic).toHaveBeenCalled();
  });

  it('phóng to toàn màn hình (gọi Fullscreen API) và thoát bằng Esc', async () => {
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });
    render(<TelehealthVideoStage roomState={buildRoomState()} remoteLabel="BS. Minh" onEndCall={vi.fn()} />);
    const stage = screen.getByTestId('telehealth-video-stage');

    fireEvent.click(screen.getByRole('button', { name: 'Thiết bị và hỗ trợ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Toàn màn hình' }));
    expect(requestFullscreen).toHaveBeenCalled();
    expect(stage.getAttribute('data-view-mode')).toBe('fullscreen');
    expect(stage.className).toContain('fixed inset-0');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(stage.getAttribute('data-view-mode')).toBe('normal');

    // @ts-expect-error dọn mock khỏi prototype
    delete HTMLElement.prototype.requestFullscreen;
  });

  it('thu nhỏ thành khung nổi ở góc, vẫn bật/tắt mic và phóng to lại được', async () => {
    const roomState = buildRoomState();
    render(<TelehealthVideoStage roomState={roomState} remoteLabel="BS. Minh" allowScreenShare onEndCall={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Thiết bị và hỗ trợ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Thu nhỏ khung gọi' }));
    const mini = await screen.findByRole('region', { name: 'Cuộc gọi video thu nhỏ' });
    expect(mini.className).toContain('fixed');
    expect(screen.getByText(/Cuộc gọi đang thu nhỏ ở góc màn hình/)).toBeTruthy();
    // Khung nhỏ chỉ giữ nút cần thiết.
    expect(screen.queryByRole('button', { name: 'Chia sẻ màn hình' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tắt micro/i }));
    expect(roomState.toggleMic).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Phóng to khung gọi' }));
    expect(screen.getByTestId('telehealth-video-stage').getAttribute('data-view-mode')).toBe('normal');
    expect(screen.queryByText(/Cuộc gọi đang thu nhỏ ở góc màn hình/)).toBeNull();
  });

  it('bị ngắt khỏi phòng (chuyển app/mất mạng): hiện cảnh báo và nút "Kết nối lại"', () => {
    const roomState = buildRoomState({
      connectionState: ConnectionState.Disconnected,
      session: { id: 'sess-1', startedAt: '2026-12-05T01:00:00.000Z' } as never,
    });
    render(<TelehealthVideoStage roomState={roomState} remoteLabel="BS. Minh" onEndCall={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toContain('Bạn đã bị ngắt khỏi phòng khám');
    expect(screen.getByText('Đã ngắt khỏi phòng khám')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Kết nối lại/ }));
    expect(roomState.retry).toHaveBeenCalled();
  });

  it('không báo "bị ngắt" khi chưa từng vào phòng', () => {
    render(
      <TelehealthVideoStage
        roomState={buildRoomState({ connectionState: ConnectionState.Disconnected })}
        remoteLabel="BS. Minh"
        onEndCall={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /Kết nối lại/ })).toBeNull();
  });

  it('đầu bên kia rời phòng: báo "đã rời phòng" thay vì "đang chờ tham gia"', () => {
    render(
      <TelehealthVideoStage
        roomState={buildRoomState({ remoteLeft: true })}
        remoteLabel="BS. Minh"
        onEndCall={vi.fn()}
      />,
    );
    expect(screen.getByText(/BS\. Minh đã rời phòng hoặc mất kết nối/)).toBeTruthy();
    expect(screen.queryByText(/Đang chờ BS\. Minh tham gia/)).toBeNull();
  });

  it('màn hình kết thúc hiển thị nút hành động truyền vào (VD: Hoàn tất hồ sơ)', () => {
    render(
      <TelehealthVideoStage
        roomState={buildRoomState({ sessionEnded: true })}
        remoteLabel="Gia đình"
        onEndCall={vi.fn()}
        sessionEndedAction={<a href="/doctor/encounters/enc-1/wrap-up">Hoàn tất hồ sơ</a>}
      />,
    );
    expect(screen.getByRole('link', { name: 'Hoàn tất hồ sơ' }).getAttribute('href')).toBe(
      '/doctor/encounters/enc-1/wrap-up',
    );
  });

  it('hiển thị lỗi kết nối và nút "Thử kết nối lại" thay vì im lặng', () => {
    const roomState = buildRoomState({
      connectionState: ConnectionState.Disconnected,
      error: 'Phòng khám Video chưa mở. Phòng sẽ mở lúc 09:30 04/12/2026.',
    });
    render(<TelehealthVideoStage roomState={roomState} remoteLabel="BS. Minh" onEndCall={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toContain('Phòng khám Video chưa mở');
    expect(screen.queryByText(/Chế độ chat dự phòng/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Thử kết nối lại/ }));
    expect(roomState.retry).toHaveBeenCalled();
  });

  it('không báo "chat dự phòng" khi đang kết nối', () => {
    render(
      <TelehealthVideoStage
        roomState={buildRoomState({ connectionState: ConnectionState.Connecting })}
        remoteLabel="BS. Minh"
        onEndCall={vi.fn()}
      />,
    );
    expect(screen.getAllByText(/Đang kết nối phòng khám/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/dự phòng/)).toBeNull();
  });

  it('hiện nút "Bật âm thanh" khi trình duyệt chặn autoplay', () => {
    const roomState = buildRoomState({ audioBlocked: true });
    render(<TelehealthVideoStage roomState={roomState} remoteLabel="BS. Minh" onEndCall={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bật âm thanh' }));
    expect(roomState.startAudio).toHaveBeenCalled();
  });

  it('hiển thị màn hình kết thúc khi bác sĩ đóng phiên (SESSION_ENDED)', () => {
    render(
      <TelehealthVideoStage
        roomState={buildRoomState({ sessionEnded: true })}
        remoteLabel="BS. Minh"
        onEndCall={vi.fn()}
      />,
    );
    expect(screen.getByText('Buổi Tư vấn Video đã kết thúc')).toBeTruthy();
    expect(screen.queryByText(/Đường truyền video không ổn định/)).toBeNull();
  });

  it('phát tiếng của MỌI người tham gia từ xa, không chỉ người đầu tiên', () => {
    const makeTrack = (sid: string) =>
      ({ sid, mediaStreamTrack: { id: sid }, attach: vi.fn(), detach: vi.fn() }) as any;
    const a = makeTrack('TR_a');
    const b = makeTrack('TR_b');
    const { container } = render(
      <TelehealthVideoStage
        roomState={buildRoomState({ remoteAudioTracks: [a, b], remoteAudioTrack: a })}
        remoteLabel="Gia đình"
        onEndCall={vi.fn()}
      />,
    );
    expect(container.querySelectorAll('audio')).toHaveLength(2);
    expect(a.attach).toHaveBeenCalled();
    expect(b.attach).toHaveBeenCalled();
  });

  it('cho biết micro có thu tiếng không và cho chọn micro khác', () => {
    const roomState = buildRoomState({
      audioInputs: [
        { deviceId: 'mic-1', label: 'Micro laptop' },
        { deviceId: 'mic-2', label: 'Tai nghe' },
      ] as MediaDeviceInfo[],
      activeMicId: 'mic-1',
    });
    const { rerender } = render(
      <TelehealthVideoStage roomState={roomState} remoteLabel="BS. Minh" onEndCall={vi.fn()} />,
    );
    expect(screen.getByTestId('mic-activity').textContent).toMatch(/Micro đang bật/);

    fireEvent.click(screen.getByRole('button', { name: 'Thiết bị và hỗ trợ' }));
    fireEvent.change(screen.getByLabelText('Chọn micro'), { target: { value: 'mic-2' } });
    expect(roomState.switchMic).toHaveBeenCalledWith('mic-2');

    rerender(
      <TelehealthVideoStage
        roomState={{ ...roomState, isLocalSpeaking: true }}
        remoteLabel="BS. Minh"
        onEndCall={vi.fn()}
      />,
    );
    expect(screen.getByTestId('mic-activity').textContent).toMatch(/Micro đang thu tiếng/);
  });

  it('enableLocalMedia xin mic+cam một lần; nếu lỗi thì vẫn bật riêng micro', async () => {
    const ok = {
      localParticipant: {
        enableCameraAndMicrophone: vi.fn().mockResolvedValue(undefined),
        setMicrophoneEnabled: vi.fn(),
        setCameraEnabled: vi.fn(),
      },
    } as any;
    expect(await enableLocalMedia(ok)).toEqual([]);
    expect(ok.localParticipant.setMicrophoneEnabled).not.toHaveBeenCalled();

    const camBusy = Object.assign(new Error('busy'), { name: 'NotReadableError' });
    const fallback = {
      localParticipant: {
        isMicrophoneEnabled: false,
        isCameraEnabled: false,
        enableCameraAndMicrophone: vi.fn().mockRejectedValue(camBusy),
        setMicrophoneEnabled: vi.fn().mockResolvedValue(undefined),
        setCameraEnabled: vi.fn().mockRejectedValue(camBusy),
      },
    } as any;
    const warnings = await enableLocalMedia(fallback);
    expect(fallback.localParticipant.setMicrophoneEnabled).toHaveBeenCalledWith(true);
    expect(warnings).toEqual([expect.stringMatching(/camera/)]);
  });

  it('ConsultNoteCard hiển thị lời dặn theo mục và ẩn mục trống', () => {
    render(
      <ConsultNoteCard
        note={{
          id: 'n1',
          encounterId: 'e1',
          patientId: 'p1',
          patientName: 'Nguyễn Văn Bố',
          relationshipToHead: 'SELF',
          doctorName: 'Trần Minh',
          encounterDate: '2026-12-04',
          conditionSummary: 'Viêm họng cấp',
          medicationAdvice: 'Paracetamol 500mg khi sốt > 38.5°C',
          dietAdvice: 'Uống nhiều nước ấm',
          exerciseAdvice: null,
          warningSigns: 'Khó thở',
          followUpAdvice: null,
          sharedAt: '2026-12-04T03:00:00.000Z',
          createdAt: '2026-12-04T02:00:00.000Z',
          updatedAt: '2026-12-04T03:00:00.000Z',
        }}
      />,
    );

    expect(screen.getByText('Thuốc cần mua & cách dùng')).toBeTruthy();
    expect(screen.getByText('Paracetamol 500mg khi sốt > 38.5°C')).toBeTruthy();
    expect(screen.getByText('Đi khám / gọi cấp cứu ngay nếu')).toBeTruthy();
    expect(screen.queryByText('Vận động & nghỉ ngơi')).toBeNull();
    expect(screen.getByText(/BS\. Trần Minh/)).toBeTruthy();
  });

  it('TelehealthChatPanel renders messages and submits text', async () => {
    const onSendMessage = vi.fn().mockResolvedValue(undefined);
    const onUploadAttachment = vi.fn().mockResolvedValue(undefined);

    render(
      <TelehealthChatPanel
        encounterId="enc-1"
        currentRole="FAMILY_REP"
        messages={[
          {
            id: 'm1',
            sessionId: 's1',
            senderUserId: 'u1',
            senderRole: 'DOCTOR',
            senderName: 'BS. Minh',
            content: 'Xin chào gia đình',
            attachmentKey: null,
            attachmentName: null,
            attachmentMimeType: null,
            attachmentSizeBytes: null,
            createdAt: new Date().toISOString(),
          },
        ]}
        onSendMessage={onSendMessage}
        onUploadAttachment={onUploadAttachment}
      />,
    );

    expect(screen.getByText('Xin chào gia đình')).toBeTruthy();
    const input = screen.getByPlaceholderText('Nhập tin nhắn y tế...');
    fireEvent.change(input, { target: { value: 'Huyết áp 120/80' } });
    fireEvent.submit(input.closest('form')!);
    expect(onSendMessage).toHaveBeenCalledWith('Huyết áp 120/80');
  });
});

describe('FamilyClinicalSnapshotPanel (Hồ sơ từng thành viên)', () => {
  it('cho phép chuyển từng thành viên để xem Hồ sơ và ẩn tab Lịch sử khám / Tài liệu', async () => {
    const getSnapshotSpy = vi
      .spyOn(telehealthApi, 'getClinicalSnapshot')
      .mockResolvedValueOnce({
        encounterId: 'enc-tele-1',
        members: [
          {
            patientId: 'pat-1',
            fullName: 'Trần Minh Tuấn',
            dateOfBirth: '1988-05-10',
            gender: 'MALE',
            relationshipToHead: 'SELF',
            bloodType: 'O',
            heightCm: 172,
            weightKg: 68,
            isParticipant: true,
            allergies: [
              { allergenName: 'Penicillin', allergenType: 'DRUG', severity: 'SEVERE' },
            ],
            chronicConditions: [],
            latestVitals: null,
          },
          {
            patientId: 'pat-2',
            fullName: 'Nguyễn Thu Hà',
            dateOfBirth: '1991-08-20',
            gender: 'FEMALE',
            relationshipToHead: 'SPOUSE',
            bloodType: 'A',
            heightCm: 160,
            weightKg: 52,
            isParticipant: false,
            allergies: [],
            chronicConditions: [],
            latestVitals: null,
          },
        ],
      });

    const getFamilySpy = vi
      .spyOn(doctorsApi, 'getMyFamilyDetail')
      .mockResolvedValueOnce({
        id: 'con-1',
        familyId: 'fam-1',
        representativeName: 'Trần Minh Tuấn',
        representativePhone: '0901234567',
        emergencyPhone: '0987654321',
        homeAddress: 'Số 12 Phố Huế, Hà Nội',
        members: [
          {
            id: 'pat-1',
            fullName: 'Trần Minh Tuấn',
            dateOfBirth: '1988-05-10',
            gender: 'MALE',
            relationshipToHead: 'SELF',
            bloodType: 'O',
            chronicDiseases: null,
            status: 'ACTIVE',
            documents: [],
          },
          {
            id: 'pat-2',
            fullName: 'Nguyễn Thu Hà',
            dateOfBirth: '1991-08-20',
            gender: 'FEMALE',
            relationshipToHead: 'SPOUSE',
            bloodType: 'A',
            chronicDiseases: 'Viêm mũi dị ứng',
            status: 'ACTIVE',
            documents: [
              {
                id: 'init-doc-2',
                documentName: 'Hồ sơ sức khỏe ban đầu Hà',
                documentType: 'LAB_RESULT',
              } as any,
            ],
          },
        ],
      } as any);

    render(
      <FamilyClinicalSnapshotPanel
        encounterId="enc-tele-1"
        familyId="fam-1"
        contractId="con-1"
      />,
    );

    expect(await screen.findByText(/Penicillin/i)).toBeInTheDocument();
    expect(screen.getByText(/Số 12 Phố Huế, Hà Nội/)).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Lịch sử khám/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Tài liệu/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /^Hồ sơ$/i })).not.toBeInTheDocument();

    // Chuyển sang thành viên thứ 2
    fireEvent.click(screen.getByRole('tab', { name: /Nguyễn Thu Hà/i }));
    expect(screen.getByText(/Viêm mũi dị ứng/)).toBeInTheDocument();

    getSnapshotSpy.mockRestore();
    getFamilySpy.mockRestore();
  });

  it('CONSULT_NOTE_FIELDS không gắn dấu * bắt buộc ở nhãn Tình trạng / bệnh ghi nhận', async () => {
    const { CONSULT_NOTE_FIELDS } = await import(
      '../components/consult-note-fields'
    );
    const conditionField = CONSULT_NOTE_FIELDS.find(
      (f) => f.key === 'conditionSummary',
    );
    expect(conditionField?.label).toBe('Tình trạng / bệnh ghi nhận');
    expect(conditionField?.label).not.toContain('*');
  });
});
