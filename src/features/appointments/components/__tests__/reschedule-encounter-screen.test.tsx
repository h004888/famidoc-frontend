import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RescheduleEncounterScreen } from '../reschedule-encounter-screen';
import { encountersApi } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'enc-1' }),
  useRouter: () => ({ push: vi.fn() }),
}));

describe('RescheduleEncounterScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(encountersApi, 'getEncounterDetail').mockResolvedValue({
      id: 'enc-1',
      encounterType: 'HOME_VISIT',
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2099-06-20',
      scheduledTime: '08:00',
      doctorId: 'doc-1',
      contract: { doctor: { id: 'doc-1', doctorName: 'BS. Thành' } },
    } as never);
    vi.spyOn(encountersApi, 'getDoctorMonthlyAvailability').mockResolvedValue({
      days: [],
    } as never);
  });

  it('validate ô Lý do đổi lịch ngay khi blur: chặn chuỗi rỗng, quá ngắn hoặc không chứa chữ cái', async () => {
    render(<RescheduleEncounterScreen role="FAMILY" />);

    const textarea = await screen.findByRole('textbox');

    fireEvent.change(textarea, { target: { value: '-----' } });
    fireEvent.blur(textarea);
    await waitFor(() => {
      expect(screen.getByText(/Lý do đổi lịch phải chứa chữ cái/i)).toBeInTheDocument();
    });

    fireEvent.change(textarea, { target: { value: '12345' } });
    fireEvent.blur(textarea);
    expect(screen.getByText(/Lý do đổi lịch phải chứa chữ cái/i)).toBeInTheDocument();

    fireEvent.change(textarea, { target: { value: 'Xin đổi lịch sang cuối tuần' } });
    fireEvent.blur(textarea);
    expect(screen.queryByText(/Lý do đổi lịch phải chứa chữ cái/i)).not.toBeInTheDocument();
  });
});
