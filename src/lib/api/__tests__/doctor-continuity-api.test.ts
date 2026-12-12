import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/mocks/server';
import { doctorContinuityApi } from '../doctor-continuity.api';

describe('doctorContinuityApi: thao tác khép kín hồ sơ sự cố', () => {
  it.each([
    [
      'terminate-contract',
      { reason: 'Không còn bác sĩ phù hợp' },
      (body: { reason: string }) =>
        doctorContinuityApi.terminateContract('inc-1', body),
    ],
    [
      'withdraw-proposal',
      { note: 'Đổi ứng viên' },
      (body: { note: string }) =>
        doctorContinuityApi.withdrawProposal('inc-1', body),
    ],
    [
      'close-doctor-resumed',
      { note: 'Bác sĩ đã hồi phục' },
      (body: { note: string }) =>
        doctorContinuityApi.closeDoctorResumed('inc-1', body),
    ],
    [
      'family-decision',
      { decision: 'REJECT', rejectAction: 'WAIT_ANOTHER' },
      () =>
        doctorContinuityApi.decideFamilyReplacement('inc-1', {
          decision: 'REJECT',
          rejectAction: 'WAIT_ANOTHER',
        }),
    ],
  ])('POST %s đúng đường dẫn và payload', async (path, body, call) => {
    let received: unknown;
    server.use(
      http.post(
        `*/api/v1/contracts/doctor-incidents/inc-1/${path}`,
        async ({ request }) => {
          received = await request.json();
          return HttpResponse.json({ success: true, data: { id: 'inc-1' } });
        },
      ),
    );

    await expect((call as (b: unknown) => Promise<unknown>)(body)).resolves.toEqual(
      { id: 'inc-1' },
    );
    expect(received).toEqual(body);
  });
});
