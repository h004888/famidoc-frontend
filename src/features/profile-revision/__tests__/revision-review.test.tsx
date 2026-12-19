import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { getNotificationDetailHref } from '@/features/notifications/hooks/notification-detail-links';
import { profileApi, type ProfileRevisionDto } from '@/lib/api/profile.api';
import { RevisionReviewTabs } from '../components/revision-review-tabs';

vi.mock('@/lib/api/profile.api', () => ({
  profileApi: {
    listDoctorRevisions: vi.fn(),
    listAdminRevisions: vi.fn(),
    reviewDoctorRevision: vi.fn(),
    reviewAdminRevision: vi.fn(),
    fetchFileBlobUrl: vi.fn(),
  },
}));

const item: ProfileRevisionDto = {
  id: 'rev-1',
  subjectType: 'DOCTOR',
  subjectId: 'doc-1',
  subjectName: 'BS. Trần An',
  status: 'PENDING_FACILITY_REVIEW',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  changes: [
    {
      field: 'credentials.DEGREE',
      label: 'Bằng tốt nghiệp',
      currentValue: 'Số DEG-001',
      proposedValue: 'Số DEG-002',
      files: [
        { id: 'f1', fileName: 'bang-moi.pdf', mimeType: 'application/pdf', size: 1, fileUrl: '/api/v1/profile-revisions/rev-1/files/f1' },
      ],
    },
  ],
};
const page = { items: [item], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } };

describe('Duyệt bản chỉnh sửa hồ sơ', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/');
    vi.mocked(profileApi.listDoctorRevisions).mockResolvedValue(page);
    vi.mocked(profileApi.listAdminRevisions).mockResolvedValue(page);
  });

  it('CSYT: mở tab, so sánh cũ/mới, xem tệp và duyệt', async () => {
    vi.mocked(profileApi.fetchFileBlobUrl).mockResolvedValue('blob:x');
    vi.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <RevisionReviewTabs listLabel="Đội ngũ" scope={{ reviewer: 'facility' }}>
        <p>DANH SÁCH</p>
      </RevisionReviewTabs>,
    );
    expect(screen.getByText('DANH SÁCH')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Bản chỉnh sửa hồ sơ/i }));
    expect(await screen.findByText('Số DEG-002')).toBeInTheDocument();
    expect(screen.getByText('Số DEG-001')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tệp đề xuất: bang-moi.pdf' }));
    await waitFor(() =>
      expect(profileApi.fetchFileBlobUrl).toHaveBeenCalledWith('/api/v1/profile-revisions/rev-1/files/f1'),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Đóng' }));

    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận duyệt' }));
    await waitFor(() =>
      expect(profileApi.reviewDoctorRevision).toHaveBeenCalledWith('rev-1', { approved: true }),
    );
  });

  it('Admin: deep link mở đúng tab, từ chối bắt buộc lý do', async () => {
    window.history.replaceState({}, '', '/admin/facilities?tab=revisions');
    render(
      <RevisionReviewTabs listLabel="CSYT" scope={{ reviewer: 'admin', subjectType: 'FACILITY' }}>
        <p>DANH SÁCH</p>
      </RevisionReviewTabs>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối' }));
    expect(profileApi.listAdminRevisions).toHaveBeenCalledWith({ subjectType: 'FACILITY', page: 1 });

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }));
    expect(screen.getByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument();
    expect(profileApi.reviewAdminRevision).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Lý do từ chối'), { target: { value: 'Thiếu dấu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }));
    await waitFor(() =>
      expect(profileApi.reviewAdminRevision).toHaveBeenCalledWith('rev-1', {
        approved: false,
        rejectionReason: 'Thiếu dấu',
      }),
    );
  });

  it('thông báo dẫn tới đúng trang', () => {
    const href = (role: 'family' | 'facility' | 'doctor' | 'admin', type: string) =>
      getNotificationDetailHref(role, { type, referenceId: 'id-1' }, null);

    expect(href('facility', 'DOCTOR_REVISION_SUBMITTED')).toBe('/facility/doctors?tab=revisions');
    expect(href('admin', 'DOCTOR_REVISION_SUBMITTED')).toBe('/admin/doctors?tab=revisions');
    expect(href('admin', 'FACILITY_REVISION_SUBMITTED')).toBe('/admin/facilities?tab=revisions');
    expect(href('doctor', 'PROFILE_REVISION_APPROVED')).toBe('/doctor/profile');
    expect(href('facility', 'PROFILE_REVISION_REJECTED')).toBe('/facility/legal-profile');
    expect(href('family', 'CARE_DOCTOR_PROFILE_UPDATED')).toBe('/family/subscription/id-1');
  });
});
