import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorComplaintsView } from '../doctor-complaints-view';
import { reviewsApi, type ComplaintItem } from '@/lib/api';

const mockSearchParams = { current: new URLSearchParams() };
const mockReplace = vi.fn();
const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams.current,
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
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

  it('bấm Gửi giải trình ở hồ sơ cần giải trình thì sang trang chi tiết riêng (không mở popup)', async () => {
    vi.mocked(reviewsApi.listComplaints).mockResolvedValue({
      items: [pendingItem],
      total: 1,
      page: 1,
      limit: 50,
    });

    render(<DoctorComplaintsView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Gia Đình Phản Ánh & Giải Trình/i }),
    );
    expect(await screen.findByText('Cần bác sĩ giải trình')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Gửi giải trình ngay' }));

    expect(mockPush).toHaveBeenCalledWith('/doctor/complaints/doc-c-1');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cho phép Bác sĩ gửi phản ánh hộ gia đình mới và mở hồ sơ đã có phán quyết ở trang riêng', async () => {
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

    render(<DoctorComplaintsView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Phản Ánh Của Bác Sĩ/i }),
    );

    // 1. Gửi phản ánh mới: chuyển sang trang riêng, không popup
    fireEvent.click(
      await screen.findByRole('button', { name: /^Gửi phản ánh$/i }),
    );
    expect(mockPush).toHaveBeenCalledWith('/doctor/complaints/new');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // 2. Hồ sơ đã có phán quyết: mở sang trang chi tiết để xác nhận đóng
    fireEvent.click(
      await screen.findByRole('button', { name: 'Xem kết quả & Xác nhận' }),
    );
    expect(mockPush).toHaveBeenCalledWith('/doctor/complaints/doc-filed-1');
  });

  it('link cũ ?complaintId= tự chuyển sang trang chi tiết riêng', async () => {
    vi.mocked(reviewsApi.listComplaints).mockResolvedValue({
      items: [pendingItem],
      total: 1,
      page: 1,
      limit: 50,
    });
    mockSearchParams.current = new URLSearchParams('complaintId=doc-c-1');

    render(<DoctorComplaintsView />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/doctor/complaints/doc-c-1');
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
