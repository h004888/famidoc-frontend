import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const listMembersMock = vi.fn();
const listConsultNotesMock = vi.fn();
const sharePrescriptionMock = vi.fn();
const onDraftChangeMock = vi.fn();

vi.mock('@/lib/api/telehealth.api', () => ({
  telehealthApi: {
    listMembers: (...args: unknown[]) => listMembersMock(...args),
    listConsultNotes: (...args: unknown[]) => listConsultNotesMock(...args),
  },
}));

vi.mock('@/lib/api/prescriptions.api', () => ({
  prescriptionsApi: {
    share: (...args: unknown[]) => sharePrescriptionMock(...args),
  },
  prescriptionErrorMessage: (_err: unknown, fallback: string) => fallback,
}));

vi.mock('@/lib/api/medical-books.api', () => ({
  medicalBooksApi: {
    visit: vi.fn().mockResolvedValue({ prescription: null }),
  },
}));

import type { EncounterItem } from '@/lib/api/encounters.api';
import { VideoPrescriptionSection } from '../video-prescription-section';

const encounter = {
  id: 'enc-video-1',
  encounterType: 'TELEHEALTH',
  encounterStatus: 'IN_PROGRESS',
  scheduledDate: '2026-12-15',
  scheduledTime: '09:00:00',
  doctor: { doctorName: 'BS. Minh' },
  contract: {
    familyUnit: {
      id: 'fam-1',
      representativeUser: { id: 'fam-user-1', fullName: 'Nguyễn Văn A' },
    },
  },
} as unknown as EncounterItem;

describe('VideoPrescriptionSection — chế độ nháp trong phòng gọi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listMembersMock.mockResolvedValue([
      {
        id: 'pat-1',
        fullName: 'Nguyễn Văn A',
        dateOfBirth: '1990-01-01',
        gender: 'MALE',
        relationshipToHead: 'HEAD',
        isParticipant: true,
      },
    ]);
    listConsultNotesMock.mockResolvedValue([]);
  });

  it('chỉ lưu nháp, không gửi đơn hay tạo thông báo khi chưa kết thúc ca', async () => {
    render(
      <VideoPrescriptionSection
        encounter={encounter}
        mode="draft"
        onDraftChange={onDraftChangeMock}
      />,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Kê đơn thuốc/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByLabelText(/Kê đơn thuốc/i));

    fireEvent.change(screen.getByLabelText('Tên thuốc'), {
      target: { value: 'Paracetamol' },
    });
    fireEvent.change(screen.getByLabelText('Hoạt chất'), {
      target: { value: 'Paracetamol' },
    });
    fireEvent.change(screen.getByLabelText('Hàm lượng'), {
      target: { value: '500mg' },
    });
    fireEvent.change(screen.getByLabelText('Đơn vị'), {
      target: { value: 'viên' },
    });
    fireEvent.change(screen.getByLabelText('Đường dùng 1'), {
      target: { value: 'Uống' },
    });
    fireEvent.change(screen.getByLabelText('Liều mỗi lần'), {
      target: { value: '1 viên' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
    fireEvent.change(screen.getByLabelText('Số ngày'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Tổng số lượng'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Nơi cư trú'), {
      target: { value: '12 Nguyễn Trãi, Hà Nội' },
    });
    fireEvent.change(screen.getByLabelText('Số điện thoại'), {
      target: { value: '0912345678' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Lưu nháp đơn thuốc/i }),
    );

    await waitFor(() => {
      expect(onDraftChangeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          patientId: 'pat-1',
          recipientUserId: 'fam-user-1',
          details: [
            expect.objectContaining({
              medicationName: 'Paracetamol',
              strength: '500mg',
            }),
          ],
        }),
      );
    });
    expect(sharePrescriptionMock).not.toHaveBeenCalled();
  });

  it('tự đồng bộ nháp lên khung cha ngay khi nhập, không cần bấm lưu', async () => {
    render(
      <VideoPrescriptionSection
        encounter={encounter}
        mode="draft"
        onDraftChange={onDraftChangeMock}
      />,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Kê đơn thuốc/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByLabelText(/Kê đơn thuốc/i));
    fireEvent.change(screen.getByLabelText('Tên thuốc'), {
      target: { value: 'Paracetamol' },
    });

    await waitFor(() => {
      expect(onDraftChangeMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          patientId: 'pat-1',
          details: [
            expect.objectContaining({ medicationName: 'Paracetamol' }),
          ],
        }),
      );
    });
    expect(sharePrescriptionMock).not.toHaveBeenCalled();
  });
});
