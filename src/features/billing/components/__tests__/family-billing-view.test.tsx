import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { paymentsApi, supportCasesApi, type SupportCaseDetail } from '@/lib/api';
import { ApiError } from '@/lib/http/errors';
import { FamilyBillingDetailView } from '../family-billing-detail-view';
import { FamilyBillingView } from '../family-billing-view';

let query: URLSearchParams;
let pending:
  | { id: string; contractStatus: string; upgradedFromId?: string | null }
  | undefined;
let selectedContractIdMock: string | null = null;
let activeContract:
  | {
      id: string;
      contractNumber: string;
      memberCount: number;
      endDate: string;
      packageName?: string | null;
    }
  | undefined;
const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => query,
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
}));
vi.mock('@/components/layout/family-subscription-gate', () => ({
  useFamilySubscriptionGateState: () => ({
    gateStatus: {
      hasActiveContract: Boolean(activeContract),
      activeContract: activeContract ?? null,
      activeContracts: activeContract ? [activeContract] : [],
      pendingContract: pending ?? null,
      pendingContracts: pending ? [pending] : [],
    },
    selectedContractId: selectedContractIdMock,
    isLoadingGate: false,
    gateError: null,
  }),
}));
vi.mock('@/features/booking', () => ({
  BookingPaymentStep: ({ contractId, addendumId }: { contractId: string; addendumId?: string }) =>
    <div data-testid="payment-step">{contractId} {addendumId}</div>,
}));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    paymentsApi: {
      ...actual.paymentsApi,
      listMyPaymentRequests: vi.fn(),
    },
    supportCasesApi: {
      ...actual.supportCasesApi,
      list: vi.fn(),
      detail: vi.fn(),
      createPaymentIssueCase: vi.fn(),
      uploadAttachment: vi.fn(),
    },
  };
});

