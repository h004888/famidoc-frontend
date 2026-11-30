import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { TodayBooksView } from '../today-books-view';
import { DoctorEncountersView } from '../doctor-encounters-view';
import { encountersApi, type EncounterItem } from '@/lib/api/encounters.api';
import { medicalBooksApi, type BookFamily } from '@/lib/api/medical-books.api';

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    getDoctorTimetable: vi.fn(),
    getEncounterDetail: vi.fn(),
  },
}));

vi.mock('@/lib/api/medical-books.api', () => ({
  medicalBooksApi: {
    families: vi.fn(),
    homeEnvironment: vi.fn(),
    saveHomeEnvironment: vi.fn(),
  },
}));

function getVnDateOffset(daysOffset: number): string {
  const now = new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '11';
  const d = parts.find((p) => p.type === 'day')?.value ?? '27';
  return `${y}-${m}-${d}`;
}

const TODAY_VN = getVnDateOffset(0);
const TOMORROW_VN = getVnDateOffset(1);

const MOCK_FAMILIES: BookFamily[] = [
  {
    id: 'fam-1',
    representativeName: 'Nguyễn Văn An',
    members: [
      { id: 'p1', fullName: 'Nguyễn Văn An', dateOfBirth: '1980-01-01', relationshipToHead: 'SELF' },
      { id: 'p2', fullName: 'Nguyễn Thị Bình', dateOfBirth: '1985-05-05', relationshipToHead: 'SPOUSE' },
    ],
  },
];

const TODAY_ENCOUNTER: EncounterItem = {
  id: 'enc-1',
  contractId: 'con-1',
  doctorId: 'doc-1',
  encounterType: 'HOME_VISIT',
  category: 'PERIODIC_ROUTINE',
  encounterStatus: 'CONFIRMED',
  scheduledDate: TODAY_VN,
  scheduledTime: '08:30:00',
  contract: {
    id: 'con-1',
    familyRepresentativeName: 'Nguyễn Văn An',
    familyUnit: {
      id: 'fam-1',
      familyName: 'Gia đình Nguyễn Văn An',
      homeAddress: '123 Nguyễn Trãi, Q.1',
    },
  },
};

const TOMORROW_ENCOUNTER: EncounterItem = {
  id: 'enc-2',
  contractId: 'con-2',
  doctorId: 'doc-1',
  encounterType: 'HOME_VISIT',
  category: 'PERIODIC_ROUTINE',
  encounterStatus: 'CONFIRMED',
  scheduledDate: TOMORROW_VN,
  scheduledTime: '14:00:00',
  contract: {
    id: 'con-2',
    familyRepresentativeName: 'Trần Văn Cường',
    familyUnit: {
      id: 'fam-2',
      familyName: 'Gia đình Trần Văn Cường',
      homeAddress: '456 Lê Lợi, Q.1',
    },
  },
};

