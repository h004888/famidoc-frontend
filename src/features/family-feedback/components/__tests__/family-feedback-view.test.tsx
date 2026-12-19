import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  contractsApi,
  encountersApi,
  reviewsApi,
  supportCasesApi,
  type ComplaintItem,
  type SupportCaseDetail,
} from '@/lib/api';
import { ApiError } from '@/lib/http/errors';
import { FamilyFeedbackView } from '../family-feedback-view';

let query: URLSearchParams;
const mockReplace = vi.fn();
const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => query,
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  usePathname: () => '/family/feedback',
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    contractsApi: {
      ...actual.contractsApi,
      getMedicalContracts: vi.fn(),
    },
    encountersApi: {
      ...actual.encountersApi,
      getFamilyTimetable: vi.fn().mockResolvedValue({ data: [], pagination: { page: 1, pageSize: 50, totalItems: 0, totalPages: 0 } }),
    },
    reviewsApi: {
      ...actual.reviewsApi,
      listComplaints: vi.fn(),
      submitComplaint: vi.fn(),
      getComplaintById: vi.fn(),
      uploadComplaintEvidence: vi.fn(),
      submitFamilyExplanation: vi.fn(),
      confirmCloseComplaint: vi.fn(),
      submitDoctorReview: vi.fn(),
      updateDoctorReview: vi.fn(),
    },
    supportCasesApi: {
      ...actual.supportCasesApi,
      list: vi.fn(),
      detail: vi.fn(),
      createComplaintCase: vi.fn(),
      uploadAttachment: vi.fn(),
    },
  };
});

const contractId = '55555555-5555-4555-8555-555555555555';

const resolvedComplaint: ComplaintItem = {
  id: '99999999-9999-4999-8999-999999999999',
  complaintCode: 'CP20260001',
  contractId,
  complaintCategory: 'UNAUTHORIZED_FEE',
  description: 'Nhân sự yêu cầu thu thêm 150.000đ ngoài phạm vi gói đã ký.',
  status: 'RESOLVED',
  facilityResponse: 'CSYT đã xác minh và chấn chỉnh nhân sự trực tiếp khám.',
  facilityReviewedAt: '2026-11-20T09:00:00Z',
  resolutionOutcome: 'SERVICE_CORRECTION',
  resolutionNotes: 'Admin yêu cầu CSYT bù 01 buổi khám tại nhà cho gia đình.',
  resolvedAt: '2026-11-20T14:00:00Z',
  createdAt: '2026-11-19T08:00:00Z',
  contract: {
    contractNumber: 'HD-4P-2026-0001',
    facility: { facilityName: 'Phòng khám Đa khoa FamiDoc' },
    doctor: { doctorName: 'BS. Nguyễn Văn B' },
  },
};

