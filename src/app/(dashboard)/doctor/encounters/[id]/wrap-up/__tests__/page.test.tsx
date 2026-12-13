import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const pushMock = vi.fn();
const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
const getEncounterDetailMock = vi.fn();
const listMembersMock = vi.fn();
const completeEncounterMock = vi.fn();
const sharePrescriptionMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccessMock(...args),
    error: (...args: unknown[]) => toastErrorMock(...args),
  },
}));

vi.mock('@/lib/api', () => ({
  encountersApi: {
    getEncounterDetail: (...args: unknown[]) => getEncounterDetailMock(...args),
  },
}));

vi.mock('@/lib/api/telehealth.api', () => ({
  telehealthApi: {
    listMembers: (...args: unknown[]) => listMembersMock(...args),
    listConsultNotes: vi.fn().mockResolvedValue([]),
    completeEncounter: (...args: unknown[]) => completeEncounterMock(...args),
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

vi.mock('@/features/telehealth-shared', () => ({
  ConsultNoteEditor: () => <div data-testid="consult-note-editor" />,
}));

import { DoctorEncounterWrapUpContent } from '../page';

describe('DoctorEncounterWrapUpPage — đơn thuốc cho Tư vấn Video', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    getEncounterDetailMock.mockResolvedValue({
      id: 'enc-1',
      encounterType: 'TELEHEALTH',
      encounterStatus: 'WRAP_UP',
      doctorCompletedAt: null,
      scheduledDate: '2026-12-12',
      scheduledTime: '09:00:00',
      doctor: { doctorName: 'BS. Minh' },
      contract: {
        careGroupName: 'Gia đình Nguyễn',
        familyUnit: {
          familyName: 'Nguyễn',
          representativeUser: { id: 'fam-user-1', fullName: 'Nguyễn Văn A' },
        },
      },
    });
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
    sharePrescriptionMock.mockResolvedValue({ id: 'rx-1' });
    completeEncounterMock.mockResolvedValue({ id: 'enc-1', encounterStatus: 'COMPLETED' });
  });

  it('chỉ lưu đơn thuốc và hoàn tất ca khi bác sĩ bấm Hoàn tất', async () => {
    render(<DoctorEncounterWrapUpContent id="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Hoàn tất buổi Tư vấn Video/i)).toBeTruthy();
    });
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
    fireEvent.click(screen.getByRole('button', { name: 'Trưa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chiều' }));
    fireEvent.change(screen.getByLabelText('Số ngày'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Tổng số lượng'), {
      target: { value: '15' },
    });

    fireEvent.change(screen.getByLabelText('Nơi cư trú'), {
      target: { value: '12 Nguyễn Trãi, Hà Nội' },
    });
    fireEvent.change(screen.getByLabelText('Số điện thoại'), {
      target: { value: '0912345678' },
    });

    // Đơn thuốc chỉ là nháp, chưa gửi cho gia đình.
    expect(sharePrescriptionMock).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole('button', { name: /Hoàn tất & Gửi lời dặn cho gia đình/i }),
    );

    expect(toastErrorMock).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(sharePrescriptionMock).toHaveBeenCalledWith(
        'enc-1',
        expect.objectContaining({
          patientId: 'pat-1',
          recipientUserId: 'fam-user-1',
          recipientAuthorized: true,
          clinicalContext: expect.objectContaining({
            address: '12 Nguyễn Trãi, Hà Nội',
            phone: '0912345678',
          }),
          details: [
            expect.objectContaining({
              medicationName: 'Paracetamol',
              strength: '500mg',
              quantity: 15,
              durationDays: 5,
            }),
          ],
        }),
      );
      expect(completeEncounterMock).toHaveBeenCalledWith('enc-1', ['pat-1']);
    });
    expect(toastSuccessMock).toHaveBeenCalled();
  });
});