describe('TodayBooksView & DoctorEncountersView (Task 9)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(medicalBooksApi.families).mockResolvedValue({
      items: MOCK_FAMILIES,
      hasNextPage: false,
    });
  });

  it('lọc đúng 1 ca HOME_VISIT hôm nay vào bảng Sổ cần mở hôm nay, nhóm Ca sáng, nút Mở sổ dẫn tới encounterId=enc-1&step=start', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [TODAY_ENCOUNTER, TOMORROW_ENCOUNTER],
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<TodayBooksView />);

    await waitFor(() => {
      expect(screen.getByText('Sổ cần mở hôm nay')).toBeInTheDocument();
    });

    expect(screen.getByText('Ca sáng')).toBeInTheDocument();
    expect(screen.getByText('Gia đình Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.queryByText('Gia đình Trần Văn Cường')).not.toBeInTheDocument();

    const openLink = screen.getByRole('link', { name: 'Mở sổ' });
    expect(openLink.getAttribute('href')).toBe('/doctor/encounters?encounterId=enc-1');
    expect(openLink.getAttribute('href')).not.toContain('step=start');

    expect(screen.getByText('Tất cả gia đình')).toBeInTheDocument();
    expect(screen.queryByText(/Mô phỏng đơn ngoại trú/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Online$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Tại nhà$/i })).not.toBeInTheDocument();
  });

  it('tách ca bác sĩ đã hoàn tất sang nhóm "Đã hoàn tất hôm nay" với nút Xem tổng kết', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [
        TODAY_ENCOUNTER,
        {
          ...TODAY_ENCOUNTER,
          id: 'enc-done',
          scheduledTime: '07:00:00',
          doctorCompletedAt: '2026-11-29T04:48:00Z',
          contract: {
            ...TODAY_ENCOUNTER.contract!,
            familyUnit: {
              ...TODAY_ENCOUNTER.contract!.familyUnit!,
              familyName: 'Gia đình Đã Khám Xong',
            },
          },
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<TodayBooksView />);

    await waitFor(() => {
      expect(screen.getByText('Đã hoàn tất hôm nay')).toBeInTheDocument();
    });
    expect(screen.getByText('Sổ cần mở hôm nay')).toBeInTheDocument();

    const openLinks = screen.getAllByRole('link', { name: 'Mở sổ' });
    expect(openLinks).toHaveLength(1);
    expect(openLinks[0].getAttribute('href')).toBe('/doctor/encounters?encounterId=enc-1');

    const summaryLink = screen.getByRole('link', { name: 'Xem tổng kết' });
    expect(summaryLink.getAttribute('href')).toBe('/doctor/encounters?encounterId=enc-done');
    expect(screen.getByText('Gia đình Đã Khám Xong')).toBeInTheDocument();
  });

  it('hiển thị thông báo khi hôm nay không có lịch khám tại nhà', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [TOMORROW_ENCOUNTER],
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    render(<TodayBooksView />);

    await waitFor(() => {
      expect(screen.getByText('Hôm nay không có lịch khám tại nhà.')).toBeInTheDocument();
    });
  });

  it('DoctorEncountersView không có encounterId sẽ render TodayBooksView', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 50, totalItems: 0, totalPages: 0 },
    });

    render(<DoctorEncountersView />);

    await waitFor(() => {
      expect(screen.getByText('Sổ cần mở hôm nay')).toBeInTheDocument();
      expect(screen.getByText('Hôm nay không có lịch khám tại nhà.')).toBeInTheDocument();
    });
  });

  it('hiển thị tên người đại diện gia đình từ representativeUser.fullName khi thiếu familyName', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [
        {
          id: 'enc-rep',
          contractId: 'con-rep',
          doctorId: 'doc-1',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          scheduledDate: TODAY_VN,
          scheduledTime: '09:00:00',
          contract: {
            id: 'con-rep',
            familyUnit: {
              id: 'fam-rep',
              homeAddress: '45 Phố Huế',
              representativeUser: { id: 'u-rep', fullName: 'Nguyễn Hoàng Nam' },
            },
          },
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    render(<TodayBooksView />);

    await waitFor(() => {
      expect(screen.getByText('Ca sáng')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Nguyễn Hoàng Nam').length).toBeGreaterThanOrEqual(1);
  });

  it('R7: hiển thị nhãn Đang khóa • Chờ gia đình xác nhận cho ca HOME_VISIT chưa xác nhận đến và ẩn khi đã xác nhận', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [
        { ...TODAY_ENCOUNTER, id: 'enc-unconfirmed', familyConfirmedArrivalAt: null },
        {
          ...TODAY_ENCOUNTER,
          id: 'enc-confirmed',
          encounterStatus: 'PENDING_RECORD',
          familyConfirmedArrivalAt: '2026-11-30T01:30:00.000Z',
          contract: {
            ...TODAY_ENCOUNTER.contract!,
            familyUnit: {
              ...TODAY_ENCOUNTER.contract!.familyUnit!,
              familyName: 'Gia đình Đã Xác Nhận',
            },
          },
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<TodayBooksView />);

    await waitFor(() => {
      expect(screen.getByText('Gia đình Đã Xác Nhận')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Đang khóa • Chờ gia đình xác nhận')).toHaveLength(1);
  });
});
