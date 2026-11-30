import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StartVisitStep } from '../start-visit-step';
import { DoctorEncountersView } from '../doctor-encounters-view';
import { encountersApi, type EncounterItem } from '@/lib/api/encounters.api';
import { medicalBooksApi } from '@/lib/api/medical-books.api';

import { toast } from 'sonner';

const pushMock = vi.fn();

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams(''),
}));

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    getEncounterDetail: vi.fn(),
    getDoctorTimetable: vi.fn(),
  },
}));

vi.mock('@/lib/api/medical-books.api', () => ({
  medicalBooksApi: {
    homeEnvironment: vi.fn(),
    previousHomeEnvironment: vi.fn(),
    saveHomeEnvironment: vi.fn(),
    families: vi.fn(),
  },
}));

const MOCK_ENCOUNTER: EncounterItem = {
  id: 'enc-1',
  contractId: 'con-1',
  doctorId: 'doc-1',
  encounterType: 'HOME_VISIT',
  category: 'PERIODIC_ROUTINE',
  encounterStatus: 'PENDING_RECORD',
  familyConfirmedArrivalAt: '2026-11-27T01:35:00.000Z',
  scheduledDate: '2026-11-27',
  scheduledTime: '08:30:00',
  participants: [
    {
      id: 'part-1',
      patientId: 'p1',
      attendanceStatus: 'PLANNED',
      patient: { id: 'p1', fullName: 'Nguyễn Văn An' },
    },
    {
      id: 'part-2',
      patientId: 'p2',
      attendanceStatus: 'PLANNED',
      patient: { id: 'p2', fullName: 'Nguyễn Thị Bình' },
    },
  ],
  contract: {
    id: 'con-1',
    familyRepresentativeName: 'Nguyễn Văn An',
    familyUnit: {
      id: 'fam-1',
      familyName: 'Gia đình Nguyễn Văn An',
      homeAddress: '123 Nguyễn Trãi, Q.1',
    },
    members: [
      { id: 'm1', patientId: 'p1', patient: { id: 'p1', fullName: 'Nguyễn Văn An' } },
      { id: 'm2', patientId: 'p2', patient: { id: 'p2', fullName: 'Nguyễn Thị Bình' } },
    ],
  },
};

