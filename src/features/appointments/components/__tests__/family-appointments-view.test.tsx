import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FamilyAppointmentsView } from '@/features/appointments/components/family-appointments-view';
import { FamilyPrescriptionDetailView } from '@/features/prescriptions/components/family-prescriptions-view';
import { encountersApi } from '@/lib/api/encounters.api';
import { contractsApi } from '@/lib/api/contracts.api';
import { patientsApi } from '@/lib/api/patients.api';
import { prescriptionsApi } from '@/lib/api/prescriptions.api';
import { reviewsApi } from '@/lib/api/reviews.api';

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    getFamilyTimetable: vi.fn(),
    confirmArrival: vi.fn(),
    confirmEncounter: vi.fn(),
    requestReschedule: vi.fn(),
    decideRescheduleRequest: vi.fn(),
    cancelEncounter: vi.fn(),
    createAdHocEncounter: vi.fn(),
    getPendingRescheduleRequests: vi.fn().mockResolvedValue([]),
    getDoctorMonthlyAvailability: vi.fn(),
    getDoctorVideoAvailability: vi.fn(),
  },
}));

vi.mock('@/lib/api/contracts.api', () => ({
  contractsApi: {
    getMedicalContracts: vi.fn(),
    getFamilyGateStatus: vi.fn(),
    getMedicalContractDetail: vi.fn(),
  },
}));

vi.mock('@/lib/api/patients.api', () => ({
  patientsApi: {
    getFamilyMembers: vi.fn(),
  },
}));

vi.mock('@/lib/api/prescriptions.api', () => ({
  prescriptionsApi: {
    familyDetail: vi.fn(),
    prescriptionErrorMessage: vi.fn(() => 'Không thể tải đơn thuốc'),
  },
}));

vi.mock('@/lib/api/reviews.api', () => ({
  reviewsApi: {
    submitDoctorReview: vi.fn(),
    submitComplaint: vi.fn(),
  },
}));

function todayIso() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

