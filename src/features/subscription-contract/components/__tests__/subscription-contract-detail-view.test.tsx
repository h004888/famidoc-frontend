import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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
      await screen.findByText(/Không tự xếp lịch sẵn — chủ động đặt trực tiếp với/i),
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
      expect(screen.getByText('Tư Vấn Video Telehealth 24/7')).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: /Đặt lịch Tư vấn Video/i })).not.toBeInTheDocument();
    first.unmount();

    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValueOnce({
      ...baseDetail,
      contractStatus: 'CANCELLED',
    } as any);

    render(<SubscriptionContractDetailView contractId="ctr-1" />);
    await waitFor(() => {
      expect(screen.getByText('Tư Vấn Video Telehealth 24/7')).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: /Đặt lịch Tư vấn Video/i })).not.toBeInTheDocument();
  });
});
