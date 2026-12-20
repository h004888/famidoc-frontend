import { beforeEach, describe, expect, it, vi } from 'vitest';
import { facilitiesApi } from '../facilities.api';
import { httpClient } from '../http-client';

vi.mock('../http-client', () => ({
  httpClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('facilitiesApi.setFacilityTier', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls PATCH /api/v1/admin/facility-tiers/:facilityId with facilityTierId and verified', async () => {
    const mockResponse = {
      success: true,
      data: {
        facilityId: 'fac-1',
        facilityTier: 'CENTRAL',
        facilityTierId: 'tier-2',
        facilityTierName: 'Bệnh viện tuyến TW',
        technicalLevel: 'SPECIALIZED',
        verified: true,
      },
    };
    vi.mocked(httpClient.patch).mockResolvedValue(mockResponse);

    const res = await facilitiesApi.setFacilityTier('fac-1', {
      facilityTierId: 'tier-2',
      verified: true,
    });

    expect(httpClient.patch).toHaveBeenCalledWith(
      '/api/v1/admin/facility-tiers/fac-1',
      { facilityTierId: 'tier-2', verified: true },
    );
    expect(res).toEqual(mockResponse.data);
  });
});
