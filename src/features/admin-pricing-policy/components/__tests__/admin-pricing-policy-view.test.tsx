import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPricingPolicyView } from '../admin-pricing-policy-view';
import { pricingPolicyApi } from '@/lib/api';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    pricingPolicyApi: {
      ...actual.pricingPolicyApi,
      getAdmin: vi.fn(),
      publish: vi.fn(),
      listPendingFacilityTiers: vi.fn(),
    },
  };
});

const zero = { homeVisitVnd: 0, videoVnd: 0 };
const policy = {
  version: 2,
  facilityTierSurcharges: {
    STANDARD_CLINIC: zero,
    PREMIUM_PRIVATE: { homeVisitVnd: 150000, videoVnd: 50000 },
    PROVINCIAL: { homeVisitVnd: 100000, videoVnd: 30000 },
    CENTRAL: { homeVisitVnd: 200000, videoVnd: 60000 },
  },
  doctorGroupSurcharges: {
    BASIC: zero,
    GROUP_1: { homeVisitVnd: 50000, videoVnd: 20000 },
    GROUP_2: { homeVisitVnd: 100000, videoVnd: 40000 },
    GROUP_3: { homeVisitVnd: 200000, videoVnd: 80000 },
  },
  note: 'Bản đầu',
  createdAt: '2026-12-01T00:00:00.000Z',
};

describe('AdminPricingPolicyView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(pricingPolicyApi.getAdmin).mockResolvedValue({ active: policy, history: [policy] });
    vi.mocked(pricingPolicyApi.listPendingFacilityTiers).mockResolvedValue([
      {
        facilityId: 'fac-1',
        facilityName: 'BV Tỉnh A',
        declaredTier: 'PROVINCIAL',
        declaredTierLabel: 'CSYT tuyến tỉnh/huyện',
        verifiedAt: null,
        verifiedBy: null,
        effectiveTier: 'STANDARD_CLINIC',
        effectiveTierLabel: 'Phòng khám thông thường',
        pendingVerification: true,
      },
    ]);
  });

  it('hiển thị phiên bản hiện hành, CSYT chờ xác nhận và ví dụ mức cao nhất', async () => {
    render(<AdminPricingPolicyView />);
    expect(await screen.findByText('Đang áp dụng: phiên bản 2')).toBeInTheDocument();
    expect(screen.getByText('BV Tỉnh A').closest('a')).toHaveAttribute('href', '/admin/facilities/fac-1');
    expect(screen.getByText(/400\.000 đ mỗi lượt tại nhà/)).toBeInTheDocument();
  });

  it('lưu phiên bản mới với số đã nhập', async () => {
    vi.mocked(pricingPolicyApi.publish).mockResolvedValue({ ...policy, version: 3 });
    render(<AdminPricingPolicyView />);
    const input = await screen.findByLabelText('CSYT tuyến trung ương – phụ thu mỗi lượt khám tại nhà');
    fireEvent.change(input, { target: { value: '250.000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản mới' }));
    await waitFor(() => {
      expect(pricingPolicyApi.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          facilityTierSurcharges: expect.objectContaining({
            CENTRAL: { homeVisitVnd: 250000, videoVnd: 60000 },
          }),
        }),
      );
    });
  });

  it('chặn lưu khi nhập số âm hoặc không hợp lệ', async () => {
    render(<AdminPricingPolicyView />);
    const input = await screen.findByLabelText('PGS / GS – phụ thu mỗi lượt tư vấn video');
    fireEvent.change(input, { target: { value: '-5' } });
    expect(screen.getByRole('button', { name: 'Lưu phiên bản mới' })).toBeDisabled();
  });
});
