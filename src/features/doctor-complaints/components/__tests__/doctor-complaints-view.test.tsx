import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorComplaintsView } from '../doctor-complaints-view';
import { reviewsApi, type ComplaintItem } from '@/lib/api';

const mockSearchParams = { current: new URLSearchParams() };
const mockReplace = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams.current,
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => '/doctor/complaints',
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    contractsApi: {
      ...actual.contractsApi,
      getMedicalContracts: vi.fn().mockResolvedValue([
        {
          id: 'contract-1',
          contractNumber: 'HD-2026-001',
          status: 'ACTIVE',
          rawContractStatus: 'ACTIVE',
          familyRepresentativeName: 'Gia đình Nguyễn Văn A',
        },
      ]),
    },
    reviewsApi: {
      ...actual.reviewsApi,
      listComplaints: vi.fn(),
      getComplaintById: vi.fn(),
      uploadComplaintEvidence: vi.fn(),
      submitComplaint: vi.fn(),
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

describe('DoctorComplaintsView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams.current = new URLSearchParams();
  });

  it('hiển thị hồ sơ cần bác sĩ giải trình và cho gửi giải trình kèm ảnh bằng chứng', async () => {
    vi.mocked(reviewsApi.listComplaints).mockResolvedValue({
      items: [pendingItem],
      total: 1,
      page: 1,
      limit: 50,
    });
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

    render(<DoctorComplaintsView />);

    // Chuyển sang tab Gia Đình Phản Ánh & Giải Trình
    fireEvent.click(
      await screen.findByRole('button', { name: /Gia Đình Phản Ánh & Giải Trình/i }),
    );

    expect(await screen.findByText('Cần bác sĩ giải trình')).toBeInTheDocument();
    // Nút Gửi giải trình nằm ngay thanh thao tác phía dưới cạnh Làm mới
    fireEvent.click(screen.getByRole('button', { name: 'Gửi giải trình' }));

    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(
      dialog.getByLabelText(/Nội dung giải trình gửi Cơ sở y tế/i),
      {
        target: {
          value: 'Bác sĩ đã đến đúng giờ và gọi 3 cuộc nhưng gia đình không nghe máy.',
        },
      },
    );

    const input = document.getElementById(
      'doctor-explanation-files',
    ) as HTMLInputElement;
    const proof = new File(['png'], 'check-in.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [proof] } });
    expect(dialog.getByText('check-in.png')).toBeInTheDocument();

    fireEvent.click(dialog.getByRole('button', { name: 'Gửi giải trình' }));

    await waitFor(() => {
      expect(reviewsApi.uploadComplaintEvidence).toHaveBeenCalledTimes(1);
      expect(reviewsApi.submitDoctorExplanation).toHaveBeenCalledWith('doc-c-1', {
        notes: 'Bác sĩ đã đến đúng giờ và gọi 3 cuộc nhưng gia đình không nghe máy.',
        evidenceKeys: ['doc-1/complaints/check-in.png'],
      });
    });

    expect(await dialog.findByText('Bác sĩ đã gửi giải trình')).toBeInTheDocument();
  });

  it('cho phép Bác sĩ gửi phản ánh hộ gia đình mới và xác nhận đóng hồ sơ đã có phán quyết', async () => {
    const resolvedDoctorComplaint: ComplaintItem = {
      ...pendingItem,
      id: 'doc-filed-1',
      complaintCategory: 'FAMILY_UNCOOPERATIVE',
      status: 'RESOLVED',
      complainantUser: { fullName: 'BS. Nguyễn Văn B', role: 'DOCTOR' },
      resolutionOutcome: 'WARNING',
      resolutionNotes: 'Ban quản trị đã nhắc nhở hộ gia đình phối hợp đúng lịch hẹn.',
    };
    vi.mocked(reviewsApi.listComplaints).mockResolvedValue({
      items: [resolvedDoctorComplaint],
      total: 1,
      page: 1,
      limit: 50,
    });
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValue(resolvedDoctorComplaint);
    vi.mocked(reviewsApi.submitComplaint).mockResolvedValueOnce(resolvedDoctorComplaint);
    vi.mocked(reviewsApi.confirmCloseComplaint).mockResolvedValueOnce({
      ...resolvedDoctorComplaint,
      status: 'CLOSED',
    });

    render(<DoctorComplaintsView />);

    // Tab đầu tiên là Phản Ánh Của Bác Sĩ
    fireEvent.click(
      await screen.findByRole('button', { name: /Phản Ánh Của Bác Sĩ/i }),
    );

    // 1. Tạo phản ánh mới từ Bác sĩ
    fireEvent.click(
      await screen.findByRole('button', { name: /Gửi phản ánh hộ gia đình/i }),
    );
    const createDialog = within(await screen.findByRole('dialog'));
    fireEvent.change(createDialog.getByLabelText(/Mô tả chi tiết sự việc/i), {
      target: {
        value: 'Gia đình không mở cửa và không nghe máy dù đã xác nhận lịch khám trước đó.',
      },
    });
    fireEvent.click(createDialog.getByRole('button', { name: 'Gửi phản ánh' }));

    await waitFor(() => {
      expect(reviewsApi.submitComplaint).toHaveBeenCalledWith({
        contractId: 'contract-1',
        category: 'FAMILY_UNCOOPERATIVE',
        description:
          'Gia đình không mở cửa và không nghe máy dù đã xác nhận lịch khám trước đó.',
      });
    });

    // 2. Xác nhận đóng hồ sơ bác sĩ đã gửi khi có phán quyết
    fireEvent.click(
      await screen.findByRole('button', { name: 'Xem kết quả & Xác nhận' }),
    );
    const detailDialog = within(await screen.findByRole('dialog'));
    fireEvent.click(
      await detailDialog.findByRole('button', {
        name: /Đồng ý kết quả & Đóng hồ sơ/i,
      }),
    );

    await waitFor(() => {
      expect(reviewsApi.confirmCloseComplaint).toHaveBeenCalledWith('doc-filed-1');
    });
  });

  it('tự động mở chi tiết hồ sơ khiếu nại từ ?complaintId= và xử lý an toàn khi 404', async () => {
    vi.mocked(reviewsApi.listComplaints).mockResolvedValue({
      items: [pendingItem],
      total: 1,
      page: 1,
      limit: 50,
    });
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValueOnce(pendingItem);
    mockSearchParams.current = new URLSearchParams('complaintId=doc-c-1');

    const { unmount } = render(<DoctorComplaintsView />);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Gia đình phản ánh bác sĩ không đến đúng khung giờ.');
    expect(reviewsApi.getComplaintById).toHaveBeenCalledWith('doc-c-1');
    unmount();

    // Khi bản ghi cũ không tìm thấy (404) -> không crash, xóa complaintId khỏi URL
    vi.mocked(reviewsApi.getComplaintById).mockRejectedValueOnce(new Error('Not found'));
    mockSearchParams.current = new URLSearchParams('complaintId=legacy-contract-id');
    mockReplace.mockClear();

    render(<DoctorComplaintsView />);
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/doctor/complaints', { scroll: false });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
