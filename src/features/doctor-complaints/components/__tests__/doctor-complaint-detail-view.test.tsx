import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorComplaintDetailView } from '../doctor-complaint-detail-view';
import { reviewsApi, type ComplaintItem } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/doctor/complaints/doc-c-1',
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    reviewsApi: {
      ...actual.reviewsApi,
      getComplaintById: vi.fn(),
      uploadComplaintEvidence: vi.fn(),
      submitDoctorExplanation: vi.fn(),
      confirmCloseComplaint: vi.fn(),
    },
  };
});

const pendingItem: ComplaintItem = {
  id: 'doc-c-1',
  complaintCode: 'CP-NGUYENVANA-001',
  contractId: 'contract-1',
  complaintCategory: 'DOCTOR_ABSENT',
  description: 'Gia đình phản ánh bác sĩ không đến đúng khung giờ.',
  evidenceAttachments: ['fam-1/complaints/anh-gia-dinh.png'],
  status: 'INVESTIGATING',
  doctorResponse: null,
  doctorRespondedAt: null,
  createdAt: '2026-12-08T06:50:00Z',
  complainantUser: { fullName: 'Nguyễn Văn A' },
  contract: {
    contractNumber: 'HD-2026-001',
    facility: { facilityName: 'Phòng khám FamiDoc' },
    doctor: { doctorName: 'BS. Nguyễn Văn B' },
  },
};

describe('DoctorComplaintDetailView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hiển thị hồ sơ ở trang riêng và cho gửi giải trình kèm ảnh bằng chứng', async () => {
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValue(pendingItem);
    vi.mocked(reviewsApi.uploadComplaintEvidence).mockResolvedValueOnce({
      evidenceKey: 'doc-1/complaints/check-in.png',
    });
    vi.mocked(reviewsApi.submitDoctorExplanation).mockResolvedValueOnce({
      ...pendingItem,
      doctorResponse: 'Bác sĩ đã đến đúng giờ và gọi 3 cuộc nhưng gia đình không nghe máy.',
      doctorEvidenceAttachments: ['doc-1/complaints/check-in.png'],
      doctorRespondedAt: '2026-12-08T07:30:00Z',
    });

    render(<DoctorComplaintDetailView complaintId="doc-c-1" />);

    expect(
      await screen.findByText('Gia đình phản ánh bác sĩ không đến đúng khung giờ.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(reviewsApi.getComplaintById).toHaveBeenCalledWith('doc-c-1');
    expect(
      screen.getByRole('link', { name: /Quay lại danh sách phản ánh/i }),
    ).toHaveAttribute('href', '/doctor/complaints');

    fireEvent.change(screen.getByLabelText(/Nội dung giải trình/i), {
      target: {
        value: 'Bác sĩ đã đến đúng giờ và gọi 3 cuộc nhưng gia đình không nghe máy.',
      },
    });

    const input = document.getElementById('doctor-explanation-files') as HTMLInputElement;
    const proof = new File(['png'], 'check-in.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [proof] } });
    expect(screen.getByText('check-in.png')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Gửi giải trình' }));

    await waitFor(() => {
      expect(reviewsApi.uploadComplaintEvidence).toHaveBeenCalledTimes(1);
      expect(reviewsApi.submitDoctorExplanation).toHaveBeenCalledWith('doc-c-1', {
        notes: 'Bác sĩ đã đến đúng giờ và gọi 3 cuộc nhưng gia đình không nghe máy.',
        evidenceKeys: ['doc-1/complaints/check-in.png'],
      });
    });

    expect(await screen.findByText('Bác sĩ đã gửi giải trình')).toBeInTheDocument();
  });

  it('chặn gửi giải trình quá ngắn', async () => {
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValue(pendingItem);
    render(<DoctorComplaintDetailView complaintId="doc-c-1" />);

    await screen.findByLabelText(/Nội dung giải trình/i);
    fireEvent.change(screen.getByLabelText(/Nội dung giải trình/i), {
      target: { value: 'ngắn' },
    });
    expect(screen.getByRole('button', { name: 'Gửi giải trình' })).toBeDisabled();
    expect(reviewsApi.submitDoctorExplanation).not.toHaveBeenCalled();
  });

  it('cho Bác sĩ xác nhận đóng hồ sơ do mình gửi khi đã có phán quyết', async () => {
    const resolved: ComplaintItem = {
      ...pendingItem,
      id: 'doc-filed-1',
      complaintCategory: 'FAMILY_UNCOOPERATIVE',
      status: 'RESOLVED',
      complainantUser: { fullName: 'BS. Nguyễn Văn B', role: 'DOCTOR' },
      resolutionOutcome: 'WARNING',
      resolutionNotes: 'Ban quản trị đã nhắc nhở hộ gia đình phối hợp đúng lịch hẹn.',
    };
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValue(resolved);
    vi.mocked(reviewsApi.confirmCloseComplaint).mockResolvedValueOnce({
      ...resolved,
      status: 'CLOSED',
    });

    render(<DoctorComplaintDetailView complaintId="doc-filed-1" />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Đồng ý kết quả & Đóng hồ sơ/i }),
    );
    await waitFor(() => {
      expect(reviewsApi.confirmCloseComplaint).toHaveBeenCalledWith('doc-filed-1');
    });
  });

  it('báo lỗi rõ ràng khi không tìm thấy hồ sơ', async () => {
    vi.mocked(reviewsApi.getComplaintById).mockRejectedValueOnce(new Error('Not found'));
    render(<DoctorComplaintDetailView complaintId="legacy-id" />);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Về danh sách phản ánh/i })).toHaveAttribute(
      'href',
      '/doctor/complaints',
    );
  });
});
