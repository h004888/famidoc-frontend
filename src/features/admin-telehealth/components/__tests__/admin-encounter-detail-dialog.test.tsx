import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AdminEncounterDetailDialog } from '../admin-encounter-detail-dialog';
import type { AdminEncounterDetailDto } from '@/lib/api/telehealth.api';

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
});
