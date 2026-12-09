import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import DoctorReschedulePage from '../page';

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

describe('DoctorReschedulePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetEncounterDetail.mockResolvedValue({
      id: 'enc-1',
      doctorId: 'doc-1',
      contractId: 'ct-1',
      scheduledDate: '2026-12-01',
      scheduledTime: '08:00',
    });
    mockGetDoctorMonthlyAvailability.mockResolvedValue({ days: [] });
  });

  it('disables native browser validation tooltip and shows custom Vietnamese alert when reason is empty', async () => {
    const { container } = render(<DoctorReschedulePage />);

    const form = container.querySelector('form');
    const textarea = screen.getByPlaceholderText(/Bác sĩ có ca hội chẩn đột xuất/i);

    expect(form).toHaveAttribute('novalidate');
    expect(textarea).not.toHaveAttribute('required');

    fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày 01/12/2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất tới Gia đình' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Vui lòng nhập lý do đổi lịch để thông báo cho gia đình.',
      );
    });
    expect(mockRequestReschedule).not.toHaveBeenCalled();
  });

  it('blocks reasons shorter than 5 chars or longer than 500 chars and submits valid reason', async () => {
    mockRequestReschedule.mockResolvedValue({ id: 'rr-1' });
    render(<DoctorReschedulePage />);

    const textarea = screen.getByPlaceholderText(/Bác sĩ có ca hội chẩn đột xuất/i);
    fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày 01/12/2026' }));

    // Dưới 5 ký tự
    fireEvent.change(textarea, { target: { value: 'Bận' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất tới Gia đình' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/tối thiểu 5 ký tự/i);
    expect(mockRequestReschedule).not.toHaveBeenCalled();

    // Trên 500 ký tự
    fireEvent.change(textarea, { target: { value: 'y'.repeat(501) } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất tới Gia đình' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/tối đa 500 ký tự/i);
    expect(mockRequestReschedule).not.toHaveBeenCalled();

    // Hợp lệ
    fireEvent.change(textarea, { target: { value: 'Bác sĩ có lịch hội chẩn gấp' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất tới Gia đình' }));
    await waitFor(() => {
      expect(mockRequestReschedule).toHaveBeenCalledWith('enc-1', {
        proposedDate: '2026-12-01',
        proposedTime: '08:00',
        rescheduleReason: 'Bác sĩ có lịch hội chẩn gấp',
      });
    });
  });

  it('shows ineligible warning and disables submit when encounter is COMPLETED or has PENDING reschedule', async () => {
    mockGetEncounterDetail.mockResolvedValueOnce({
      id: 'enc-1',
      doctorId: 'doc-1',
      contractId: 'ct-1',
      scheduledDate: '2026-12-01',
      scheduledTime: '08:00',
      encounterStatus: 'COMPLETED',
    });

    const { unmount } = render(<DoctorReschedulePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Chỉ có thể đề xuất đổi lịch cho ca khám đã xác nhận/i,
    );
    expect(screen.getByRole('button', { name: 'Gửi đề xuất tới Gia đình' })).toBeDisabled();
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

    render(<DoctorReschedulePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /đang có yêu cầu đổi lịch chờ phản hồi/i,
    );
    expect(screen.getByRole('button', { name: 'Gửi đề xuất tới Gia đình' })).toBeDisabled();
  });

  it('hiển thị lượt đổi lịch 2/2 và khóa nút gửi khi bác sĩ đã dùng hết lượt đổi lịch', async () => {
    mockGetEncounterDetail.mockResolvedValueOnce({
      id: 'enc-1',
      doctorId: 'doc-1',
      contractId: 'ct-1',
      scheduledDate: '2099-06-15',
      scheduledTime: '08:00',
      encounterStatus: 'CONFIRMED',
      rescheduleUsage: {
        familyUsed: 1,
        familyLimit: 3,
        doctorUsed: 2,
        doctorLimit: 2,
      },
    });

    render(<DoctorReschedulePage />);

    expect(await screen.findByText(/Lượt đổi lịch: 2\/2/i)).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /hết lượt đổi lịch từ phía bác sĩ \(tối đa 2 lần\)/i,
    );
    expect(screen.getByRole('button', { name: 'Gửi đề xuất tới Gia đình' })).toBeDisabled();
  });
});
