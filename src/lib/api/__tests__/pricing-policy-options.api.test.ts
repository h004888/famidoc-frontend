import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pricingPolicyApi } from '../pricing-policy.api';
import { httpClient } from '../http-client';

describe('pricingPolicyApi.getAdminOptions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('gọi đúng endpoint options và trả dữ liệu đã gỡ envelope', async () => {
    const payload = {
      facilityTiers: [
        {
          tier: 'CENTRAL',
          label: 'CSYT tuyến trung ương',
          items: ['Bệnh viện Hạng I'],
        },
      ],
      doctorGroups: [{ group: 'BASIC', label: 'Bác sĩ đa khoa (BS)' }],
    };
    const getSpy = vi
      .spyOn(httpClient, 'get')
      .mockResolvedValue({ success: true, data: payload } as never);

    const result = await pricingPolicyApi.getAdminOptions();

    expect(getSpy).toHaveBeenCalledWith('/api/v1/admin/pricing-policy/options');
    expect(result).toEqual(payload);
  });
});
