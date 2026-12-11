import { describe, it, expect, vi, beforeEach } from 'vitest';
import { encountersApi } from '../encounters.api';
import { paymentsApi } from '../payments.api';
import { reviewsApi } from '../reviews.api';
import { telehealthApi } from '../telehealth.api';
import { httpClient } from '../http-client';

describe('API clients truyền contractId để cô lập hợp đồng', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('encountersApi.getPendingRescheduleRequests gửi contractId khi có', async () => {
    const getSpy = vi.spyOn(httpClient, 'get').mockResolvedValue([]);
    await encountersApi.getPendingRescheduleRequests('ctr-b');
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/encounters/reschedule-requests/pending',
      { contractId: 'ctr-b' },
    );
  });

  it('encountersApi.getPendingRescheduleRequests không gửi query khi bỏ contractId', async () => {
    const getSpy = vi.spyOn(httpClient, 'get').mockResolvedValue([]);
    await encountersApi.getPendingRescheduleRequests();
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/encounters/reschedule-requests/pending',
      undefined,
    );
  });

  it('paymentsApi.listMyPaymentRequests gửi contractId khi có', async () => {
    const getSpy = vi.spyOn(httpClient, 'get').mockResolvedValue([]);
    await paymentsApi.listMyPaymentRequests({ contractId: 'ctr-b' });
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/payments/my-requests',
      { contractId: 'ctr-b' },
      { cache: 'no-store' },
    );
  });

  it('reviewsApi.listComplaints chuyển contractId vào query', async () => {
    const getSpy = vi
      .spyOn(httpClient, 'get')
      .mockResolvedValue({ items: [], total: 0 });
    await reviewsApi.listComplaints({ contractId: 'ctr-b', page: 1 });
    expect(getSpy.mock.calls[0][1]).toEqual({ contractId: 'ctr-b', page: 1 });
  });

  it('telehealthApi.getEncounters chuyển contractId vào query', async () => {
    const getSpy = vi
      .spyOn(httpClient, 'get')
      .mockResolvedValue({ items: [], total: 0 });
    await telehealthApi.getEncounters({ contractId: 'ctr-b' });
    expect(getSpy.mock.calls[0][1]).toMatchObject({ contractId: 'ctr-b' });
  });
});