describe('FamilyBillingView & FamilyBillingDetailView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query = new URLSearchParams();
    pending = undefined;
    activeContract = undefined;
    selectedContractIdMock = null;
    vi.mocked(paymentsApi.listMyPaymentRequests).mockResolvedValue([]);
    vi.mocked(supportCasesApi.list).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 30,
    });
  });

  it('uses the pending contract returned by the family gate', () => {
    pending = { id: 'contract-1', contractStatus: 'PENDING_PAYMENT' };
    render(<FamilyBillingView />);
    expect(screen.getByTestId('payment-step')).toHaveTextContent('contract-1');
  });

  it('passes a signed addendum payment link to the VietQR screen', () => {
    query = new URLSearchParams('contractId=contract-1&addendumId=addendum-1');
    render(<FamilyBillingView />);
    expect(screen.getByTestId('payment-step')).toHaveTextContent('contract-1 addendum-1');
  });

  it('shows an empty state without back button, KPI strip, or filter bar', async () => {
    render(<FamilyBillingView />);
    expect(
      await screen.findByText(/Không có hợp đồng nào đang chờ thanh toán/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('payment-step')).not.toBeInTheDocument();
    expect(screen.queryByText(/Bảng sức khỏe gia đình/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tổng đã thanh toán/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('renders invoices as a table without filters/back-link and navigates to /family/billing/[id] on row click', async () => {
    activeContract = {
      id: 'ctr-active-1',
      contractNumber: 'MCFDA0E65',
      memberCount: 4,
      endDate: '2026-12-24T00:00:00.000Z',
      packageName: 'Đồng hành 124',
    };
    vi.mocked(paymentsApi.listMyPaymentRequests).mockResolvedValue([
      {
        id: 'inv-paid-1',
        contractId: 'ctr-active-1',
        contractNumber: 'MCFDA0E65',
        contractStatus: 'ACTIVE',
        packageName: 'Đồng hành 124',
        facilityName: 'Bệnh viện Nhi Đồng 1',
        paymentCode: 'INV-20261124-882',
        transferContent: 'FAMIDOC INV20261124882',
        amountVnd: 150000,
        status: 'PAID',
        expectedAccountNumber: '0123456789',
        expectedGateway: 'MBBank',
        createdAt: '2026-11-24T02:00:00Z',
        expiresAt: '2026-11-24T02:15:00Z',
        paidAt: '2026-11-24T02:14:00Z',
        latestTransaction: null,
        openSupportCase: null,
      },
      {
        id: 'inv-exp-1',
        contractId: 'ctr-active-1',
        contractNumber: 'MCFDA0E65',
        contractStatus: 'ACTIVE',
        packageName: 'Đồng hành 124',
        facilityName: 'Bệnh viện Nhi Đồng 1',
        paymentCode: 'FD-EXP-001',
        transferContent: 'FAMIDOC EXP1',
        amountVnd: 150000,
        status: 'EXPIRED',
        expectedAccountNumber: '0123456789',
        expectedGateway: 'MBBank',
        createdAt: '2026-11-24T01:00:00Z',
        expiresAt: '2026-11-24T01:15:00Z',
        paidAt: null,
        latestTransaction: null,
        openSupportCase: null,
      },
    ]);

    render(<FamilyBillingView />);

    const table = await screen.findByRole('table');
    expect(table).toBeInTheDocument();
    expect(screen.getByText('INV-20261124-882')).toBeInTheDocument();
    expect(screen.queryByText(/Bảng sức khỏe gia đình/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tổng đã thanh toán/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

    // Mã QR hết hạn thu gọn mặc định khi đã có hóa đơn PAID
    expect(screen.queryByText('FD-EXP-001')).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Xem thêm 1 mã QR cũ đã hết hạn \/ hủy/i }),
    );
    expect(screen.getByText('FD-EXP-001')).toBeInTheDocument();

    // Bấm vào hàng PAID để đi vào trang chi tiết
    fireEvent.click(screen.getByText('INV-20261124-882'));
    expect(mockPush).toHaveBeenCalledWith('/family/billing/inv-paid-1');
  });

  it.each(['new', 'duplicate', 'notification'])('opens the payment support thread via %s on detail view or notification query', async (mode) => {
    vi.mocked(paymentsApi.listMyPaymentRequests).mockResolvedValue([
      {
        id: 'inv-1',
        contractId: 'ctr-1',
        contractNumber: 'HD-2026-009',
        contractStatus: 'PENDING_PAYMENT',
        packageName: 'Gói Chăm Sóc 6 Tháng',
        facilityName: 'Phòng khám FamiCare',
        paymentCode: 'FD998877',
        transferContent: 'NGUYEN VAN A FD998877',
        amountVnd: 1500000,
        grossAmountVnd: 1500000,
        vatAmountVnd: 0,
        status: 'EXPIRED',
        expectedAccountNumber: '0987654321',
        expectedGateway: 'MBBank',
        createdAt: '2026-11-22T08:00:00Z',
        expiresAt: '2026-11-22T08:15:00Z',
        paidAt: null,
        latestTransaction: null,
        openSupportCase: null,
      },
    ]);
    const createdCase: SupportCaseDetail = {
      id: 'case-pay-1',
      caseCode: 'CK-99887766',
      caseType: 'PAYMENT_ISSUE',
      status: 'OPEN',
      familyUserId: 'fam-1',
      contractId: 'ctr-1',
      complaintId: null,
      invoiceId: 'inv-1',
      transactionId: null,
      contextSnapshot: {},
      resolutionSummary: null,
      resolvedAt: null,
      resolvedBy: null,
      createdAt: '2026-11-22T09:00:00Z',
      updatedAt: '2026-11-22T09:00:00Z',
      familyUser: { id: 'fam-1', fullName: 'Nguyễn Văn A', phone: '0901234567' },
      contract: {
        id: 'ctr-1',
        contractNumber: 'HD-2026-009',
        contractStatus: 'PENDING_PAYMENT',
        facilityName: 'Phòng khám FamiCare',
        doctorName: null,
        packageName: 'Gói Chăm Sóc 6 Tháng',
      },
      complaint: null,
      invoice: null,
      relatedTransactions: [],
      familyCanReply: true,
      remainingFamilyMessages: 1,
      messages: [
        {
          id: 'msg-1',
          caseId: 'case-pay-1',
          senderUserId: 'fam-1',
          senderRole: 'FAMILY_REP',
          senderName: 'Nguyễn Văn A',
          body: 'Tôi đã chuyển tiền thành công nhưng gói chăm sóc vẫn chưa kích hoạt.',
          attachmentKeys: [],
          createdAt: '2026-11-22T09:00:00Z',
        },
      ],
    };
    vi.mocked(supportCasesApi.detail).mockResolvedValue(createdCase);
    if (mode === 'notification') {
      query = new URLSearchParams('supportCaseId=' + createdCase.id);
      pending = { id: createdCase.contractId, contractStatus: 'PENDING_PAYMENT' };
      render(<FamilyBillingView />);
      expect(await screen.findByRole('dialog')).toBeInTheDocument();
      expect(await screen.findByText(createdCase.caseCode)).toBeInTheDocument();
      expect(supportCasesApi.detail).toHaveBeenCalledWith(createdCase.id);
      expect(screen.queryByTestId('payment-step')).not.toBeInTheDocument();
      return;
    }
    if (mode === 'duplicate') {
      vi.mocked(supportCasesApi.createPaymentIssueCase).mockRejectedValueOnce(
        new ApiError('Hóa đơn đã có hồ sơ đang xử lý', 409, {
          error: { existingCaseId: createdCase.id },
        }),
      );
    } else {
      vi.mocked(supportCasesApi.createPaymentIssueCase).mockResolvedValue(createdCase);
    }

    render(<FamilyBillingDetailView invoiceId="inv-1" />);

    expect(await screen.findByText(/Chi tiết Hóa đơn #FD998877/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Báo lỗi chuyển khoản/i }));

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText('FD998877')).toBeInTheDocument();
    expect(dialog.queryByText('HD-2026-009')).not.toBeInTheDocument();

    fireEvent.click(
      dialog.getByRole('button', {
        name: 'Tôi đã chuyển tiền thành công nhưng gói chăm sóc vẫn chưa kích hoạt.',
      }),
    );
    fireEvent.click(
      dialog.getByRole('button', { name: 'Gửi báo lỗi chuyển khoản' }),
    );

    await waitFor(() => {
      expect(supportCasesApi.createPaymentIssueCase).toHaveBeenCalledWith({
        contractId: 'ctr-1',
        invoiceId: 'inv-1',
        message:
          'Tôi đã chuyển tiền thành công nhưng gói chăm sóc vẫn chưa kích hoạt.',
      });
    });
    expect(await dialog.findByText('CK-99887766')).toBeInTheDocument();
    if (mode === 'duplicate') {
      expect(supportCasesApi.detail).toHaveBeenCalledWith(createdCase.id);
    }
  });

  it('chỉ hiện hóa đơn Hợp đồng gốc ngoài bảng và hiển thị phụ lục + giá gói + quyền lợi gói bên trong trang chi tiết', async () => {
    const baseInvoice = {
      id: 'inv-base-1',
      contractId: 'ctr-base-1',
      contractNumber: 'DEMO-CONTRACT-002',
      contractStatus: 'ACTIVE',
      packageName: 'Trải nghiệm',
      facilityName: 'Phòng khám FamiDoc',
      doctorName: 'BS. Nguyễn Văn B',
      packageDetails: {
        packageCode: 'PKG-TRIAL',
        packageName: 'Trải nghiệm',
        description: 'Theo dõi sức khỏe gia đình toàn diện định kỳ tại nhà.',
        durationMonths: 3,
        basePriceVnd: 1000000,
        periodicVisitsQuota: 3,
        telehealthQuota: 6,
        videoQuotaPolicy: 'UNLIMITED',
        homeVisitUnitPriceVnd: 350000,
        includedMembers: 2,
        maxMembers: 5,
        additionalMemberMonthlyPriceVnd: 100000,
        quotaPeriod: 'PER_TERM',
      },
      paymentCode: 'FD-BASE-001',
      transferContent: 'FAMIDOC BASE 001',
      amountVnd: 1000000,
      grossAmountVnd: 1000000,
      vatAmountVnd: 0,
      status: 'PAID' as const,
      expectedAccountNumber: '0123456789',
      expectedGateway: 'MBBank',
      createdAt: '2026-11-10T02:35:00Z',
      expiresAt: '2026-11-10T02:50:00Z',
      paidAt: '2026-11-10T02:40:00Z',
      latestTransaction: null,
      openSupportCase: null,
    };

    const addendumInvoice = {
      ...baseInvoice,
      id: 'inv-add-1',
      paymentCode: 'FD-ADD-011',
      addendumId: 'add-1',
      addendumNumber: 'AD0CF27C',
      addendumType: 'ADD_HOME_VISITS',
      addendumDetails: {
        addendumNumber: 'AD0CF27C',
        addendumType: 'ADD_HOME_VISITS',
        extraHomeVisits: 2,
        extraTelehealth: 0,
        extendedEndDate: null,
        additionalAmountVnd: 500000,
        status: 'ACTIVE',
      },
      amountVnd: 500000,
      grossAmountVnd: 500000,
    };

    vi.mocked(paymentsApi.listMyPaymentRequests).mockResolvedValue([
      addendumInvoice,
      baseInvoice,
    ]);

    const { unmount } = render(<FamilyBillingView />);
    expect(await screen.findByText('FD-BASE-001')).toBeInTheDocument();
    // Phụ lục KHÔNG hiển thị thành dòng riêng ngoài bảng
    expect(screen.queryByText('FD-ADD-011')).not.toBeInTheDocument();
    // Có badge báo phụ lục đi kèm trên dòng hợp đồng gốc
    expect(screen.getByText('+1 phụ lục đi kèm')).toBeInTheDocument();
    unmount();

    // Khi bấm vào chi tiết hợp đồng gốc: thấy giá gói, quyền lợi gói và phụ lục đi kèm
    render(<FamilyBillingDetailView invoiceId="inv-base-1" />);
    expect(await screen.findByText('Giá gói & Quyền lợi gói dịch vụ')).toBeInTheDocument();
    expect(screen.getByText('Giá gói dịch vụ')).toBeInTheDocument();
    expect(screen.getByText('Thuế VAT')).toBeInTheDocument();
    expect(screen.queryByText(/\(Gross\)/)).not.toBeInTheDocument();
    expect(screen.queryByText(/GTGT/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^PKG_/)).not.toBeInTheDocument();
    expect(screen.getByText(/Không giới hạn/i)).toBeInTheDocument();
    expect(screen.getByText(/Theo dõi sức khỏe gia đình toàn diện/i)).toBeInTheDocument();
    expect(screen.getByText('Phụ lục đi kèm hợp đồng (1)')).toBeInTheDocument();
    expect(screen.getByText('FD-ADD-011')).toBeInTheDocument();
    expect(screen.getByText(/\+2 lượt khám tại nhà/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xem biên lai phụ lục' }));
    const receiptDialog = within(await screen.findByRole('dialog'));
    expect(receiptDialog.getByText('FD-ADD-011')).toBeInTheDocument();
  });

  it('không khởi tạo BookingPaymentStep khi queryContractId là kỳ gia hạn PENDING_ACTIVATION và hiển thị đủ biên lai PAID của kỳ gia hạn', async () => {
    activeContract = {
      id: 'ctr-active-1',
      contractNumber: 'MC-ACTIVE-01',
      memberCount: 2,
      endDate: '2027-01-21T00:00:00.000Z',
      packageName: 'Trải nghiệm',
    };
    pending = {
      id: 'ctr-renewal-1',
      contractStatus: 'PENDING_ACTIVATION',
      upgradedFromId: 'ctr-active-1',
    };
    selectedContractIdMock = 'ctr-active-1';
    query = new URLSearchParams('contractId=ctr-renewal-1');

    vi.mocked(paymentsApi.listMyPaymentRequests).mockResolvedValue([
      {
        id: 'inv-renewal-paid',
        contractId: 'ctr-renewal-1',
        contractNumber: 'MC-RENEW-01',
        contractStatus: 'PENDING_ACTIVATION',
        packageName: 'Trải nghiệm',
        facilityName: 'Phòng khám FamiDoc',
        paymentCode: 'FD-RENEW-PAID',
        transferContent: 'FAMIDOC RENEW',
        amountVnd: 220000,
        status: 'PAID',
        expectedAccountNumber: '0123456789',
        expectedGateway: 'MBBank',
        createdAt: '2026-12-21T01:00:00Z',
        expiresAt: '2026-12-21T01:15:00Z',
        paidAt: '2026-12-21T01:05:00Z',
        latestTransaction: null,
        openSupportCase: null,
      },
      {
        id: 'inv-active-paid',
        contractId: 'ctr-active-1',
        contractNumber: 'MC-ACTIVE-01',
        contractStatus: 'ACTIVE',
        packageName: 'Trải nghiệm',
        facilityName: 'Phòng khám FamiDoc',
        paymentCode: 'FD-ACTIVE-PAID',
        transferContent: 'FAMIDOC ACTIVE',
        amountVnd: 220000,
        status: 'PAID',
        expectedAccountNumber: '0123456789',
        expectedGateway: 'MBBank',
        createdAt: '2026-11-21T01:00:00Z',
        expiresAt: '2026-11-21T01:15:00Z',
        paidAt: '2026-11-21T01:05:00Z',
        latestTransaction: null,
        openSupportCase: null,
      },
    ]);

    const { unmount } = render(<FamilyBillingView />);

    expect(screen.queryByTestId('payment-step')).not.toBeInTheDocument();
    expect(await screen.findByText('FD-RENEW-PAID')).toBeInTheDocument();
    unmount();

    // Khi vào /family/billing (không có query contractId, đang chọn HĐ gốc ctr-active-1):
    // hiển thị cả biên lai HĐ gốc lẫn biên lai kỳ gia hạn PENDING_ACTIVATION
    query = new URLSearchParams();
    render(<FamilyBillingView />);

    expect(screen.queryByTestId('payment-step')).not.toBeInTheDocument();
    expect(await screen.findByText('FD-RENEW-PAID')).toBeInTheDocument();
    expect(screen.getByText('FD-ACTIVE-PAID')).toBeInTheDocument();
  });
});
