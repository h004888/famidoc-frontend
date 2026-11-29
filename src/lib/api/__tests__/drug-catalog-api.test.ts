import { describe, expect, it, vi, beforeEach } from 'vitest';
import { httpClient } from '../http-client';
import { drugCatalogApi } from '../drug-catalog.api';

vi.mock('../http-client', () => ({
  httpClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('drugCatalogApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('search gọi GET /drug-catalog?q=para', async () => {
    vi.mocked(httpClient.get).mockResolvedValueOnce({ data: [] } as never);
    await drugCatalogApi.search('para');
    expect(httpClient.get).toHaveBeenCalledWith(
      '/api/v1/drug-catalog',
      { q: 'para' },
      expect.any(Object),
    );
  });
});
