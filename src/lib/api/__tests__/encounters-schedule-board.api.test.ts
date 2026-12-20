import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encountersApi } from '../encounters.api';
import { httpClient } from '../http-client';

describe('encountersApi.getFacilityScheduleBoard', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('calls /api/v1/encounters/facility/schedule-board without encounterType when omitted', async () => {
    const getSpy = vi.spyOn(httpClient, 'get').mockResolvedValue({
      data: { facilityId: 'fac-1', encounters: [], pendingRescheduleRequests: [] },
    } as any);

    await encountersApi.getFacilityScheduleBoard();

    expect(getSpy).toHaveBeenCalledWith('/api/v1/encounters/facility/schedule-board', {
      fromDate: undefined,
      toDate: undefined,
      facilityId: undefined,
    });
  });

  it('passes encounterType query param when provided', async () => {
    const getSpy = vi.spyOn(httpClient, 'get').mockResolvedValue({
      data: { facilityId: 'fac-1', encounters: [], pendingRescheduleRequests: [] },
    } as any);

    await (encountersApi.getFacilityScheduleBoard as any)(
      '2026-12-21',
      '2026-12-21',
      undefined,
      'TELEHEALTH',
    );

    expect(getSpy).toHaveBeenCalledWith('/api/v1/encounters/facility/schedule-board', {
      fromDate: '2026-12-21',
      toDate: '2026-12-21',
      facilityId: undefined,
      encounterType: 'TELEHEALTH',
    });
  });
});
