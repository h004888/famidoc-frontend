'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Bell } from 'lucide-react';
import { EmptyState } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { NotificationItemActions } from './notification-item-actions';
import { NotificationPagination } from './notification-pagination';
import type { NotificationRole } from '../hooks/notification-detail-links';
import { FamilyNotificationsView } from './family-notifications-view';
import { FacilityNotificationsView } from './facility-notifications-view';
import { useFamilyNotificationOwner } from '../hooks/use-family-notifications';
import { useFacilityNotificationOwner } from '../hooks/use-facility-notifications';
import {
  getAdminNotificationAction,
  getAdminNotificationTime,
  markAllAdminNotificationsRead,
  markAdminNotificationsRead,
  useAdminNotificationOwner,
  useAdminNotifications,
} from '../hooks/use-admin-notifications';
import {
  getDoctorNotificationAction,
  getDoctorNotificationTime,
  markAllDoctorNotificationsRead,
  markDoctorNotificationsRead,
  useDoctorNotificationOwner,
  useDoctorNotifications,
} from '../hooks/use-doctor-notifications';
import type { NotificationItem } from '../hooks/use-notification-feed';

export function NotificationsView() {
  const owner = useFamilyNotificationOwner();
  const facilityOwner = useFacilityNotificationOwner();
  const doctorOwner = useDoctorNotificationOwner();
  const adminOwner = useAdminNotificationOwner();
  if (owner) return <FamilyNotificationsView key={owner} userId={owner} />;
  if (facilityOwner) return <FacilityNotificationsView key={facilityOwner} userId={facilityOwner} />;
  if (doctorOwner) return <DoctorNotificationsView key={doctorOwner} userId={doctorOwner} />;
  if (adminOwner) return <AdminNotificationsView key={adminOwner} userId={adminOwner} />;
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8">
      <EmptyState
        icon="notifications_none"
        title="Đăng nhập để xem thông báo"
        description="Thông báo được gửi theo tài khoản của bạn."
      />
    </div>
  );
}

const DEFAULT_PAGE_LIMIT = 10;

function DoctorNotificationsView({ userId }: { userId: string }) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_LIMIT);
  const feed = useDoctorNotifications(userId, page, limit, filter);
  return (
    <RoleNotificationsCenter
      role="doctor"
      title="Trung tâm thông báo Bác sĩ"
      description="Theo dõi lịch hẹn, xác nhận từ gia đình và nhắc hạn hồ sơ bệnh án."
      emptyDescription="Các cập nhật về ca khám và hồ sơ bệnh án sẽ hiển thị tại đây."
      feed={feed}
      filter={filter}
      page={page}
      limit={limit}
      onFilterChange={(nextFilter) => {
        setPage(1);
        setFilter(nextFilter);
      }}
      onPageChange={setPage}
      onLimitChange={(nextLimit) => {
        setPage(1);
        setLimit(nextLimit);
      }}
      getAction={getDoctorNotificationAction}
      getTime={getDoctorNotificationTime}
      markRead={markDoctorNotificationsRead}
      markAllRead={markAllDoctorNotificationsRead}
    />
  );
}

function AdminNotificationsView({ userId }: { userId: string }) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_LIMIT);
  const feed = useAdminNotifications(userId, page, limit, filter);
  return (
    <RoleNotificationsCenter
      role="admin"
      title="Thông báo Quản trị viên"
      description="Khiếu nại tranh chấp, đối soát thanh toán, hồ sơ bác sĩ và cơ sở y tế cần xử lý."
      emptyDescription="Các yêu cầu cần quản trị viên xử lý sẽ hiển thị tại đây."
      feed={feed}
      filter={filter}
      page={page}
      limit={limit}
      onFilterChange={(nextFilter) => {
        setPage(1);
        setFilter(nextFilter);
      }}
      onPageChange={setPage}
      onLimitChange={(nextLimit) => {
        setPage(1);
        setLimit(nextLimit);
      }}
      getAction={getAdminNotificationAction}
      getTime={getAdminNotificationTime}
      markRead={markAdminNotificationsRead}
      markAllRead={markAllAdminNotificationsRead}
    />
  );
}

interface NotificationAction {
  href: string;
  label: string;
  type: string;
}

