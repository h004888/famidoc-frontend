import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EncounterItem } from '@/lib/api/encounters.api';
import { toast } from 'sonner';
import { encountersApi } from '@/lib/api/encounters.api';
import { adminApi } from '@/lib/api/admin.api';
import { DualLaneReconciliationTable } from '@/features/admin-disputes/components/dual-lane-reconciliation-table';
import { AdminDisputesView } from '@/features/admin-disputes/components/admin-disputes-view';

const mockSearchParams = { current: new URLSearchParams() };
const mockReplace = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams.current,
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => '/admin/disputes',
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    remindWrapUp: vi.fn(),
    getFacilityScheduleBoard: vi.fn(),
  },
}));

vi.mock('@/lib/api/admin.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/admin.api')>();
  return {
    ...actual,
    adminApi: {
      ...actual.adminApi,
      complaints: vi.fn(),
    },
  };
});

vi.mock('@/components/shared/admin-page-navigation', () => ({
  AdminPageNavigation: () => <nav aria-label="Admin nav" />,
}));

const sampleEncounters: EncounterItem[] = [
  {
    id: 'ec-104',
    contractId: 'c-104',
    doctorId: 'd-1',
    scheduledDate: '2026-11-25',
    scheduledTime: '14:00',
    encounterType: 'HOME_VISIT',
    category: 'PERIODIC_ROUTINE',
    encounterStatus: 'DISPUTED',
    familyConfirmedArrivalAt: null,
    clinicalEmrs: [{ id: 'emr-104', patientId: 'p-1', isFinalized: false }],
    patient: { id: 'p-1', fullName: 'Hộ Phạm D' },
  },
  {
    id: 'ec-102',
    contractId: 'c-102',
    doctorId: 'd-1',
    scheduledDate: '2026-11-24',
    scheduledTime: '09:00',
    encounterType: 'HOME_VISIT',
    category: 'PERIODIC_ROUTINE',
    encounterStatus: 'CONFIRMED',
    familyConfirmedArrivalAt: '2026-11-24T09:15:00+07:00',
    clinicalEmrs: [{ id: 'emr-102', patientId: 'p-2', isFinalized: false }],
    patient: { id: 'p-2', fullName: 'Hộ Lê Thị B' },
  },
  {
    id: 'ec-101',
    contractId: 'c-101',
    doctorId: 'd-1',
    scheduledDate: '2026-11-25',
    scheduledTime: '09:00',
    encounterType: 'HOME_VISIT',
    category: 'PERIODIC_ROUTINE',
    encounterStatus: 'COMPLETED',
    familyConfirmedArrivalAt: '2026-11-25T09:10:00+07:00',
    clinicalEmrs: [{ id: 'emr-101', patientId: 'p-3', isFinalized: true }],
    patient: { id: 'p-3', fullName: 'Hộ Nguyễn Văn A' },
  },
];

