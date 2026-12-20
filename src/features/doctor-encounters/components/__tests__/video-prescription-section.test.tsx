import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const listMembersMock = vi.fn();
const listConsultNotesMock = vi.fn();
const sharePrescriptionMock = vi.fn();
const onDraftChangeMock = vi.fn();
const onDraftStatusChangeMock = vi.fn();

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
      homeAddress: '12 Nguyễn Trãi, Hà Nội',
      representativeUser: {
        id: 'fam-user-1',
        fullName: 'Nguyễn Văn A',
        phone: '0912345678',
      },
    },
  },
} as unknown as EncounterItem;

describe('VideoPrescriptionSection — chế độ nháp trong phòng gọi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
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

  it('tự điền SĐT/địa chỉ và đồng bộ nháp hợp lệ lên khung cha, không gửi ngay', async () => {
    render(
      <VideoPrescriptionSection
        encounter={encounter}
        mode="draft"
        onDraftChange={onDraftChangeMock}
        onDraftStatusChange={onDraftStatusChangeMock}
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

    expect((screen.getByLabelText('Nơi cư trú') as HTMLInputElement).value).toBe(
      '12 Nguyễn Trãi, Hà Nội',
    );
    expect((screen.getByLabelText('Số điện thoại') as HTMLInputElement).value).toBe(
      '0912345678',
    );

    await waitFor(() => {
      expect(onDraftStatusChangeMock).toHaveBeenLastCalledWith('valid');
      expect(onDraftChangeMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          patientId: 'pat-1',
          recipientUserId: 'fam-user-1',
          clinicalContext: expect.objectContaining({
            address: '12 Nguyễn Trãi, Hà Nội',
            phone: '0912345678',
          }),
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

  it('nháp chưa đủ trường thì báo incomplete và không đẩy payload lỗi lên khung cha', async () => {
    render(
      <VideoPrescriptionSection
        encounter={encounter}
        mode="draft"
        onDraftChange={onDraftChangeMock}
        onDraftStatusChange={onDraftStatusChangeMock}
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
      expect(onDraftStatusChangeMock).toHaveBeenLastCalledWith('incomplete');
      expect(onDraftChangeMock).toHaveBeenLastCalledWith(null);
    });
    expect(sharePrescriptionMock).not.toHaveBeenCalled();
  });

  it('validate từng ô khi blur: chặn SĐT sai định dạng và tên thuốc không có chữ cái', async () => {
    render(
      <VideoPrescriptionSection
        encounter={encounter}
        mode="draft"
        onDraftChange={onDraftChangeMock}
        onDraftStatusChange={onDraftStatusChangeMock}
      />,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Kê đơn thuốc/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByLabelText(/Kê đơn thuốc/i));

    const drugInput = screen.getByLabelText(/Tên thuốc/i);
    fireEvent.change(drugInput, { target: { value: '-' } });
    fireEvent.blur(drugInput);
    expect(screen.getByText(/Tên thuốc phải chứa chữ cái hợp lệ/i)).toBeInTheDocument();

    const phoneInput = screen.getByLabelText(/Số điện thoại/i);
    fireEvent.change(phoneInput, { target: { value: '123' } });
    fireEvent.blur(phoneInput);
    expect(screen.getByText(/Số điện thoại không hợp lệ/i)).toBeInTheDocument();

    const strengthInput = screen.getByLabelText('Hàm lượng');
    fireEvent.blur(strengthInput);
    expect(screen.getByText('Vui lòng nhập hàm lượng.')).toBeInTheDocument();

    fireEvent.change(strengthInput, { target: { value: '500mg' } });
    expect(screen.queryByText('Vui lòng nhập hàm lượng.')).not.toBeInTheDocument();
  });
});
