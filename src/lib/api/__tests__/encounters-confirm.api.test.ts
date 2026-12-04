import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encountersApi } from '../encounters.api';
import { httpClient } from '../http-client';

vi.mock('../http-client', () => ({
  httpClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn().mockResolvedValue({ success: true, data: { id: 'enc-1' } }),
  },
}));

describe('encountersApi.confirmEncounter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (httpClient.patch as any).mockResolvedValue({ success: true, data: { id: 'enc-1' } });
  });

  it('gửi giờ bác sĩ chốt (confirmedTime) lên backend', async () => {
    await encountersApi.confirmEncounter('enc-1', { confirmed: true, confirmedTime: '10:00' });
    expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/encounters/enc-1/confirm', {
      confirmed: true,
      confirmedTime: '10:00',
    });
  });

  it('vẫn hỗ trợ cách gọi cũ (id, confirmed, confirmedTime)', async () => {
    await encountersApi.confirmEncounter('enc-1', true, '14:15');
    expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/encounters/enc-1/confirm', {
      confirmed: true,
      confirmedTime: '14:15',
    });
  });

  it('không gửi confirmedTime khi từ chối', async () => {
    await encountersApi.confirmEncounter('enc-1', { confirmed: false, confirmedTime: '10:00' });
    expect(httpClient.patch).toHaveBeenCalledWith('/api/v1/encounters/enc-1/confirm', {
      confirmed: false,
    });
  });
});
