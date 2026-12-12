import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminEncounterDetailDialog } from '../admin-encounter-detail-dialog';
import type { AdminEncounterDetailDto } from '@/lib/api/telehealth.api';
import { encountersApi } from '@/lib/api/encounters.api';

vi.mock('@/lib/api/encounters.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/encounters.api')>()),
  encountersApi: {
    recoverVideoEncounter: vi.fn(),
  },
}));

describe('AdminEncounterDetailDialog', () => {
  it('không còn hiển thị phần Đánh giá môi trường sống tại nhà', () => {
    const detail = {
      id: 'enc-1',
      encounterType: 'HOME_VISIT',
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-12-10',
      scheduledTime: '08:00',
      participants: [],
      clinicalEmrs: [],
      consultNotes: [],
    } as unknown as AdminEncounterDetailDto;

    render(
      <AdminEncounterDetailDialog
        open={true}
        onOpenChange={vi.fn()}
        encounter={detail}
        detail={detail}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCopyMeetingLink={vi.fn()}
        renderStatusBadge={() => <span>CONFIRMED</span>}
      />,
    );

    expect(screen.getByText('Chi tiết ca khám')).toBeInTheDocument();
    expect(
      screen.queryByText(/Đánh giá môi trường sống tại nhà/i),
    ).not.toBeInTheDocument();
  });

  it('hiển thị Giờ Bác sĩ & Gia đình vào phòng Telehealth và cho Admin Hồi lượt / Hồi buổi khám', async () => {
    vi.mocked(encountersApi.recoverVideoEncounter).mockResolvedValue({
      mode: 'REFUND_ONLY',
      recoveredEncounterId: 'enc-vid-1',
      refunded: true,
      makeupEncounter: null,
    });
    const onRecovered = vi.fn();

    const detail = {
      id: 'enc-vid-1',
      encounterType: 'TELEHEALTH',
      encounterStatus: 'DISPUTED',
      scheduledDate: '2026-12-12',
      scheduledTime: '09:00',
      participants: [],
      clinicalEmrs: [],
      consultNotes: [],
      telehealthSession: {
        id: 'sess-1',
        encounterId: 'enc-vid-1',
        roomSid: 'telehealth-enc-vid-1',
        doctorJoinedAt: '2026-12-12T02:02:00.000Z',
        familyJoinedAt: null,
        startedAt: '2026-12-12T02:02:00.000Z',
        endedAt: null,
        durationSeconds: 0,
        isFallbackChat: false,
      },
    } as unknown as AdminEncounterDetailDto;

    render(
      <AdminEncounterDetailDialog
        open={true}
        onOpenChange={vi.fn()}
        encounter={detail}
        detail={detail}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCopyMeetingLink={vi.fn()}
        renderStatusBadge={() => <span>DISPUTED</span>}
        onRecovered={onRecovered}
      />,
    );

    expect(screen.getByText('Giờ Bác sĩ vào phòng')).toBeInTheDocument();
    expect(screen.getByText('Giờ Gia đình vào phòng')).toBeInTheDocument();
    expect(screen.getByText('Chưa vào phòng')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hồi lượt \/ Hồi buổi khám/i }));
    fireEvent.change(screen.getByLabelText(/Hình thức bồi hoàn/i), {
      target: { value: 'REFUND_ONLY' },
    });
    fireEvent.change(screen.getByLabelText(/Lý do hồi lượt/i), {
      target: { value: 'Lỗi nền tảng khiến gia đình không vào được phòng' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hồi buổi khám' }));

    await waitFor(() => {
      expect(encountersApi.recoverVideoEncounter).toHaveBeenCalledWith(
        'enc-vid-1',
        expect.objectContaining({
          mode: 'REFUND_ONLY',
          reason: 'Lỗi nền tảng khiến gia đình không vào được phòng',
        }),
      );
    });
    expect(onRecovered).toHaveBeenCalled();
  });
});
