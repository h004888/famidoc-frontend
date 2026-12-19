import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SubscriptionContractDetailView } from '../subscription-contract-detail-view';
import { contractsApi } from '@/lib/api';

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    contractsApi: {
      ...actual.contractsApi,
      getMedicalContractDetail: vi.fn(),
      downloadSignedPdf: vi.fn(),
      cancelFamilyContract: vi.fn(),
      cancelDraftContract: vi.fn(),
    },
  };
});

const baseDetail = {
  id: 'ctr-1',
  contractNumber: 'FMD-HD-2026-0001',
  contractStatus: 'ACTIVE',
  totalAmount: 1990000,
  startDate: '2026-11-28T00:00:00.000Z',
  endDate: '2027-02-28T00:00:00.000Z',
  createdAt: '2026-11-28T00:00:00.000Z',
  remainingHomeVisits: 2,
  remainingTelehealth: 1,
  signedPdfUrl: null,
  documensoItemId: null,
  doctor: {
    id: 'doc-1',
    doctorName: 'BS. CKI Lê Quang Minh',
  },
  facility: {
    id: 'fac-1',
    facilityName: 'Phòng khám Đa khoa FamiDoc',
  },
  servicePackage: {
    id: 'pkg-1',
    packageName: 'Gói Trải nghiệm',
    periodicVisitsQuota: 2,
    telehealthQuota: 1,
    videoQuotaPolicy: 'FIXED',
  },
};

describe('SubscriptionContractDetailView (X-case 8)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(contractsApi.downloadSignedPdf).mockResolvedValue(
      new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
    );
  });

  it('shows R3 explanation and /family/appointments/book-video CTA when contractStatus is ACTIVE and telehealth quota remains', async () => {
    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValueOnce(baseDetail as any);

    render(<SubscriptionContractDetailView contractId="ctr-1" />);

    expect(
      await screen.findByText(/Không tự xếp lịch sẵn — chủ động đặt lịch với/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/BS\.\s*BS\./i)).not.toBeInTheDocument();
    expect(screen.getByText(/· BS\. CKI Lê Quang Minh/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Đặt lịch Tư vấn Video/i })).toHaveAttribute(
      'href',
      '/family/appointments/book-video?contractId=ctr-1',
    );
  });

  it('hides booking CTA when contractStatus is EXPIRED or CANCELLED', async () => {
    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValueOnce({
      ...baseDetail,
      contractStatus: 'EXPIRED',
    } as any);

    const first = render(<SubscriptionContractDetailView contractId="ctr-1" />);
    await waitFor(() => {
      expect(screen.getByText('Tư Vấn Video Telehealth')).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: /Đặt lịch Tư vấn Video/i })).not.toBeInTheDocument();
    first.unmount();

    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValueOnce({
      ...baseDetail,
      contractStatus: 'CANCELLED',
    } as any);

    render(<SubscriptionContractDetailView contractId="ctr-1" />);
    await waitFor(() => {
      expect(screen.getByText('Tư Vấn Video Telehealth')).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: /Đặt lịch Tư vấn Video/i })).not.toBeInTheDocument();
  });

  it('displays activeChildRenewal card for PENDING_PAYMENT and PENDING_ACTIVATION', async () => {
    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValueOnce({
      ...baseDetail,
      activeChildRenewal: {
        id: 'ren-pay-1',
        contractNumber: 'FMD-REN-001',
        contractStatus: 'PENDING_PAYMENT',
        startDate: '2027-03-01T00:00:00.000Z',
        endDate: '2027-06-01T00:00:00.000Z',
        holdExpiresAt: '2026-12-12T00:00:00.000Z',
      },
    } as any);

    const first = render(<SubscriptionContractDetailView contractId="ctr-1" />);
    const card1 = await screen.findByTestId('active-child-renewal-card');
    expect(card1).not.toHaveTextContent('#FMD-REN-001');
    expect(card1).toHaveTextContent('Kỳ gia hạn chờ thanh toán');
    expect(screen.getByRole('button', { name: /Tiếp tục thanh toán/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hủy gia hạn/i })).toBeInTheDocument();
    first.unmount();

    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValueOnce({
      ...baseDetail,
      activeChildRenewal: {
        id: 'ren-act-1',
        contractNumber: 'FMD-REN-002',
        contractStatus: 'PENDING_ACTIVATION',
        startDate: '2027-03-01T00:00:00.000Z',
        endDate: '2027-06-01T00:00:00.000Z',
        holdExpiresAt: null,
      },
    } as any);

    render(<SubscriptionContractDetailView contractId="ctr-1" />);
    const card2 = await screen.findByTestId('active-child-renewal-card');
    expect(card2).not.toHaveTextContent('#FMD-REN-002');
    expect(card2).toHaveTextContent('Kỳ gia hạn đã thanh toán – chờ hiệu lực');
    expect(screen.queryByRole('button', { name: /Tiếp tục thanh toán/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hủy kỳ gia hạn/i })).toBeInTheDocument();
  });

  it('allows 1-step family self-cancellation with reason + warning ack and refreshes to TERMINATED with 0 quotas', async () => {
    vi.mocked(contractsApi.getMedicalContractDetail)
      .mockResolvedValueOnce(baseDetail as any)
      .mockResolvedValueOnce({
        ...baseDetail,
        contractStatus: 'TERMINATED',
        remainingHomeVisits: 0,
        remainingTelehealth: 0,
      } as any);
    vi.mocked(contractsApi.cancelFamilyContract).mockResolvedValueOnce({
      id: 'ctr-1',
      contractStatus: 'TERMINATED',
      terminationReason: 'Gia đình chuyển sang tỉnh khác sinh sống',
      refundProcessed: false,
    });

    render(<SubscriptionContractDetailView contractId="ctr-1" />);

    const cancelBtn = await screen.findByRole('button', { name: /Hủy gói dịch vụ/i });
    fireEvent.click(cancelBtn);

    const confirmBtn = screen.getByRole('button', { name: /Xác nhận hủy gói/i }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    const textarea = screen.getByLabelText(/Lý do hủy gói/i);
    fireEvent.change(textarea, {
      target: { value: 'Gia đình chuyển sang tỉnh khác sinh sống' },
    });
    expect(confirmBtn.disabled).toBe(true);

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(confirmBtn.disabled).toBe(false);

    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(contractsApi.cancelFamilyContract).toHaveBeenCalledWith(
        'ctr-1',
        'Gia đình chuyển sang tỉnh khác sinh sống',
      );
    });

    await waitFor(() => {
      expect(screen.getByText('Đã chấm dứt')).toBeInTheDocument();
    });
    expect(screen.getByText('Còn 0 / 2 lượt')).toBeInTheDocument();
    expect(screen.getByText('Còn 0 / 1 lượt')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Đặt lịch Tư vấn Video/i })).not.toBeInTheDocument();
  });

  it('displays 0 remaining quotas on TERMINATED contracts even if payload had stale non-zero counts', async () => {
    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValueOnce({
      ...baseDetail,
      contractStatus: 'TERMINATED',
      remainingHomeVisits: 2,
      remainingTelehealth: 1,
    } as any);

    render(<SubscriptionContractDetailView contractId="ctr-1" />);

    await waitFor(() => {
      expect(screen.getByText('Đã chấm dứt')).toBeInTheDocument();
    });
    expect(screen.getByText('Còn 0 / 2 lượt')).toBeInTheDocument();
    expect(screen.getByText('Còn 0 / 1 lượt')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Đặt lịch Tư vấn Video/i })).not.toBeInTheDocument();
  });
});
