import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminEncounterDetailDialog } from '../admin-encounter-detail-dialog';
import type { AdminEncounterDetailDto } from '@/lib/api/telehealth.api';
import { encountersApi } from '@/lib/api/encounters.api';

vi.mock('@/lib/api/encounters.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/encounters.api')>()),
  encountersApi: {
    recoverVideoEncounter: vi.fn(),
  },
}));

describe('AdminEncounterDetailDialog', () => {
  it('không còn hiển thị phần Đánh giá môi trường sống tại nhà', () => {
    const detail = {
      id: 'enc-1',
      encounterType: 'HOME_VISIT',
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-12-10',
      scheduledTime: '08:00',
      participants: [],
      clinicalEmrs: [],
      consultNotes: [],
    } as unknown as AdminEncounterDetailDto;

    render(
      <AdminEncounterDetailDialog
        open={true}
        onOpenChange={vi.fn()}
        encounter={detail}
        detail={detail}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCopyMeetingLink={vi.fn()}
        renderStatusBadge={() => <span>CONFIRMED</span>}
      />,
    );

    expect(screen.getByText('Chi tiết ca khám')).toBeInTheDocument();
    expect(
      screen.queryByText(/Đánh giá môi trường sống tại nhà/i),
    ).not.toBeInTheDocument();
  });

  it('hiển thị Giờ Bác sĩ & Gia đình vào phòng Telehealth và cho Admin Hồi lượt / Hồi buổi khám', async () => {
    vi.mocked(encountersApi.recoverVideoEncounter).mockResolvedValue({
      mode: 'REFUND_ONLY',
      recoveredEncounterId: 'enc-vid-1',
      refunded: true,
      makeupEncounter: null,
    });
    const onRecovered = vi.fn();

    const detail = {
      id: 'enc-vid-1',
      encounterType: 'TELEHEALTH',
      encounterStatus: 'DISPUTED',
      scheduledDate: '2026-12-12',
      scheduledTime: '09:00',
      participants: [],
      clinicalEmrs: [],
      consultNotes: [],
      telehealthSession: {
        id: 'sess-1',
        encounterId: 'enc-vid-1',
        roomSid: 'telehealth-enc-vid-1',
        doctorJoinedAt: '2026-12-12T02:02:00.000Z',
        familyJoinedAt: null,
        startedAt: '2026-12-12T02:02:00.000Z',
        endedAt: null,
        durationSeconds: 0,
        isFallbackChat: false,
      },
    } as unknown as AdminEncounterDetailDto;

    render(
      <AdminEncounterDetailDialog
        open={true}
        onOpenChange={vi.fn()}
        encounter={detail}
        detail={detail}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCopyMeetingLink={vi.fn()}
        renderStatusBadge={() => <span>DISPUTED</span>}
        onRecovered={onRecovered}
      />,
    );

    expect(screen.getByText('Giờ Bác sĩ vào phòng')).toBeInTheDocument();
    expect(screen.getByText('Giờ Gia đình vào phòng')).toBeInTheDocument();
    expect(screen.getByText('Chưa vào phòng')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hồi lượt \/ Hồi buổi khám/i }));
    fireEvent.change(screen.getByLabelText(/Hình thức bồi hoàn/i), {
      target: { value: 'REFUND_ONLY' },
    });
    fireEvent.change(screen.getByLabelText(/Lý do hồi lượt/i), {
      target: { value: 'Lỗi nền tảng khiến gia đình không vào được phòng' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hồi buổi khám' }));

    await waitFor(() => {
      expect(encountersApi.recoverVideoEncounter).toHaveBeenCalledWith(
        'enc-vid-1',
        expect.objectContaining({
          mode: 'REFUND_ONLY',
          reason: 'Lỗi nền tảng khiến gia đình không vào được phòng',
        }),
      );
    });
    expect(onRecovered).toHaveBeenCalled();
  });

  it('hiển thị 4 tab, mẫu đơn BachMaiPrescriptionSheet (hiện mã FMD- cho Admin, ẩn cho CSYT) và ReferralOrderCard chỉ đọc', async () => {
    const user = userEvent.setup();
    const detail = {
      id: 'enc-full-1',
      encounterType: 'HOME_VISIT',
      encounterStatus: 'COMPLETED',
      scheduledDate: '2026-12-15',
      scheduledTime: '09:00',
      participants: [
        {
          id: 'part-1',
          patientId: 'pat-1',
          attendanceStatus: 'ATTENDED',
          patient: { id: 'pat-1', fullName: 'Nguyễn Văn An', relationshipToHead: 'SELF' },
        },
      ],
      clinicalEmrs: [
        {
          id: 'emr-1',
          patientId: 'pat-1',
          chiefComplaint: 'Đau đầu âm ỉ 2 ngày',
          icd10Code: 'R51',
          icd10Diagnosis: 'Đau đầu',
          treatmentPlan: 'Nghỉ ngơi, uống đủ nước',
          isFinalized: true,
          patient: { id: 'pat-1', fullName: 'Nguyễn Văn An', dateOfBirth: '1988-03-15', gender: 'MALE' },
          vitalSigns: [{ id: 'vs-1', systolicBp: 120, diastolicBp: 80, heartRate: 72, temperature: 36.7, spo2: 98 }],
          prescriptions: [
            {
              id: 'rx-1',
              prescriptionCode: 'FMD-RX-9901',
              status: 'ISSUED',
              prescribedDate: '2026-12-15',
              instructions: 'Uống sau ăn',
              details: [
                {
                  id: 'line-1',
                  medicationName: 'Paracetamol 500mg',
                  dosage: '1 viên',
                  frequency: '2 lần/ngày',
                  durationDays: 5,
                  quantity: 10,
                  unit: 'Viên',
                },
              ],
            },
          ],
          referralOrder: {
            id: 'ref-1',
            referralCode: 'CD-2026-001',
            targetFacilityName: 'Bệnh viện Bạch Mai',
            reasonForReferral: 'Chụp MRI sọ não',
            clinicalSummary: 'Đau đầu kéo dài',
            status: 'ISSUED',
            patientProgress: 'PENDING',
          },
        },
      ],
      consultNotes: [
        {
          id: 'cn-1',
          patientId: 'pat-1',
          conditionSummary: 'Ổn định',
          patient: { id: 'pat-1', fullName: 'Nguyễn Văn An' },
        },
      ],
    } as unknown as AdminEncounterDetailDto;

    const { rerender } = render(
      <AdminEncounterDetailDialog
        open={true}
        onOpenChange={vi.fn()}
        encounter={detail}
        detail={detail}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCopyMeetingLink={vi.fn()}
        renderStatusBadge={() => <span>COMPLETED</span>}
      />,
    );

    const overviewTab = screen.getByRole('tab', { name: /Tổng quan/i });
    const clinicalTab = screen.getByRole('tab', { name: /Lâm sàng/i });
    const rxTab = screen.getByRole('tab', { name: /Đơn thuốc/i });
    const referralTab = screen.getByRole('tab', { name: /Phiếu chỉ định/i });
    expect(overviewTab).toBeInTheDocument();
    expect(clinicalTab).toBeInTheDocument();
    expect(rxTab).toBeInTheDocument();
    expect(referralTab).toBeInTheDocument();

    await user.click(clinicalTab);
    expect(screen.getByText(/Chỉ số sinh hiệu/i)).toBeInTheDocument();
    expect(screen.getByText(/R51/i)).toBeInTheDocument();
    expect(screen.getByText(/Đau đầu âm ỉ 2 ngày/i)).toBeInTheDocument();
    expect(screen.getByText(/Phiếu ghi chú tư vấn/i)).toBeInTheDocument();

    await user.click(rxTab);
    expect(screen.getByText(/Mã đơn thuốc điện tử:/i)).toBeInTheDocument();
    expect(screen.getByText('FMD-RX-9901')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tải ảnh đơn \(PNG\)/i })).toBeInTheDocument();

    await user.click(referralTab);
    expect(screen.getByText(/Bệnh viện Bạch Mai/i)).toBeInTheDocument();
    expect(screen.getByText(/Chụp MRI sọ não/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nộp kết quả/i })).not.toBeInTheDocument();

    rerender(
      <AdminEncounterDetailDialog
        open={true}
        onOpenChange={vi.fn()}
        encounter={detail}
        detail={detail}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCopyMeetingLink={vi.fn()}
        renderStatusBadge={() => <span>COMPLETED</span>}
        viewerRole="HEALTHCARE_FACILITY"
      />,
    );

    await user.click(screen.getByRole('tab', { name: /Đơn thuốc/i }));
    expect(screen.queryByText(/FMD-RX-9901/i)).not.toBeInTheDocument();
  });
});
