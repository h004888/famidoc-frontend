import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FamilyTelemedicineView } from '../components/family-telemedicine-view';
import { encountersApi } from '@/lib/api/encounters.api';
import { reviewsApi } from '@/lib/api/reviews.api';

let mockSearchParams = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(mockSearchParams),
}));

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    getEncounterDetail: vi.fn(),
    getFamilyTimetable: vi.fn(),
  },
}));

vi.mock('@/lib/api/reviews.api', () => ({
  reviewsApi: {
    submitComplaint: vi.fn(),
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

const { mockUseLivekitTelehealthRoom } = vi.hoisted(() => ({
  mockUseLivekitTelehealthRoom: vi.fn((_opts?: any) => ({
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
  })),
}));

vi.mock('@/features/telehealth-shared', () => ({
  useLivekitTelehealthRoom: (opts: any) => mockUseLivekitTelehealthRoom(opts),
  TelehealthVideoStage: () => <div data-testid="video-stage" />,
  TelehealthChatPanel: () => <div data-testid="chat-panel" />,
  ConsultNoteCard: ({ note }: any) => <div data-testid="note-card">{note.medicationAdvice}</div>,
}));

describe('FamilyTelemedicineView', () => {
  beforeEach(() => {
    mockSearchParams = '';
    vi.clearAllMocks();
  });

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
    expect(screen.getByRole('button', { name: 'Vào phòng chờ' })).toBeDisabled();
    expect(screen.queryByRole('tab', { name: /Sinh hiệu/i })).toBeNull();
  });

  it('cho gia đình vào phòng chờ trước khi bác sĩ mở và cập nhật khi bác sĩ vào phòng', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const now = new Date();
      // Giờ hẹn của ca khám được hiểu theo múi giờ Việt Nam (+07:00), nên phải
      // lấy ngày/giờ hiện tại theo Asia/Ho_Chi_Minh thay vì múi giờ máy chạy test.
      const vnParts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(now);
      const vnPart = (type: string) =>
        vnParts.find((part) => part.type === type)?.value ?? '';
      const todayIso = `${vnPart('year')}-${vnPart('month')}-${vnPart('day')}`;
      const timeStr = `${vnPart('hour')}:${vnPart('minute')}`;

      (encountersApi.getFamilyTimetable as any).mockResolvedValue([
        {
          id: 'enc-fam-waiting',
          encounterType: 'TELEHEALTH',
          encounterStatus: 'CONFIRMED',
          scheduledDate: todayIso,
          scheduledTime: timeStr,
          doctor: { doctorName: 'BS. Minh' },
          telehealthSession: null,
        },
      ]);
      (encountersApi.getEncounterDetail as any).mockResolvedValue({
        id: 'enc-fam-waiting',
        encounterType: 'TELEHEALTH',
        encounterStatus: 'IN_PROGRESS',
        scheduledDate: todayIso,
        scheduledTime: timeStr,
        doctor: { doctorName: 'BS. Minh' },
        telehealthSession: {
          id: 'sess-1',
          encounterId: 'enc-fam-waiting',
          roomSid: 'room-1',
          doctorJoinedAt: now.toISOString(),
          durationSeconds: 0,
          isFallbackChat: false,
        },
      });

      render(<FamilyTelemedicineView />);

      await waitFor(() => {
        expect(screen.getByText(/Bác sĩ chưa vào phòng/i)).toBeTruthy();
      });
      // Gia đình được vào phòng chờ trước, không cần chờ bác sĩ mở phòng.
      expect(screen.getByRole('button', { name: 'Vào phòng chờ' })).toBeEnabled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_100);
      });

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Tham gia phòng ngay' })).toBeEnabled();
      });
      expect(screen.queryByText(/Bác sĩ chưa vào phòng/i)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('tự hiện nút Báo bác sĩ không đến khi hết khung dù tab đang mở (không cần tải lại)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.setSystemTime(new Date('2026-12-15T04:00:00.000Z')); // 11:00 VN
      mockSearchParams = 'encounterId=enc-tick-vid';
      (encountersApi.getEncounterDetail as any).mockResolvedValue({
        id: 'enc-tick-vid',
        contractId: 'ctr-vid-1',
        encounterType: 'TELEHEALTH',
        encounterStatus: 'CONFIRMED',
        scheduledDate: '2026-12-15',
        scheduledTime: '08:00',
        slotWindow: 'MORNING',
        doctor: { doctorName: 'BS. Minh' },
        telehealthSession: null,
      });

      render(<FamilyTelemedicineView />);

      await waitFor(() => {
        expect(screen.getByText(/Phòng Video đã đóng/i)).toBeTruthy();
      });
      expect(
        screen.queryByRole('button', { name: 'Báo bác sĩ không đến' }),
      ).toBeNull();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(31 * 60 * 1000);
      });

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: 'Báo bác sĩ không đến' }),
        ).toBeTruthy();
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('hiển thị nút Báo bác sĩ không đến khi hết khung mở phòng Video mà BS chưa vào và gửi khiếu nại DOCTOR_ABSENT', async () => {
    mockSearchParams = 'encounterId=enc-absent-vid';
    (encountersApi.getEncounterDetail as any).mockResolvedValue({
      id: 'enc-absent-vid',
      contractId: 'ctr-vid-1',
      encounterType: 'TELEHEALTH',
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2020-01-01',
      scheduledTime: '09:00',
      slotWindow: 'MORNING',
      doctor: { doctorName: 'BS. Minh' },
      telehealthSession: null,
    });
    (reviewsApi.submitComplaint as any).mockResolvedValue({ id: 'cmp-1' });

    render(<FamilyTelemedicineView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Báo bác sĩ không đến' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Báo bác sĩ không đến' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo vắng mặt' }));

    await waitFor(() => {
      expect(reviewsApi.submitComplaint).toHaveBeenCalledWith(
        expect.objectContaining({
          contractId: 'ctr-vid-1',
          encounterId: 'enc-absent-vid',
          category: 'DOCTOR_ABSENT',
        }),
      );
    });
  });

  it('kích hoạt kết nối phòng LiveKit ngay khi gia đình bấm Vào phòng chờ trước khi bác sĩ mở', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.setSystemTime(new Date('2026-12-15T01:00:00.000Z')); // 08:00 VN
      mockSearchParams = 'encounterId=enc-fam-waiting-join';
      (encountersApi.getEncounterDetail as any).mockResolvedValue({
        id: 'enc-fam-waiting-join',
        contractId: 'ctr-vid-1',
        encounterType: 'TELEHEALTH',
        encounterStatus: 'CONFIRMED',
        scheduledDate: '2026-12-15',
        scheduledTime: '08:00',
        slotWindow: 'MORNING',
        doctor: { doctorName: 'BS. Minh' },
        telehealthSession: null,
      });

      render(<FamilyTelemedicineView />);

      const joinWaitingBtn = await screen.findByRole('button', { name: 'Vào phòng chờ' });
      expect(joinWaitingBtn).toBeEnabled();
      expect(
        screen.getByRole('heading', { name: 'Phòng chờ Tư vấn Video' }),
      ).toBeTruthy();
      expect(screen.queryByText(/Pre-Join/i)).toBeNull();

      fireEvent.click(joinWaitingBtn);

      await waitFor(() => {
        expect(screen.getByTestId('video-stage')).toBeTruthy();
      });
      expect(mockUseLivekitTelehealthRoom).toHaveBeenCalledWith(
        expect.objectContaining({
          encounterId: 'enc-fam-waiting-join',
          enabled: true,
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
