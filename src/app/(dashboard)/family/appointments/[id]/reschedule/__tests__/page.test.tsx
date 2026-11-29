import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FamilyReschedulePage from '../page';

const mockPush = vi.fn();
const mockGetEncounterDetail = vi.fn();
const mockGetDoctorMonthlyAvailability = vi.fn();
const mockRequestReschedule = vi.fn();

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'enc-1' }),
  useRouter: () => ({ push: mockPush }),
}));

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    getEncounterDetail: (...args: unknown[]) => mockGetEncounterDetail(...args),
    getDoctorMonthlyAvailability: (...args: unknown[]) => mockGetDoctorMonthlyAvailability(...args),
    requestReschedule: (...args: unknown[]) => mockRequestReschedule(...args),
  },
}));

vi.mock('@/features/appointments/components/full-month-slot-calendar', () => ({
  FullMonthSlotCalendar: ({
    onSelectSlot,
  }: {
    onSelectSlot: (
      day: {
        date: string;
        morning: { available: boolean };
        afternoon: { available: boolean };
      },
      win: 'MORNING' | 'AFTERNOON',
    ) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onSelectSlot(
          {
            date: '2026-12-01',
            morning: { available: true },
            afternoon: { available: true },
          },
          'MORNING',
        )
      }
    >
      Chọn ngày 01/12/2026
    </button>
  ),
}));

describe('FamilyReschedulePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetEncounterDetail.mockResolvedValue({
      id: 'enc-1',
      doctorId: 'doc-1',
      contractId: 'ct-1',
      scheduledDate: '2026-12-01',
      scheduledTime: '08:00',
      doctor: { doctorName: 'BS. Nguyễn Văn A' },
    });
    mockGetDoctorMonthlyAvailability.mockResolvedValue({ days: [] });
  });

  it('disables native browser validation tooltip and shows custom Vietnamese alert when reason is empty', async () => {
    const { container } = render(<FamilyReschedulePage />);

    const form = container.querySelector('form');
    const textarea = screen.getByPlaceholderText(/Sáng thứ 5 gia đình có việc bận/i);

    expect(form).toHaveAttribute('novalidate');
    expect(textarea).not.toHaveAttribute('required');

    fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày 01/12/2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất tới Bác sĩ' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Vui lòng nhập lý do đổi lịch để gửi tới bác sĩ.',
      );
    });
    expect(mockRequestReschedule).not.toHaveBeenCalled();
  });
});
