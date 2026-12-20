import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { facilityOversightApi, type OversightEncounterDetail } from '@/lib/api/facility-oversight.api';
import { medicalBooksApi } from '@/lib/api/medical-books.api';
import { MemberEhrView } from '@/features/doctor-families';
import { FacilityEncounterDetailView } from '../facility-encounter-detail-view';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/facility/encounters/enc-1',
  useSearchParams: () => new URLSearchParams(),
}));

const sampleDetail: OversightEncounterDetail = {
  id: 'enc-1',
  encounterType: 'HOME_VISIT',
  category: 'PERIODIC_ROUTINE',
  encounterStatus: 'COMPLETED',
  scheduledDate: '2026-12-19',
  scheduledTime: '09:00',
  slotWindow: null,
  doctor: { id: 'doc-1', doctorName: 'BS. Minh', academicTitle: 'ThS.BS' },
  contract: { id: 'ctr-1', contractNumber: 'HD-001' },
  familyId: 'fam-1',
  familyRepresentative: 'Nguyễn Văn A',
  patients: [{ id: 'pat-1', fullName: 'Nguyễn Văn An' }],
  doctorCompletedAt: '2026-12-19T10:00:00.000Z',
  recordState: 'ON_TIME',
  lateCompletionReason: null,
  cancelReason: null,
  prescriptionCount: 1,
  medicalRecordCount: 1,
  consultNoteCount: 0,
  ratingStars: 5,
  complaints: [],
  hasOpenComplaint: false,
  timeline: {
    confirmedAt: '2026-12-18T09:00:00.000Z',
    onTheWayAt: null,
    arrivedAt: null,
    familyConfirmedArrivalAt: null,
    doctorCompletedAt: '2026-12-19T10:00:00.000Z',
  },
  clinicalAccess: {
    requiresReason: false,
    minReasonLength: 10,
    history: [],
  },
  review: null,
};

describe('Task 4 (4A): FacilityEncounterDetailView & MemberEhrView cho HEALTHCARE_FACILITY', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('FacilityEncounterDetailView hiển thị link Hồ sơ EHR cho từng thành viên trỏ tới /facility/families/[contractId]/members/[memberId]', async () => {
    vi.spyOn(facilityOversightApi, 'encounter').mockResolvedValueOnce(sampleDetail);

    render(<FacilityEncounterDetailView encounterId="enc-1" />);

    const ehrLink = await screen.findByRole('link', { name: /Hồ sơ EHR/i });
    expect(ehrLink).toHaveAttribute(
      'href',
      '/facility/families/ctr-1/members/pat-1?familyId=fam-1',
    );
  });

  it('MemberEhrView ở chế độ HEALTHCARE_FACILITY dùng backHref=/facility/encounters và gọi timeline với familyId + contractId', async () => {
    const timelineSpy = vi.spyOn(medicalBooksApi, 'timeline').mockResolvedValueOnce({
      items: [],
      nextCursor: null,
    });

    render(
      <MemberEhrView
        contractId="ctr-1"
        familyId="fam-1"
        memberId="pat-1"
        viewerRole="HEALTHCARE_FACILITY"
        backHref="/facility/encounters"
      />,
    );

    const backLink = await screen.findByRole('link', {
      name: /Quay lại danh sách ca khám/i,
    });
    expect(backLink).toHaveAttribute('href', '/facility/encounters');
    await waitFor(() => {
      expect(timelineSpy).toHaveBeenCalledWith(
        'fam-1',
        'pat-1',
        null,
        expect.any(AbortSignal),
        'ctr-1',
      );
    });
  });
});
