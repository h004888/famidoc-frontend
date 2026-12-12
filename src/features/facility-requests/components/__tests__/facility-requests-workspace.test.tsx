import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { FacilityRequestsWorkspace } from '../facility-requests-workspace';
import { supportCasesApi, type FacilityRequestDetail } from '@/lib/api/support-cases.api';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/api/support-cases.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/support-cases.api')>();
  return {
    ...actual,
    supportCasesApi: {
      ...actual.supportCasesApi,
      listFacilityRequests: vi.fn(),
      detailFacilityRequest: vi.fn(),
      createFacilityRequest: vi.fn(),
      postMessage: vi.fn(),
      updateStatus: vi.fn(),
    },
  };
});

const SAMPLE_DETAIL: FacilityRequestDetail = {
  id: 'case-1',
  caseCode: 'YC-100001',
  caseType: 'FACILITY_REQUEST',
  status: 'OPEN',
  familyUserId: 'user-fac-1',
  contractId: null,
  facilityId: 'fac-1',
  subject: 'Đối soát chi trả kỳ tháng 11',
  category: 'SETTLEMENT_RECONCILIATION',
  complaintId: null,
  invoiceId: null,
  transactionId: null,
  contextSnapshot: {
    subject: 'Đối soát chi trả kỳ tháng 11',
    category: 'SETTLEMENT_RECONCILIATION',
  },
  resolutionSummary: null,
  resolvedAt: null,
  resolvedBy: null,
  createdAt: '2026-11-22T09:00:00Z',
  updatedAt: '2026-11-22T09:00:00Z',
  familyUser: {
    id: 'user-fac-1',
    fullName: 'Phòng khám FamiCare Quận 3',
    phone: '0901234567',
  },
  facility: {
    id: 'fac-1',
    facilityName: 'Phòng khám FamiCare Quận 3',
  },
  contract: null,
  complaint: null,
  invoice: null,
  relatedTransactions: [],
  familyCanReply: true,
  remainingFamilyMessages: 2,
  messages: [
    {
      id: 'msg-1',
      caseId: 'case-1',
      senderUserId: 'user-fac-1',
      senderRole: 'HEALTHCARE_FACILITY',
      senderName: 'Phòng khám FamiCare Quận 3',
      body: 'Nhờ nền tảng xác nhận khoản chi trả ngày 15/11.',
      attachmentKeys: [],
      createdAt: '2026-11-22T09:00:00Z',
    },
  ],
};

describe('FacilityRequestsWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(supportCasesApi.listFacilityRequests).mockResolvedValue({
      items: [
        {
          id: 'case-1',
          caseCode: 'YC-100001',
          caseType: 'FACILITY_REQUEST',
          status: 'OPEN',
          familyUserId: 'user-fac-1',
          contractId: null,
          facilityId: 'fac-1',
          subject: 'Đối soát chi trả kỳ tháng 11',
          category: 'SETTLEMENT_RECONCILIATION',
          complaintId: null,
          invoiceId: null,
          transactionId: null,
          contextSnapshot: {},
          resolutionSummary: null,
          resolvedAt: null,
          createdAt: '2026-11-22T09:00:00Z',
          updatedAt: '2026-11-22T09:00:00Z',
          messageCount: 1,
          lastMessage: {
            id: 'msg-1',
            senderRole: 'HEALTHCARE_FACILITY',
            body: 'Nhờ nền tảng xác nhận khoản chi trả ngày 15/11.',
            createdAt: '2026-11-22T09:00:00Z',
          },
          familyUser: SAMPLE_DETAIL.familyUser,
          facility: SAMPLE_DETAIL.facility,
          contract: null,
          complaint: null,
          invoice: null,
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
    });
    vi.mocked(supportCasesApi.detailFacilityRequest).mockResolvedValue(SAMPLE_DETAIL);
  });

  it('allows CSYT to open create dialog without any commission negotiation option and submit a request', async () => {
    vi.mocked(supportCasesApi.createFacilityRequest).mockResolvedValueOnce(SAMPLE_DETAIL);

    render(<FacilityRequestsWorkspace mode="facility" />);

    await waitFor(() => {
      expect(screen.getByText('Nhờ nền tảng xác nhận khoản chi trả ngày 15/11.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu mới/i }));

    const categorySelect = await screen.findByLabelText('Danh mục');
    const optionTexts = Array.from(categorySelect.querySelectorAll('option')).map(
      (opt) => opt.textContent ?? '',
    );
    expect(optionTexts.some((t) => /hoa hồng|thương lượng|mức giá/i.test(t))).toBe(false);

    fireEvent.change(screen.getByLabelText('Tiêu đề'), {
      target: { value: 'Kiểm tra lịch trực bác sĩ' },
    });
    fireEvent.change(screen.getByLabelText('Nội dung'), {
      target: { value: 'Cơ sở cần cập nhật lịch trực bác sĩ tuần tới.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Gửi yêu cầu$/i }));

    await waitFor(() => {
      expect(supportCasesApi.createFacilityRequest).toHaveBeenCalledWith({
        category: 'SETTLEMENT_RECONCILIATION',
        subject: 'Kiểm tra lịch trực bác sĩ',
        message: 'Cơ sở cần cập nhật lịch trực bác sĩ tuần tới.',
      });
    });
  });

  it('allows Admin to reply and resolve a CSYT request directly in the split-view', async () => {
    vi.mocked(supportCasesApi.postMessage).mockResolvedValueOnce({
      ...SAMPLE_DETAIL,
      status: 'IN_REVIEW',
      messages: [
        ...SAMPLE_DETAIL.messages,
        {
          id: 'msg-2',
          caseId: 'case-1',
          senderUserId: 'admin-1',
          senderRole: 'ADMIN',
          senderName: 'Admin FamiDoc',
          body: 'Nền tảng đã kiểm tra và chuyển khoản hoàn tất.',
          attachmentKeys: [],
          createdAt: '2026-11-22T09:10:00Z',
        },
      ],
    } as never);
    vi.mocked(supportCasesApi.updateStatus).mockResolvedValueOnce({
      ...SAMPLE_DETAIL,
      status: 'RESOLVED',
    } as never);

    render(<FacilityRequestsWorkspace mode="admin" />);

    await waitFor(() => {
      expect(screen.getByText('Nhờ nền tảng xác nhận khoản chi trả ngày 15/11.')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Gửi yêu cầu mới/i })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('Nhập tin nhắn trao đổi...'), {
      target: { value: 'Nền tảng đã kiểm tra và chuyển khoản hoàn tất.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Gửi$/i }));

    await waitFor(() => {
      expect(supportCasesApi.postMessage).toHaveBeenCalledWith('case-1', {
        body: 'Nền tảng đã kiểm tra và chuyển khoản hoàn tất.',
      });
      expect(
        screen.getByText('Nền tảng đã kiểm tra và chuyển khoản hoàn tất.'),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Đã giải quyết/i }));

    await waitFor(() => {
      expect(supportCasesApi.updateStatus).toHaveBeenCalledWith('case-1', {
        status: 'RESOLVED',
      });
    });
  });
});
