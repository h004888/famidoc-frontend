import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { VisitCompletionSummary } from '../visit-completion-summary';
import type { EncounterItem, EncounterPatient } from '@/lib/api/encounters.api';

describe('VisitCompletionSummary (Task 20)', () => {
  it('lấy dữ liệu từ encounter.participants và clinicalEmrs khi memberSummaries rỗng (sau reload), không gán nhầm ABSENT thành Đã chốt hồ sơ', () => {
    const encounter = {
      id: 'enc-1',
      contractId: 'con-1',
      doctorId: 'doc-1',
      encounterType: 'HOME_VISIT',
      category: 'PERIODIC_ROUTINE',
      scheduledDate: '2026-11-26',
      scheduledTime: '08:30:00',
      encounterStatus: 'COMPLETED',
      familyConfirmedArrivalAt: '2026-11-26T08:35:00Z',
      participants: [
        {
          id: 'part-1',
          patientId: 'pat-1',
          attendanceStatus: 'EXAMINED',
          absenceReason: null,
        },
        {
          id: 'part-2',
          patientId: 'pat-2',
          attendanceStatus: 'ABSENT',
          absenceReason: 'Đi công tác',
        },
      ],
      clinicalEmrs: [
        {
          id: 'emr-1',
          patientId: 'pat-1',
          isFinalized: true,
          prescriptions: [{ id: 'rx-1' }],
        },
      ],
    } as EncounterItem;

    const members: EncounterPatient[] = [
      { id: 'pat-1', fullName: 'Nguyễn Văn An' },
      { id: 'pat-2', fullName: 'Trần Thị Bình' },
    ];

    render(
      <VisitCompletionSummary
        encounter={encounter}
        members={members}
        memberSummaries={[]}
      />,
    );

    expect(screen.getByText(/Đã chốt hồ sơ/i)).toBeInTheDocument();
    expect(screen.getByText(/Vắng — Đi công tác/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Đã chốt hồ sơ/i)).toHaveLength(1);
    expect(screen.getByText(/1 đơn thuốc/i)).toBeInTheDocument();
  });

  it('Task 11: hiển thị bảng 3 thành viên (đã xác nhận, nháp, vắng), bệnh chính, hẹn tái khám, ô giờ rời nhà và khóa nút Hoàn tất buổi khám khi còn trang nháp', () => {
    const encounter = {
      id: 'enc-2',
      contractId: 'con-1',
      doctorId: 'doc-1',
      encounterType: 'HOME_VISIT',
      category: 'PERIODIC_ROUTINE',
      scheduledDate: '2026-11-27',
      scheduledTime: '08:30:00',
      encounterStatus: 'IN_PROGRESS',
      participants: [
        { id: 'p-1', patientId: 'pat-a', attendanceStatus: 'EXAMINED', absenceReason: null },
        { id: 'p-2', patientId: 'pat-b', attendanceStatus: 'PLANNED', absenceReason: null },
        { id: 'p-3', patientId: 'pat-c', attendanceStatus: 'ABSENT', absenceReason: 'Đi học' },
      ],
      clinicalEmrs: [
        { id: 'emr-a', patientId: 'pat-a', isFinalized: true, prescriptions: [{ id: 'rx-a' }] },
        { id: 'emr-b', patientId: 'pat-b', isFinalized: false, prescriptions: [] },
      ],
    } as EncounterItem;

    const members: EncounterPatient[] = [
      { id: 'pat-a', fullName: 'Nguyễn Văn A' },
      { id: 'pat-b', fullName: 'Trần Thị B' },
      { id: 'pat-c', fullName: 'Nguyễn Minh C' },
    ];

    render(
      <VisitCompletionSummary
        encounter={encounter}
        members={members}
        memberSummaries={[
          {
            patientId: 'pat-a',
            patientName: 'Nguyễn Văn A',
            attendanceStatus: 'EXAMINED',
            icd10Code: 'I10',
            icd10Diagnosis: 'Tăng huyết áp',
            followUpDate: '2026-12-27',
          },
        ]}
      />,
    );

    const rows = screen.getAllByRole('row');
    // 1 header row + 3 member rows
    expect(rows).toHaveLength(4);
    expect(screen.getByText(/I10/)).toBeInTheDocument();
    expect(screen.getByText('27/12/2026')).toBeInTheDocument();
    expect(screen.getByText(/Vắng [–—] Đi học/i)).toBeInTheDocument();

    expect(screen.getByLabelText(/Giờ rời nhà/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lưu nháp, hoàn tất sau/i })).toBeInTheDocument();

    const completeBtn = screen.getByRole('button', { name: /Hoàn tất buổi khám/i });
    expect(completeBtn).toBeDisabled();
    expect(screen.getByText(/Còn 1 trang khám chưa xác nhận\./i)).toBeInTheDocument();
  });
});
