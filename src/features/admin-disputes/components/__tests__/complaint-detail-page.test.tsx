import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminApi, type AdminComplaintDetail } from '@/lib/api/admin.api';
import { ComplaintDetailPage } from '../complaint-detail-page';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: mockPush }),
  usePathname: () => '/facility/complaints/fac-1',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/api/admin.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/admin.api')>()),
  adminApi: {
    complaint: vi.fn(),
    updateComplaint: vi.fn(),
    downloadComplaintEvidenceBlob: vi.fn(),
    uploadComplaintEvidence: vi.fn(),
    postComplaintMessage: vi.fn(),
  },
}));

const detail = {
  id: 'fac-1',
  complaintCode: 'CP-FAC-001',
  complaintCategory: 'DOCTOR_ABSENT',
  description: 'Gia đình phản ánh bác sĩ vắng mặt.',
  status: 'INVESTIGATING',
  createdAt: '2026-12-08T06:50:00Z',
  facilityResponse: null,
  facilityReviewedAt: null,
  contract: {
    contractNumber: 'CTR-FAC-001',
    facility: { facilityName: 'BV Ánh Dương' },
    doctor: { doctorName: 'BS. Nguyễn Văn B' },
  },
} as unknown as AdminComplaintDetail;

describe('ComplaintDetailPage (CSYT)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(adminApi.complaint).mockResolvedValue(detail);
  });

  it('mở hồ sơ ở trang riêng (không popup) và cho CSYT viết biên bản xác minh', async () => {
    vi.mocked(adminApi.updateComplaint).mockResolvedValue(detail as never);

    render(<ComplaintDetailPage complaintId="fac-1" facility backHref="/facility/complaints" />);

    expect(await screen.findByText('CP-FAC-001')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(adminApi.complaint).toHaveBeenCalledWith('fac-1');
    expect(screen.getAllByRole('link', { name: /Quay lại danh sách phản ánh/i })[0]).toHaveAttribute(
      'href',
      '/facility/complaints',
    );
    const notes = await screen.findByLabelText(/Báo cáo kết quả xác minh lâm sàng/i);
    // Ở chế độ CSYT: không có nút giải quyết của Admin
    expect(screen.queryByRole('button', { name: /Gửi kết quả giải quyết/i })).not.toBeInTheDocument();

    fireEvent.change(notes, {
      target: { value: 'Đã kiểm tra hồ sơ và xác nhận bác sĩ có lý do chính đáng.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi kết quả xác minh' }));

    await waitFor(() => {
      expect(adminApi.updateComplaint).toHaveBeenCalledWith('fac-1', {
        action: 'FACILITY_RESPONSE',
        notes: 'Đã kiểm tra hồ sơ và xác nhận bác sĩ có lý do chính đáng.',
      });
    });
  });

  it('nút Quay lại danh sách đưa về trang danh sách', async () => {
    render(<ComplaintDetailPage complaintId="fac-1" facility backHref="/facility/complaints" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Quay lại danh sách' }));
    expect(mockPush).toHaveBeenCalledWith('/facility/complaints');
  });

  it('báo lỗi khi không tải được hồ sơ', async () => {
    vi.mocked(adminApi.complaint).mockRejectedValue(new Error('Không tìm thấy phản ánh'));

    render(<ComplaintDetailPage complaintId="missing" facility backHref="/facility/complaints" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy phản ánh');
  });
});
