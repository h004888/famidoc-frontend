import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  reviewsApi,
  supportCasesApi,
  type ComplaintItem,
  type SupportCaseDetail,
} from '@/lib/api';
import { ApiError } from '@/lib/http/errors';
import { FamilyComplaintDetailView } from '../family-complaint-detail-view';

let query: URLSearchParams;
vi.mock('next/navigation', () => ({
  useSearchParams: () => query,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/family/feedback/complaints/x',
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    reviewsApi: {
      ...actual.reviewsApi,
      getComplaintById: vi.fn(),
      uploadComplaintEvidence: vi.fn(),
      submitFamilyExplanation: vi.fn(),
      confirmCloseComplaint: vi.fn(),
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

function makeCase(overrides: Partial<SupportCaseDetail>): SupportCaseDetail {
  return {
    id: 'case-1',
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
    familyUser: { id: 'fam-user-1', fullName: 'Nguyễn Văn A', phone: '0901234567' },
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
        id: 'msg-1',
        caseId: 'case-1',
        senderUserId: 'fam-user-1',
        senderRole: 'FAMILY_REP',
        senderName: 'Nguyễn Văn A',
        body: 'Gia đình đề nghị xem xét lại vì có hóa đơn thu phụ phí đính kèm.',
        attachmentKeys: [],
        createdAt: '2026-11-22T10:00:00Z',
      },
    ],
    ...overrides,
  } as SupportCaseDetail;
}

describe('FamilyComplaintDetailView', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-22T10:00:00Z'));
    query = new URLSearchParams();
    vi.clearAllMocks();
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValue(resolvedComplaint);
    vi.mocked(supportCasesApi.list).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 10,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('mở hồ sơ ở trang riêng với biên bản CSYT, phán quyết Admin và nút quay lại', async () => {
    render(<FamilyComplaintDetailView complaintId={resolvedComplaint.id} />);

    expect(
      await screen.findByText('CSYT đã xác minh và chấn chỉnh nhân sự trực tiếp khám.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Ban quản trị yêu cầu CSYT bù 01 buổi khám tại nhà cho gia đình.'),
    ).toBeInTheDocument();
    expect(reviewsApi.getComplaintById).toHaveBeenCalledWith(resolvedComplaint.id);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Quay lại danh sách phản ánh/i }),
    ).toHaveAttribute('href', '/family/feedback?tab=disputes');
  });

  it.each(['new', 'duplicate'])('gửi yêu cầu xem xét lại (%s) và giữ nguyên phán quyết gốc', async (mode) => {
    const created = makeCase({});
    vi.mocked(supportCasesApi.detail).mockResolvedValue(created);
    if (mode === 'duplicate') {
      vi.mocked(supportCasesApi.createComplaintCase).mockRejectedValueOnce(
        new ApiError('Phản ánh đã có hồ sơ xem xét lại', 409, {
          error: { existingCaseId: created.id },
        }),
      );
    } else {
      vi.mocked(supportCasesApi.createComplaintCase).mockResolvedValue(created);
    }

    render(<FamilyComplaintDetailView complaintId={resolvedComplaint.id} />);

    const appealBtn = await screen.findByRole('button', { name: /Yêu cầu xem xét lại/ });
    expect(screen.getByRole('button', { name: /Gửi câu hỏi/ })).toBeInTheDocument();

    fireEvent.click(appealBtn);
    fireEvent.change(screen.getByLabelText(/Lý do chưa đồng ý với kết quả xử lý/), {
      target: { value: 'Gia đình đề nghị xem xét lại vì có hóa đơn thu phụ phí đính kèm.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu xem xét lại' }));

    await waitFor(() => {
      expect(supportCasesApi.createComplaintCase).toHaveBeenCalledWith({
        complaintId: resolvedComplaint.id,
        mode: 'APPEAL',
        message: 'Gia đình đề nghị xem xét lại vì có hóa đơn thu phụ phí đính kèm.',
      });
    });
    expect(await screen.findByText('XL-11223344')).toBeInTheDocument();
    expect(
      screen.getByText('Ban quản trị yêu cầu CSYT bù 01 buổi khám tại nhà cho gia đình.'),
    ).toBeInTheDocument();
  });

  it('mở sẵn hồ sơ hỗ trợ khi vào từ ?supportCaseId= (thông báo)', async () => {
    query = new URLSearchParams('supportCaseId=case-1');
    const created = makeCase({});
    vi.mocked(supportCasesApi.list).mockResolvedValue({
      items: [created as never],
      total: 1,
      page: 1,
      limit: 10,
    });
    vi.mocked(supportCasesApi.detail).mockResolvedValue(created);

    render(<FamilyComplaintDetailView complaintId={resolvedComplaint.id} />);

    expect(await screen.findByText('XL-11223344')).toBeInTheDocument();
    expect(supportCasesApi.detail).toHaveBeenCalledWith('case-1');
  });

  it('ẩn nút xem xét lại khi quá 7 ngày kể từ resolvedAt', async () => {
    vi.setSystemTime(new Date('2026-11-28T10:00:00Z'));

    render(<FamilyComplaintDetailView complaintId={resolvedComplaint.id} />);

    expect(await screen.findByRole('button', { name: /Gửi câu hỏi/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Yêu cầu xem xét lại/ })).not.toBeInTheDocument();
  });

  it('hiển thị bằng chứng gốc và cho đính kèm nhiều tệp khi gửi câu hỏi', async () => {
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValueOnce({
      ...resolvedComplaint,
      evidenceAttachments: ['fam-1/complaints/bang-chung-goc.jpg'],
    });
    vi.mocked(supportCasesApi.uploadAttachment)
      .mockResolvedValueOnce({ attachmentKey: 'fam-1/support-cases/file-1.png' })
      .mockResolvedValueOnce({ attachmentKey: 'fam-1/support-cases/file-2.pdf' });
    vi.mocked(supportCasesApi.createComplaintCase).mockResolvedValueOnce(
      makeCase({ id: 'case-question-1', caseCode: 'CH-11223344', caseType: 'COMPLAINT_QUESTION' }),
    );

    render(<FamilyComplaintDetailView complaintId={resolvedComplaint.id} />);

    expect(await screen.findByText('bang-chung-goc.jpg')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/ }));
    fireEvent.change(screen.getByLabelText(/Câu hỏi gửi Ban quản trị/), {
      target: { value: 'Tôi muốn xác minh lại là bác sĩ hôm đó không đến khám.' },
    });

    const input = document.getElementById('complaint-support-attachment') as HTMLInputElement;
    const file1 = new File(['png-bytes'], 'anh-1.png', { type: 'image/png' });
    const file2 = new File(['pdf-bytes'], 'bien-lai.pdf', { type: 'application/pdf' });

    fireEvent.change(input, { target: { files: [file1, file2] } });
    expect(screen.getByText('anh-1.png')).toBeInTheDocument();
    expect(screen.getByText('bien-lai.pdf')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa tệp đính kèm anh-1.png' }));
    expect(screen.queryByText('anh-1.png')).not.toBeInTheDocument();
    fireEvent.change(input, { target: { files: [file1] } });

    fireEvent.click(screen.getAllByRole('button', { name: 'Gửi câu hỏi' }).at(-1)!);

    await waitFor(() => {
      expect(supportCasesApi.uploadAttachment).toHaveBeenCalledTimes(2);
      expect(supportCasesApi.createComplaintCase).toHaveBeenCalledWith({
        complaintId: resolvedComplaint.id,
        mode: 'QUESTION',
        message: 'Tôi muốn xác minh lại là bác sĩ hôm đó không đến khám.',
        attachmentKeys: ['fam-1/support-cases/file-1.png', 'fam-1/support-cases/file-2.pdf'],
      });
    });
  });

  it('cho Gia đình bấm Đồng ý kết quả & Đóng hồ sơ khi đã có phán quyết RESOLVED', async () => {
    vi.mocked(reviewsApi.confirmCloseComplaint).mockResolvedValueOnce({
      ...resolvedComplaint,
      status: 'CLOSED',
    });

    render(<FamilyComplaintDetailView complaintId={resolvedComplaint.id} />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Đồng ý kết quả & Đóng hồ sơ/i }),
    );

    await waitFor(() => {
      expect(reviewsApi.confirmCloseComplaint).toHaveBeenCalledWith(resolvedComplaint.id);
    });
  });

  it('cho Gia đình gửi giải trình ở trang riêng khi bác sĩ phản ánh (INVESTIGATING)', async () => {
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
    vi.mocked(reviewsApi.getComplaintById).mockResolvedValue(doctorFiled);
    vi.mocked(reviewsApi.submitFamilyExplanation).mockResolvedValueOnce({
      ...doctorFiled,
      familyResponse: 'Gia đình bận đi cấp cứu người thân nên không kịp mở cửa.',
      familyRespondedAt: '2026-12-08T09:15:00Z',
    });

    render(<FamilyComplaintDetailView complaintId={doctorFiled.id} />);

    fireEvent.change(await screen.findByLabelText(/Nội dung giải trình gửi Ban quản trị/i), {
      target: { value: 'Gia đình bận đi cấp cứu người thân nên không kịp mở cửa.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi giải trình cho Ban quản trị' }));

    await waitFor(() => {
      expect(reviewsApi.submitFamilyExplanation).toHaveBeenCalledWith('doc-filed-fam-view', {
        notes: 'Gia đình bận đi cấp cứu người thân nên không kịp mở cửa.',
        evidenceKeys: undefined,
      });
    });
    expect(await screen.findByText('Gia đình đã gửi giải trình')).toBeInTheDocument();
  });

  it('báo lỗi rõ ràng khi không tìm thấy hồ sơ', async () => {
    vi.mocked(reviewsApi.getComplaintById).mockRejectedValueOnce(new Error('Not found'));

    render(<FamilyComplaintDetailView complaintId="legacy-id" />);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Về danh sách phản ánh/i })).toHaveAttribute(
      'href',
      '/family/feedback?tab=disputes',
    );
  });
});
