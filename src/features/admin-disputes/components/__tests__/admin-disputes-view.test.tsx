import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { adminApi, type AdminComplaint, type AdminComplaintDetail } from '@/lib/api/admin.api';
import { supportCasesApi } from '@/lib/api/support-cases.api';
import { AdminDisputesView } from '../admin-disputes-view';

const mockSearchParams = { current: new URLSearchParams() };
const mockReplace = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams.current,
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => '/admin/disputes',
}));

vi.mock('@/lib/api/admin.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/admin.api')>()),
  adminApi: {
    complaints: vi.fn(),
    facilityComplaints: vi.fn(),
    complaint: vi.fn(),
    downloadComplaintEvidenceBlob: vi.fn(),
    updateComplaint: vi.fn(),
  },
}));

vi.mock('@/lib/api/support-cases.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/support-cases.api')>()),
  supportCasesApi: {
    list: vi.fn(),
    detail: vi.fn(),
    postMessage: vi.fn(),
    updateStatus: vi.fn(),
  },
}));

const familyComplaint: AdminComplaint = {
  id: 'family-complaint',
  complaintCode: 'CP-FAMILY',
  complaintCategory: 'MISSED_VISIT',
  description: 'Gia đình cần xác minh lịch khám.',
  status: 'SUBMITTED',
  createdAt: '2026-11-17T12:00:00Z',
  contractId: 'contract-id',
};

const doctorComplaint: AdminComplaint = {
  ...familyComplaint,
  id: 'doctor-complaint',
  complaintCode: 'CP-DOCTOR',
  description: 'Bác sĩ cần xác minh thông tin hợp đồng.',
};

