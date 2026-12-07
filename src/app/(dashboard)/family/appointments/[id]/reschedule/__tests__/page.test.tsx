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
    <div>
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
      <button
        type="button"
        onClick={() =>
          onSelectSlot(
            {
              date: '2026-12-02',
              morning: { available: false },
              afternoon: { available: false },
            },
            'MORNING',
          )
        }
      >
        Chọn ngày kín lịch
      </button>
    </div>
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

  it('blocks reasons shorter than 5 chars or longer than 500 chars and submits valid reason', async () => {
    mockRequestReschedule.mockResolvedValue({ id: 'rr-1' });
    render(<FamilyReschedulePage />);

    const textarea = screen.getByPlaceholderText(/Sáng thứ 5 gia đình có việc bận/i);
    fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày 01/12/2026' }));

    // Dưới 5 ký tự
    fireEvent.change(textarea, { target: { value: 'Bận' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất tới Bác sĩ' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/tối thiểu 5 ký tự/i);
    expect(mockRequestReschedule).not.toHaveBeenCalled();

    // Trên 500 ký tự
    fireEvent.change(textarea, { target: { value: 'x'.repeat(501) } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất tới Bác sĩ' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/tối đa 500 ký tự/i);
    expect(mockRequestReschedule).not.toHaveBeenCalled();

    // Hợp lệ -> gửi API
    fireEvent.change(textarea, { target: { value: 'Gia đình có việc bận đột xuất' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất tới Bác sĩ' }));
    await waitFor(() => {
      expect(mockRequestReschedule).toHaveBeenCalledWith('enc-1', {
        proposedDate: '2026-12-01',
        proposedTime: '08:00',
        rescheduleReason: 'Gia đình có việc bận đột xuất',
      });
    });
  });

  it('shows ineligible warning and disables submit when encounter is COMPLETED or already has a PENDING reschedule', async () => {
    mockGetEncounterDetail.mockResolvedValueOnce({
      id: 'enc-1',
      doctorId: 'doc-1',
      contractId: 'ct-1',
      scheduledDate: '2026-12-01',
      scheduledTime: '08:00',
      encounterStatus: 'COMPLETED',
    });

    const { unmount } = render(<FamilyReschedulePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Chỉ có thể đề xuất đổi lịch cho ca khám đã xác nhận/i,
    );
    expect(screen.getByRole('button', { name: 'Gửi đề xuất tới Bác sĩ' })).toBeDisabled();
    unmount();

    mockGetEncounterDetail.mockResolvedValueOnce({
      id: 'enc-1',
      doctorId: 'doc-1',
      contractId: 'ct-1',
      scheduledDate: '2026-12-01',
      scheduledTime: '08:00',
      encounterStatus: 'CONFIRMED',
      rescheduleRequests: [{ id: 'rr-1', status: 'PENDING' }],
    });

    render(<FamilyReschedulePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /đang có yêu cầu đổi lịch chờ phản hồi/i,
    );
    expect(screen.getByRole('button', { name: 'Gửi đề xuất tới Bác sĩ' })).toBeDisabled();
  });

  it('disables submit when selected day has no available slot', async () => {
    render(<FamilyReschedulePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày kín lịch' }));
    expect(screen.getByRole('button', { name: 'Gửi đề xuất tới Bác sĩ' })).toBeDisabled();
  });
});