describe('FamilyFeedbackView — real complaints list, detail & submission', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-22T10:00:00Z'));
    query = new URLSearchParams();
    vi.clearAllMocks();
    vi.mocked(contractsApi.getMedicalContracts).mockResolvedValue([
      {
        id: contractId,
        contractNumber: 'HD-4P-2026-0001',
        status: 'ACTIVE',
        packageId: 'pkg-1',
        packageName: 'Gói Gia Đình An Tâm',
        packagePrice: 3600000,
        durationMonths: 12,
        familyId: 'fam-1',
        familyRepresentativeName: 'Nguyễn Văn A',
        familyRepresentativePhone: '0901234567',
        familyRepresentativeEmail: 'a@famidoc.vn',
        doctorId: 'doc-1',
        doctorName: 'BS. Nguyễn Văn B',
        assignedDoctorId: 'doc-1',
        assignedDoctorName: 'BS. Nguyễn Văn B',
        createdAt: '2026-11-01T00:00:00Z',
        signatures: {},
      },
    ]);
    vi.mocked(reviewsApi.listComplaints).mockResolvedValue({
      items: [resolvedComplaint],
      total: 1,
      page: 1,
      limit: 20,
    });
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValue(resolvedComplaint);
    vi.mocked(supportCasesApi.list).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads real family complaints, displays Vietnamese category & opens detail on its own page', async () => {
    render(<FamilyFeedbackView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Phản Ánh & Sự Cố Dịch Vụ/ }),
    );

    expect(await screen.findByText('CP20260001')).toBeInTheDocument();
    expect(screen.queryByText(/HD-4P-2026-0001/i)).not.toBeInTheDocument();
    expect(
      screen.getByText('Thu thêm phụ phí ngoài hợp đồng'),
    ).toBeInTheDocument();
    expect(screen.getByText('Bù lượt khám hoặc khắc phục sự cố')).toBeInTheDocument();
    expect(
      screen.getByText(/Admin yêu cầu CSYT bù 01 buổi khám tại nhà/),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Xem chi tiết & kết quả' }),
    );

    expect(mockPush).toHaveBeenCalledWith(
      `/family/feedback/complaints/${resolvedComplaint.id}`,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });


  it('bấm "Gửi phản ánh mới" chuyển sang trang tạo phản ánh riêng, không mở popup', async () => {
    render(<FamilyFeedbackView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Phản Ánh & Sự Cố Dịch Vụ/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /Gửi phản ánh mới/ }),
    );

    expect(mockPush).toHaveBeenCalledWith(
      expect.stringContaining('/family/feedback/complaints/new'),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('maps doctorReview from getFamilyTimetable into reviewed vs pending status and 1 / 2 counter', async () => {
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-r1',
          contractId,
          doctorId: 'doc-1',
          scheduledDate: '2026-11-20T00:00:00Z',
          scheduledTime: '09:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'COMPLETED',
          doctor: { id: 'doc-1', doctorName: 'BS. Nguyễn Văn B' },
          patient: { id: 'pat-1', fullName: 'Nguyễn Văn A' },
          doctorReview: {
            id: 'rev-1',
            ratingStars: 5,
            reviewComment: 'Tuyệt vời',
            createdAt: '2026-11-20T10:00:00Z',
          },
        },
        {
          id: 'enc-r2',
          contractId,
          doctorId: 'doc-1',
          scheduledDate: '2026-11-21T00:00:00Z',
          scheduledTime: '14:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'COMPLETED',
          doctor: { id: 'doc-1', doctorName: 'BS. Nguyễn Văn B' },
          patient: { id: 'pat-1', fullName: 'Nguyễn Văn A' },
          doctorReview: null,
        },
      ] as any,
      pagination: { page: 1, pageSize: 50, totalItems: 2, totalPages: 1 },
    });

    render(<FamilyFeedbackView />);

    expect(await screen.findByText(/1\s*\/\s*2/)).toBeInTheDocument();
    expect(screen.getByText(/Tuyệt vời/)).toBeInTheDocument();
  });

  it('cho phép sửa đánh giá từ 5 sao xuống 3 sao qua updateDoctorReview và cập nhật đúng KPI trung bình thật', async () => {
    vi.mocked(encountersApi.getFamilyTimetable).mockResolvedValueOnce({
      data: [
        {
          id: 'enc-edit-1',
          contractId,
          doctorId: 'doc-1',
          scheduledDate: '2026-11-20T00:00:00Z',
          scheduledTime: '09:00',
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          encounterStatus: 'COMPLETED',
          doctor: { id: 'doc-1', doctorName: 'BS. Nguyễn Văn B' },
          patient: { id: 'pat-1', fullName: 'Nguyễn Văn A' },
          doctorReview: {
            id: 'rev-1',
            ratingStars: 5,
            reviewComment: 'Rất tốt ban đầu',
            createdAt: '2026-11-20T10:00:00Z',
          },
        },
      ] as any,
      pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
    });
    vi.mocked(reviewsApi.updateDoctorReview).mockResolvedValueOnce({
      id: 'rev-1',
      ratingStars: 3,
      reviewComment: 'Cần đúng giờ hơn',
    });

    render(<FamilyFeedbackView />);

    expect(await screen.findByText('5.0 / 5.0')).toBeInTheDocument();
    expect(screen.getByText('5/5')).toBeInTheDocument();

    // Tách rõ 2 nút Xem (chế độ chỉ đọc, không có nút sửa) và Sửa (chế độ chỉnh sửa)
    fireEvent.click(screen.getByRole('button', { name: 'Xem' }));
    expect(screen.getByText(/Chi Tiết Đánh Giá:/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chỉnh sửa đánh giá' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));

    fireEvent.click(screen.getByRole('button', { name: 'Sửa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chọn 3 sao chung' }));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Cần đúng giờ hơn' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật đánh giá' }));

    await waitFor(() => {
      expect(reviewsApi.updateDoctorReview).toHaveBeenCalledWith('enc-edit-1', {
        ratingStars: 3,
        reviewComment: 'Cần đúng giờ hơn',
      });
    });
    expect(reviewsApi.submitDoctorReview).not.toHaveBeenCalled();
    expect(await screen.findByText('3.0 / 5.0')).toBeInTheDocument();
    expect(screen.getByText('3/5')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
  });


  it('link cũ ?complaintId= tự chuyển sang trang chi tiết riêng', async () => {
    query = new URLSearchParams(`tab=disputes&complaintId=${resolvedComplaint.id}`);

    render(<FamilyFeedbackView />);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        `/family/feedback/complaints/${resolvedComplaint.id}`,
      );
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('link thông báo ?supportCaseId= chuyển sang trang chi tiết kèm hồ sơ xem xét lại', async () => {
    query = new URLSearchParams('supportCaseId=case-appeal-1');
    vi.mocked(supportCasesApi.detail).mockResolvedValue({
      id: 'case-appeal-1',
      caseType: 'COMPLAINT_APPEAL',
      complaintId: resolvedComplaint.id,
    } as unknown as SupportCaseDetail);

    render(<FamilyFeedbackView />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        `/family/feedback/complaints/${resolvedComplaint.id}?supportCaseId=case-appeal-1`,
      );
    });
  });
});
