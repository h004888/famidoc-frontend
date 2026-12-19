'use client';

import { useEffect, useState } from 'react';
import { unwrapApiEnvelope } from '@/lib/api/envelope';
import { httpClient } from '@/lib/api/http-client';

/**
 * Lõi dùng chung cho các hook thông báo theo vai trò (bác sĩ, cơ sở y tế, gia đình):
 * cùng endpoint, cùng cơ chế polling 30 giây / làm mới khi focus / sự kiện refresh.
 */

export interface NotificationItem {
  id: string;
  title: string;
  content: string;
  type: string;
  referenceId: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationPage<T extends NotificationItem> {
  items: T[];
  total: number;
  unreadCount: number;
}

const endpoint = '/api/v1/notifications';
const POLL_INTERVAL_MS = 30_000;
const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatNotificationTime(item: NotificationItem) {
  return timeFormatter.format(new Date(item.createdAt));
}

interface NotificationFeedOptions {
  /** Tên sự kiện `window` dùng để yêu cầu tải lại danh sách. */
  refreshEvent: string;
  /** Thông báo lỗi hiển thị khi tải danh sách thất bại. */
  errorMessage: string;
  userId: string | undefined;
  page: number;
  limit: number;
  filter: string;
  /** Lọc theo loại thông báo (query `type`); bỏ qua khi `undefined`. */
  type?: string;
  /** Ngày bắt đầu lọc (ISO yyyy-mm-dd, query `from`). */
  from?: string;
  /** Ngày kết thúc lọc (ISO yyyy-mm-dd, query `to`). */
  to?: string;
}

export function useNotificationFeed<T extends NotificationItem>({
  refreshEvent,
  errorMessage,
  userId,
  page,
  limit,
  filter,
  type,
  from,
  to,
}: NotificationFeedOptions) {
  const normalizedType = type || undefined;
  const normalizedFrom = from || undefined;
  const normalizedTo = to || undefined;
  const key = userId
    ? `${userId}:${page}:${limit}:${filter}:${normalizedType ?? ''}:${normalizedFrom ?? ''}:${normalizedTo ?? ''}`
    : '';
  const [result, setResult] = useState<{
    key: string;
    data?: NotificationPage<T>;
    error?: string;
  }>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!key) return;
    let controller: AbortController | undefined;
    const load = () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      httpClient
        .get(
          endpoint,
          {
            page,
            limit,
            unreadOnly: filter === 'unread' ? 'true' : undefined,
            type: normalizedType,
            from: normalizedFrom,
            to: normalizedTo,
          },
          { signal: request.signal, cache: 'no-store' },
        )
        .then(
          (response) => {
            if (!request.signal.aborted) {
              setResult({
                key,
                data: unwrapApiEnvelope<NotificationPage<T>>(response),
              });
            }
          },
          () => {
            if (!request.signal.aborted) {
              setResult((current) => ({
                key,
                data: current?.key === key ? current.data : undefined,
                error: errorMessage,
              }));
            }
          },
        );
    };
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, POLL_INTERVAL_MS);
    window.addEventListener('focus', load);
    window.addEventListener(refreshEvent, load);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
      window.removeEventListener(refreshEvent, load);
    };
  }, [
    errorMessage,
    filter,
    key,
    limit,
    normalizedFrom,
    normalizedTo,
    normalizedType,
    page,
    refreshEvent,
    version,
  ]);

  const visible = result?.key === key ? result : undefined;
  return { ...visible, reload: () => setVersion((value) => value + 1) };
}

export interface MarkAllNotificationsReadResult {
  updatedCount: number;
  unreadCount: number;
}

export async function markNotificationsRead(ids: string[], refreshEvent: string) {
  if (!ids.length) return;
  const outcomes = await Promise.allSettled(
    ids.map((id) =>
      httpClient.patch(`${endpoint}/${encodeURIComponent(id)}/read`),
    ),
  );
  window.dispatchEvent(new Event(refreshEvent));
  if (outcomes.some((outcome) => outcome.status === 'rejected')) {
    throw new Error('Chưa đánh dấu được một số thông báo. Vui lòng thử lại.');
  }
}

export async function markAllNotificationsRead(
  refreshEvent: string,
  type?: string,
): Promise<MarkAllNotificationsReadResult> {
  const query = type ? `?type=${encodeURIComponent(type)}` : '';
  const response = await httpClient.patch(`${endpoint}/read-all${query}`);
  window.dispatchEvent(new Event(refreshEvent));
  return unwrapApiEnvelope<MarkAllNotificationsReadResult>(response);
}
