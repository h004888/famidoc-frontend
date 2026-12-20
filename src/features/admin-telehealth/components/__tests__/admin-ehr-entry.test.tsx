import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminEncounterDetailDialog } from '../admin-encounter-detail-dialog';
import { MemberEhrView } from '@/features/doctor-families/components/member-ehr-view';
import type { AdminEncounterDetailDto } from '@/lib/api/telehealth.api';
import { doctorsApi } from '@/lib/api/doctors.api';
import { medicalBooksApi } from '@/lib/api/medical-books.api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/api/doctors.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/doctors.api')>()),
  doctorsApi: {
    getMyFamilyDetail: vi.fn(),
  },
}));

vi.mock('@/lib/api/medical-books.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/medical-books.api')>()),
  medicalBooksApi: {
    timeline: vi.fn(),
    visit: vi.fn(),
    downloadDocument: vi.fn(),
  },
}));

describe('Admin EHR entry & MemberEhrView ADMIN mode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hiển thị link Hồ sơ EHR cho ADMIN và ẩn link /admin/families/... với HEALTHCARE_FACILITY', () => {
    const detail = {
      id: 'enc-ehr-1',
      contractId: 'ctr-99',
      encounterType: 'HOME_VISIT',
      encounterStatus: 'COMPLETED',
      scheduledDate: '2026-12-15',
      scheduledTime: '09:00',
      contract: {
        id: 'ctr-99',
        familyId: 'fam-88',
        familyUnit: { id: 'fam-88' },
      },
      participants: [
        {
          id: 'part-1',
          patientId: 'pat-77',
          attendanceStatus: 'ATTENDED',
          patient: { id: 'pat-77', fullName: 'Nguyễn Văn An', relationshipToHead: 'SELF' },
        },
      ],
      clinicalEmrs: [],
      consultNotes: [],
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

    const ehrLink = screen.getByRole('link', { name: /Hồ sơ EHR/i });
    expect(ehrLink).toHaveAttribute(
      'href',
      '/admin/families/ctr-99/members/pat-77?familyId=fam-88',
    );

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

    expect(screen.queryByRole('link', { name: /Hồ sơ EHR/i })).not.toBeInTheDocument();
  });

  it('MemberEhrView chế độ ADMIN không gọi getMyFamilyDetail, trỏ backHref=/admin/telehealth và hiện mã FMD- trong modal', async () => {
    vi.mocked(medicalBooksApi.timeline).mockResolvedValue({
      items: [
        {
          id: 'evt-1',
          type: 'PRESCRIPTION',
          title: 'Đơn thuốc ngoại trú',
          occurredAt: '2026-12-15T09:00:00.000Z',
          actorName: 'BS. Nguyễn Minh',
          source: 'DOCTOR_VISIT',
          summary: null,
          attachments: [],
          link: { encounterId: 'enc-100' },
        },
      ],
      nextCursor: null,
    } as any);

    vi.mocked(medicalBooksApi.visit).mockResolvedValue({
      id: 'enc-100',
      encounterType: 'HOME_VISIT',
      encounterStatus: 'COMPLETED',
      scheduledDate: '2026-12-15',
      scheduledTime: '09:00',
      isFinalized: true,
      doctorName: 'BS. Nguyễn Minh',
      patient: { id: 'pat-77', familyId: 'fam-88', fullName: 'Nguyễn Văn An' },
      clinicalExam: { chiefComplaint: 'Ho', icd10Code: 'J00', icd10Diagnosis: 'Viêm mũi họng' },
      prescription: {
        id: 'rx-1',
        prescriptionCode: 'FMD-ADMIN-VISIBLE-01',
        status: 'ISSUED',
        prescribedDate: '2026-12-15',
        details: [
          {
            id: 'd-1',
            medicationName: 'Paracetamol 500mg',
            dosage: '1 viên',
            frequency: '2 lần/ngày',
            durationDays: 3,
            quantity: 6,
            unit: 'Viên',
          },
        ],
      },
      referralOrder: null,
      vitals: null,
      homeMedications: [],
      consultNote: null,
    } as any);

    render(
      <MemberEhrView
        contractId="ctr-99"
        familyId="fam-88"
        memberId="pat-77"
        viewerRole={"ADMIN" as any}
        backHref="/admin/telehealth"
      />,
    );

    expect(doctorsApi.getMyFamilyDetail).not.toHaveBeenCalled();

    const backLink = screen.getByRole('link', { name: /Quay lại/i });
    expect(backLink).toHaveAttribute('href', '/admin/telehealth');

    const nodeTitle = await screen.findByText('Đơn thuốc ngoại trú');
    fireEvent.click(nodeTitle);

    await waitFor(() => {
      expect(screen.getByText('FMD-ADMIN-VISIBLE-01')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Nộp kết quả/i })).not.toBeInTheDocument();
  });
});