describe('StartVisitStep (Task 9)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValue(MOCK_ENCOUNTER);
    vi.mocked(medicalBooksApi.homeEnvironment).mockResolvedValue(null);
    vi.mocked(medicalBooksApi.previousHomeEnvironment).mockResolvedValue(null);
    vi.mocked(medicalBooksApi.saveHomeEnvironment).mockResolvedValue({
      id: 'env-1',
      encounterId: 'enc-1',
      visitAddress: '123 Nguyễn Trãi, Q.1',
      participants: [
        { patientId: 'p1', attendanceStatus: 'PLANNED' },
        { patientId: 'p2', attendanceStatus: 'ABSENT', absenceReason: 'Đi học' },
      ],
    });
  });

  it('báo lỗi khi chọn Vắng cho thành viên B mà không ghi lý do và không gọi API', async () => {
    render(<StartVisitStep encounterId="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Thành viên gia đình')).toBeInTheDocument();
    });

    const absentRadios = screen.getAllByLabelText('Vắng');
    fireEvent.click(absentRadios[1]);

    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu khám' }));

    expect(screen.getByText('Vui lòng ghi lý do vắng mặt.')).toBeInTheDocument();
    expect(medicalBooksApi.saveHomeEnvironment).not.toHaveBeenCalled();
  });

  it('gửi saveHomeEnvironment với attendanceStatus ABSENT và absenceReason khi đã ghi lý do Đi học', async () => {
    render(<StartVisitStep encounterId="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Thành viên gia đình')).toBeInTheDocument();
    });

    const absentRadios = screen.getAllByLabelText('Vắng');
    fireEvent.click(absentRadios[1]);

    const reasonInput = screen.getByPlaceholderText(/Lý do vắng mặt/i);
    fireEvent.change(reasonInput, { target: { value: 'Đi học' } });

    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu khám' }));

    await waitFor(() => {
      expect(medicalBooksApi.saveHomeEnvironment).toHaveBeenCalledTimes(1);
    });

    expect(medicalBooksApi.saveHomeEnvironment).toHaveBeenCalledWith(
      'enc-1',
      expect.objectContaining({
        participants: expect.arrayContaining([
          expect.objectContaining({
            patientId: 'p1',
            attendanceStatus: 'PRESENT',
          }),
          expect.objectContaining({
            patientId: 'p2',
            attendanceStatus: 'ABSENT',
            absenceReason: 'Đi học',
          }),
        ]),
      }),
    );
  });

  it('không cho ghi đè mất trạng thái EXAMINED của thành viên đã chốt hồ sơ ở Màn 2', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...MOCK_ENCOUNTER,
      participants: [
        {
          id: 'part-1',
          patientId: 'p1',
          attendanceStatus: 'EXAMINED',
          patient: { id: 'p1', fullName: 'Nguyễn Văn An' },
        },
        {
          id: 'part-2',
          patientId: 'p2',
          attendanceStatus: 'PLANNED',
          patient: { id: 'p2', fullName: 'Nguyễn Thị Bình' },
        },
      ],
    });

    render(<StartVisitStep encounterId="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Thành viên gia đình')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu khám' }));

    await waitFor(() => {
      expect(medicalBooksApi.saveHomeEnvironment).toHaveBeenCalledTimes(1);
    });

    const sentParticipants = vi.mocked(medicalBooksApi.saveHomeEnvironment).mock.calls[0][1]
      .participants;
    expect(sentParticipants.find((p) => p.patientId === 'p1')).toBeUndefined();
    expect(sentParticipants).toEqual([
      expect.objectContaining({ patientId: 'p2', attendanceStatus: 'PRESENT' }),
    ]);
  });

  it('(a) bấm Lấy lại từ lần khám trước gọi previousHomeEnvironment, GHI ĐÈ 6 ô môi trường sống kể cả ô đang có chữ, không gọi saveHomeEnvironment, hiện toast.success', async () => {
    vi.mocked(medicalBooksApi.previousHomeEnvironment).mockResolvedValueOnce({
      sourceEncounterId: 'enc-0',
      sourceDate: '2026-11-15',
      housingNotes: 'Nhà phố 2 tầng, cầu thang có tay vịn',
      waterSource: 'Nước máy',
      pets: '1 con mèo',
      fallRisk: true,
      smokingInHouse: false,
      notes: 'Môi trường thoáng mát',
    });

    render(<StartVisitStep encounterId="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Thành viên gia đình')).toBeInTheDocument();
    });

    const waterInput = screen.getByLabelText('Nguồn nước');
    fireEvent.change(waterInput, { target: { value: 'Nước giếng' } });

    fireEvent.click(screen.getByRole('button', { name: 'Lấy lại từ lần khám trước' }));

    await waitFor(() => {
      expect(medicalBooksApi.previousHomeEnvironment).toHaveBeenCalledWith('enc-1');
    });

    expect(medicalBooksApi.saveHomeEnvironment).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Nước máy')).toBeInTheDocument();
    expect(screen.getByDisplayValue('1 con mèo')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Nhà phố 2 tầng, cầu thang có tay vịn')).toBeInTheDocument();
    expect(screen.getByDisplayValue('123 Nguyễn Trãi, Q.1')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringContaining('Đã lấy dữ liệu từ buổi khám 15/11/2026'),
    );
  });

  it('(b) bấm Lấy lại từ lần khám trước khi chưa có dữ liệu trả null -> toast.info và giữ nguyên ô', async () => {
    vi.mocked(medicalBooksApi.previousHomeEnvironment).mockResolvedValueOnce(null);

    render(<StartVisitStep encounterId="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Thành viên gia đình')).toBeInTheDocument();
    });

    const waterInput = screen.getByLabelText('Nguồn nước');
    fireEvent.change(waterInput, { target: { value: 'Nước giếng' } });

    fireEvent.click(screen.getByRole('button', { name: 'Lấy lại từ lần khám trước' }));

    await waitFor(() => {
      expect(toast.info).toHaveBeenCalledWith('Chưa có dữ liệu lần khám trước để lấy lại.');
    });
    expect(screen.getByDisplayValue('Nước giếng')).toBeInTheDocument();
  });

  it('(c)-(g) dấu *, blur ô trống, select Người khác, input type=time, và chặn submit khi form sai kèm toast + focus', async () => {
    render(<StartVisitStep encounterId="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Thành viên gia đình')).toBeInTheDocument();
    });

    // (d) nhãn có dấu *
    expect(screen.getByText((_, el) => el?.tagName === 'LABEL' && /Địa điểm khám\s*\*/.test(el.textContent ?? ''))).toBeTruthy();
    expect(screen.getByText((_, el) => el?.tagName === 'LABEL' && /Người cung cấp thông tin chính\s*\*/.test(el.textContent ?? ''))).toBeTruthy();

    // (f) Giờ đến là input type=time mặc định 08:30 và sửa được
    const arrivalInput = screen.getByLabelText('Giờ đến') as HTMLInputElement;
    expect(arrivalInput.type).toBe('time');
    expect(arrivalInput.value).toBe('08:30');
    fireEvent.change(arrivalInput, { target: { value: '08:45' } });
    expect(arrivalInput.value).toBe('08:45');

    // (c) blur Địa điểm khám trống -> hiện lỗi + aria-invalid="true"
    const addressInput = screen.getByLabelText(/Địa điểm khám/);
    fireEvent.focus(addressInput);
    fireEvent.change(addressInput, { target: { value: '' } });
    fireEvent.blur(addressInput);
    expect(screen.getByText('Vui lòng nhập địa điểm khám.')).toBeInTheDocument();
    expect(addressInput).toHaveAttribute('aria-invalid', 'true');

    // (g) bấm Bắt đầu khám khi form sai -> không gọi API, toast.error, focus ô lỗi đầu tiên
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu khám' }));
    expect(medicalBooksApi.saveHomeEnvironment).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Vui lòng kiểm tra các ô được đánh dấu đỏ.');
    expect(document.activeElement).toBe(addressInput);

    // Điền lại địa chỉ + (e) chọn Người khác -> hiện Họ tên + Quan hệ, payload gửi 'Nguyễn A (Hàng xóm)'
    fireEvent.change(addressInput, { target: { value: '123 Nguyễn Trãi, Q.1' } });
    const informantSelect = screen.getByLabelText(/Người cung cấp thông tin chính/);
    fireEvent.change(informantSelect, { target: { value: 'OTHER' } });

    const otherNameInput = screen.getByLabelText(/Họ tên/);
    const otherRelationInput = screen.getByLabelText(/Quan hệ/);
    fireEvent.change(otherNameInput, { target: { value: 'Nguyễn A' } });
    fireEvent.change(otherRelationInput, { target: { value: 'Hàng xóm' } });

    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu khám' }));

    await waitFor(() => {
      expect(medicalBooksApi.saveHomeEnvironment).toHaveBeenCalledWith(
        'enc-1',
        expect.objectContaining({
          primaryInformantName: 'Nguyễn A (Hàng xóm)',
        }),
      );
    });
  });

  it('Task 2(a): ca mới, tên đại diện hợp đồng không khớp thành viên -> dropdown để rỗng, không tự nhảy sang Người khác', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValue({
      ...MOCK_ENCOUNTER,
      contract: {
        ...MOCK_ENCOUNTER.contract!,
        familyRepresentativeName: 'Nguyễn Văn Đại Diện',
      },
    });

    render(<StartVisitStep encounterId="enc-1" />);
    await waitFor(() => {
      expect(screen.getByText('Thành viên gia đình')).toBeInTheDocument();
    });

    const informantSelect = screen.getByLabelText(/Người cung cấp thông tin chính/) as HTMLSelectElement;
    expect(informantSelect.value).toBe('');
    expect(screen.queryByLabelText(/Họ tên/)).not.toBeInTheDocument();
  });

  it('Task 2(b): primaryInformantName không đúng dạng "Tên (Quan hệ)" (VD "Sốt đau đầu") -> dropdown rỗng', async () => {
    vi.mocked(medicalBooksApi.homeEnvironment).mockResolvedValue({
      id: 'env-x',
      encounterId: 'enc-1',
      visitAddress: '123 Nguyễn Trãi, Q.1',
      primaryInformantName: 'Sốt đau đầu',
    } as never);

    render(<StartVisitStep encounterId="enc-1" />);
    await waitFor(() => {
      expect(screen.getByText('Thành viên gia đình')).toBeInTheDocument();
    });

    const informantSelect = screen.getByLabelText(/Người cung cấp thông tin chính/) as HTMLSelectElement;
    expect(informantSelect.value).toBe('');
    expect(screen.queryByDisplayValue('Sốt đau đầu')).not.toBeInTheDocument();
  });

  it('Task 2(c): primaryInformantName dạng "Nguyễn A (Hàng xóm)" -> chọn Người khác, tách Họ tên + Quan hệ', async () => {
    vi.mocked(medicalBooksApi.homeEnvironment).mockResolvedValue({
      id: 'env-y',
      encounterId: 'enc-1',
      visitAddress: '123 Nguyễn Trãi, Q.1',
      primaryInformantName: 'Nguyễn A (Hàng xóm)',
    } as never);

    render(<StartVisitStep encounterId="enc-1" />);
    await waitFor(() => {
      expect(screen.getByText('Thành viên gia đình')).toBeInTheDocument();
    });

    const informantSelect = screen.getByLabelText(/Người cung cấp thông tin chính/) as HTMLSelectElement;
    expect(informantSelect.value).toBe('OTHER');
    expect((screen.getByLabelText(/Họ tên/) as HTMLInputElement).value).toBe('Nguyễn A');
    expect((screen.getByLabelText(/Quan hệ/) as HTMLInputElement).value).toBe('Hàng xóm');
  });

  it('DoctorEncountersView với encounterId và step=start render StartVisitStep', async () => {
    render(<DoctorEncountersView encounterId="enc-1" step="start" />);

    await waitFor(() => {
      expect(screen.getByText('Bắt đầu buổi khám')).toBeInTheDocument();
    });
  });

  it('DoctorEncountersView với encounterId không có step khi ca đã xác nhận đến chưa có môi trường sống -> tự điều hướng StartVisitStep', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce(MOCK_ENCOUNTER);
    vi.mocked(medicalBooksApi.homeEnvironment).mockResolvedValueOnce(null);

    render(<DoctorEncountersView encounterId="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Bắt đầu buổi khám')).toBeInTheDocument();
    });
  });

  it('R7: khóa toàn bộ StartVisitStep (địa điểm, điểm danh, môi trường sống, Bắt đầu khám) khi HOME_VISIT có familyConfirmedArrivalAt = null', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValueOnce({
      ...MOCK_ENCOUNTER,
      encounterStatus: 'CONFIRMED',
      familyConfirmedArrivalAt: null,
    });

    render(<StartVisitStep encounterId="enc-1" />);

    expect(
      await screen.findByText(
        /Sổ khám đang khóa: Vui lòng yêu cầu gia đình xác nhận bác sĩ đã đến thăm khám để mở khóa Sổ khám\./i,
      ),
    ).toBeInTheDocument();

    expect(screen.getByLabelText(/Địa điểm khám/i)).toBeDisabled();
    expect(screen.getByLabelText(/Người cung cấp thông tin chính/i)).toBeDisabled();
    expect(screen.getByLabelText('Nguồn nước')).toBeDisabled();
    expect(screen.getAllByLabelText('Vắng')[0]).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Lấy lại từ lần khám trước' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bắt đầu khám' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu khám' }));
    expect(medicalBooksApi.saveHomeEnvironment).not.toHaveBeenCalled();
  });

  it('R7: DoctorEncountersView khi HOME_VISIT chưa có familyConfirmedArrivalAt hiển thị DoctorVisitWorkspace ở trạng thái khóa, không mở StartVisitStep chỉnh sửa', async () => {
    const unconfirmed = {
      ...MOCK_ENCOUNTER,
      encounterStatus: 'CONFIRMED',
      familyConfirmedArrivalAt: null,
    };
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValue(unconfirmed);

    render(<DoctorEncountersView encounterId="enc-1" />);

    expect(
      await screen.findByText(
        /Sổ khám đang khóa: Vui lòng yêu cầu gia đình xác nhận bác sĩ đã đến thăm khám để mở khóa Sổ khám\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bắt đầu khám' })).not.toBeInTheDocument();
    expect(medicalBooksApi.homeEnvironment).not.toHaveBeenCalled();
  });
});
