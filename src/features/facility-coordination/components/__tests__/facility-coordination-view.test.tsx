import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FacilityCoordinationView } from '../facility-coordination-view';
import { encountersApi } from '@/lib/api/encounters.api';

const pushMock = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}));

describe('FacilityCoordinationView (/facility/schedules)', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(encountersApi, 'getFacilityScheduleBoard').mockResolvedValue({
      encounters: [
        {
          id: 'enc-home-1',
          contractId: 'ctr-1',
          patientId: 'p-1',
          doctorId: 'doc-1',
          scheduledDate: '2026-11-25T00:00:00.000Z',
          scheduledTime: '08:30:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          doctor: { id: 'doc-1', doctorName: 'BS. Trần Thị Bích' },
          participants: [{ patientId: 'p-1', patient: { id: 'p-1', fullName: 'Phạm Ngọc Thọ' } }],
          contract: {
            contractNumber: 'MC-001',
            familyUnit: { homeAddress: '123 Nguyễn Trãi, Q.1' },
          },
          rescheduleRequests: [],
        },
        {
          id: 'enc-tele-1',
          contractId: 'ctr-1',
          patientId: 'p-1',
          doctorId: 'doc-1',
          scheduledDate: '2026-11-26T00:00:00.000Z',
          scheduledTime: '15:00:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'CONFIRMED',
          doctor: { id: 'doc-1', doctorName: 'BS. Trần Thị Bích' },
          participants: [{ patientId: 'p-2', patient: { id: 'p-2', fullName: 'Bệnh nhân Video' } }],
          rescheduleRequests: [],
        },
      ],
      pendingRescheduleRequests: [
        {
          id: 'req-fac-1',
          encounterId: 'enc-home-1',
          requestedByRole: 'FAMILY_REP',
          requestedByUserId: 'fam-1',
          proposedDate: '2026-11-27T00:00:00.000Z',
          proposedTime: '14:00:00',
          reason: 'Gia đình bận buổi sáng',
          familyDecision: 'APPROVED',
          doctorDecision: 'APPROVED',
          facilityDecision: 'PENDING',
          status: 'PENDING',
        },
      ],
    } as any);
  });

  it('renders both HOME_VISIT and TELEHEALTH schedules, approves pending 3-party reschedules, and initiates facility reschedule only for HOME_VISIT', async () => {
    const decideSpy = vi
      .spyOn(encountersApi, 'decideRescheduleRequest')
      .mockResolvedValue({ id: 'req-fac-1', status: 'APPROVED' } as any);
    const rescheduleSpy = vi
      .spyOn(encountersApi, 'requestReschedule')
      .mockResolvedValue({ id: 'req-fac-2', status: 'PENDING' } as any);

    render(<FacilityCoordinationView />);

    await waitFor(() => {
      expect(screen.getAllByText('Phạm Ngọc Thọ').length).toBeGreaterThan(0);
    });

    // TELEHEALTH should appear on CSYT coordination board alongside HOME_VISIT
    expect(screen.getAllByText('Bệnh nhân Video').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Tất cả \(2\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã xếp lịch \(2\)/i })).toBeInTheDocument();
    // Only HOME_VISIT has the 3-party facility reschedule action button
    expect(screen.getAllByRole('button', { name: /Đổi lịch \(chỉ cần Gia đình XN\)/i })).toHaveLength(1);

    // 4-stage field progress bar
    expect(screen.getAllByText(/Tiến độ thực địa:/i).length).toBeGreaterThan(0);

    // Switch to Weekly Doctor Grid view
    fireEvent.click(screen.getByRole('button', { name: /Lịch tuần Bác sĩ/i }));
    expect(screen.getByRole('columnheader', { name: /Bác sĩ/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Theo ngày/i }));

    // Approve pending 3-party reschedule
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý đổi lịch/i }));
    await waitFor(() => {
      expect(decideSpy).toHaveBeenCalledWith('enc-home-1', 'req-fac-1', { decision: 'APPROVE' });
    });

    // Initiate facility reschedule (only requires Family confirmation)
    fireEvent.click(screen.getByRole('button', { name: /Đổi lịch \(chỉ cần Gia đình XN\)/i }));
    const reasonInput = await screen.findByLabelText(/Lý do điều phối/i);
    fireEvent.change(reasonInput, { target: { value: 'Điều chỉnh tuyến khám buổi sáng' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi tới Gia đình/i }));

    await waitFor(() => {
      expect(rescheduleSpy).toHaveBeenCalledWith(
        'enc-home-1',
        expect.objectContaining({
          rescheduleReason: 'Điều chỉnh tuyến khám buổi sáng',
        })
      );
    });
  });

  it('switches to Đối soát Ca khám tab and links Xem chi tiết to full encounter detail page', async () => {
    render(<FacilityCoordinationView />);

    await waitFor(() => {
      expect(screen.getByText('Phạm Ngọc Thọ')).toBeInTheDocument();
    });

    // DualLaneReconciliationTable is not rendered in Theo ngày tab
    expect(screen.queryByRole('heading', { name: /Đối soát Ca khám/i })).not.toBeInTheDocument();

    // Detail link on Theo ngày card points to full encounter detail page
    const detailLinks = screen.getAllByRole('link', { name: /Xem chi tiết/i });
    expect(detailLinks[0]).toHaveAttribute(
      'href',
      '/facility/encounters/enc-home-1',
    );
    expect(detailLinks[1]).toHaveAttribute(
      'href',
      '/facility/encounters/enc-tele-1',
    );

    // Switch to Đối soát Ca khám tab
    fireEvent.click(screen.getByRole('button', { name: /Đối soát Ca khám/i }));
    expect(screen.getByRole('heading', { name: /Đối soát Ca khám/i })).toBeInTheDocument();
    expect(screen.getByText('Bệnh nhân Video')).toBeInTheDocument();
  });

  it('counts IN_PROGRESS or today CONFIRMED TELEHEALTH encounters under LIVE and excludes CANCELLED', async () => {
    const todayIso = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    vi.spyOn(encountersApi, 'getFacilityScheduleBoard').mockResolvedValueOnce({
      encounters: [
        {
          id: 'enc-tele-live',
          contractId: 'ctr-1',
          patientId: 'p-2',
          doctorId: 'doc-1',
          scheduledDate: `${todayIso}T00:00:00.000Z`,
          scheduledTime: '09:00:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'CONFIRMED',
          doctor: { id: 'doc-1', doctorName: 'BS. Trần Thị Bích' },
          participants: [{ patientId: 'p-2', patient: { id: 'p-2', fullName: 'Bệnh nhân Video Live' } }],
          rescheduleRequests: [],
        },
        {
          id: 'enc-tele-cancelled',
          contractId: 'ctr-1',
          patientId: 'p-3',
          doctorId: 'doc-1',
          scheduledDate: `${todayIso}T00:00:00.000Z`,
          scheduledTime: '10:00:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'CANCELLED',
          doctor: { id: 'doc-1', doctorName: 'BS. Trần Thị Bích' },
          participants: [{ patientId: 'p-3', patient: { id: 'p-3', fullName: 'Bệnh nhân Đã Hủy' } }],
          rescheduleRequests: [],
        },
      ],
      pendingRescheduleRequests: [],
    } as any);

    render(<FacilityCoordinationView />);

    await waitFor(() => {
      expect(screen.getByText('Bệnh nhân Video Live')).toBeInTheDocument();
    });
    expect(screen.queryByText('Bệnh nhân Đã Hủy')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đang đi \/ Khám \(1\)/i })).toBeInTheDocument();
  });

  it('filters by encounter type (Tất cả / Tại nhà / Khám video) and renders distinct TELEHEALTH UI', async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    vi.spyOn(encountersApi, 'getFacilityScheduleBoard').mockResolvedValueOnce({
      encounters: [
        {
          id: 'enc-home-1',
          contractId: 'ctr-1',
          patientId: 'p-1',
          doctorId: 'doc-1',
          scheduledDate: `${todayIso}T00:00:00.000Z`,
          scheduledTime: '08:30:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          doctor: { id: 'doc-1', doctorName: 'BS. Trần Thị Bích' },
          participants: [{ patientId: 'p-1', patient: { id: 'p-1', fullName: 'Phạm Ngọc Thọ' } }],
          contract: {
            contractNumber: 'MC-001',
            familyUnit: { homeAddress: '123 Nguyễn Trãi, Q.1' },
          },
          rescheduleRequests: [],
        },
        {
          id: 'enc-tele-1',
          contractId: 'ctr-1',
          patientId: 'p-2',
          doctorId: 'doc-1',
          scheduledDate: `${todayIso}T00:00:00.000Z`,
          scheduledTime: '15:00:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'CONFIRMED',
          doctor: { id: 'doc-1', doctorName: 'BS. Trần Thị Bích' },
          participants: [{ patientId: 'p-2', patient: { id: 'p-2', fullName: 'Bệnh nhân Video' } }],
          rescheduleRequests: [],
        },
      ],
      pendingRescheduleRequests: [],
    } as any);

    render(<FacilityCoordinationView />);

    await waitFor(() => {
      expect(screen.getByText('Phạm Ngọc Thọ')).toBeInTheDocument();
      expect(screen.getByText('Bệnh nhân Video')).toBeInTheDocument();
    });

    // Type badges and TELEHEALTH progress / online label
    expect(screen.getAllByText('Tại nhà').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Khám video').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Khám video trực tuyến')).toBeInTheDocument();
    expect(screen.getByText(/Tiến độ tư vấn video:/i)).toBeInTheDocument();
    expect(screen.getByText(/Tiến độ thực địa:/i)).toBeInTheDocument();

    // Filter to Khám video only
    fireEvent.click(screen.getByRole('button', { name: /^Khám video$/i }));
    expect(screen.getByText('Bệnh nhân Video')).toBeInTheDocument();
    expect(screen.queryByText('Phạm Ngọc Thọ')).not.toBeInTheDocument();

    // Weekly view shows Khám video label
    fireEvent.click(screen.getByRole('button', { name: /Lịch tuần Bác sĩ/i }));
    expect(screen.getAllByText(/Khám video/i).length).toBeGreaterThanOrEqual(2);
  });

  it('renders unified empty state message when no encounters match filter', async () => {
    vi.spyOn(encountersApi, 'getFacilityScheduleBoard').mockResolvedValueOnce({
      encounters: [],
      pendingRescheduleRequests: [],
    } as any);

    render(<FacilityCoordinationView />);

    await waitFor(() => {
      expect(
        screen.getByText('Chưa có ca khám nào trong bộ lọc này'),
      ).toBeInTheDocument();
    });
  });

  it('disables detail link and shows ended-contract label when contract is TERMINATED', async () => {
    vi.spyOn(encountersApi, 'getFacilityScheduleBoard').mockResolvedValueOnce({
      encounters: [
        {
          id: 'enc-ended-1',
          contractId: 'ctr-ended-1',
          patientId: 'p-1',
          doctorId: 'doc-1',
          scheduledDate: '2026-12-21T00:00:00.000Z',
          scheduledTime: '00:00:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'COMPLETED',
          doctor: { id: 'doc-1', doctorName: 'Trần Hoàng Thành' },
          participants: [{ patientId: 'p-1', patient: { id: 'p-1', fullName: 'Hộ Phạm Xuân Hùng' } }],
          contract: {
            id: 'ctr-ended-1',
            contractStatus: 'TERMINATED',
          },
          rescheduleRequests: [],
        },
      ],
      pendingRescheduleRequests: [],
    } as any);

    render(<FacilityCoordinationView />);

    await waitFor(() => {
      expect(screen.getByText('Hộ Phạm Xuân Hùng')).toBeInTheDocument();
    });

    expect(screen.queryByRole('link', { name: /Xem chi tiết/i })).not.toBeInTheDocument();
    const endedBtn = screen.getByRole('button', { name: /Hợp đồng đã kết thúc/i });
    expect(endedBtn).toBeDisabled();
  });
});
