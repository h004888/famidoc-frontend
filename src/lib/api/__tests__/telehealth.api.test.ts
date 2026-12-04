import { describe, expect, it, vi, beforeEach } from 'vitest';
import { telehealthApi } from '../telehealth.api';
import { httpClient } from '../http-client';

vi.mock('../http-client', () => ({
  httpClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    upload: vi.fn(),
    getBlob: vi.fn(),
  },
}));

describe('telehealthApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('issueSessionToken unwraps API envelope', async () => {
    (httpClient.post as any).mockResolvedValue({
      success: true,
      data: {
        token: 'lk-jwt',
        url: 'wss://rtc.famidoc.online',
        roomName: 'telehealth-enc-1',
        participantIdentity: 'FAMILY_REP:u1',
        session: { id: 's1', encounterId: 'enc-1', roomSid: 'telehealth-enc-1' },
      },
    });

    const res = await telehealthApi.issueSessionToken('enc-1');
    expect(httpClient.post).toHaveBeenCalledWith('/api/v1/telehealth/sessions/enc-1/token', {});
    expect(res.token).toBe('lk-jwt');
    expect(res.url).toBe('wss://rtc.famidoc.online');
  });

  it('uploadAttachment gửi multipart qua httpClient.upload (không JSON.stringify FormData)', async () => {
    (httpClient.upload as any).mockResolvedValue({
      success: true,
      data: { id: 'm1', attachmentName: 'bp.png' },
    });

    const file = new File(['abc'], 'bp.png', { type: 'image/png' });
    const res = await telehealthApi.uploadAttachment('enc-1', file, 'Máy đo');

    expect(httpClient.post).not.toHaveBeenCalled();
    expect(httpClient.upload).toHaveBeenCalledTimes(1);
    const [url, body] = (httpClient.upload as any).mock.calls[0];
    expect(url).toBe('/api/v1/telehealth/sessions/enc-1/messages/attachment');
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('file')).toBe(file);
    expect(body.get('caption')).toBe('Máy đo');
    expect(res.attachmentName).toBe('bp.png');
  });

  it('fetchAttachmentBlob tải nhị phân qua httpClient.getBlob', async () => {
    const blob = new Blob(['img'], { type: 'image/png' });
    (httpClient.getBlob as any).mockResolvedValue(blob);

    const res = await telehealthApi.fetchAttachmentBlob('enc-1', 'm1');
    expect(httpClient.getBlob).toHaveBeenCalledWith(
      '/api/v1/telehealth/sessions/enc-1/messages/m1/attachment',
    );
    expect(res).toBe(blob);
  });

  it('saveConsultNote gửi PUT ghi chú tư vấn kèm patientId', async () => {
    (httpClient.put as any).mockResolvedValue({
      success: true,
      data: { id: 'n1', patientId: 'p1', conditionSummary: 'Viêm họng' },
    });

    const res = await telehealthApi.saveConsultNote('enc-1', {
      patientId: 'p1',
      conditionSummary: 'Viêm họng',
      share: true,
    });
    expect(httpClient.put).toHaveBeenCalledWith('/api/v1/telehealth/sessions/enc-1/notes', {
      patientId: 'p1',
      conditionSummary: 'Viêm họng',
      share: true,
    });
    expect(res.id).toBe('n1');
  });

  it('completeEncounter gửi danh sách thành viên đã tư vấn', async () => {
    (httpClient.post as any).mockResolvedValue({
      success: true,
      data: { id: 'enc-1', encounterStatus: 'COMPLETED', notes: [] },
    });

    const res = await telehealthApi.completeEncounter('enc-1', ['p1', 'p2']);
    expect(httpClient.post).toHaveBeenCalledWith('/api/v1/telehealth/sessions/enc-1/complete', {
      attendedPatientIds: ['p1', 'p2'],
    });
    expect(res.encounterStatus).toBe('COMPLETED');
  });
});
