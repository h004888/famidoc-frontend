import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const pushMock = vi.fn();
const toastErrorMock = vi.fn();
const toastSuccessMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: any[]) => toastErrorMock(...args),
    success: (...args: any[]) => toastSuccessMock(...args),
  },
}));

const getDoctorVideoAvailabilityMock = vi.fn();
const createAdHocEncounterMock = vi.fn();
const cancelEncounterMock = vi.fn();
const getFamilyGateStatusMock = vi.fn();
const getMedicalContractDetailMock = vi.fn();

vi.mock('@/lib/api', () => ({
  encountersApi: {
    getDoctorVideoAvailability: (...args: any[]) => getDoctorVideoAvailabilityMock(...args),
    createAdHocEncounter: (...args: any[]) => createAdHocEncounterMock(...args),
    cancelEncounter: (...args: any[]) => cancelEncounterMock(...args),
  },
  contractsApi: {
    getFamilyGateStatus: (...args: any[]) => getFamilyGateStatusMock(...args),
    getMedicalContractDetail: (...args: any[]) => getMedicalContractDetailMock(...args),
  },
}));

import BookVideoConsultationPage from '@/app/(dashboard)/family/appointments/book-video/page';

describe('BookVideoConsultationPage (2 ca trọn khung + SLOT_TAKEN)', () => {
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const currentMonth = vnNow.toISOString().slice(0, 7);
  const targetDate = `${currentMonth}-15`;

  beforeEach(() => {
    vi.clearAllMocks();
    getFamilyGateStatusMock.mockResolvedValue({ activeContract: { id: 'ctr-1' } });
    getMedicalContractDetailMock.mockResolvedValue({
      id: 'ctr-1',
      contractStatus: 'ACTIVE',
      endDate: '2027-12-31',
      doctor: { id: 'doc-1', doctorName: 'BS. Nguyễn Văn A' },
      remainingTelehealth: 3,
      heldTelehealth: 0,
      servicePackage: { videoQuotaPolicy: 'FIXED' },
    });
    getDoctorVideoAvailabilityMock.mockResolvedValue({
      month: currentMonth,
      doctorId: 'doc-1',
      nearestAvailableSlot: { date: targetDate, slotWindow: 'MORNING', suggestedTime: '08:00' },
      days: [
        {
          date: targetDate,
          isDayOff: false,
          outOfRange: false,
          morning: { available: true, candidateTimes: ['08:00'], reasonCode: 'AVAILABLE', label: 'Còn trống' },
          afternoon: { available: true, candidateTimes: ['13:30'], reasonCode: 'AVAILABLE', label: 'Còn trống' },
          evening: { available: true, candidateTimes: ['19:00'], reasonCode: 'AVAILABLE', label: 'Còn trống' },
        },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('(a)(b) không render giờ 30 phút; chọn ca Chiều rồi gửi nhận slotWindow AFTERNOON', async () => {
    createAdHocEncounterMock.mockResolvedValueOnce({ id: 'enc-1' });

    render(<BookVideoConsultationPage />);

    await waitFor(() => {
      expect(screen.getByText(/BS\. Nguyễn Văn A/)).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /15●/ })).not.toBeDisabled();
    });

    // (a) không còn nút giờ 30 phút
    expect(screen.queryByText('08:30')).not.toBeInTheDocument();

    // Chọn ngày 15 và ca Chiều
    fireEvent.click(screen.getByRole('button', { name: /15●/ }));
    fireEvent.click(screen.getByRole('button', { name: /Khung Chiều/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt lịch/i }));

    await waitFor(() => {
      expect(createAdHocEncounterMock).toHaveBeenCalledWith(
        expect.objectContaining({
          desiredDate: targetDate,
          slotWindow: 'AFTERNOON',
        }),
      );
    });
  });

  it('(f) ca Tối: chọn Khung Tối rồi gửi slotWindow EVENING', async () => {
    createAdHocEncounterMock.mockResolvedValueOnce({ id: 'enc-eve' });

    render(<BookVideoConsultationPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /15●/ })).not.toBeDisabled();
    });

    fireEvent.click(screen.getByRole('button', { name: /15●/ }));
    fireEvent.click(screen.getByRole('button', { name: /Khung Tối/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt lịch/i }));

    await waitFor(() => {
      expect(createAdHocEncounterMock).toHaveBeenCalledWith(
        expect.objectContaining({
          desiredDate: targetDate,
          slotWindow: 'EVENING',
        }),
      );
    });
  });

  it('(c) API trả lỗi code SLOT_TAKEN → toast đúng thông báo và gọi lại availability', async () => {
    const slotTakenErr = Object.assign(new Error('Conflict'), {
      code: 'SLOT_TAKEN',
      data: { code: 'SLOT_TAKEN' },
    });
    createAdHocEncounterMock.mockRejectedValueOnce(slotTakenErr);

    render(<BookVideoConsultationPage />);

    await waitFor(() => {
      expect(getDoctorVideoAvailabilityMock).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: /15●/ })).not.toBeDisabled();
    });

    fireEvent.click(screen.getByRole('button', { name: /15●/ }));
    fireEvent.click(screen.getByRole('button', { name: /Khung Chiều/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt lịch/i }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        'Ca này vừa có người đặt, vui lòng chọn ca khác',
      );
    });
    expect(getDoctorVideoAvailabilityMock).toHaveBeenCalledTimes(2);
  });

  it('(d) chặn sớm ngay ở bước tải hợp đồng khi hết lượt Video khả dụng (remaining - held <= 0)', async () => {
    getMedicalContractDetailMock.mockResolvedValueOnce({
      id: 'ctr-1',
      contractStatus: 'ACTIVE',
      endDate: '2027-12-31',
      doctor: { id: 'doc-1', doctorName: 'BS. Nguyễn Văn A' },
      remainingTelehealth: 1,
      heldTelehealth: 1,
      servicePackage: { videoQuotaPolicy: 'FIXED' },
    });

    render(<BookVideoConsultationPage />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      /Toàn bộ lượt Tư vấn Video còn lại của hợp đồng đang ở trạng thái chờ bác sĩ duyệt/i,
    );
    expect(screen.queryByRole('button', { name: /Tiếp tục/i })).not.toBeInTheDocument();
    expect(getDoctorVideoAvailabilityMock).not.toHaveBeenCalled();
  });

  it('(e) mở trang vào buổi chiều (Sáng đã qua, Chiều còn trống) tự động chọn Khung Chiều và tính giờ mới nhất', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // 15:56 VN = 08:56 UTC ngày 2026-12-10 -> giờ hợp lệ sớm nhất = 16:15
    vi.setSystemTime(new Date('2026-12-10T08:56:00.000Z'));

    createAdHocEncounterMock.mockResolvedValueOnce({ id: 'enc-afternoon' });
    getDoctorVideoAvailabilityMock.mockResolvedValueOnce({
      month: '2026-12',
      doctorId: 'doc-1',
      nearestAvailableSlot: { date: '2026-12-10', slotWindow: 'AFTERNOON', suggestedTime: '16:15' },
      days: [
        {
          date: '2026-12-10',
          isDayOff: false,
          outOfRange: false,
          morning: { available: false, candidateTimes: [], reason: 'Đã qua' },
          afternoon: { available: true, candidateTimes: ['16:15'] },
        },
      ],
    });

    render(<BookVideoConsultationPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Tiếp tục/i })).not.toBeDisabled();
    });

    // Khung Chiều được tự động chọn -> bấm Tiếp tục luôn mà không cần bấm chọn Khung Chiều thủ công
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));
    expect(screen.getByText('16:15')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt lịch/i }));
    await waitFor(() => {
      expect(createAdHocEncounterMock).toHaveBeenCalledWith(
        expect.objectContaining({
          desiredDate: '2026-12-10',
          slotWindow: 'AFTERNOON',
          desiredTime: '16:15:00',
        }),
      );
    });
  });

  it('(f) mở trang lúc 16:40 rồi giữ ở Bước 2 tới 16:48 → khóa gửi, báo quá giờ và reload lịch', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // 16:40 VN = 09:40 UTC -> gợi ý 17:00
    vi.setSystemTime(new Date('2026-12-10T09:40:00.000Z'));

    getDoctorVideoAvailabilityMock.mockResolvedValue({
      month: '2026-12',
      doctorId: 'doc-1',
      nearestAvailableSlot: { date: '2026-12-10', slotWindow: 'AFTERNOON', suggestedTime: '17:00' },
      days: [
        {
          date: '2026-12-10',
          isDayOff: false,
          outOfRange: false,
          morning: { available: false, candidateTimes: [], reason: 'Đã qua' },
          afternoon: { available: true, candidateTimes: ['17:00'] },
        },
      ],
    });

    render(<BookVideoConsultationPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Tiếp tục/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/i }));
    expect(screen.getByText('17:00')).toBeInTheDocument();

    // Trôi tới 16:48 VN (09:48 UTC): 16:48 + 15p = 17:03 -> 17:15 > 17:00 → quá giờ nhận lịch chiều nay
    await act(async () => {
      vi.setSystemTime(new Date('2026-12-10T09:48:00.000Z'));
      vi.advanceTimersByTime(30_000);
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Đã quá giờ nhận lịch Tư vấn Video cho khung buổi hôm nay/i,
      );
    });
    expect(screen.getByRole('button', { name: /Xác nhận đặt lịch/i })).toBeDisabled();
    expect(createAdHocEncounterMock).not.toHaveBeenCalled();
  });

  it('(g) không hiển thị khối chọn gói trùng lặp ở giữa trang khi có nhiều hợp đồng', async () => {
    render(<BookVideoConsultationPage />);

    await waitFor(() => {
      expect(getDoctorVideoAvailabilityMock).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('book-video-contract-selector')).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Chọn gói chăm sóc để đặt Tư vấn Video/i),
    ).not.toBeInTheDocument();
  });
});
