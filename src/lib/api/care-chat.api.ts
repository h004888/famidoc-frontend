import { httpClient } from './http-client';
import { unwrapApiEnvelope } from './envelope';

export type CareConversationFilter = 'ALL' | 'UNREAD' | 'ACTIVE' | 'EXPIRED';

export interface CareMemberDto {
  id: string;
  fullName: string;
  relationshipToHead: string;
  dateOfBirth: string | null;
}

export interface CareConversationSummaryDto {
  contractId: string;
  conversationId: string | null;
  contractNumber: string;
  contractStatus: string;
  careGroupName: string | null;
  packageName: string;
  startDate: string;
  endDate: string;
  representativeName: string;
  representativePhone: string | null;
  doctorId: string | null;
  doctorName: string | null;
  doctorSpecialty: string | null;
  isReadOnly?: boolean;
  closedAt?: string | null;
  members: CareMemberDto[];
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unreadCount: number;
  canSend: boolean;
  readOnlyReason: string | null;
}

export interface CareMessageDto {
  id: string;
  conversationId: string;
  senderUserId: string | null;
  senderRole: 'FAMILY_REP' | 'DOCTOR' | 'SYSTEM';
  senderName: string;
  content: string | null;
  attachmentName: string | null;
  attachmentMimeType: string | null;
  attachmentSizeBytes: number | null;
  hasAttachment: boolean;
  createdAt: string;
}

export interface CareMessagesPageDto {
  conversation: CareConversationSummaryDto;
  items: CareMessageDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface CareUnreadSummaryDto {
  totalUnread: number;
  unreadByContractId: Record<string, number>;
}

export type CareChatSseEvent =
  | { type: 'care_message_created'; data: { contractId: string; message: CareMessageDto } }
  | { type: 'care_system_event'; data: { contractId: string; message: CareMessageDto } }
  | { type: 'care_conversation_read'; data: { contractId: string; userId: string; lastReadAt: string } }
  | { type: 'heartbeat'; data: { ts: string } };

function getStreamBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || 'https://api.famidoc.online';
}

export function parseSseChunk(
  buffer: string,
): { events: Array<{ event: string; data: string }>; rest: string } {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const rest = blocks.pop() ?? '';
  const events: Array<{ event: string; data: string }> = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length > 0) {
      events.push({ event: eventName, data: dataLines.join('\n') });
    }
  }

  return { events, rest };
}

