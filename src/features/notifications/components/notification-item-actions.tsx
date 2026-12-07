'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  getNotificationDetailHref,
  getSecondaryActionHref,
  type NotificationRole,
} from '../hooks/notification-detail-links';
import type { NotificationItem } from '../hooks/use-notification-feed';

interface NotificationItemActionsProps {
  role: NotificationRole;
  item: NotificationItem;
  /** Hành động theo nhóm (vd. "Thụ lý khiếu nại" → trang danh sách). */
  action?: { href: string; label: string } | null;
  onMarkRead: (ids: string[]) => void;
}

/**
 * Cụm nút chuẩn cho một thông báo ở Trung tâm thông báo:
 * [Đánh dấu đã đọc] [hành động nhóm — chỉ khi khác trang chi tiết] [Xem chi tiết →]
 */
export function NotificationItemActions({ role, item, action, onMarkRead }: NotificationItemActionsProps) {
  const detailHref = getNotificationDetailHref(role, item, action?.href);
  const secondaryHref = getSecondaryActionHref(action?.href, detailHref);
  const markOnOpen = () => {
    if (!item.isRead) onMarkRead([item.id]);
  };

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
      {!item.isRead && (
        <Button type="button" variant="ghost" size="sm" onClick={() => onMarkRead([item.id])}>
          Đánh dấu đã đọc
        </Button>
      )}
      {secondaryHref && action && (
        <Button asChild size="sm" variant="outline">
          <Link href={secondaryHref} onClick={markOnOpen}>
            {action.label}
          </Link>
        </Button>
      )}
      {detailHref && (
        <Button asChild size="sm">
          <Link href={detailHref} onClick={markOnOpen} aria-label={`Xem chi tiết: ${item.title}`}>
            Xem chi tiết
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      )}
    </div>
  );
}