describe('DualLaneReconciliationTable (O1) & AdminDisputesView integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(encountersApi.remindWrapUp).mockResolvedValue({ ok: true });
    vi.mocked(encountersApi.getFacilityScheduleBoard).mockResolvedValue({
      facilityId: 'fac-1',
      encounters: sampleEncounters,
      pendingRescheduleRequests: [],
    });
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    } as any);
  });

  it('O1: renders 3 filters, parallel 2-lane columns, remind action for PENDING_RECORD, and dispute action for DISPUTED', async () => {
    const user = userEvent.setup();
    const onInspectDispute = vi.fn();

    render(
      <DualLaneReconciliationTable
        encounters={sampleEncounters}
        now={new Date('2026-11-25T10:00:00+07:00')}
        onInspectDispute={onInspectDispute}
      />,
    );

    expect(screen.getByRole('button', { name: /Tất cả \(3\)/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Cần xử lý: Tranh chấp \/ Vắng mặt \(1\)/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chờ hoàn tất hồ sơ \(1\)/i })).toBeInTheDocument();

    expect(screen.getByText('Xác nhận gia đình')).toBeInTheDocument();
    expect(screen.getByText('Hồ sơ bác sĩ')).toBeInTheDocument();
    expect(screen.getByText(/Bị khóa tự đóng/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Gửi nhắc bác sĩ/i }));
    await waitFor(() => {
      expect(encountersApi.remindWrapUp).toHaveBeenCalledWith('ec-102');
    });

    await user.click(screen.getByRole('button', { name: /Xử lý đối soát/i }));
    expect(onInspectDispute).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'ec-104' }),
    );
  });

  it('integrates Đối soát ca khám tab into AdminDisputesView without breaking complaint tabs', async () => {
    const user = userEvent.setup();
    render(<AdminDisputesView />);

    await waitFor(() => {
      expect(
        screen.getByRole('tab', { name: /Đối soát ca khám/i }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: /Đối soát ca khám/i }));
    await waitFor(() => {
      expect(screen.getByText(/Hộ Phạm D/i)).toBeInTheDocument();
    });
  });
  it('A1: hiện lỗi và cho thử lại khi không tải được bảng điều phối, thay vì báo 0 ca', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.getFacilityScheduleBoard)
      .mockRejectedValueOnce(new Error('Máy chủ đang bận, vui lòng thử lại.'))
      .mockResolvedValueOnce({
        facilityId: null,
        encounters: sampleEncounters,
        pendingRescheduleRequests: [],
      });

    render(<DualLaneReconciliationTable />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Máy chủ đang bận, vui lòng thử lại.');
    expect(screen.queryByText(/Không có ca khám nào/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(screen.getByText(/Hộ Phạm D/i)).toBeInTheDocument();
    });
    expect(encountersApi.getFacilityScheduleBoard).toHaveBeenCalledTimes(2);
  });

  it('B8 & UI: ca NO_SHOW đã xử lý không còn nút Xử lý đối soát, và remindWrapUp báo toast lỗi khi fail', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.remindWrapUp).mockRejectedValueOnce(
      new Error('Không gửi được nhắc nhở'),
    );
    const resolvedNoShowEncounter: EncounterItem = {
      ...sampleEncounters[0],
      id: 'ec-105',
      encounterStatus: 'NO_SHOW',
      patient: { id: 'p-5', fullName: 'Hộ Trần E' },
    };

    render(
      <DualLaneReconciliationTable
        encounters={[...sampleEncounters, resolvedNoShowEncounter]}
        now={new Date('2026-11-25T10:00:00+07:00')}
      />,
    );

    expect(
      screen.getByRole('button', { name: /Cần xử lý: Tranh chấp \/ Vắng mặt \(1\)/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Vắng mặt (đã xử lý)')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Xử lý đối soát/i })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /Gửi nhắc bác sĩ/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Không gửi được nhắc nhở');
    });
  });

  it('AdminDisputesView: bấm Xử lý đối soát ở tab Đối soát ca khám sẽ chuyển sang xử lý khiếu nại', async () => {
    const user = userEvent.setup();
    render(<AdminDisputesView />);

    await user.click(screen.getByRole('tab', { name: /Đối soát ca khám/i }));
    const inspectBtn = await screen.findByRole('button', { name: /Xử lý đối soát/i });
    await user.click(inspectBtn);

    await waitFor(() => {
      expect(adminApi.complaints).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, complainantRole: 'FAMILY_REP' }),
      );
      expect(screen.getByRole('tab', { name: /Gia đình/i })).toHaveAttribute(
        'data-state',
        'active',
      );
    });
  });

  it('supports extended filters, search, pagination (10/page), and Xem chi tiết callback', async () => {
    const user = userEvent.setup();
    const onViewDetail = vi.fn();
    const manyEncounters: EncounterItem[] = Array.from({ length: 12 }, (_, idx) => ({
      id: `ec-page-${idx + 1}`,
      contractId: `c-page-${idx + 1}`,
      doctorId: idx % 2 === 0 ? 'doc-1' : 'doc-2',
      category: 'PERIODIC_ROUTINE',
      scheduledDate: '2026-11-25',
      scheduledTime: '09:00',
      encounterType: 'HOME_VISIT',
      encounterStatus: idx === 11 ? 'CANCELLED' : 'COMPLETED',
      familyConfirmedArrivalAt: idx === 11 ? null : '2026-11-25T09:15:00+07:00',
      doctorCompletedAt: idx === 11 ? null : '2026-11-25T09:45:00+07:00',
      clinicalEmrs: idx === 11 ? [] : [{ id: `emr-${idx + 1}`, patientId: `p-${idx + 1}`, isFinalized: true }],
      doctor: { id: idx % 2 === 0 ? 'doc-1' : 'doc-2', doctorName: idx % 2 === 0 ? 'BS. An' : 'BS. Bình' },
      patient: { id: `p-${idx + 1}`, fullName: `Hộ Bệnh Nhân ${idx + 1}` },
    }));

    render(
      <DualLaneReconciliationTable
        encounters={manyEncounters}
        now={new Date('2026-11-25T10:00:00+07:00')}
        onViewDetail={onViewDetail}
      />,
    );

    expect(screen.getByRole('button', { name: /Đã hoàn thành \(11\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã hủy \(1\)/i })).toBeInTheDocument();

    // Page 1 shows 10 items (1..10), not 11 or 12
    expect(screen.getByText('Hộ Bệnh Nhân 1')).toBeInTheDocument();
    expect(screen.queryByText('Hộ Bệnh Nhân 11')).not.toBeInTheDocument();

    // Go to page 2
    await user.click(screen.getByRole('button', { name: 'Chuyển đến trang 2' }));
    expect(screen.getByText('Hộ Bệnh Nhân 11')).toBeInTheDocument();
    expect(screen.getByText('Hộ Bệnh Nhân 12')).toBeInTheDocument();

    // Click Xem chi tiết
    const detailButtons = screen.getAllByRole('button', { name: /Xem chi tiết/i });
    await user.click(detailButtons[0]);
    expect(onViewDetail).toHaveBeenCalledWith(expect.objectContaining({ id: 'ec-page-11' }));

    // Search resets to page 1 and filters by family name
    await user.type(screen.getByLabelText('Tìm kiếm ca khám'), 'Bệnh Nhân 12');
    expect(screen.getByText('Hộ Bệnh Nhân 12')).toBeInTheDocument();
    expect(screen.queryByText('Hộ Bệnh Nhân 11')).not.toBeInTheDocument();
  });
});