describe('Admin complaint tabs', () => {
  it('opens the complaint dialog directly from a notification deep link (?complaintId=)', async () => {
    vi.mocked(adminApi.complaints).mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    const detail: AdminComplaintDetail = {
      ...familyComplaint,
      contract: { contractNumber: 'CTR-DEEP-001', facility: { facilityName: 'BV Bạch Mai' } },
    };
    vi.mocked(adminApi.complaint).mockResolvedValue(detail);
    mockSearchParams.current = new URLSearchParams('complaintId=family-complaint');
    mockReplace.mockClear();

    try {
      render(<AdminDisputesView />);

      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent('CP-FAMILY');
      expect(adminApi.complaint).toHaveBeenCalledWith('family-complaint');

      fireEvent.keyDown(dialog, { key: 'Escape' });
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/admin/disputes', { scroll: false });
      });
    } finally {
      mockSearchParams.current = new URLSearchParams();
    }
  });

  it('opens SUPPORT_CASES tab and auto-loads supportCaseId dialog from notification deep link (?tab=SUPPORT_CASES&supportCaseId=)', async () => {
    vi.mocked(supportCasesApi.list).mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    vi.mocked(supportCasesApi.detail).mockResolvedValue({
      id: 'case-cmp-1',
      caseCode: 'KN-9911',
      caseType: 'COMPLAINT_APPEAL',
      status: 'OPEN',
      familyUserId: 'fam-1',
      contractId: 'ctr-1',
      complaintId: 'cmp-1',
      invoiceId: null,
      transactionId: null,
      contextSnapshot: {},
      resolutionSummary: null,
      resolvedAt: null,
      resolvedBy: null,
      createdAt: '2026-11-22T08:00:00Z',
      updatedAt: '2026-11-22T08:00:00Z',
      familyUser: { id: 'fam-1', fullName: 'Nguyễn Văn A', phone: '0901234567' },
      contract: {
        id: 'ctr-1',
        contractNumber: 'HD-01',
        contractStatus: 'ACTIVE',
        facilityName: 'BV Bạch Mai',
        packageName: 'Gói Đồng Hành',
        doctorName: 'BS. An',
      },
      complaint: {
        id: 'cmp-1',
        complaintCode: 'CP-9911',
        complaintCategory: 'MISSED_VISIT',
        description: 'Mô tả',
        evidenceAttachments: [],
        facilityResponse: null,
        facilityReviewedAt: null,
        resolvedAt: null,
        status: 'SUBMITTED',
        resolutionOutcome: null,
        resolutionNotes: null,
        createdAt: '2026-11-22T08:00:00Z',
      },
      invoice: null,
      relatedTransactions: [],
      familyCanReply: true,
      remainingFamilyMessages: 1,
      messages: [],
    });
    mockSearchParams.current = new URLSearchParams('tab=SUPPORT_CASES&supportCaseId=case-cmp-1');

    try {
      render(<AdminDisputesView />);
      await waitFor(() => {
        expect(supportCasesApi.detail).toHaveBeenCalledWith('case-cmp-1');
      });
      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent('KN-9911');
      expect(dialog).toHaveTextContent('CP-9911');
    } finally {
      mockSearchParams.current = new URLSearchParams();
    }
  });

  it('loads complaints by sender before pagination and resets page when changing tabs', async () => {
    vi.mocked(adminApi.complaints).mockImplementation(async ({ complainantRole, page }) => ({
      items: [complainantRole === 'FAMILY_REP' ? familyComplaint : doctorComplaint],
      total: 21,
      page,
      limit: 20,
    }));
    const user = userEvent.setup();
    render(<AdminDisputesView />);

    expect(await screen.findByText('CP-FAMILY')).toBeInTheDocument();
    expect(adminApi.complaints).toHaveBeenLastCalledWith({
      page: 1,
      limit: 10,
      status: undefined,
      complainantRole: 'FAMILY_REP',
    });
    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() =>
      expect(adminApi.complaints).toHaveBeenLastCalledWith({
        page: 2,
        limit: 10,
        status: undefined,
        complainantRole: 'FAMILY_REP',
      })
    );

    await user.click(screen.getByRole('tab', { name: 'Bác sĩ' }));
    expect(await screen.findByText('CP-DOCTOR')).toBeInTheDocument();
    expect(screen.queryByText('CP-FAMILY')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Trạng thái phản ánh'), { target: { value: 'INVESTIGATING' } });
    await waitFor(() =>
      expect(adminApi.complaints).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        status: 'INVESTIGATING',
        complainantRole: 'DOCTOR',
      })
    );
  });

  it('renders facility complaint workspace with B2B and service tabs without admin sender tabs', async () => {
    vi.mocked(adminApi.facilityComplaints).mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    render(<AdminDisputesView facility />);

    expect(await screen.findByText('Chưa có phản ánh.')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Phản ánh với nền tảng/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Phản ánh của gia đình về bác sĩ/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /^Gia đình$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /^Bác sĩ$/i })).not.toBeInTheDocument();
    expect(adminApi.facilityComplaints).toHaveBeenLastCalledWith({ page: 1, limit: 10, status: undefined });
  });

  it('allows Admin to open modal and investigate a SUBMITTED complaint', async () => {
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [familyComplaint],
      total: 1,
      page: 1,
      limit: 20,
    });
    const detail: AdminComplaintDetail = {
      ...familyComplaint,
      contract: { contractNumber: 'CTR-2026-001', facility: { facilityName: 'BV Bạch Mai' } },
    };
    vi.mocked(adminApi.complaint).mockResolvedValue(detail);
    vi.mocked(adminApi.updateComplaint).mockResolvedValue({ ...detail, status: 'INVESTIGATING' });

    render(<AdminDisputesView />);

    expect(await screen.findByText('CP-FAMILY')).toBeInTheDocument();
    const actionBtn = screen.getByRole('button', { name: /Admin xác nhận|Xem chi tiết CP-FAMILY/i });
    fireEvent.click(actionBtn);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText(/Quy trình Xác nhận & Giải quyết Phản ánh/i)).not.toBeInTheDocument();

    const investigateBtn = screen.getByRole('button', { name: /Admin xác nhận/i });
    fireEvent.click(investigateBtn);

    await waitFor(() => {
      expect(adminApi.updateComplaint).toHaveBeenCalledWith('family-complaint', { action: 'INVESTIGATE' });
    });
  });

  it('allows Admin to issue final resolution when facility has submitted verification', async () => {
    const investigatingComplaint: AdminComplaint = {
      ...familyComplaint,
      status: 'INVESTIGATING',
      facilityReviewedAt: '2026-11-18T10:00:00Z',
    };
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [investigatingComplaint],
      total: 1,
      page: 1,
      limit: 20,
    });
    const detail: AdminComplaintDetail = {
      ...investigatingComplaint,
      facilityResponse: 'Bác sĩ bị kẹt ca cấp cứu đột xuất, CSYT đã sắp xếp khám bù.',
      contract: { contractNumber: 'CTR-2026-001', facility: { facilityName: 'BV Bạch Mai' } },
    };
    vi.mocked(adminApi.complaint).mockResolvedValue(detail);
    vi.mocked(adminApi.updateComplaint).mockResolvedValue({
      ...detail,
      status: 'RESOLVED',
      resolutionOutcome: 'SERVICE_CORRECTION',
      resolutionNotes: 'Đổi bác sĩ và bù 1 ca khám cho gia đình.',
    });

    render(<AdminDisputesView />);

    expect(await screen.findByText('CP-FAMILY')).toBeInTheDocument();
    const actionBtn = screen.getByRole('button', { name: /Giải quyết|Xem chi tiết CP-FAMILY/i });
    fireEvent.click(actionBtn);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Xác minh từ Cơ sở Y tế/i)).toBeInTheDocument();

    // Fill notes & submit resolution
    const notesInput = screen.getByLabelText(/Nội dung giải quyết & Hướng khắc phục/i);
    fireEvent.change(notesInput, { target: { value: 'Đổi bác sĩ và bù 1 ca khám cho gia đình.' } });

    const resolveBtn = screen.getByRole('button', { name: /Gửi kết quả giải quyết/i });
    fireEvent.click(resolveBtn);

    await waitFor(() => {
      expect(adminApi.updateComplaint).toHaveBeenCalledWith('family-complaint', {
        action: 'RESOLVE',
        outcome: 'NO_VIOLATION',
        notes: 'Đổi bác sĩ và bù 1 ca khám cho gia đình.',
      });
    });
  });

  it('CSYT chưa gửi biên bản: chỉ cho Admin giải quyết sau hạn 24 giờ và gửi cờ skipFacilityReview', async () => {
    const investigating: AdminComplaint = {
      ...familyComplaint,
      status: 'INVESTIGATING',
      facilityReviewedAt: null,
    };
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [investigating],
      total: 1,
      page: 1,
      limit: 20,
    });
    const overdue: AdminComplaintDetail = {
      ...investigating,
      facilityReviewDueAt: '2020-01-02T00:00:00Z',
      contract: { contractNumber: 'CTR-2026-002', facility: { facilityName: 'BV Bạch Mai' } },
    };
    vi.mocked(adminApi.complaint).mockResolvedValue(overdue);
    vi.mocked(adminApi.updateComplaint).mockResolvedValue({ ...overdue, status: 'RESOLVED' });

    render(<AdminDisputesView />);
    fireEvent.click(await screen.findByRole('button', { name: /Giải quyết|Xem chi tiết CP-FAMILY/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText(/chưa gửi biên bản xác minh sau 24 giờ/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Nội dung giải quyết & Hướng khắc phục/i), {
      target: { value: 'Giải quyết theo hồ sơ hiện có của gia đình.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi kết quả giải quyết/i }));

    await waitFor(() => {
      expect(adminApi.updateComplaint).toHaveBeenCalledWith('family-complaint', {
        action: 'RESOLVE',
        outcome: 'NO_VIOLATION',
        notes: 'Giải quyết theo hồ sơ hiện có của gia đình.',
        skipFacilityReview: true,
      });
    });
  });

  it('DOCTOR_ABSENT + Cảnh cáo/Khắc phục: Admin chọn gia hạn khám bù và gửi makeupGraceDays', async () => {
    const investigating: AdminComplaint = {
      ...familyComplaint,
      status: 'INVESTIGATING',
      complaintCategory: 'DOCTOR_ABSENT',
      facilityReviewedAt: '2026-12-01T00:00:00Z',
    };
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [investigating],
      total: 1,
      page: 1,
      limit: 20,
    });
    const detail: AdminComplaintDetail = {
      ...investigating,
      contract: { contractNumber: 'CTR-2026-003', facility: { facilityName: 'BV Bạch Mai' } },
    };
    vi.mocked(adminApi.complaint).mockResolvedValue(detail);
    vi.mocked(adminApi.updateComplaint).mockResolvedValue({ ...detail, status: 'RESOLVED' });

    render(<AdminDisputesView />);
    fireEvent.click(await screen.findByRole('button', { name: /Giải quyết|Xem chi tiết CP-FAMILY/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    expect(screen.queryByLabelText(/Gia hạn thời gian khám bù/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Kết quả giải quyết/i), {
      target: { value: 'SERVICE_CORRECTION' },
    });
    fireEvent.change(await screen.findByLabelText(/Gia hạn thời gian khám bù/i), {
      target: { value: '7' },
    });
    fireEvent.change(screen.getByLabelText(/Nội dung giải quyết & Hướng khắc phục/i), {
      target: { value: 'Bác sĩ phẫu thuật đột xuất, bù lượt khám.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi kết quả giải quyết/i }));

    await waitFor(() => {
      expect(adminApi.updateComplaint).toHaveBeenCalledWith('family-complaint', {
        action: 'RESOLVE',
        outcome: 'SERVICE_CORRECTION',
        notes: 'Bác sĩ phẫu thuật đột xuất, bù lượt khám.',
        makeupGraceDays: 7,
      });
    });
  });

  it('CSYT còn trong hạn 24 giờ: Admin chưa được giải quyết, chỉ thấy thông báo chờ', async () => {
    const investigating: AdminComplaint = {
      ...familyComplaint,
      status: 'INVESTIGATING',
      facilityReviewedAt: null,
    };
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [investigating],
      total: 1,
      page: 1,
      limit: 20,
    });
    vi.mocked(adminApi.complaint).mockResolvedValue({
      ...investigating,
      facilityReviewDueAt: '2099-01-02T00:00:00Z',
      contract: { contractNumber: 'CTR-2026-003', facility: { facilityName: 'BV Bạch Mai' } },
    });

    render(<AdminDisputesView />);
    fireEvent.click(await screen.findByRole('button', { name: /Giải quyết|Xem chi tiết CP-FAMILY/i }));
    expect(await screen.findByText(/Đang chờ Cơ sở y tế gửi biên bản xác minh/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gửi kết quả giải quyết/i })).not.toBeInTheDocument();
  });

  it('renders Vietnamese labels for all backend complaint categories (DOCTOR_ABSENT, UNAUTHORIZED_FEE, OTHER)', async () => {
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [
        { ...familyComplaint, id: 'c1', complaintCode: 'CP-1', complaintCategory: 'DOCTOR_ABSENT' },
        { ...familyComplaint, id: 'c2', complaintCode: 'CP-2', complaintCategory: 'UNAUTHORIZED_FEE' },
        { ...familyComplaint, id: 'c3', complaintCode: 'CP-3', complaintCategory: 'OTHER' },
      ],
      total: 3,
      page: 1,
      limit: 20,
    });

    render(<AdminDisputesView />);

    expect(await screen.findByText('Bác sĩ không đến khám theo lịch')).toBeInTheDocument();
    expect(screen.getByText('Thu thêm phụ phí ngoài hợp đồng')).toBeInTheDocument();
    expect(screen.getByText('Sự cố khác')).toBeInTheDocument();
  });

  it('shows Admin-only Xem xét lại & Câu hỏi tab and loads complaint support cases', async () => {
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [familyComplaint],
      total: 1,
      page: 1,
      limit: 20,
    });
    vi.mocked(supportCasesApi.list).mockResolvedValue({
      items: [
        {
          id: 'sc-1',
          caseCode: 'XL-88776655',
          caseType: 'COMPLAINT_APPEAL',
          status: 'OPEN',
          familyUserId: 'fam-1',
          contractId: 'contract-id',
          complaintId: 'family-complaint',
          invoiceId: null,
          transactionId: null,
          contextSnapshot: {},
          resolutionSummary: null,
          resolvedAt: null,
          createdAt: '2026-11-22T08:00:00Z',
          updatedAt: '2026-11-22T09:00:00Z',
          messageCount: 1,
          lastMessage: {
            id: 'm1',
            senderRole: 'FAMILY_REP',
            body: 'Gia đình đề nghị xem xét lại kết luận.',
            createdAt: '2026-11-22T08:00:00Z',
          },
          familyUser: { id: 'fam-1', fullName: 'Nguyễn Văn A', phone: '0901234567' },
          contract: {
            id: 'contract-id',
            contractNumber: 'HD-2026-001',
            contractStatus: 'ACTIVE',
            facilityName: 'BV Bạch Mai',
            packageName: 'Gói Toàn Diện',
          },
          complaint: {
            id: 'family-complaint',
            complaintCode: 'CP-FAMILY',
            complaintCategory: 'MISSED_VISIT',
            status: 'RESOLVED',
            resolutionOutcome: 'WARNING',
          },
          invoice: null,
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
    });

    const user = userEvent.setup();
    render(<AdminDisputesView />);

    await user.click(screen.getByRole('tab', { name: 'Xem xét lại & Câu hỏi' }));
    expect(await screen.findByText('XL-88776655')).toBeInTheDocument();
    expect(screen.getByText(/Gia đình đề nghị xem xét lại kết luận/)).toBeInTheDocument();
  });

  it('cho phép Admin sắp xếp (sort) và tìm kiếm theo mã CP-... / tên gia đình', async () => {
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [familyComplaint],
      total: 1,
      page: 1,
      limit: 20,
    });
    const user = userEvent.setup();
    render(<AdminDisputesView />);

    expect(await screen.findByText('CP-FAMILY')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Sắp xếp phản ánh'), {
      target: { value: 'code_asc' },
    });
    await waitFor(() =>
      expect(adminApi.complaints).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        status: undefined,
        sort: 'code_asc',
        complainantRole: 'FAMILY_REP',
      }),
    );

    const searchInput = screen.getByLabelText('Tìm theo mã phản ánh hoặc tên gia đình');
    await user.type(searchInput, 'NGUYENVANA{enter}');
    await waitFor(() =>
      expect(adminApi.complaints).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        status: undefined,
        sort: 'code_asc',
        q: 'NGUYENVANA',
        complainantRole: 'FAMILY_REP',
      }),
    );
  });

  it('hiển thị nội dung phản ánh, tên bác sĩ và cho Admin xem ảnh bằng chứng đính kèm', async () => {
    const evidenceKey = 'fam-1/complaints/bang-chung-bo-ca.png';
    const itemWithEvidence: AdminComplaint = {
      ...familyComplaint,
      evidenceAttachments: [evidenceKey],
      contract: {
        contractNumber: 'DEMO-CONTRACT-002',
        facility: { facilityName: 'DEMO - Cơ sở y tế kiểm thử' },
        doctor: { doctorName: 'DEMO - Bác sĩ kiểm thử' },
      },
    };
    const detailWithEvidence: AdminComplaintDetail = {
      ...itemWithEvidence,
      description: 'Bác sĩ bỏ ca khám không đến và không thông báo.',
      evidenceAttachments: [evidenceKey],
    };

    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [itemWithEvidence],
      total: 1,
      page: 1,
      limit: 20,
    });
    vi.mocked(adminApi.complaint).mockResolvedValue(detailWithEvidence);
    vi.mocked(adminApi.downloadComplaintEvidenceBlob).mockResolvedValue(
      new Blob(['png'], { type: 'image/png' }),
    );

    const user = userEvent.setup();
    render(<AdminDisputesView />);

    expect(await screen.findByText('1 bằng chứng')).toBeInTheDocument();
    expect(screen.getByText('Bác sĩ: DEMO - Bác sĩ kiểm thử')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Xem chi tiết CP-FAMILY' }));

    expect(
      await screen.findByText('Bác sĩ bỏ ca khám không đến và không thông báo.'),
    ).toBeInTheDocument();
    expect(screen.getByText('bang-chung-bo-ca.png')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem ảnh/i })).toBeInTheDocument();
  });

  it('phân màu Đỏ (chưa xác minh), Xanh lá (CSYT đã hoàn thành) và Xám (đã xử lý xong) ở màn CSYT', async () => {
    vi.mocked(adminApi.facilityComplaints).mockResolvedValue({
      items: [
        {
          ...familyComplaint,
          id: 'fac-pending',
          complaintCode: 'CP-PENDING',
          status: 'INVESTIGATING',
          facilityReviewedAt: null,
        },
        {
          ...familyComplaint,
          id: 'fac-done',
          complaintCode: 'CP-FAC-DONE',
          status: 'INVESTIGATING',
          facilityReviewedAt: '2026-12-08T08:00:00Z',
        },
        {
          ...familyComplaint,
          id: 'fac-closed',
          complaintCode: 'CP-CLOSED',
          status: 'CLOSED',
          facilityReviewedAt: '2026-11-16T08:00:00Z',
        },
      ],
      total: 3,
      page: 1,
      limit: 20,
    });

    render(<AdminDisputesView facility />);

    expect(await screen.findByText('Cần CSYT xác minh')).toBeInTheDocument();
    expect(screen.getByText('CSYT đã hoàn thành')).toBeInTheDocument();
    expect(screen.getAllByText('Đã đóng').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: 'Xác minh ngay' })).toBeInTheDocument();
  });

  it('chiều Bác sĩ phản ánh Gia đình: CSYT chỉ xem theo dõi (không yêu cầu xác minh) và Admin ra phán quyết trực tiếp', async () => {
    const doctorFiledItem: AdminComplaint = {
      ...familyComplaint,
      id: 'doc-filed-admin',
      complaintCode: 'CP-DOC-001',
      complaintCategory: 'FAMILY_UNCOOPERATIVE',
      status: 'INVESTIGATING',
      facilityReviewedAt: null,
      complainantUser: { fullName: 'BS. Nguyễn Văn B', role: 'DOCTOR' },
    };

    vi.mocked(adminApi.facilityComplaints).mockResolvedValue({
      items: [doctorFiledItem],
      total: 1,
      page: 1,
      limit: 20,
    });
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [doctorFiledItem],
      total: 1,
      page: 1,
      limit: 20,
    });
    vi.mocked(adminApi.complaint).mockResolvedValue({
      ...doctorFiledItem,
      familyResponse: 'Gia đình xin lỗi vì có việc đột xuất ngoài dự kiến.',
      familyRespondedAt: '2026-12-08T09:00:00Z',
    });

    const { unmount } = render(<AdminDisputesView facility />);
    expect(
      await screen.findByText('Bác sĩ phản ánh gia đình · Chỉ theo dõi'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Cần CSYT xác minh')).not.toBeInTheDocument();
    unmount();

    const user = userEvent.setup();
    render(<AdminDisputesView />);
    await user.click(screen.getByRole('tab', { name: 'Bác sĩ' }));

    expect(
      await screen.findByText('Xử lý trực tiếp · Sẵn sàng giải quyết'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem chi tiết CP-DOC-001' }));

    expect(
      await screen.findByText(/Gia đình xin lỗi vì có việc đột xuất ngoài dự kiến\./),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Gửi kết quả giải quyết/i }),
    ).toBeInTheDocument();
  });

  it('opens ComplaintDialog in facility mode when ?complaintId= is present on /facility/complaints', async () => {
    vi.mocked(adminApi.facilityComplaints).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    });
    const detail: AdminComplaintDetail = {
      ...familyComplaint,
      id: 'fac-deep-1',
      complaintCode: 'CP-FAC-DEEP',
      status: 'INVESTIGATING',
      contract: { contractNumber: 'CTR-FAC-001', facility: { facilityName: 'BV Ánh Dương' } },
    };
    vi.mocked(adminApi.complaint).mockResolvedValue(detail);
    mockSearchParams.current = new URLSearchParams('complaintId=fac-deep-1');
    mockReplace.mockClear();

    try {
      render(<AdminDisputesView facility />);
      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent('CP-FAC-DEEP');
      expect(adminApi.complaint).toHaveBeenCalledWith('fac-deep-1');
      // Ở chế độ CSYT, không hiện nút "Gửi kết quả giải quyết" của Admin mà hiện phần xác minh CSYT
      expect(screen.queryByRole('button', { name: /Gửi kết quả giải quyết/i })).not.toBeInTheDocument();
    } finally {
      mockSearchParams.current = new URLSearchParams();
    }
  });

  it('hiển thị giờ vào phòng Video và gửi recoveryMode khi Admin giải quyết PLATFORM_SYSTEM_ERROR gắn ca khám', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.complaints).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    });
    const detail: AdminComplaintDetail = {
      ...familyComplaint,
      id: 'plat-vid-1',
      complaintCode: 'CP-PLAT-VID',
      complaintCategory: 'PLATFORM_SYSTEM_ERROR',
      status: 'INVESTIGATING',
      encounterId: 'enc-plat-1',
      encounter: {
        id: 'enc-plat-1',
        encounterType: 'TELEHEALTH',
        encounterStatus: 'CONFIRMED',
        scheduledDate: '2026-12-12',
        scheduledTime: '09:00',
        telehealthSession: {
          doctorJoinedAt: '2026-12-12T02:01:00.000Z',
          familyJoinedAt: null,
        },
      },
      contract: { contractNumber: 'CTR-PLAT-01', facility: { facilityName: 'BV Demo' } },
    };
    vi.mocked(adminApi.complaint).mockResolvedValue(detail);
    vi.mocked(adminApi.updateComplaint).mockResolvedValue(detail);
    mockSearchParams.current = new URLSearchParams('complaintId=plat-vid-1');

    try {
      render(<AdminDisputesView />);

      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent('Giờ Bác sĩ vào phòng');
      expect(dialog).toHaveTextContent('Giờ Gia đình vào phòng');
      expect(dialog).toHaveTextContent('Chưa vào phòng');

      await user.selectOptions(
        screen.getByLabelText(/Bồi hoàn buổi khám cho gia đình/i),
        'RESCHEDULE_MAKEUP',
      );
      await user.type(
        screen.getByLabelText(/Nội dung giải quyết/i),
        'Lỗi máy chủ LiveKit, tạo buổi khám Video bù cho gia đình.',
      );
      await user.click(screen.getByRole('button', { name: /Gửi kết quả giải quyết/i }));

      await waitFor(() => {
        expect(adminApi.updateComplaint).toHaveBeenCalledWith(
          'plat-vid-1',
          expect.objectContaining({
            action: 'RESOLVE',
            recoveryMode: 'RESCHEDULE_MAKEUP',
          }),
        );
      });
    } finally {
      mockSearchParams.current = new URLSearchParams();
    }
  });
});
