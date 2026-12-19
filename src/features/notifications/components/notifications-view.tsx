'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Bell } from 'lucide-react';
import { DashboardPageShell, EmptyState } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { NotificationItemActions } from './notification-item-actions';
import { NotificationPagination } from './notification-pagination';
import {
  NotificationFiltersBar,
  type NotificationFilterValues,
} from './notification-filters-bar';
import {
  getNotificationSeverityBadgeClass,
  type NotificationRole,
} from '../hooks/notification-detail-links';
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
    <DashboardPageShell containerClassName="max-w-5xl">
      <EmptyState
        icon="notifications_none"
        title="Đăng nhập để xem thông báo"
        description="Thông báo được gửi theo tài khoản của bạn."
      />
    </DashboardPageShell>
  );
}

const DEFAULT_PAGE_LIMIT = 10;
const EMPTY_FILTER_VALUES: NotificationFilterValues = {
  type: '',
  from: '',
  to: '',
};

function DoctorNotificationsView({ userId }: { userId: string }) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [extraFilters, setExtraFilters] = useState<NotificationFilterValues>(EMPTY_FILTER_VALUES);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_LIMIT);
  const feed = useDoctorNotifications(userId, page, limit, filter, extraFilters);
  return (
    <RoleNotificationsCenter
      role="doctor"
      title="Trung tâm thông báo Bác sĩ"
      description="Theo dõi lịch hẹn, xác nhận từ gia đình và nhắc hạn hồ sơ bệnh án."
      emptyDescription="Các cập nhật về ca khám và hồ sơ bệnh án sẽ hiển thị tại đây."
      headerClassName="border-indigo-200/70 bg-gradient-to-br from-white to-indigo-50/60"
      unreadRowClassName="bg-indigo-50/40"
      defaultBadgeClassName="bg-indigo-50 text-indigo-800 border-indigo-200"
      feed={feed}
      filter={filter}
      extraFilters={extraFilters}
      page={page}
      limit={limit}
      onFilterChange={(nextFilter) => {
        setPage(1);
        setFilter(nextFilter);
      }}
      onExtraFiltersChange={(next) => {
        setPage(1);
        setExtraFilters((current) => ({ ...current, ...next }));
      }}
      onExtraFiltersReset={() => {
        setPage(1);
        setExtraFilters(EMPTY_FILTER_VALUES);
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
  const [extraFilters, setExtraFilters] = useState<NotificationFilterValues>(EMPTY_FILTER_VALUES);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_LIMIT);
  const feed = useAdminNotifications(userId, page, limit, filter, extraFilters);
  return (
    <RoleNotificationsCenter
      role="admin"
      title="Thông báo Admin"
      description="Sự cố bác sĩ, hợp đồng 4 bên & B2B, hồ sơ CSYT/bác sĩ, đối soát quyết toán, phản ánh và cảnh báo ca khám."
      emptyDescription="Các yêu cầu cần Admin xử lý sẽ hiển thị tại đây."
      headerClassName="border-blue-200/70 bg-gradient-to-br from-white to-blue-50/60"
      unreadRowClassName="bg-blue-50/40"
      defaultBadgeClassName="bg-blue-50 text-primary border-blue-200"
      feed={feed}
      filter={filter}
      extraFilters={extraFilters}
      page={page}
      limit={limit}
      onFilterChange={(nextFilter) => {
        setPage(1);
        setFilter(nextFilter);
      }}
      onExtraFiltersChange={(next) => {
        setPage(1);
        setExtraFilters((current) => ({ ...current, ...next }));
      }}
      onExtraFiltersReset={() => {
        setPage(1);
        setExtraFilters(EMPTY_FILTER_VALUES);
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
  badgeClass?: string;
}

interface RoleNotificationsCenterProps {
  role: NotificationRole;
  title: string;
  description: string;
  emptyDescription: string;
  headerClassName: string;
  unreadRowClassName: string;
  defaultBadgeClassName: string;
  feed: {
    data?: { items: NotificationItem[]; total: number; unreadCount: number };
    error?: string;
    reload: () => void;
  };
  filter: 'all' | 'unread';
  extraFilters: NotificationFilterValues;
  page: number;
  limit: number;
  onFilterChange: (filter: 'all' | 'unread') => void;
  onExtraFiltersChange: (next: Partial<NotificationFilterValues>) => void;
  onExtraFiltersReset: () => void;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  getAction: (item: NotificationItem) => NotificationAction;
  getTime: (item: NotificationItem) => string;
  markRead: (ids: string[]) => Promise<void>;
  markAllRead: () => Promise<unknown>;
}

function RoleNotificationsCenter({
  role,
  title,
  description,
  emptyDescription,
  headerClassName,
  unreadRowClassName,
  defaultBadgeClassName,
  feed,
  filter,
  extraFilters,
  page,
  limit,
  onFilterChange,
  onExtraFiltersChange,
  onExtraFiltersReset,
  onPageChange,
  onLimitChange,
  getAction,
  getTime,
  markRead,
  markAllRead,
}: RoleNotificationsCenterProps) {
  const [isMarkingAll, setIsMarkingAll] = useState(false);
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

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || isMarkingAll) return;
    setIsMarkingAll(true);
    try {
      await markAllRead();
      if (filter === 'unread' && page > 1) {
        onPageChange(1);
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Chưa đánh dấu được tất cả thông báo đã đọc. Vui lòng thử lại.',
      );
    } finally {
      setIsMarkingAll(false);
    }
  };

  return (
    <DashboardPageShell containerClassName="max-w-5xl">
      <header
        className={`flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7 ${headerClassName}`}
      >
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
            <Bell size={23} aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
            <p className="text-sm text-slate-600">{description}</p>
            {unreadCount > 0 && (
              <p className="text-sm font-medium text-primary tabular-nums">
                {unreadCount} thông báo chưa đọc
              </p>
            )}
          </div>
        </div>
      </header>

      <Card className="gap-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc thông báo">
            <Button
              type="button"
              size="sm"
              aria-pressed={filter === 'all'}
              variant={filter === 'all' ? 'default' : 'outline'}
              onClick={() => onFilterChange('all')}
            >
              Tất cả
            </Button>
            <Button
              type="button"
              size="sm"
              aria-pressed={filter === 'unread'}
              variant={filter === 'unread' ? 'default' : 'outline'}
              onClick={() => onFilterChange('unread')}
            >
              Chưa đọc (<span className="tabular-nums">{unreadCount}</span>)
            </Button>
          </div>
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isMarkingAll}
              onClick={() => void handleMarkAllRead()}
            >
              {isMarkingAll ? 'Đang xử lý…' : 'Đánh dấu tất cả đã đọc'}
            </Button>
          )}
        </div>

        <NotificationFiltersBar
          values={extraFilters}
          onChange={onExtraFiltersChange}
          onReset={onExtraFiltersReset}
        />

        {feed.error && (
          <div className="flex items-center justify-between gap-3 p-4">
            <p role="alert" className="text-sm text-rose-700">
              {feed.error}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={feed.reload}>
              Tải lại
            </Button>
          </div>
        )}

        {!feed.data && !feed.error ? (
          <p role="status" className="p-5 text-sm text-slate-600">
            Đang tải thông báo…
          </p>
        ) : feed.data && items.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon="notifications_none"
              title="Chưa có thông báo mới"
              description={emptyDescription}
            />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((item) => {
              const action = getAction(item);
              const badgeClass =
                action.badgeClass ??
                getNotificationSeverityBadgeClass(item.type, defaultBadgeClassName);
              return (
                <li
                  key={item.id}
                  className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
                    !item.isRead ? unreadRowClassName : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className={`rounded-full border px-2 py-0.5 font-medium ${badgeClass}`}>
                        {action.type}
                      </span>
                      <time dateTime={item.createdAt} className="tabular-nums">
                        {getTime(item)}
                      </time>
                      {!item.isRead && (
                        <span className="font-medium text-primary">Chưa đọc</span>
                      )}
                    </div>
                    <h2 className="text-sm font-semibold text-slate-950">{item.title}</h2>
                    <p className="whitespace-pre-line break-words text-sm text-slate-600">
                      {item.content}
                    </p>
                  </div>
                  <NotificationItemActions
                    role={role}
                    item={item}
                    action={action}
                    onMarkRead={handleMarkRead}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <NotificationPagination
        page={page}
        limit={limit}
        total={total}
        onPageChange={onPageChange}
        onLimitChange={onLimitChange}
      />
    </DashboardPageShell>
  );
}
