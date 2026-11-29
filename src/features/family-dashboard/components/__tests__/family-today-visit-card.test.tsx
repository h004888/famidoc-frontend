import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FamilyTodayVisitCard } from '../family-today-visit-card';
import type { EncounterItem } from '@/lib/api/encounters.api';

vi.mock('@/features/appointments/components/family-visit-confirm-modal', () => ({
  FamilyVisitConfirmModal: () => null,
}));

describe('FamilyTodayVisitCard', () => {
  it('hiển thị giờ khám 08:00 thay vì chuỗi ISO 1970-01-01T...', () => {
    const encounter = {
      id: 'enc-1',
      contractId: 'con-1',
      doctorId: 'doc-1',
      encounterType: 'HOME_VISIT',
      category: 'PERIODIC_ROUTINE',
      scheduledDate: '2026-11-29',
      scheduledTime: '1970-01-01T08:00:00.000Z',
      slotWindow: 'MORNING',
      encounterStatus: 'CONFIRMED',
      familyConfirmedArrivalAt: null,
      doctorCompletedAt: null,
      recordOverdueAt: null,
      clinicalEmrs: [],
      doctor: { doctorName: 'BS. Nguyễn Văn A' },
    } as unknown as EncounterItem;

    render(
      <FamilyTodayVisitCard
        encounter={encounter}
        now={new Date('2026-11-29T06:00:00+07:00')}
        onUpdated={vi.fn()}
      />,
    );

    expect(screen.getByText(/từ lúc 08:00/)).toBeInTheDocument();
    expect(screen.queryByText(/1970/)).not.toBeInTheDocument();
  });
});