interface RoleNotificationsCenterProps {
  role: NotificationRole;
  title: string;
  description: string;
  emptyDescription: string;
  feed: {
    data?: { items: NotificationItem[]; total: number; unreadCount: number };
    error?: string;
  };
  filter: 'all' | 'unread';
  page: number;
  limit: number;
  onFilterChange: (filter: 'all' | 'unread') => void;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  getAction: (item: NotificationItem) => NotificationAction;
  getTime: (item: NotificationItem) => string;
  markRead: (ids: string[]) => Promise<void>;
  markAllRead?: () => Promise<void>;
}

function RoleNotificationsCenter({
  role,
  title,
  description,
  emptyDescription,
  feed,
  filter,
  page,
  limit,
  onFilterChange,
  onPageChange,
  onLimitChange,
  getAction,
  getTime,
  markRead,
  markAllRead,
}: RoleNotificationsCenterProps) {
  const items = feed.data?.items ?? [];
  const total = feed.data?.total ?? 0;
  const unreadCount = feed.data?.unreadCount ?? 0;

  const handleMarkRead = (ids: string[]) => {
    const removesAllOnUnreadPage =
      filter === 'unread' &&
      page > 1 &&
      items.length > 0 &&
      items.every((item) => item.isRead || ids.includes(item.id));
    void markRead(ids)
      .then(() => {
        if (removesAllOnUnreadPage) {
          onPageChange(page - 1);
        }
      })
      .catch((error: Error) => toast.error(error.message));
  };

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 font-sans antialiased">
      <main className="w-full max-w-4xl mx-auto py-5 sm:py-8 px-4 sm:px-6 lg:px-8 space-y-6">
        <header className="flex flex-col gap-4 rounded-2xl border border-indigo-200/70 bg-gradient-to-br from-white to-indigo-50/60 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
              <Bell size={23} aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
              <p className="text-sm text-slate-600">{description}</p>
              {unreadCount > 0 && (
                <p className="text-sm font-medium text-primary tabular-nums">
                  {unreadCount} thông báo chưa đọc
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {items.some((item) => !item.isRead) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleMarkRead(items.filter((i) => !i.isRead).map((i) => i.id))}
                className="rounded-xl bg-white"
              >
                Đọc tất cả trên trang
              </Button>
            )}
            {markAllRead && unreadCount > items.filter((i) => !i.isRead).length && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  void markAllRead()
                    .then(() => {
                      if (filter === 'unread' && page > 1) onPageChange(1);
                    })
                    .catch((error: Error) => toast.error(error.message));
                }}
                className="rounded-xl"
              >
                Đọc tất cả ({unreadCount})
              </Button>
            )}
          </div>
        </header>

        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={filter === 'all' ? 'default' : 'outline'}
            onClick={() => onFilterChange('all')}
            className="rounded-xl"
          >
            Tất cả
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filter === 'unread' ? 'default' : 'outline'}
            onClick={() => onFilterChange('unread')}
            className="rounded-xl"
          >
            Chưa đọc (<span className="tabular-nums">{unreadCount}</span>)
          </Button>
        </div>

        <Card className="overflow-hidden border border-slate-200/80 bg-white shadow-xs">
          {feed.error && !feed.data ? (
            <p role="alert" className="p-8 text-center text-sm text-rose-700">
              {feed.error}
            </p>
          ) : !feed.data ? (
            <p className="p-8 text-center text-sm text-slate-500">Đang tải thông báo…</p>
          ) : items.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon="notifications_none"
                title="Chưa có thông báo mới"
                description={emptyDescription}
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {items.map((item) => {
                const action = getAction(item);
                return (
                  <div
                    key={item.id}
                    className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      !item.isRead ? 'bg-indigo-50/40' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-[11px]">
                          {action.type}
                        </Badge>
                        <span className="text-xs text-slate-400 tabular-nums">{getTime(item)}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                      <p className="text-xs text-slate-600">{item.content}</p>
                    </div>
                    <NotificationItemActions
                      role={role}
                      item={item}
                      action={action}
                      onMarkRead={handleMarkRead}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        <NotificationPagination
          page={page}
          limit={limit}
          total={total}
          onPageChange={onPageChange}
          onLimitChange={onLimitChange}
        />
      </main>
    </div>
  );
}
