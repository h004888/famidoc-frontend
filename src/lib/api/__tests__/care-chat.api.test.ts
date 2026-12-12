import { describe, expect, it, vi, beforeEach } from 'vitest';
import { careChatApi, parseSseChunk } from '../care-chat.api';
import { httpClient } from '../http-client';

describe('careChatApi', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('parses SSE chunks with event names and keeps incomplete trailing buffer', () => {
    const raw =
      'event: care_message_created\ndata: {"contractId":"c1"}\n\nevent: heartbeat\ndata: {"ts":"123"';
    const parsed = parseSseChunk(raw);
    expect(parsed.events).toEqual([
      { event: 'care_message_created', data: '{"contractId":"c1"}' },
    ]);
    expect(parsed.rest).toBe('event: heartbeat\ndata: {"ts":"123"');
  });

  it('calls contract-scoped endpoints via httpClient', async () => {
    const getSpy = vi.spyOn(httpClient, 'get').mockResolvedValue({
      success: true,
      data: { totalUnread: 3, unreadByContractId: { 'c-1': 3 } },
    });
    const postSpy = vi.spyOn(httpClient, 'post').mockResolvedValue({
      success: true,
      data: { id: 'm-1', content: 'Hello' },
    });

    const summary = await careChatApi.getUnreadSummary();
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/care-chat/unread-summary',
      undefined,
      { cache: 'no-store' },
    );
    expect(summary.totalUnread).toBe(3);

    const sent = await careChatApi.sendMessage('c-1', 'Hello');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/care-chat/conversations/c-1/messages',
      { content: 'Hello' },
    );
    expect(sent.id).toBe('m-1');
  });
});