describe('FamilyAppointmentsView (F2) & FamilyPrescriptionDetailView (F4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(contractsApi.getMedicalContracts).mockResolvedValue([] as any);
    vi.mocked(contractsApi.getFamilyGateStatus).mockResolvedValue({ hasActiveContract: true } as any);
    vi.mocked(patientsApi.getFamilyMembers).mockResolvedValue([] as any);
  });

  it('F2: renders 3 action-oriented tabs and 2-lane status in plain Vietnamese without check-in labels', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValue({
      data: [
        {
          id: 'enc-today',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: todayIso(),
          scheduledTime: '1970-01-01T00:01:00.000Z',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          familyConfirmedArrivalAt: null,
          sessionDeadlines: {
            sessionWindow: 'MORNING',
            sessionStartAt: '2020-01-01T01:00:00.000Z',
            sessionEndAt: '2020-01-01T04:30:00.000Z',
            reminder21hAt: '2020-01-01T14:00:00.000Z',
            recordDeadlineAt: '2020-01-01T16:59:59.000Z',
            escalationAt: '2020-01-02T16:59:59.000Z',
          },
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Trần Minh Tâm' },
        },
        {
          id: 'enc-telehealth-today',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: todayIso(),
          scheduledTime: '1970-01-01T23:59:00.000Z',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'CONFIRMED',
          familyConfirmedArrivalAt: null,
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Trần Minh Tâm' },
        },
        {
          id: 'enc-done',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: '2026-11-20',
          scheduledTime: '09:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'COMPLETED',
          familyConfirmedArrivalAt: '2026-11-20T09:15:00+07:00',
          clinicalEmrs: [{ id: 'emr-1', patientId: 'p-1', isFinalized: true }],
          doctor: { id: 'd-1', doctorName: 'BS. Trần Minh Tâm' },
        },
        {
          id: 'enc-disputed',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: '2026-11-10',
          scheduledTime: '14:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'NO_SHOW',
          familyConfirmedArrivalAt: null,
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Trần Minh Tâm' },
        },
      ],
      pagination: { page: 1, pageSize: 20, totalItems: 3, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Hôm nay \/ Cần xác nhận/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Sắp tới/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Đã hoàn tất/i })).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Phía Gia đình:/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Phía Bác sĩ:/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/1970-/)).not.toBeInTheDocument();
    expect(screen.getByText(/00:01 • Khám tại nhà/i)).toBeInTheDocument();
    expect(screen.getByText(/23:59 • Tư vấn trực tuyến/i)).toBeInTheDocument();
    expect(screen.queryByText(/Đang di chuyển/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Đã đến nơi/i)).not.toBeInTheDocument();

    // Chỉ có đúng 1 cặp nút xác nhận (cho HOME_VISIT), không hiển thị trên TELEHEALTH;
    // TELEHEALTH CONFIRMED hiển thị nút Vào phòng khám Video trực tiếp trên thẻ
    const arrivedBtns = screen.getAllByRole('button', { name: /Bác sĩ ĐÃ ĐẾN/i });
    expect(arrivedBtns).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Bác sĩ KHÔNG ĐẾN/i })).toHaveLength(1);
    const enterVideoLinks = screen.getAllByRole('link', { name: /Vào phòng khám Video/i });
    expect(enterVideoLinks).toHaveLength(1);
    expect(enterVideoLinks[0]).toHaveAttribute(
      'href',
      '/family/telemedicine?encounterId=enc-telehealth-today',
    );
    const arrivedBtn = arrivedBtns[0];

    await user.click(arrivedBtn);
    expect(screen.getByText(/Xác nhận bác sĩ đến thăm khám/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close/i }));

    await user.click(screen.getByRole('tab', { name: /Đã hoàn tất/i }));
    expect(screen.getByRole('link', { name: /Xem kết quả & Đơn thuốc/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Đang kiểm tra sự cố/i).length).toBeGreaterThan(0);
  });

  it('X-case 6B: shows "Đánh giá bác sĩ" on unreviewed COMPLETED card, "✓ Đã đánh giá (5★)" on reviewed card, and hides on NO_SHOW', async () => {
    const user = userEvent.setup();
    vi.mocked(reviewsApi.submitDoctorReview).mockResolvedValue({ id: 'rev-new', success: true });
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValue({
      data: [
        {
          id: 'enc-done',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: '2026-11-20',
          scheduledTime: '09:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'COMPLETED',
          familyConfirmedArrivalAt: '2026-11-20T09:15:00+07:00',
          doctorCompletedAt: '2026-11-20T10:00:00+07:00',
          clinicalEmrs: [{ id: 'emr-1', patientId: 'p-1', isFinalized: true }],
          doctorReview: null,
          doctor: { id: 'd-1', doctorName: 'BS. Trần Minh Tâm' },
        },
        {
          id: 'enc-reviewed',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: '2026-11-18',
          scheduledTime: '09:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'COMPLETED',
          familyConfirmedArrivalAt: '2026-11-18T09:15:00+07:00',
          doctorCompletedAt: '2026-11-18T10:00:00+07:00',
          clinicalEmrs: [{ id: 'emr-2', patientId: 'p-1', isFinalized: true }],
          doctorReview: { id: 'rev-1', ratingStars: 5 },
          doctor: { id: 'd-1', doctorName: 'BS. Trần Minh Tâm' },
        },
        {
          id: 'enc-noshow',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: '2026-11-10',
          scheduledTime: '14:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'NO_SHOW',
          familyConfirmedArrivalAt: null,
          clinicalEmrs: [],
          doctorReview: null,
          doctor: { id: 'd-1', doctorName: 'BS. Trần Minh Tâm' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 20, totalItems: 3, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    await user.click(await screen.findByRole('tab', { name: /Đã hoàn tất/i }));

    // Chỉ 1 nút "Đánh giá bác sĩ" (cho enc-done), enc-reviewed hiện badge, enc-noshow không có
    const reviewBtns = screen.getAllByRole('button', { name: /Đánh giá bác sĩ/i });
    expect(reviewBtns).toHaveLength(1);
    expect(screen.getByText(/✓ Đã đánh giá \(5★\)/i)).toBeInTheDocument();

    await user.click(reviewBtns[0]);
    expect(screen.getByText(/Đánh giá bác sĩ sau buổi khám/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '5 sao' }));
    await user.click(screen.getByRole('button', { name: /Gửi đánh giá/i }));

    await waitFor(() => {
      expect(encountersApi.confirmArrival).not.toHaveBeenCalled();
      expect(reviewsApi.submitDoctorReview).toHaveBeenCalledWith({
        encounterId: 'enc-done',
        ratingStars: 5,
      });
      expect(encountersApi.getFamilyTimetable).toHaveBeenCalledTimes(2);
    });
  });

  it('hiển thị Đang tải... khi chưa tải xong hạn mức và tự retry nếu getMedicalContractDetail lỗi tạm thời', async () => {
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
    });
    vi.mocked(contractsApi.getFamilyGateStatus).mockResolvedValue({
      hasActiveContract: true,
      activeContract: { id: 'c-1' },
    } as any);
    vi.mocked(contractsApi.getMedicalContractDetail)
      .mockRejectedValueOnce(new Error('Transient'))
      .mockResolvedValueOnce({
        id: 'c-1',
        contractStatus: 'ACTIVE',
        remainingHomeVisits: 3,
        remainingTelehealth: 3,
        servicePackage: {
          periodicVisitsQuota: 3,
          telehealthQuota: 4,
          videoQuotaPolicy: 'FIXED',
          quotaPeriod: 'PER_TERM',
          packageName: 'Đồng Hành',
        },
      } as any);

    render(<FamilyAppointmentsView />);

    expect(screen.getAllByText('Đang tải...').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('0/0 lượt còn lại')).not.toBeInTheDocument();

    expect(await screen.findByText('3/3 lượt còn lại')).toBeInTheDocument();
    expect(screen.getAllByText('3/4 lượt còn lại').length).toBeGreaterThanOrEqual(1);
  });

  it('phân trang danh sách ca khám (4 ca / trang) khi tab có hơn 4 ca', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValue({
      data: Array.from({ length: 5 }, (_, idx) => ({
        id: `enc-page-${idx + 1}`,
        contractId: 'c-1',
        doctorId: 'd-1',
        scheduledDate: todayIso(),
        scheduledTime: `0${idx + 1}:00`,
        encounterType: 'HOME_VISIT',
        category: 'PERIODIC_ROUTINE',
        encounterStatus: 'CONFIRMED',
        clinicalEmrs: [],
        doctor: { id: 'd-1', doctorName: `BS. Số ${idx + 1}` },
      })),
      pagination: { page: 1, pageSize: 50, totalItems: 5, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    expect(await screen.findByText('Hiển thị 1–4 / 5 ca khám')).toBeInTheDocument();
    expect(screen.getAllByText('BS. Số 5').length).toBeGreaterThanOrEqual(1);
    const firstPageRegion = screen.getByRole('region', {
      name: /Danh sách ca khám theo trạng thái/i,
    });
    expect(firstPageRegion.textContent).toContain('BS. Số 5');
    expect(firstPageRegion.textContent).not.toContain('BS. Số 1');

    await user.click(screen.getByRole('button', { name: /^Sau$/i }));
    expect(screen.getByText('Hiển thị 5–5 / 5 ca khám')).toBeInTheDocument();
    expect(firstPageRegion.textContent).toContain('BS. Số 1');
  });

  it('F4: renders 3 clear sections and replacement warning when prescription is replaced', async () => {
    vi.mocked(prescriptionsApi.familyDetail).mockResolvedValue({
      id: 'rx-1',
      prescriptionCode: 'RX-2026-089',
      status: 'REPLACED',
      prescribedDate: '2026-11-25',
      validUntil: '2026-12-25',
      instructions: 'Uống đều mỗi sáng sau ăn',
      replacementReason: 'Điều chỉnh hàm lượng Amlodipine',
      replacedBy: { id: 'rx-2', prescriptionCode: 'RX-2026-090' },
      patient: { id: 'pat-1', fullName: 'Nguyễn Văn A' },
      doctor: { id: 'doc-1', doctorName: 'BS. Trần Minh Tâm' },
      encounter: {
        id: 'enc-1',
        scheduledDate: '2026-11-25',
        scheduledTime: '14:00',
        encounterType: 'HOME_VISIT',
      },
      exam: {
        chiefComplaint: 'Đau đầu nhẹ',
        clinicalFindings: 'Tim đều',
        icd10Code: 'I10',
        icd10Diagnosis: 'Tăng huyết áp vô căn',
        treatmentPlan: 'Ăn nhạt, đo huyết áp mỗi sáng',
      },
      details: [
        {
          id: 'd-1',
          medicationName: 'Amlodipine',
          strength: '5mg',
          dosage: '1 viên',
          frequency: 'Sáng sau ăn',
          durationDays: 30,
          quantity: 30,
          unit: 'viên',
          administrationRoute: 'Uống',
        },
      ],
    } as any);

    render(<FamilyPrescriptionDetailView id="rx-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Phần 1: Bác sĩ kết luận & dặn dò/i)).toBeInTheDocument();
      expect(screen.getByText(/Phần 2: Đơn thuốc điện tử/i)).toBeInTheDocument();
      expect(screen.getByText(/Đơn này đã được thay thế/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /RX-2026-090/i })).toHaveAttribute(
        'href',
        '/family/prescriptions/rx-2',
      );
      expect(
        screen.getByRole('link', { name: /Xem hồ sơ sức khỏe thành viên/i }),
      ).toHaveAttribute('href', '/family/members/pat-1');
    });
  });

  it('hiển thị banner & badge Cần dời lịch (trùng lịch BS thay thế) và link đổi lịch cho ca needsReschedule=true', async () => {
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-conflict-1',
          contractId: 'c-1',
          doctorId: 'd-2',
          scheduledDate: '2099-06-15',
          scheduledTime: '14:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'REQUESTED',
          needsReschedule: true,
          rescheduleNotice:
            'Lịch hẹn bị trùng khung giờ với bác sĩ thay thế, vui lòng chọn lại khung giờ phù hợp.',
          clinicalEmrs: [],
          doctor: { id: 'd-2', doctorName: 'BS. Trần Mới' },
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    const banner = await screen.findByTestId('family-needs-reschedule-banner');
    expect(banner).toHaveTextContent(/Cần dời lịch \(trùng lịch BS thay thế\)/i);
    expect(banner).toHaveTextContent(/trùng khung giờ với bác sĩ thay thế/i);
    const rescheduleLinks = screen.getAllByRole('link', { name: /Đề xuất đổi lịch/i });
    expect(rescheduleLinks[0]).toHaveAttribute(
      'href',
      '/family/appointments/enc-conflict-1/reschedule',
    );
  });

  it('ẩn banner & badge Cần dời lịch khi ca đã COMPLETED hoặc đã có yêu cầu đổi lịch PENDING', async () => {
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-completed-conflict',
          contractId: 'c-1',
          doctorId: 'd-2',
          scheduledDate: '2026-11-10',
          scheduledTime: '09:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'COMPLETED',
          needsReschedule: true,
          clinicalEmrs: [],
          doctor: { id: 'd-2', doctorName: 'BS. Trần Mới' },
        },
        {
          id: 'enc-pending-req-conflict',
          contractId: 'c-1',
          doctorId: 'd-2',
          scheduledDate: '2099-06-20',
          scheduledTime: '14:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          needsReschedule: true,
          clinicalEmrs: [],
          doctor: { id: 'd-2', doctorName: 'BS. Trần Mới' },
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });
    vi.mocked(encountersApi.getPendingRescheduleRequests).mockResolvedValueOnce([
      {
        id: 'rr-1',
        encounterId: 'enc-pending-req-conflict',
        status: 'PENDING',
        familyDecision: 'APPROVED',
        doctorDecision: 'PENDING',
        requestedByRole: 'FAMILY',
        proposedDate: '2099-06-22',
        proposedTime: '09:00',
        reason: 'Xin dời sang thứ 3',
        encounter: {
          id: 'enc-pending-req-conflict',
          encounterType: 'HOME_VISIT',
          scheduledDate: '2099-06-20',
          scheduledTime: '14:00',
        },
      } as any,
    ]);

    render(<FamilyAppointmentsView />);

    await waitFor(() => {
      expect(screen.getByText(/Đang chờ Bác sĩ duyệt đề xuất đổi lịch/i)).toBeInTheDocument();
    });
    expect(screen.queryByTestId('family-needs-reschedule-banner')).not.toBeInTheDocument();
    expect(screen.queryByTestId('family-needs-reschedule-badge-enc-completed-conflict')).not.toBeInTheDocument();
    expect(screen.queryByTestId('family-needs-reschedule-badge-enc-pending-req-conflict')).not.toBeInTheDocument();
    expect(screen.queryByText(/tạm giữ khung tối đa 24 giờ/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Lý do: Xin dời sang thứ 3/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Đã quá hạn đổi lịch/i)).not.toBeInTheDocument();
    const originalSlotEl = screen.getByText(/Lịch cũ:/i).querySelector('span.tabular-nums');
    expect(originalSlotEl).toHaveClass('font-bold');
  });

  it('xếp lịch tạo mới hơn / giờ sau lên đầu danh sách theo trạng thái', async () => {
    const todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-old-today',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: todayIso,
          scheduledTime: '09:00',
          createdAt: '2026-12-08T01:00:00.000Z',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_TELEHEALTH',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Lịch Cũ Sáng' },
        },
        {
          id: 'enc-new-today',
          contractId: 'c-1',
          doctorId: 'd-2',
          scheduledDate: todayIso,
          scheduledTime: '23:29',
          createdAt: '2026-12-08T16:30:00.000Z',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          doctor: { id: 'd-2', doctorName: 'BS. Lịch Mới Tối' },
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    await screen.findAllByText(/BS\. Lịch Mới Tối/i);
    const section = screen.getByRole('region', {
      name: /Danh sách ca khám theo trạng thái/i,
    });
    const text = section.textContent ?? '';
    expect(text.indexOf('BS. Lịch Mới Tối')).toBeLessThan(
      text.indexOf('BS. Lịch Cũ Sáng'),
    );
  });

  it('ẩn nút Vào phòng khám Video và hiện Đã đóng phòng cho ca TELEHEALTH CONFIRMED quá giờ hẹn > 120 phút', async () => {
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-expired-video',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: '2026-11-25',
          scheduledTime: '14:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_TELEHEALTH',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Quá Giờ Video' },
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    await screen.findAllByText(/BS\. Quá Giờ Video/i);
    expect(screen.getByText(/Đã đóng phòng \(quá giờ hẹn\)/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Vào phòng khám Video/i })).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Xem ca Tư vấn Video/i }),
    ).toHaveAttribute(
      'href',
      '/family/telemedicine?encounterId=enc-expired-video',
    );
  });

  it('ca TELEHEALTH đã COMPLETED vào tab Đã hoàn tất, hiện nút Xem lời dặn của bác sĩ và Đánh giá bác sĩ', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-video-completed',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: todayIso(),
          scheduledTime: '10:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_TELEHEALTH',
          encounterStatus: 'COMPLETED',
          familyConfirmedArrivalAt: null,
          doctorCompletedAt: '2026-12-09T03:30:00.000Z',
          clinicalEmrs: [],
          doctorReview: null,
          doctor: { id: 'd-1', doctorName: 'BS. Hoàn Tất Video' },
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    const historyTab = await screen.findByRole('tab', { name: /Đã hoàn tất \(1\)/i });
    await user.click(historyTab);

    expect(screen.getByText('BS. Hoàn Tất Video')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Xem kết quả & Lời dặn/i })).toHaveAttribute(
      'href',
      '/family/medical-book',
    );
    expect(screen.getByRole('button', { name: /Đánh giá bác sĩ/i })).toBeInTheDocument();
  });

  it('hiển thị nút Đề xuất đổi lịch trực tiếp trên thẻ ca CONFIRMED thông thường còn trong hạn', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-normal-future',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: '2099-06-15',
          scheduledTime: '08:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Minh' },
        },
      ],
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    await user.click(await screen.findByRole('tab', { name: /Sắp tới \(1\)/i }));

    const link = screen.getByRole('link', { name: 'Đề xuất đổi lịch' });
    expect(link).toHaveAttribute('href', '/family/appointments/enc-normal-future/reschedule');
  });

  it('khóa nút Đề xuất đổi lịch và hiển thị ngày mở khóa cho ca CONFIRMED thuộc hợp đồng PENDING_ACTIVATION', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-pending-renewal',
          contractId: 'c-renewal-1',
          doctorId: 'd-1',
          scheduledDate: '2099-07-15',
          scheduledTime: '08:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Minh' },
          contract: {
            id: 'c-renewal-1',
            contractStatus: 'PENDING_ACTIVATION',
            startDate: '2099-07-01T00:00:00.000Z',
          },
        },
      ] as any,
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    await user.click(await screen.findByRole('tab', { name: /Sắp tới \(1\)/i }));

    expect(screen.queryByRole('link', { name: 'Đề xuất đổi lịch' })).not.toBeInTheDocument();
    const lockNotice = screen.getByTestId('pending-activation-lock-notice');
    expect(lockNotice).toHaveTextContent('01/07/2099');
  });

  it('ẩn lịch CANCELLED (gia đình hủy / bác sĩ từ chối) khỏi bảng lịch và không hiển thị nút Hủy lịch trên card', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValue({
      data: [
        {
          id: 'enc-req-today',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: todayIso(),
          scheduledTime: '09:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'REQUESTED',
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Đang Chờ' },
        },
        {
          id: 'enc-cancelled-cal',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: todayIso(),
          scheduledTime: '14:30',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'CANCELLED',
          cancelReason: 'Bác sĩ có lịch phẫu thuật đột xuất',
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Đã Từ Chối' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    await screen.findAllByText(/BS\. Đang Chờ/i);
    // Lịch đã hủy/từ chối KHÔNG xuất hiện trên bảng lịch khám
    expect(screen.queryByTitle(/14:30.*BS\. Đã Từ Chối/i)).not.toBeInTheDocument();
    expect(screen.getByTitle(/09:00.*BS\. Đang Chờ/i)).toBeInTheDocument();

    // Nút Hủy lịch trên card trong tab đã bị xóa
    expect(screen.queryByRole('button', { name: 'Hủy lịch' })).not.toBeInTheDocument();

    // Tab Đã hoàn tất vẫn hiển thị lý do hủy / từ chối
    await user.click(screen.getByRole('tab', { name: /Đã hoàn tất \(1\)/i }));
    expect(
      screen.getByText(/Bác sĩ có lịch phẫu thuật đột xuất/i),
    ).toBeInTheDocument();
  });

  it('hides Phòng tư vấn Video when fixed telehealth quota is 0 and no upcoming video encounter exists, and shows it when an upcoming video encounter exists', async () => {
    vi.mocked(contractsApi.getFamilyGateStatus).mockResolvedValue({
      hasActiveContract: true,
      activeContracts: [{ id: 'c-1', contractStatus: 'ACTIVE' }],
    } as any);
    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValue({
      id: 'c-1',
      remainingHomeVisits: 1,
      remainingTelehealth: 0,
      servicePackage: {
        packageName: 'Gói Cơ Bản',
        periodicVisitsQuota: 2,
        telehealthQuota: 1,
        videoQuotaPolicy: 'FIXED',
        quotaPeriod: 'PER_TERM',
      },
    } as any);

    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValue({
      data: [
        {
          id: 'enc-home-1',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: todayIso(),
          scheduledTime: '09:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Tâm' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    const { unmount } = render(<FamilyAppointmentsView />);
    await waitFor(() => {
      expect(contractsApi.getMedicalContractDetail).toHaveBeenCalledWith('c-1');
    });
    expect(screen.queryByRole('link', { name: /Phòng tư vấn Video/i })).not.toBeInTheDocument();
    unmount();

    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValue({
      data: [
        {
          id: 'enc-video-1',
          contractId: 'c-1',
          doctorId: 'd-1',
          scheduledDate: todayIso(),
          scheduledTime: '15:00',
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Tâm' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);
    expect(await screen.findByRole('link', { name: /Phòng tư vấn Video/i })).toBeInTheDocument();
  });

  it('truyền includeChildRenewals=true và hiển thị badge Kỳ gia hạn cho lịch PENDING_ACTIVATION', async () => {
    const user = userEvent.setup();
    vi.mocked(contractsApi.getFamilyGateStatus).mockResolvedValue({
      hasActiveContract: true,
      activeContracts: [{ id: 'c-1', contractStatus: 'ACTIVE' }],
    } as any);
    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValue({
      id: 'c-1',
      remainingHomeVisits: 1,
      remainingTelehealth: 1,
      servicePackage: {
        packageName: 'Gói Cơ Bản',
        periodicVisitsQuota: 2,
        telehealthQuota: 2,
        videoQuotaPolicy: 'FIXED',
        quotaPeriod: 'PER_TERM',
      },
    } as any);
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValue({
      data: [
        {
          id: 'enc-renewal-1',
          contractId: 'c-renewal-1',
          contractStatus: 'PENDING_ACTIVATION',
          contractStartDate: '2099-06-15',
          doctorId: 'd-1',
          scheduledDate: '2099-06-20',
          scheduledTime: '08:00',
          slotWindow: 'MORNING',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'CONFIRMED',
          clinicalEmrs: [],
          doctor: { id: 'd-1', doctorName: 'BS. Tâm' },
        },
      ] as any,
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });

    render(<FamilyAppointmentsView />);

    await waitFor(() => {
      expect(encountersApi.getFamilyTimetable).toHaveBeenCalledWith(
        expect.objectContaining({
          contractId: 'c-1',
          includeChildRenewals: true,
        }),
      );
    });
    expect(encountersApi.getPendingRescheduleRequests).toHaveBeenCalledWith('c-1', true);
    const upcomingTab = await screen.findByRole('tab', { name: /Sắp tới \(1\)/i });
    await user.click(upcomingTab);
    expect(await screen.findByText('Kỳ gia hạn · Chờ hiệu lực')).toBeInTheDocument();
    expect(screen.getByTestId('pending-activation-lock-notice')).toBeInTheDocument();
  });
});
