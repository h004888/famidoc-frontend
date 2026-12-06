import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorTimetableView } from '@/features/doctor-timetable/components/doctor-timetable-view';
import { encountersApi } from '@/lib/api/encounters.api';
import { doctorsApi } from '@/lib/api/doctors.api';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    getDoctorTimetable: vi.fn(),
    getPendingRescheduleRequests: vi.fn(),
    decideRescheduleRequest: vi.fn(),
    requestReschedule: vi.fn(),
  },
}));

vi.mock('@/lib/api/doctors.api', () => ({
  doctorsApi: {
    getDoctorMe: vi.fn(),
  },
}));

describe('DoctorTimetableView (D2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      id: 'doc-1',
      doctorName: 'BS. Trần Minh Tâm',
      onboardingStatus: 'ACTIVE',
    } as any);
    vi.mocked(encountersApi.getPendingRescheduleRequests).mockResolvedValue([]);
  });

  it('shows ACTIVE badge and direct Workspace link, Chờ EHR badge, and no check-in buttons', async () => {
    const user = userEvent.setup();
    const vnDateFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const now = new Date();
    const todayIso = vnDateFmt.format(now);
    const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
    const yesterdayIso = vnDateFmt.format(yesterday);

    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [
        {
          id: 'enc-week-active',
          contractId: 'c-1',
          doctorId: 'doc-1',
          scheduledDate: todayIso,
          scheduledTime: '14:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          familyConfirmedArrivalAt: null,
          clinicalEmrs: [],
          patient: { id: 'p-1', fullName: 'Hộ Nguyễn Văn A' },
        },
        {
          id: 'enc-week-pending',
          contractId: 'c-2',
          doctorId: 'doc-1',
          scheduledDate: yesterdayIso,
          scheduledTime: '09:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          familyConfirmedArrivalAt: yesterday.toISOString(),
          sessionDeadlines: {
            recordDeadlineAt: new Date(now.getTime() + 6 * 3600 * 1000).toISOString(),
          },
          clinicalEmrs: [],
          patient: { id: 'p-2', fullName: 'Hộ Lê Thị B' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<DoctorTimetableView />);

    await waitFor(() => {
      expect(screen.getByText('ACTIVE')).toBeInTheDocument();
      expect(screen.getByText(/Chờ EHR/i)).toBeInTheDocument();
    });

    const activeWorkspaceLink = screen.getByRole('link', { name: /Mở ca/i });
    expect(activeWorkspaceLink).toHaveAttribute(
      'href',
      '/doctor/encounters?encounterId=enc-week-active',
    );

    await user.click(screen.getByRole('button', { name: /Chi tiết/i }));
    expect(screen.queryByRole('button', { name: /Check-in đã đến nhà/i })).not.toBeInTheDocument();
  });

  it('hiển thị banner cảnh báo Cần dời lịch (trùng lịch BS thay thế) và nút Xin đổi lịch khi encounter có needsReschedule=true', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-doc-conflict-1',
          contractId: 'c-1',
          doctorId: 'doc-new',
          scheduledDate: '2099-06-20',
          scheduledTime: '14:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          needsReschedule: true,
          rescheduleNotice: 'Trùng ca khám hợp đồng khác của bác sĩ thay thế',
          clinicalEmrs: [],
          patient: { id: 'p-1', fullName: 'Hộ Nguyễn Văn A' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
    });

    render(<DoctorTimetableView />);

    const banner = await screen.findByTestId('doctor-needs-reschedule-banner');
    expect(banner).toHaveTextContent(/Cần dời lịch \(trùng lịch BS thay thế\)/i);
    expect(banner).toHaveTextContent(/Trùng ca khám hợp đồng khác/i);
    expect(screen.getByRole('link', { name: /Xin đổi lịch/i })).toHaveAttribute(
      'href',
      '/doctor/timetable/enc-doc-conflict-1/reschedule',
    );
  });

  it('trong modal chi tiết lịch tuần: cho phép "Xin đổi lịch" sau mốc 20:00 hôm trước khi needsReschedule=true, nhưng chặn với ca bình thường', async () => {
    const user = userEvent.setup();
    const vnDateFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const todayIso = vnDateFmt.format(new Date());

    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-today-conflict',
          contractId: 'c-1',
          doctorId: 'doc-1',
          scheduledDate: todayIso,
          scheduledTime: '14:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          needsReschedule: true,
          rescheduleNotice: 'Ca bàn giao bị trùng lịch ngay hôm nay',
          clinicalEmrs: [],
          patient: { id: 'p-1', fullName: 'Hộ Trùng Lịch' },
        },
        {
          id: 'enc-today-normal',
          contractId: 'c-2',
          doctorId: 'doc-1',
          scheduledDate: todayIso,
          scheduledTime: '09:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          needsReschedule: false,
          clinicalEmrs: [],
          patient: { id: 'p-2', fullName: 'Hộ Bình Thường' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
    });

    render(<DoctorTimetableView />);

    await screen.findByTestId('doctor-needs-reschedule-banner');

    // Mở modal chi tiết của ca trùng lịch (hôm nay -> đã quá 20:00 tối hôm trước)
    const detailButtons = screen.getAllByRole('button', { name: /Chi tiết/i });
    const conflictBtn = detailButtons.find((btn) =>
      btn.closest('div')?.parentElement?.textContent?.includes('Hộ Trùng Lịch'),
    );
    expect(conflictBtn).toBeDefined();
    await user.click(conflictBtn!);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(/Hộ Trùng Lịch/i);
    expect(dialog).not.toHaveTextContent(/Đã quá hạn đổi lịch/i);
    const modalRescheduleLink = Array.from(dialog.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Xin đổi lịch'),
    );
    expect(modalRescheduleLink).toHaveAttribute(
      'href',
      '/doctor/timetable/enc-today-conflict/reschedule',
    );

    await user.click(screen.getByRole('button', { name: /Close/i }));

    // Mở modal chi tiết của ca bình thường hôm nay -> hiển thị cảnh báo quá hạn và ẩn nút Xin đổi lịch
    const normalBtn = detailButtons.find((btn) =>
      btn.closest('div')?.parentElement?.textContent?.includes('Hộ Bình Thường'),
    );
    expect(normalBtn).toBeDefined();
    await user.click(normalBtn!);

    const normalDialog = await screen.findByRole('dialog');
    expect(normalDialog).toHaveTextContent(/Hộ Bình Thường/i);
    expect(normalDialog).toHaveTextContent(/Đã quá hạn đổi lịch/i);
    const normalModalRescheduleLink = Array.from(normalDialog.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Xin đổi lịch'),
    );
    expect(normalModalRescheduleLink).toBeUndefined();
  });
});
