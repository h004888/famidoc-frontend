import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FamilyDoctorReplacementCard } from '../family-doctor-replacement-card';
import { doctorContinuityApi } from '@/lib/api';

describe('FamilyDoctorReplacementCard', () => {
  it('hiển thị tiêu đề "Đề xuất Bác sĩ thay thế" và không chứa phần trong ngoặc Điều 5.2.a', async () => {
    const incidentFixture = {
      id: 'inc-1',
      contractId: 'ctr-1',
      status: 'PENDING_FAMILY_CONSENT',
      reasonCategory: 'PERSONAL_EMERGENCY',
      reasonDetail: 'Bác sĩ có việc gia đình đột xuất',
      createdAt: new Date().toISOString(),
      facility: { id: 'fac-1', facilityName: 'BV Đa khoa A' },
      proposedDoctor: {
        id: 'doc-2',
        doctorName: 'Nguyễn Văn B',
        academicTitle: 'ThS. BS',
        specialty: 'Nội tổng quát',
      },
      affectedEncounters: [],
    };
    vi.spyOn(doctorContinuityApi, 'listIncidents').mockResolvedValueOnce({
      items: [incidentFixture],
      total: 1,
      page: 1,
      limit: 5,
    } as never);
    vi.spyOn(doctorContinuityApi, 'getIncidentDetail').mockResolvedValueOnce(
      incidentFixture as never
    );

    render(<FamilyDoctorReplacementCard contractId="ctr-1" />);

    const heading = await screen.findByRole('heading', {
      name: /Đề xuất Bác sĩ thay thế/i,
    });
    expect(heading).toHaveTextContent('Đề xuất Bác sĩ thay thế');
    expect(heading).not.toHaveTextContent('Điều 5.2.a');
    expect(heading).not.toHaveTextContent('Cần đồng thuận của Gia đình');
  });
});
