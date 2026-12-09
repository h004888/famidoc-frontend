import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FacilityTierAdminCard } from '../facility-tier-cards';
import { pricingPolicyApi } from '@/lib/api';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    pricingPolicyApi: {
      ...actual.pricingPolicyApi,
      getFacilityTier: vi.fn(),
      setFacilityTier: vi.fn(),
    },
  };
});

describe('FacilityTierAdminCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('avoids duplicate tier label when declaredTier equals effectiveTier', async () => {
    vi.mocked(pricingPolicyApi.getFacilityTier).mockResolvedValue({
      facilityId: 'FAC-1',
      facilityName: 'Bệnh viện Kiểm Thử',
      declaredTier: 'STANDARD_CLINIC',
      effectiveTier: 'STANDARD_CLINIC',
      declaredTierLabel: 'Phòng khám thông thường',
      effectiveTierLabel: 'Phòng khám thông thường',
      pendingVerification: false,
      verifiedAt: null,
      verifiedBy: null,
    });

    render(<FacilityTierAdminCard facilityId="FAC-1" />);

    const summary = await screen.findByText(/Đang áp dụng:/i);
    expect(summary).toHaveTextContent('Đang áp dụng: Phòng khám thông thường');
    expect(screen.queryByText(/CSYT tự khai:/i)).not.toBeInTheDocument();
  });

  it('shows error state with retry button when loading fails and disables confirm when already verified at same tier', async () => {
    vi.mocked(pricingPolicyApi.getFacilityTier)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        facilityId: 'FAC-1',
        facilityName: 'Bệnh viện Kiểm Thử',
        declaredTier: 'PREMIUM_PRIVATE',
        effectiveTier: 'PREMIUM_PRIVATE',
        declaredTierLabel: 'Phòng khám/BV tư nhân cao cấp',
        effectiveTierLabel: 'Phòng khám/BV tư nhân cao cấp',
        pendingVerification: false,
        verifiedAt: '2026-12-08T10:00:00.000Z',
        verifiedBy: 'ADMIN-1',
      });

    render(<FacilityTierAdminCard facilityId="FAC-1" />);

    const retryBtn = await screen.findByRole('button', { name: /Thử lại/i });
    fireEvent.click(retryBtn);

    const confirmBtn = await screen.findByRole('button', { name: /Xác nhận hạng/i });
    expect(confirmBtn).toBeDisabled();
    expect(screen.getByRole('button', { name: /Bỏ xác nhận/i })).toBeEnabled();
  });
});
