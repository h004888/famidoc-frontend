import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    homeAddress: '123 Nguyễn Trãi, Q.1',
    members: [
      { id: 'p1', fullName: 'Nguyễn Văn An', dateOfBirth: '1980-01-01', relationshipToHead: 'SELF' },
      { id: 'p2', fullName: 'Nguyễn Thị Bình', dateOfBirth: '1985-05-05', relationshipToHead: 'SPOUSE' },
    ],
    contract: {
      id: 'con-1',
      contractNumber: 'MC-261204-TEST01',
      packageName: 'Đồng Hành',
      contractStatus: 'ACTIVE',
      startDate: '2026-12-04',
      endDate: '2027-03-04',
      remainingHomeVisits: 2,
      remainingTelehealth: 4,
      totalHomeVisits: 3,
      totalTelehealth: 4,
    },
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

describe('TodayBooksView & DoctorEncountersView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(medicalBooksApi.families).mockResolvedValue({
      items: MOCK_FAMILIES,
      hasNextPage: false,
    });
  });

  it('hiển thị bảng Tất cả gia đình với đúng 6 cột và không còn mục Sổ cần mở hôm nay', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [TODAY_ENCOUNTER, TOMORROW_ENCOUNTER],
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<TodayBooksView />);

    await waitFor(() => {
      expect(screen.getByText('Tất cả gia đình')).toBeInTheDocument();
    });

    expect(screen.getByRole('tab', { name: /Hộ gia đình/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Hôm nay/i })).not.toBeInTheDocument();

    expect(screen.queryByText('Sổ cần mở hôm nay')).not.toBeInTheDocument();
    expect(await screen.findByRole('columnheader', { name: 'Hộ gia đình' })).toBeInTheDocument();
    expect(screen.getByText('Địa chỉ')).toBeInTheDocument();
    expect(screen.getByText('123 Nguyễn Trãi, Q.1')).toBeInTheDocument();
    expect(screen.getByText('Gói dịch vụ')).toBeInTheDocument();
    expect(screen.queryByText('Thời gian gói hoạt động')).not.toBeInTheDocument();
    expect(screen.getByText('Trạng thái của gói')).toBeInTheDocument();
    expect(screen.getByText('Số lượt khám')).toBeInTheDocument();
    expect(screen.getAllByText('Đồng Hành').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('04/12/2026 – 04/03/2027')).toBeInTheDocument();
    expect(screen.getAllByText('Đang hoạt động').length).toBeGreaterThanOrEqual(1);
  });

  it('ẩn mục "Đã hoàn tất hôm nay" trên tab hôm nay và vẫn xem lại ca hoàn tất qua thẻ Đã hoàn tất (xem lại)', async () => {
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
      expect(screen.getByText('Tất cả gia đình')).toBeInTheDocument();
    });

    expect(screen.getByRole('tab', { name: /Hộ gia đình/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Hôm nay/i })).not.toBeInTheDocument();

    expect(screen.queryByText('Đã hoàn tất hôm nay')).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Đã hoàn tất \(xem lại\)/i }),
    );

    const summaryLink = await screen.findByRole('link', { name: 'Xem hồ sơ' });
    expect(summaryLink.getAttribute('href')).toBe('/doctor/encounters?encounterId=enc-done');
    expect(screen.getByText('Gia đình Đã Khám Xong')).toBeInTheDocument();
  });

  it('DoctorEncountersView không có encounterId sẽ render TodayBooksView', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 50, totalItems: 0, totalPages: 0 },
    });

    render(<DoctorEncountersView />);

    await waitFor(() => {
      expect(screen.getByText('Tất cả gia đình')).toBeInTheDocument();
    });

    expect(screen.getByRole('tab', { name: /Hộ gia đình/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Hôm nay/i })).not.toBeInTheDocument();
  });

  it('cho phép bác sĩ bấm Chi tiết để chuyển sang tab Quản lý & Lịch sử khám lọc đúng gia đình', async () => {
    const YESTERDAY_VN = getVnDateOffset(-1);
    const PAST_COMPLETED: EncounterItem = {
      ...TODAY_ENCOUNTER,
      id: 'enc-past-done',
      scheduledDate: YESTERDAY_VN,
      scheduledTime: '09:00:00',
      encounterStatus: 'COMPLETED',
      doctorCompletedAt: '2026-12-03T04:00:00Z',
      contract: {
        ...TODAY_ENCOUNTER.contract!,
        familyUnit: {
          ...TODAY_ENCOUNTER.contract!.familyUnit!,
          id: 'fam-1',
          familyName: 'Gia đình Khám Hôm Qua',
        },
      },
    };

    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [PAST_COMPLETED, TOMORROW_ENCOUNTER],
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<TodayBooksView />);

    await waitFor(() => {
      expect(screen.getAllByText('Đồng Hành').length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Chi tiết' }));

    await waitFor(() => {
      expect(screen.getByText('Gia đình Khám Hôm Qua')).toBeInTheDocument();
    });
    expect(screen.queryByText('Gia đình Trần Văn Cường')).not.toBeInTheDocument();

    const viewLink = screen.getByRole('link', { name: 'Xem hồ sơ' });
    expect(viewLink.getAttribute('href')).toBe('/doctor/encounters?encounterId=enc-past-done');

    fireEvent.change(screen.getByLabelText('Lọc theo gia đình'), {
      target: { value: 'ALL' },
    });
    expect(screen.getByText('Gia đình Trần Văn Cường')).toBeInTheDocument();
  });

  it('hỗ trợ lọc theo tên/gói/trạng thái và phân trang 8 hộ gia đình mỗi trang', async () => {
    const tenFamilies: BookFamily[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `fam-${idx + 1}`,
      representativeName: `Chủ hộ ${idx + 1}`,
      members: [],
      contract: {
        id: `con-${idx + 1}`,
        contractNumber: `MC-${idx + 1}`,
        packageName: idx < 5 ? 'Đồng Hành' : 'Toàn Diện',
        contractStatus: idx % 2 === 0 ? 'ACTIVE' : 'EXPIRED',
        startDate: '2026-12-01',
        endDate: '2027-03-01',
        remainingHomeVisits: 2,
        remainingTelehealth: 2,
        totalHomeVisits: 3,
        totalTelehealth: 4,
      },
    }));

    vi.mocked(medicalBooksApi.families).mockResolvedValue({
      items: tenFamilies,
      hasNextPage: false,
    });
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 50, totalItems: 0, totalPages: 0 },
    });

    render(<TodayBooksView />);

    await waitFor(() => {
      expect(screen.getByText('Trang 1 / 2')).toBeInTheDocument();
    });

    // Trang 1 chỉ hiển thị 8 hộ (Chủ hộ 1..8), chưa hiện Chủ hộ 9
    expect(screen.getByText('Chủ hộ 1')).toBeInTheDocument();
    expect(screen.getByText('Chủ hộ 8')).toBeInTheDocument();
    expect(screen.queryByText('Chủ hộ 9')).not.toBeInTheDocument();

    // Sang trang 2 -> thấy Chủ hộ 9 và 10
    fireEvent.click(screen.getByRole('button', { name: /Trang sau/i }));
    expect(screen.getByText('Trang 2 / 2')).toBeInTheDocument();
    expect(screen.getByText('Chủ hộ 9')).toBeInTheDocument();
    expect(screen.getByText('Chủ hộ 10')).toBeInTheDocument();

    // Lọc theo gói Toàn Diện -> còn 5 hộ (về trang 1, ẩn phân trang)
    fireEvent.change(screen.getByLabelText('Lọc theo gói dịch vụ'), {
      target: { value: 'Toàn Diện' },
    });
    expect(screen.getByText('Chủ hộ 6')).toBeInTheDocument();
    expect(screen.queryByText('Chủ hộ 1')).not.toBeInTheDocument();
    expect(screen.queryByText('Trang 1 / 2')).not.toBeInTheDocument();
  });

  it('phân trang 10 lần khám mỗi trang trong tab Quản lý & Lịch sử khám', async () => {
    const twelveEncounters: EncounterItem[] = Array.from({ length: 12 }, (_, idx) => ({
      ...TODAY_ENCOUNTER,
      id: `enc-hist-${idx + 1}`,
      scheduledDate: `2026-11-${String(20 - idx).padStart(2, '0')}`,
      scheduledTime: '09:00:00',
      encounterStatus: 'COMPLETED',
      doctorCompletedAt: '2026-11-20T05:00:00Z',
      contract: {
        ...TODAY_ENCOUNTER.contract!,
        familyUnit: {
          ...TODAY_ENCOUNTER.contract!.familyUnit!,
          id: `fam-hist-${idx + 1}`,
          familyName: `Gia đình Lịch Sử ${idx + 1}`,
        },
      },
    }));

    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: twelveEncounters,
      pagination: { page: 1, pageSize: 50, totalItems: 12, totalPages: 1 },
    });

    render(<TodayBooksView />);

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Quản lý & Lịch sử khám/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Quản lý & Lịch sử khám/i }));

    expect(screen.getByText('Trang 1 / 2')).toBeInTheDocument();
    expect(screen.getByText('Gia đình Lịch Sử 1')).toBeInTheDocument();
    expect(screen.getByText('Gia đình Lịch Sử 10')).toBeInTheDocument();
    expect(screen.queryByText('Gia đình Lịch Sử 11')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Trang sau/i }));
    expect(screen.getByText('Trang 2 / 2')).toBeInTheDocument();
    expect(screen.getByText('Gia đình Lịch Sử 11')).toBeInTheDocument();
    expect(screen.getByText('Gia đình Lịch Sử 12')).toBeInTheDocument();
    expect(screen.queryByText('Gia đình Lịch Sử 1')).not.toBeInTheDocument();
  });

  it('nút Xem hồ sơ của ca Video (TELEHEALTH / TELEMEDICINE) đã hoàn tất trỏ tới trang wrap-up thay vì sổ khám tại nhà', async () => {
    vi.mocked(encountersApi.getDoctorTimetable).mockResolvedValue({
      data: [
        {
          ...TODAY_ENCOUNTER,
          id: 'enc-video-1',
          encounterType: 'TELEHEALTH',
          encounterStatus: 'COMPLETED',
          scheduledDate: '2026-12-12',
          scheduledTime: '15:00:00',
          doctorCompletedAt: '2026-12-08T18:04:40Z',
        },
        {
          ...TODAY_ENCOUNTER,
          id: 'enc-video-2',
          encounterType: 'TELEMEDICINE',
          encounterStatus: 'COMPLETED',
          scheduledDate: '2026-12-11',
          scheduledTime: '10:00:00',
          doctorCompletedAt: '2026-12-08T18:04:40Z',
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<TodayBooksView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Đã hoàn tất \(xem lại\)/i }),
    );

    const viewLinks = await screen.findAllByRole('link', { name: 'Xem hồ sơ' });
    expect(viewLinks).toHaveLength(2);
    expect(viewLinks[0].getAttribute('href')).toBe('/doctor/encounters/enc-video-1/wrap-up');
    expect(viewLinks[1].getAttribute('href')).toBe('/doctor/encounters/enc-video-2/wrap-up');
  });

  it('DoctorEncountersView không mở StartVisitStep (sổ khám tại nhà) khi encounterId là TELEHEALTH', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValue({
      ...TODAY_ENCOUNTER,
      id: 'enc-tele-direct',
      encounterType: 'TELEHEALTH',
      encounterStatus: 'CONFIRMED',
    });

    render(<DoctorEncountersView encounterId="enc-tele-direct" />);

    expect(
      await screen.findByText('Đây là ca Tư vấn trực tuyến (Video)'),
    ).toBeInTheDocument();
  });

  it('DoctorEncountersView mở thẳng DoctorVisitWorkspace cho ca HOME_VISIT kể cả khi truyền step="start"', async () => {
    vi.mocked(encountersApi.getEncounterDetail).mockResolvedValue({
      ...TODAY_ENCOUNTER,
      id: 'enc-home-direct',
      encounterType: 'HOME_VISIT',
      encounterStatus: 'CONFIRMED',
      familyConfirmedArrivalAt: '2026-12-10T02:00:00Z',
    });

    render(<DoctorEncountersView encounterId="enc-home-direct" step="start" />);

    expect(await screen.findByText('Ca khám tại nhà')).toBeInTheDocument();
    expect(screen.queryByText('Bắt đầu buổi khám')).not.toBeInTheDocument();
  });
});