export const careChatApi = {
  listConversations: async (params?: {
    filter?: CareConversationFilter;
    search?: string;
  }): Promise<CareConversationSummaryDto[]> => {
    const query = new URLSearchParams();
    if (params?.filter) query.set('filter', params.filter);
    if (params?.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    const res = await httpClient.get<any>(
      `/api/v1/care-chat/conversations${qs ? `?${qs}` : ''}`,
      undefined,
      { cache: 'no-store' },
    );
    const data = unwrapApiEnvelope<{ items: CareConversationSummaryDto[] }>(res);
    return data.items ?? [];
  },

  getUnreadSummary: async (): Promise<CareUnreadSummaryDto> => {
    const res = await httpClient.get<any>(
      '/api/v1/care-chat/unread-summary',
      undefined,
      { cache: 'no-store' },
    );
    return unwrapApiEnvelope<CareUnreadSummaryDto>(res);
  },

  listMessages: async (
    contractId: string,
    params?: { cursor?: string; limit?: number; conversationId?: string },
  ): Promise<CareMessagesPageDto> => {
    const query = new URLSearchParams();
    if (params?.cursor) query.set('cursor', params.cursor);
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.conversationId) query.set('conversationId', params.conversationId);
    const qs = query.toString();
    const res = await httpClient.get<any>(
      `/api/v1/care-chat/conversations/${encodeURIComponent(contractId)}/messages${qs ? `?${qs}` : ''}`,
      undefined,
      { cache: 'no-store' },
    );
    return unwrapApiEnvelope<CareMessagesPageDto>(res);
  },

  sendMessage: async (
    contractId: string,
    content: string,
    conversationId?: string,
  ): Promise<CareMessageDto> => {
    const qs = conversationId
      ? `?conversationId=${encodeURIComponent(conversationId)}`
      : '';
    const res = await httpClient.post<any>(
      `/api/v1/care-chat/conversations/${encodeURIComponent(contractId)}/messages${qs}`,
      { content },
    );
    return unwrapApiEnvelope<CareMessageDto>(res);
  },

  uploadAttachment: async (
    contractId: string,
    file: File,
    caption?: string,
    conversationId?: string,
  ): Promise<CareMessageDto> => {
    const formData = new FormData();
    formData.append('file', file);
    if (caption?.trim()) {
      formData.append('caption', caption.trim());
    }
    const qs = conversationId
      ? `?conversationId=${encodeURIComponent(conversationId)}`
      : '';
    const res = await httpClient.upload<any>(
      `/api/v1/care-chat/conversations/${encodeURIComponent(contractId)}/attachments${qs}`,
      formData,
    );
    return unwrapApiEnvelope<CareMessageDto>(res);
  },

  fetchAttachmentBlob: async (
    contractId: string,
    messageId: string,
    conversationId?: string,
  ): Promise<Blob> => {
    const qs = conversationId
      ? `?conversationId=${encodeURIComponent(conversationId)}`
      : '';
    return httpClient.getBlob(
      `/api/v1/care-chat/conversations/${encodeURIComponent(contractId)}/messages/${encodeURIComponent(messageId)}/attachment${qs}`,
    );
  },

  markAsRead: async (
    contractId: string,
    lastReadMessageId?: string,
    conversationId?: string,
  ) => {
    const qs = conversationId
      ? `?conversationId=${encodeURIComponent(conversationId)}`
      : '';
    const res = await httpClient.post<any>(
      `/api/v1/care-chat/conversations/${encodeURIComponent(contractId)}/read${qs}`,
      lastReadMessageId ? { lastReadMessageId } : {},
    );
    return unwrapApiEnvelope<{ contractId: string; lastReadAt: string }>(res);
  },

  subscribeStream: (
    onEvent: (event: CareChatSseEvent) => void,
    options?: {
      onReconnect?: () => void;
      onStatusChange?: (connected: boolean) => void;
    },
  ): (() => void) => {
    let closed = false;
    let controller: AbortController | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = async () => {
      if (closed) return;
      const token = httpClient.getToken();
      if (!token) {
        options?.onStatusChange?.(false);
        return;
      }

      controller = new AbortController();
      try {
        const response = await fetch(`${getStreamBaseUrl()}/api/v1/care-chat/stream`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          cache: 'no-store',
          signal: controller.signal,
        });

        if (response.status === 401) {
          // Kích hoạt cơ chế refresh token sẵn có của httpClient trước khi thử kết nối lại SSE
          await careChatApi.getUnreadSummary().catch(() => null);
          throw new Error('SSE unauthorized');
        }

        if (!response.ok || !response.body) {
          throw new Error(`SSE status ${response.status}`);
        }

        options?.onStatusChange?.(true);
        if (attempt > 0) {
          options?.onReconnect?.();
        }
        attempt = 0;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!closed) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parsed = parseSseChunk(buffer);
          buffer = parsed.rest;
          for (const raw of parsed.events) {
            try {
              const payload = JSON.parse(raw.data);
              // Hỗ trợ cả frame SSE chuẩn lẫn trường hợp bị proxy/interceptor bọc envelope
              const unwrapped =
                payload &&
                typeof payload === 'object' &&
                payload.success === true &&
                'data' in payload &&
                payload.data &&
                typeof payload.data === 'object' &&
                'data' in payload.data
                  ? payload.data
                  : null;
              const eventType = unwrapped?.type || raw.event;
              const eventData = unwrapped ? unwrapped.data : payload;
              onEvent({
                type: eventType as CareChatSseEvent['type'],
                data: eventData,
              });
            } catch {
              // Bỏ qua event không parse được JSON
            }
          }
        }
      } catch {
        // Reconnect bên dưới nếu chưa bị đóng
      } finally {
        options?.onStatusChange?.(false);
      }

      if (!closed) {
        attempt += 1;
        const delayMs = Math.min(1000 * 2 ** Math.min(attempt - 1, 4), 15000);
        retryTimer = setTimeout(() => {
          void connect();
        }, delayMs);
      }
    };

    void connect();

    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      controller?.abort();
    };
  },
};
