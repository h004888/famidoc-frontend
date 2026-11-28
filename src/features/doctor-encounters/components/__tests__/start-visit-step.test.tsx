import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StartVisitStep } from '../start-visit-step';
import { DoctorEncountersView } from '../doctor-encounters-view';
import { encountersApi, type EncounterItem } from '@/lib/api/encounters.api';
import { medicalBooksApi } from '@/lib/api/medical-books.api';

const pushMock = vi.fn();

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
  encounterStatus: 'CONFIRMED',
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
      expect(screen.getByText('Nguyễn Thị Bình')).toBeInTheDocument();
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
      expect(screen.getByText('Nguyễn Thị Bình')).toBeInTheDocument();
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
      expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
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

  it('bấm Lấy lại từ lần khám trước sẽ gọi saveHomeEnvironment với copyFromPreviousVisit: true', async () => {
    render(<StartVisitStep encounterId="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Thị Bình')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lấy lại từ lần khám trước' }));

    await waitFor(() => {
      expect(medicalBooksApi.saveHomeEnvironment).toHaveBeenCalledWith(
        'enc-1',
        expect.objectContaining({
          copyFromPreviousVisit: true,
        }),
      );
    });
  });

  it('bấm Lấy lại từ lần khám trước điền dữ liệu từ response bọc lồng homeEnvironment vào các ô nhập', async () => {
    vi.mocked(medicalBooksApi.saveHomeEnvironment).mockResolvedValueOnce({
      homeEnvironment: {
        id: 'env-2',
        encounterId: 'enc-1',
        visitAddress: '123 Lê Lợi, Q.1, TP.HCM',
        primaryInformantName: 'Nguyễn Hoàng Nam',
        housingNotes: 'Nhà phố 2 tầng, cầu thang có tay vịn',
        waterSource: 'Nước máy',
        pets: '1 con mèo',
        fallRisk: false,
        smokingInHouse: false,
        notes: 'Môi trường thoáng mát',
      },
      participants: [
        { patientId: 'p1', attendanceStatus: 'PLANNED' },
        { patientId: 'p2', attendanceStatus: 'PLANNED' },
      ],
    } as never);

    render(<StartVisitStep encounterId="enc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Thị Bình')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lấy lại từ lần khám trước' }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Nước máy')).toBeInTheDocument();
      expect(screen.getByDisplayValue('1 con mèo')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Nhà phố 2 tầng, cầu thang có tay vịn')).toBeInTheDocument();
    });
  });

  it('DoctorEncountersView với encounterId và step=start render StartVisitStep', async () => {
    render(<DoctorEncountersView encounterId="enc-1" step="start" />);

    await waitFor(() => {
      expect(screen.getByText('Bắt đầu buổi khám')).toBeInTheDocument();
    });
  });
});
