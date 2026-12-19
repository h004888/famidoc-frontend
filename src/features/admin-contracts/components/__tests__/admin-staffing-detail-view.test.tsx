import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AdminStaffingDetailView } from '../admin-staffing-detail-view';
import { contractsApi } from '@/lib/api';

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../b2b-documenso-sign-panel', () => ({
  B2bDocumensoSignPanel: () => <div data-testid="documenso-panel" />,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    contractsApi: {
      ...actual.contractsApi,
      getStaffingContractById: vi.fn(),
      fetchStaffingSignedPdfBlobUrl: vi.fn(),
    },
  };
});

describe('AdminStaffingDetailView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('chuẩn hoá bản ghi thô từ API và cho Admin chỉnh sửa khi CSYT yêu cầu sửa điều khoản', async () => {
    vi.mocked(contractsApi.getStaffingContractById).mockResolvedValue({
      id: 'b2b-1',
      contractCode: 'STF-2026-ABCD1234',
      facilityId: 'fac-1',
      status: 'REVISION_REQUESTED',
      startDate: '2026-12-12T00:00:00.000Z',
      endDate: '2028-12-12T00:00:00.000Z',
      facilityRevenueRate: '85',
      platformCommissionRate: '15',
      revisionReason: 'Đề nghị tăng tỷ lệ chia sẻ cho CSYT',
      facilitySignedAt: null,
      adminSignedAt: null,
    });

    render(<AdminStaffingDetailView contractId="b2b-1" />);

    expect(await screen.findByText('12/12/2026')).toBeInTheDocument();
    expect(screen.queryByText('STF-2026-ABCD1234')).not.toBeInTheDocument();
    expect(
      screen.getByText('Cơ sở Y tế yêu cầu chỉnh sửa điều khoản hợp đồng'),
    ).toBeInTheDocument();
    expect(screen.getByText('Đề nghị tăng tỷ lệ chia sẻ cho CSYT')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Chỉnh sửa và gửi lại dự thảo/i }),
    ).toHaveAttribute('href', '/admin/contracts/b2b-1/edit?type=staffing');
    expect(screen.queryByTestId('documenso-panel')).not.toBeInTheDocument();
  });

  it('không hiển thị nút Chấm dứt & Tạo hợp đồng mới trên HĐ ACTIVE', async () => {
    vi.mocked(contractsApi.getStaffingContractById).mockResolvedValue({
      id: 'b2b-active-1',
      contractCode: 'STF-2026-ACTIVE01',
      facilityId: 'fac-1',
      facility: { facilityName: 'Phòng khám An Minh' },
      status: 'ACTIVE',
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2028-12-31T00:00:00.000Z',
      facilityRevenueRate: '85',
      platformCommissionRate: '15',
      facilitySignedAt: '2026-01-01T01:00:00.000Z',
      adminSignedAt: '2026-01-01T02:00:00.000Z',
    });
    vi.mocked(contractsApi.fetchStaffingSignedPdfBlobUrl).mockResolvedValue(
      'blob:https://admin.localhost:3000/mock-signed.pdf',
    );

    render(<AdminStaffingDetailView contractId="b2b-active-1" />);

    expect(await screen.findByText(/Đã đủ 2\/2 chữ ký/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Chấm dứt & Tạo hợp đồng mới/i }),
    ).not.toBeInTheDocument();
  });
});
