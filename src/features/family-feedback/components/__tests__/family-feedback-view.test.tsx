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
vi.mock('next/navigation', () => ({
  useSearchParams: () => query,
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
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
  resolutionNotes: 'Ban quản trị yêu cầu CSYT bù 01 buổi khám tại nhà cho gia đình.',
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

  it('loads real family complaints, displays Vietnamese category & opens detail with facility response and Admin decision', async () => {
    render(<FamilyFeedbackView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Khiếu Nại & Sự Cố Dịch Vụ/ }),
    );

    expect(await screen.findByText('CP20260001')).toBeInTheDocument();
    expect(
      screen.getByText('Thu thêm phụ phí ngoài hợp đồng'),
    ).toBeInTheDocument();
    expect(screen.getByText('Bù lượt khám hoặc khắc phục sự cố')).toBeInTheDocument();
    expect(
      screen.getByText(/Ban quản trị yêu cầu CSYT bù 01 buổi khám tại nhà/),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Xem chi tiết & kết quả' }),
    );

    const dialog = within(await screen.findByRole('dialog'));
    expect(reviewsApi.getComplaintById).toHaveBeenCalledWith(
      resolvedComplaint.id,
    );
    expect(
      await dialog.findByText('CSYT đã xác minh và chấn chỉnh nhân sự trực tiếp khám.'),
    ).toBeInTheDocument();
    expect(
      dialog.getByText(
        'Ban quản trị yêu cầu CSYT bù 01 buổi khám tại nhà cho gia đình.',
      ),
    ).toBeInTheDocument();
  });

  it('validates description length and submits a complaint using exact backend DTO categories', async () => {
    vi.mocked(reviewsApi.submitComplaint).mockResolvedValue({
      ...resolvedComplaint,
      id: '88888888-8888-4888-8888-888888888888',
      complaintCode: 'CP20260002',
      complaintCategory: 'DOCTOR_ABSENT',
      status: 'SUBMITTED',
      facilityResponse: null,
      resolutionOutcome: null,
      resolutionNotes: null,
    });

    render(<FamilyFeedbackView />);
    await waitFor(() => {
      expect(contractsApi.getMedicalContracts).toHaveBeenCalled();
    });

    fireEvent.click(
      await screen.findByRole('button', { name: /Khiếu Nại & Sự Cố Dịch Vụ/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /Gửi khiếu nại mới/ }),
    );
    const dialog = within(await screen.findByRole('dialog'));

    // Chặn mô tả dưới 10 ký tự trước khi gọi API
    fireEvent.change(dialog.getByLabelText(/Mô tả chi tiết sự việc/), {
      target: { value: 'Quá ngắn' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Gửi khiếu nại' }));
    expect(dialog.getByRole('alert')).toHaveTextContent(
      'Mô tả chi tiết sự việc phải từ 10 đến 4000 ký tự.',
    );
    expect(reviewsApi.submitComplaint).not.toHaveBeenCalled();

    // Chọn đúng danh mục backend và nhập mô tả hợp lệ -> gửi API thật
    fireEvent.change(dialog.getByLabelText(/Loại sự cố \/ khiếu nại/), {
      target: { value: 'DOCTOR_ABSENT' },
    });
    fireEvent.change(dialog.getByLabelText(/Mô tả chi tiết sự việc/), {
      target: {
        value: 'Bác sĩ không đến khám theo đúng lịch hẹn sáng ngày 22/11/2026.',
      },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Gửi khiếu nại' }));

    await waitFor(() => {
      expect(reviewsApi.submitComplaint).toHaveBeenCalledWith({
        contractId,
        category: 'DOCTOR_ABSENT',
        description:
          'Bác sĩ không đến khám theo đúng lịch hẹn sáng ngày 22/11/2026.',
      });
    });
  });

  it.each(['new', 'duplicate', 'notification'])('opens the appeal via %s and retains the original decision', async (mode) => {
    const createdAppeal: SupportCaseDetail = {
      id: 'case-appeal-1',
      caseCode: 'XL-11223344',
      caseType: 'COMPLAINT_APPEAL',
      status: 'OPEN',
      familyUserId: 'fam-user-1',
      contractId,
      complaintId: resolvedComplaint.id,
      invoiceId: null,
      transactionId: null,
      contextSnapshot: {},
      resolutionSummary: null,
      resolvedAt: null,
      resolvedBy: null,
      createdAt: '2026-11-22T10:00:00Z',
      updatedAt: '2026-11-22T10:00:00Z',
      familyUser: {
        id: 'fam-user-1',
        fullName: 'Nguyễn Văn A',
        phone: '0901234567',
      },
      contract: {
        id: contractId,
        contractNumber: 'HD-4P-2026-0001',
        contractStatus: 'ACTIVE',
        facilityName: 'Phòng khám Đa khoa FamiDoc',
        doctorName: 'BS. Nguyễn Văn B',
        packageName: 'Gói Gia Đình An Tâm',
      },
      complaint: null,
      invoice: null,
      relatedTransactions: [],
      familyCanReply: true,
      remainingFamilyMessages: 1,
      messages: [
        {
          id: 'msg-appeal-1',
          caseId: 'case-appeal-1',
          senderUserId: 'fam-user-1',
          senderRole: 'FAMILY_REP',
          senderName: 'Nguyễn Văn A',
          body: 'Gia đình đề nghị xem xét lại vì có hóa đơn thu phụ phí đính kèm.',
          attachmentKeys: [],
          createdAt: '2026-11-22T10:00:00Z',
        },
      ],
    };
    vi.mocked(supportCasesApi.detail).mockResolvedValue(createdAppeal);
    if (mode === 'notification') {
      query = new URLSearchParams('supportCaseId=' + createdAppeal.id);
      render(<FamilyFeedbackView />);
      const dialog = within(await screen.findByRole('dialog'));
      expect(await dialog.findByText('XL-11223344')).toBeInTheDocument();
      expect(dialog.getByText(resolvedComplaint.resolutionNotes!)).toBeInTheDocument();
      expect(supportCasesApi.detail).toHaveBeenCalledWith(createdAppeal.id);
      return;
    }
    if (mode === 'duplicate') {
      vi.mocked(supportCasesApi.createComplaintCase).mockRejectedValueOnce(
        new ApiError('Khiếu nại đã có hồ sơ xem xét lại', 409, {
          error: { existingCaseId: createdAppeal.id },
        }),
      );
    } else {
      vi.mocked(supportCasesApi.createComplaintCase).mockResolvedValue(createdAppeal);
    }

    render(<FamilyFeedbackView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Khiếu Nại & Sự Cố Dịch Vụ/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Xem chi tiết & kết quả' }),
    );

    const dialog = within(await screen.findByRole('dialog'));
    const appealBtn = await dialog.findByRole('button', {
      name: /Yêu cầu xem xét lại/,
    });
    expect(
      dialog.getByRole('button', { name: /Gửi câu hỏi/ }),
    ).toBeInTheDocument();

    fireEvent.click(appealBtn);
    fireEvent.change(
      dialog.getByLabelText(/Lý do chưa đồng ý với kết quả xử lý/),
      {
        target: {
          value: 'Gia đình đề nghị xem xét lại vì có hóa đơn thu phụ phí đính kèm.',
        },
      },
    );
    fireEvent.click(
      dialog.getByRole('button', { name: 'Gửi yêu cầu xem xét lại' }),
    );

    await waitFor(() => {
      expect(supportCasesApi.createComplaintCase).toHaveBeenCalledWith({
        complaintId: resolvedComplaint.id,
        mode: 'APPEAL',
        message:
          'Gia đình đề nghị xem xét lại vì có hóa đơn thu phụ phí đính kèm.',
      });
    });

    expect(await dialog.findByText('XL-11223344')).toBeInTheDocument();
    if (mode === 'duplicate') {
      expect(supportCasesApi.detail).toHaveBeenCalledWith(createdAppeal.id);
    }
    // Phán quyết gốc của Admin vẫn hiển thị nguyên vẹn
    expect(
      dialog.getByText(
        'Ban quản trị yêu cầu CSYT bù 01 buổi khám tại nhà cho gia đình.',
      ),
    ).toBeInTheDocument();
  });

  it('hides the appeal button when more than 7 days have passed since resolvedAt', async () => {
    vi.setSystemTime(new Date('2026-11-28T10:00:00Z'));

    render(<FamilyFeedbackView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Khiếu Nại & Sự Cố Dịch Vụ/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Xem chi tiết & kết quả' }),
    );

    const dialog = within(await screen.findByRole('dialog'));
    expect(
      await dialog.findByRole('button', { name: /Gửi câu hỏi/ }),
    ).toBeInTheDocument();
    expect(
      dialog.queryByRole('button', { name: /Yêu cầu xem xét lại/ }),
    ).not.toBeInTheDocument();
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

  it('hiển thị bằng chứng gốc trong modal chi tiết và cho phép đính kèm nhiều tệp khi gửi câu hỏi', async () => {
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValueOnce({
      ...resolvedComplaint,
      evidenceAttachments: ['fam-1/complaints/bang-chung-goc.jpg'],
    });
    vi.mocked(supportCasesApi.uploadAttachment)
      .mockResolvedValueOnce({ attachmentKey: 'fam-1/support-cases/file-1.png' })
      .mockResolvedValueOnce({ attachmentKey: 'fam-1/support-cases/file-2.pdf' });
    vi.mocked(supportCasesApi.createComplaintCase).mockResolvedValueOnce({
      id: 'case-question-1',
      caseCode: 'CH-11223344',
      caseType: 'COMPLAINT_QUESTION',
      status: 'OPEN',
      familyUserId: 'fam-user-1',
      contractId,
      complaintId: resolvedComplaint.id,
      invoiceId: null,
      transactionId: null,
      contextSnapshot: {},
      resolutionSummary: null,
      resolvedAt: null,
      resolvedBy: null,
      createdAt: '2026-11-22T10:00:00Z',
      updatedAt: '2026-11-22T10:00:00Z',
      familyUser: {
        id: 'fam-user-1',
        fullName: 'Nguyễn Văn A',
        phone: '0901234567',
      },
      contract: {
        id: contractId,
        contractNumber: 'HD-4P-2026-0001',
        contractStatus: 'ACTIVE',
        facilityName: 'Phòng khám Đa khoa FamiDoc',
        doctorName: 'BS. Nguyễn Văn B',
        packageName: 'Gói Gia Đình An Tâm',
      },
      complaint: null,
      invoice: null,
      relatedTransactions: [],
      familyCanReply: true,
      remainingFamilyMessages: 1,
      messages: [
        {
          id: 'msg-question-1',
          caseId: 'case-question-1',
          senderUserId: 'fam-user-1',
          senderRole: 'FAMILY_REP',
          senderName: 'Nguyễn Văn A',
          body: 'Tôi muốn xác minh lại là bác sĩ hôm đó không đến khám.',
          attachmentKeys: [
            'fam-1/support-cases/file-1.png',
            'fam-1/support-cases/file-2.pdf',
          ],
          createdAt: '2026-11-22T10:00:00Z',
        },
      ],
    });

    render(<FamilyFeedbackView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Khiếu Nại & Sự Cố Dịch Vụ/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Xem chi tiết & kết quả' }),
    );

    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('bang-chung-goc.jpg')).toBeInTheDocument();

    fireEvent.click(dialog.getByRole('button', { name: /Gửi câu hỏi/ }));
    fireEvent.change(dialog.getByLabelText(/Câu hỏi gửi Ban quản trị/), {
      target: { value: 'Tôi muốn xác minh lại là bác sĩ hôm đó không đến khám.' },
    });

    const input = document.getElementById(
      'complaint-support-attachment',
    ) as HTMLInputElement;
    const file1 = new File(['png-bytes'], 'anh-1.png', { type: 'image/png' });
    const file2 = new File(['pdf-bytes'], 'bien-lai.pdf', {
      type: 'application/pdf',
    });

    fireEvent.change(input, { target: { files: [file1, file2] } });
    expect(dialog.getByText('anh-1.png')).toBeInTheDocument();
    expect(dialog.getByText('bien-lai.pdf')).toBeInTheDocument();

    // Xóa anh-1.png rồi chọn lại vẫn phải hoạt động
    fireEvent.click(
      dialog.getByRole('button', { name: 'Xóa tệp đính kèm anh-1.png' }),
    );
    expect(dialog.queryByText('anh-1.png')).not.toBeInTheDocument();
    fireEvent.change(input, { target: { files: [file1] } });
    expect(dialog.getByText('anh-1.png')).toBeInTheDocument();

    fireEvent.click(
      dialog.getAllByRole('button', { name: 'Gửi câu hỏi' }).at(-1)!,
    );

    await waitFor(() => {
      expect(supportCasesApi.uploadAttachment).toHaveBeenCalledTimes(2);
      expect(supportCasesApi.createComplaintCase).toHaveBeenCalledWith({
        complaintId: resolvedComplaint.id,
        mode: 'QUESTION',
        message: 'Tôi muốn xác minh lại là bác sĩ hôm đó không đến khám.',
        attachmentKeys: [
          'fam-1/support-cases/file-1.png',
          'fam-1/support-cases/file-2.pdf',
        ],
      });
    });
  });

  it('cho phép chọn tối đa 5 ảnh bằng chứng khi tạo khiếu nại mới và chặn nếu chọn quá 5 tệp', async () => {
    vi.mocked(reviewsApi.uploadComplaintEvidence)
      .mockResolvedValueOnce({ evidenceKey: 'fam-1/complaints/a1.png' })
      .mockResolvedValueOnce({ evidenceKey: 'fam-1/complaints/a2.png' });
    vi.mocked(reviewsApi.submitComplaint).mockResolvedValueOnce({
      ...resolvedComplaint,
      id: 'new-multi-1',
      complaintCode: 'CP-NGUYENVANA-002',
    });

    render(<FamilyFeedbackView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Khiếu Nại & Sự Cố Dịch Vụ/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Gửi khiếu nại mới' }),
    );

    const dialog = within(await screen.findByRole('dialog'));
    const input = document.getElementById(
      'dispute-evidence-upload',
    ) as HTMLInputElement;

    const sixFiles = Array.from({ length: 6 }, (_, idx) =>
      new File(['img'], `anh-${idx + 1}.png`, { type: 'image/png' }),
    );
    fireEvent.change(input, { target: { files: sixFiles } });
    expect(
      dialog.getByText(/Chỉ được đính kèm tối đa 5 ảnh\/tệp bằng chứng\./),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { files: sixFiles.slice(0, 2) } });
    expect(dialog.getByText('2/5')).toBeInTheDocument();
    expect(dialog.getByText('anh-1.png')).toBeInTheDocument();
    expect(dialog.getByText('anh-2.png')).toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText(/Mô tả chi tiết sự việc/), {
      target: {
        value: 'Bác sĩ không đến đúng hẹn và gia đình có 2 ảnh chụp màn hình.',
      },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Gửi khiếu nại' }));

    await waitFor(() => {
      expect(reviewsApi.uploadComplaintEvidence).toHaveBeenCalledTimes(2);
      expect(reviewsApi.submitComplaint).toHaveBeenCalledWith({
        contractId,
        category: 'DOCTOR_ABSENT',
        description:
          'Bác sĩ không đến đúng hẹn và gia đình có 2 ảnh chụp màn hình.',
        evidenceKeys: ['fam-1/complaints/a1.png', 'fam-1/complaints/a2.png'],
      });
    });
  });

  it('cho phép Gia đình bấm Đồng ý kết quả & Đóng hồ sơ khi đã có phán quyết RESOLVED', async () => {
    vi.mocked(reviewsApi.confirmCloseComplaint).mockResolvedValueOnce({
      ...resolvedComplaint,
      status: 'CLOSED',
    });

    render(<FamilyFeedbackView />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Khiếu Nại & Sự Cố Dịch Vụ/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Xem chi tiết & kết quả' }),
    );

    const dialog = within(await screen.findByRole('dialog'));
    const confirmBtn = await dialog.findByRole('button', {
      name: /Đồng ý kết quả & Đóng hồ sơ/i,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(reviewsApi.confirmCloseComplaint).toHaveBeenCalledWith(
        resolvedComplaint.id,
      );
    });
  });

  it('cho phép Gia đình gửi giải trình trực tiếp khi nhận phản ánh từ Bác sĩ ở trạng thái INVESTIGATING', async () => {
    const doctorFiled: ComplaintItem = {
      ...resolvedComplaint,
      id: 'doc-filed-fam-view',
      complaintCode: 'CP-BS-001',
      complaintCategory: 'FAMILY_UNCOOPERATIVE',
      status: 'INVESTIGATING',
      resolutionNotes: null,
      resolutionOutcome: null,
      resolvedAt: null,
      complainantUser: { fullName: 'BS. Nguyễn Văn B', role: 'DOCTOR' },
    };
    vi.mocked(reviewsApi.listComplaints).mockResolvedValue({
      items: [doctorFiled],
      total: 1,
      page: 1,
      limit: 10,
    });
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValue(doctorFiled);
    vi.mocked(reviewsApi.submitFamilyExplanation).mockResolvedValueOnce({
      ...doctorFiled,
      familyResponse: 'Gia đình bận đi cấp cứu người thân nên không kịp mở cửa.',
      familyRespondedAt: '2026-12-08T09:15:00Z',
    });

    render(<FamilyFeedbackView />);

    expect(
      await screen.findByText(/Bạn có 1 phản ánh từ Bác sĩ đang chờ gia đình gửi giải trình/i),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Phản Ánh Từ Bác Sĩ & Giải Trình/ }),
    );
    expect(await screen.findByText('Phản ánh từ bác sĩ')).toBeInTheDocument();
    expect(screen.getByText('Cần gia đình giải trình')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xem & Gửi giải trình' }));

    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(
      await dialog.findByLabelText(/Nội dung giải trình gửi Ban quản trị/i),
      {
        target: {
          value: 'Gia đình bận đi cấp cứu người thân nên không kịp mở cửa.',
        },
      },
    );
    fireEvent.click(
      dialog.getByRole('button', { name: 'Gửi giải trình cho Ban quản trị' }),
    );

    await waitFor(() => {
      expect(reviewsApi.submitFamilyExplanation).toHaveBeenCalledWith(
        'doc-filed-fam-view',
        {
          notes: 'Gia đình bận đi cấp cứu người thân nên không kịp mở cửa.',
          evidenceKeys: undefined,
        },
      );
    });
  });

  it('tự động mở chi tiết khiếu nại từ ?tab=disputes&complaintId= và xử lý an toàn khi 404', async () => {
    query = new URLSearchParams(`tab=disputes&complaintId=${resolvedComplaint.id}`);
    vi.mocked(reviewsApi.listComplaints).mockResolvedValue({
      items: [resolvedComplaint],
      total: 1,
      page: 1,
      limit: 50,
    });
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValue(resolvedComplaint);
    vi.mocked(supportCasesApi.list).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 10,
    });

    const { unmount } = render(<FamilyFeedbackView />);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(resolvedComplaint.description);
    expect(reviewsApi.getComplaintById).toHaveBeenCalledWith(resolvedComplaint.id);
    unmount();

    // Khi bản ghi cũ không tìm thấy -> xóa complaintId khỏi URL, không mở modal lỗi chặn màn hình
    query = new URLSearchParams('tab=disputes&complaintId=legacy-id');
    vi.mocked(reviewsApi.getComplaintById).mockRejectedValueOnce(new Error('Not found'));
    mockReplace.mockClear();

    render(<FamilyFeedbackView />);
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/family/feedback?tab=disputes', {
        scroll: false,
      });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
