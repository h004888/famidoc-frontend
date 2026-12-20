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
    confirmEncounter: vi.fn(),
    cancelEncounter: vi.fn(),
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

  it('ẩn nút Mở ca / Mở Workspace Ca khám và nút Chi tiết dẫn vào xem hồ sơ khám khi ca khám hôm nay đã hoàn tất (COMPLETED / doctorCompletedAt)', async () => {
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
          id: 'enc-today-done',
          contractId: 'c-1',
          doctorId: 'doc-1',
          scheduledDate: todayIso,
          scheduledTime: '13:30:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'COMPLETED',
          doctorCompletedAt: '2026-12-08T10:30:00.000Z',
          clinicalEmrs: [{ id: 'emr-1', patientId: 'p-1', isFinalized: true }],
          patient: { id: 'p-1', fullName: 'Hộ Trần Minh Tuấn' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
    });

    render(<DoctorTimetableView />);

    await screen.findAllByText(/Hộ Trần Minh Tuấn/i);
    expect(screen.queryByRole('link', { name: /Mở ca/i })).not.toBeInTheDocument();
    expect(screen.queryByText('ACTIVE')).not.toBeInTheDocument();
    expect(screen.getByText('Hoàn tất')).toBeInTheDocument();

    const detailLink = screen.getByRole('link', { name: /Chi tiết/i });
    expect(detailLink).toHaveAttribute(
      'href',
      '/doctor/encounters?encounterId=enc-today-done',
    );
  });

  it('nút Chi tiết của ca Video (TELEHEALTH) đã hoàn tất trỏ thẳng tới trang wrap-up', async () => {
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
          id: 'enc-video-done',
          contractId: 'c-1',
          doctorId: 'doc-1',
          scheduledDate: todayIso,
          scheduledTime: '14:00:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_TELEHEALTH',
          encounterStatus: 'COMPLETED',
          doctorCompletedAt: '2026-12-09T07:30:00.000Z',
          clinicalEmrs: [],
          patient: { id: 'p-1', fullName: 'Hộ Lê Thị Mai' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
    });

    render(<DoctorTimetableView />);

    await screen.findAllByText(/Hộ Lê Thị Mai/i);
    expect(screen.getByRole('link', { name: /Chi tiết/i })).toHaveAttribute(
      'href',
      '/doctor/encounters/enc-video-done/wrap-up',
    );
  });

  it('không hiển thị nhãn đếm số gia đình ở tiêu đề lịch hôm nay', async () => {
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
          id: 'enc-1',
          contractId: 'c-same',
          doctorId: 'doc-1',
          scheduledDate: todayIso,
          scheduledTime: '09:00:00',
          encounterType: 'TELEHEALTH',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          contract: { contractNumber: 'HD-1', familyUnit: { id: 'fam-1' } },
          patient: { id: 'p-1', fullName: 'Hộ Trần Minh Tuấn' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
    });

    render(<DoctorTimetableView />);

    await screen.findAllByText(/Hộ Trần Minh Tuấn/i);
    expect(screen.queryByText(/^\d+\s+gia đình/i)).not.toBeInTheDocument();
  });

  it('xếp ca chưa hoàn tất và lịch tạo mới nhất lên đầu danh sách Gia đình phải đi khám hôm nay', async () => {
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
          id: 'enc-old-done',
          contractId: 'c-1',
          doctorId: 'doc-1',
          scheduledDate: todayIso,
          scheduledTime: '09:00:00',
          createdAt: '2026-12-08T01:00:00.000Z',
          encounterType: 'TELEHEALTH',
          encounterStatus: 'COMPLETED',
          doctorCompletedAt: '2026-12-08T02:00:00.000Z',
          clinicalEmrs: [{ id: 'emr-1', patientId: 'p-1', isFinalized: true }],
          contract: { contractNumber: 'HD-OLD-DONE' },
          patient: { id: 'p-1', fullName: 'Hộ Đã Xong Sáng' },
        },
        {
          id: 'enc-active-older',
          contractId: 'c-2',
          doctorId: 'doc-1',
          scheduledDate: todayIso,
          scheduledTime: '13:30:00',
          createdAt: '2026-12-08T03:00:00.000Z',
          encounterType: 'HOME_VISIT',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          contract: { contractNumber: 'HD-ACTIVE-OLD' },
          patient: { id: 'p-2', fullName: 'Hộ Active Cũ' },
        },
        {
          id: 'enc-active-newest',
          contractId: 'c-3',
          doctorId: 'doc-1',
          scheduledDate: todayIso,
          scheduledTime: '23:29:00',
          createdAt: '2026-12-08T16:00:00.000Z',
          encounterType: 'HOME_VISIT',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          contract: { contractNumber: 'HD-ACTIVE-NEW' },
          patient: { id: 'p-3', fullName: 'Hộ Lịch Mới Nhất' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 100, totalItems: 3, totalPages: 1 },
    });

    render(<DoctorTimetableView />);

    await screen.findAllByText(/Hộ Lịch Mới Nhất/i);
    const bodyText = document.body.textContent ?? '';
    const idxNewest = bodyText.indexOf('Hộ Lịch Mới Nhất');
    const idxActiveOld = bodyText.indexOf('Hộ Active Cũ');
    const idxDone = bodyText.indexOf('Hộ Đã Xong Sáng');
    expect(idxNewest).toBeGreaterThan(-1);
    expect(idxActiveOld).toBeGreaterThan(idxNewest);
    expect(idxDone).toBeGreaterThan(idxActiveOld);
  });

  it('bắt buộc nhập lý do khi Bác sĩ từ chối yêu cầu Tư vấn Video và gửi reason lên confirmEncounter', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.confirmEncounter).mockResolvedValue({
      id: 'enc-vid-req-1',
      encounterStatus: 'CANCELLED',
    } as any);
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-vid-req-1',
          contractId: 'c-1',
          doctorId: 'doc-1',
          scheduledDate: '2099-06-20',
          scheduledTime: '09:00:00',
          encounterType: 'TELEHEALTH',
          encounterStatus: 'REQUESTED',
          clinicalEmrs: [],
          patient: { id: 'p-1', fullName: 'Bệnh nhân Video A' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
    });

    render(<DoctorTimetableView />);

    await screen.findAllByText(/Bệnh nhân Video A/i);
    await user.click(screen.getByRole('button', { name: 'Từ chối' }));

    const submitRejectBtn = screen.getByRole('button', { name: 'Xác nhận từ chối' });
    expect(submitRejectBtn).toBeDisabled();

    await user.type(
      screen.getByLabelText(/Lý do từ chối/i),
      'Bác sĩ có ca trực cấp cứu đột xuất',
    );
    expect(submitRejectBtn).not.toBeDisabled();
    await user.click(submitRejectBtn);

    await waitFor(() => {
      expect(encountersApi.confirmEncounter).toHaveBeenCalledWith(
        'enc-vid-req-1',
        {
          confirmed: false,
          reason: 'Bác sĩ có ca trực cấp cứu đột xuất',
        },
      );
    });
  });

  it('không hiển thị dòng Tiến độ: Gia đình đã đề xuất ở đề xuất đổi lịch chờ bác sĩ duyệt', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValueOnce({
      items: [],
      pagination: { page: 1, pageSize: 50, totalItems: 0, totalPages: 1 },
    } as any);
    vi.mocked(encountersApi.getPendingRescheduleRequests).mockResolvedValueOnce([
      {
        id: 'rr-doc-1',
        encounterId: 'enc-1',
        status: 'PENDING',
        familyDecision: 'APPROVED',
        doctorDecision: 'PENDING',
        requestedByRole: 'FAMILY',
        proposedDate: '2099-06-22',
        proposedTime: '08:00',
        reason: 'Gia đình bận việc đột xuất',
        encounter: {
          id: 'enc-1',
          encounterType: 'HOME_VISIT',
          scheduledDate: '2099-06-20',
          scheduledTime: '08:00',
        },
      } as any,
    ]);

    render(<DoctorTimetableView />);

    await waitFor(() => {
      expect(screen.getByText('Gia đình bận việc đột xuất')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Tiến độ: Gia đình đã đề xuất/i)).not.toBeInTheDocument();
  });
});
