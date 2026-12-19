'use client';

import { useState } from 'react';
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
import { getNotificationSeverityBadgeClass } from '../hooks/notification-detail-links';
import {
  getNotificationAction,
  getNotificationTime,
  markAllFamilyNotificationsRead,
  markFamilyNotificationsRead,
  PRESCRIPTION_NOTIFICATION,
  useFamilyNotifications,
} from '../hooks/use-family-notifications';

const filters = [
  { id: 'all', label: 'Tất cả' },
  { id: 'unread', label: 'Chưa đọc' },
  { id: 'prescriptions', label: 'Đơn thuốc' },
];
const DEFAULT_PAGE_LIMIT = 10;
const EMPTY_FILTER_VALUES: NotificationFilterValues = {
  type: '',
  from: '',
  to: '',
};

export function FamilyNotificationsView({ userId }: { userId: string }) {
  const [filter, setFilter] = useState('all');
  const [extraFilters, setExtraFilters] = useState<NotificationFilterValues>(EMPTY_FILTER_VALUES);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_LIMIT);
  const [readError, setReadError] = useState('');
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const { data, error, reload } = useFamilyNotifications(
    userId,
    page,
    limit,
    filter,
    extraFilters,
  );
  const items = data?.items ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  function markRead(ids: string[]) {
    setReadError('');
    const removesAllOnUnreadPage =
      filter === 'unread' &&
      page > 1 &&
      items.length > 0 &&
      items.every((item) => item.isRead || ids.includes(item.id));
    void markFamilyNotificationsRead(ids)
      .then(() => {
        if (removesAllOnUnreadPage) {
          setPage((current) => Math.max(1, current - 1));
        }
      })
      .catch((failure: Error) => setReadError(failure.message));
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0 || isMarkingAll) return;
    setReadError('');
    setIsMarkingAll(true);
    try {
      await markAllFamilyNotificationsRead(
        filter === 'prescriptions' ? PRESCRIPTION_NOTIFICATION : undefined,
      );
      if (filter === 'unread' && page > 1) {
        setPage(1);
      }
    } catch (failure) {
      setReadError(
        failure instanceof Error
          ? failure.message
          : 'Chưa đánh dấu được tất cả thông báo đã đọc. Vui lòng thử lại.',
      );
    } finally {
      setIsMarkingAll(false);
    }
  }

  return (
    <DashboardPageShell containerClassName="max-w-5xl">
      <header className="flex items-center gap-4 rounded-2xl border border-teal-200/70 bg-gradient-to-br from-white to-teal-50 p-5 sm:p-7">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
          <Bell size={23} aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Thông báo gia đình
          </h1>
          {unreadCount > 0 && (
            <p className="mt-1 text-sm text-slate-600 tabular-nums">
              {unreadCount} thông báo chưa đọc
            </p>
          )}
        </div>
      </header>
      <Card className="gap-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Lọc thông báo"
          >
            {filters.map((tab) => (
              <Button
                key={tab.id}
                type="button"
                size="sm"
                aria-pressed={tab.id === filter}
                variant={tab.id === filter ? 'default' : 'outline'}
                onClick={() => {
                  setPage(1);
                  setFilter(tab.id);
                }}
              >
                {tab.id === 'unread' ? (
                  <>
                    Chưa đọc (<span className="tabular-nums">{unreadCount}</span>)
                  </>
                ) : (
                  tab.label
                )}
              </Button>
            ))}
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
          hideCategorySelect={filter === 'prescriptions'}
          onChange={(next) => {
            setPage(1);
            setExtraFilters((current) => ({ ...current, ...next }));
          }}
          onReset={() => {
            setPage(1);
            setExtraFilters(EMPTY_FILTER_VALUES);
          }}
        />
        {error && (
          <div className="flex items-center justify-between gap-3 p-4">
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={reload}>
              Tải lại
            </Button>
          </div>
        )}
        {readError && (
          <p role="alert" className="p-4 text-sm text-red-700">
            {readError}
          </p>
        )}
        {!data && !error && (
          <p role="status" className="p-5 text-sm text-slate-600">
            Đang tải thông báo…
          </p>
        )}
        {data && items.length === 0 && (
          <div className="p-8">
            <EmptyState
              icon="notifications_none"
              title="Chưa có thông báo mới"
              description="Các cập nhật về lịch khám, đơn thuốc và hợp đồng gia đình sẽ hiển thị tại đây."
            />
          </div>
        )}
        <ul className="divide-y divide-slate-100">
          {items.map((item) => {
            const action = getNotificationAction(item);
            const badgeClass = getNotificationSeverityBadgeClass(
              item.type,
              'bg-teal-50 text-teal-800 border-teal-200',
            );
            return (
              <li
                key={item.id}
                className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${item.isRead ? '' : 'bg-teal-50/50'}`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    {action && (
                      <span className={`rounded-full border px-2 py-0.5 font-medium ${badgeClass}`}>
                        {action.type}
                      </span>
                    )}
                    <time dateTime={item.createdAt} className="tabular-nums">
                      {getNotificationTime(item)}
                    </time>
                    {!item.isRead && (
                      <span className="font-medium text-teal-900">
                        Chưa đọc
                      </span>
                    )}
                  </div>
                  <h2 className="text-sm font-semibold text-slate-950">
                    {item.title}
                  </h2>
                  <p className="whitespace-pre-line break-words text-sm text-slate-600">
                    {item.content}
                  </p>
                </div>
                <NotificationItemActions
                  role="family"
                  item={item}
                  action={action}
                  onMarkRead={markRead}
                />
              </li>
            );
          })}
        </ul>
      </Card>
      <NotificationPagination
        page={page}
        limit={limit}
        total={data?.total ?? 0}
        onPageChange={setPage}
        onLimitChange={(nextLimit) => {
          setPage(1);
          setLimit(nextLimit);
        }}
      />
    </DashboardPageShell>
  );
}
