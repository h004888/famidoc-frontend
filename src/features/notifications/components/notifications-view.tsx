'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import { DashboardPageShell, EmptyState } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/features/auth/context/auth-context';
import { FamilyNotificationsView } from './family-notifications-view';
import { FacilityNotificationsView } from './facility-notifications-view';
import { useFamilyNotificationOwner } from '../hooks/use-family-notifications';
import { useFacilityNotificationOwner } from '../hooks/use-facility-notifications';
import {
  getAdminNotificationAction,
  getAdminNotificationTime,
  markAdminNotificationsRead,
  useAdminNotificationOwner,
  useAdminNotifications,
} from '../hooks/use-admin-notifications';
import {
  getDoctorNotificationAction,
  getDoctorNotificationTime,
  markDoctorNotificationsRead,
  useDoctorNotificationOwner,
  useDoctorNotifications,
} from '../hooks/use-doctor-notifications';

export type NotificationCategory =
  | 'vitals'
  | 'appointment'
  | 'medication'
  | 'billing'
  | 'payment_error'
  | 'dispute';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  categoryLabel: string;
  title: string;
  message: string;
  timestamp: string;
  isRead: boolean;
  linkHref: string;
  linkLabel: string;
  isUrgent?: boolean;
  metaInfo?: string;
}

const FAMILY_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'NOTIF-01',
    category: 'vitals',
    categoryLabel: 'Cảnh báo sức khỏe',
    title: 'Huyết áp của Ông Nguyễn Văn Phúc hơi cao (135/85 mmHg)',
    message:
      'Số đo sáng nay cao hơn ngưỡng mục tiêu. Gia đình nhắc Ông uống thuốc huyết áp đúng giờ và đo lại sau 30 phút nghỉ ngơi.',
    timestamp: '15 phút trước',
    isRead: false,
    linkHref: '/family/members/mem-01',
    linkLabel: 'Xem sổ sức khỏe',
    isUrgent: true,
  },
  {
    id: 'NOTIF-02',
    category: 'appointment',
    categoryLabel: 'Lịch hẹn khám',
    title: 'Xác nhận lịch Bác sĩ khám tại nhà (09:30 • 27/10/2026)',
    message:
      'PGS.TS Nguyễn Trọng Nghĩa sẽ đến khám định kỳ và đo điện tim tại nhà cho Ông Nguyễn Văn Phúc.',
    timestamp: '1 giờ trước',
    isRead: false,
    linkHref: '/family/appointments',
    linkLabel: 'Xem lịch hẹn',
  },
  {
    id: 'NOTIF-03',
    category: 'medication',
    categoryLabel: 'Nhắc dùng thuốc',
    title: 'Đã cập nhật đơn thuốc mới cho Ông Nguyễn Văn Phúc',
    message:
      'Bác sĩ phụ trách đã kê đơn thuốc điều trị huyết áp và đường huyết tháng 10 vào hồ sơ sức khỏe gia đình.',
    timestamp: '3 giờ trước',
    isRead: false,
    linkHref: '/family/members/mem-01',
    linkLabel: 'Xem lịch thuốc',
  },
  {
    id: 'NOTIF-04',
    category: 'billing',
    categoryLabel: 'Thanh toán & Biên lai',
    title: 'Đã phát hành biên lai điện tử gói Xét nghiệm tại nhà',
    message:
      'Khoản thanh toán 850.000 đ qua VietQR đã hoàn tất. Bạn có thể tải biên lai PDF bất kỳ lúc nào.',
    timestamp: 'Hôm qua, 18:30',
    isRead: true,
    linkHref: '/family/billing',
    linkLabel: 'Xem biên lai',
  },
  {
    id: 'NOTIF-05',
    category: 'appointment',
    categoryLabel: 'Lịch hẹn khám',
    title: 'Hoàn tất buổi tư vấn Video cho Con Nguyễn Minh Quân',
    message:
      'BS.CKII Trần Mai Phương đã gửi lời dặn chăm sóc hô hấp và đơn thuốc xịt mũi vào hồ sơ của bé.',
    timestamp: '2 ngày trước',
    isRead: true,
    linkHref: '/family/members/mem-03',
    linkLabel: 'Xem hồ sơ bé',
  },
];

export function NotificationsView() {
  const owner = useFamilyNotificationOwner();
  const facilityOwner = useFacilityNotificationOwner();
  const doctorOwner = useDoctorNotificationOwner();
  const adminOwner = useAdminNotificationOwner();
  if (owner) return <FamilyNotificationsView key={owner} userId={owner} />;
  if (facilityOwner) return <FacilityNotificationsView key={facilityOwner} userId={facilityOwner} />;
  if (doctorOwner) return <DoctorNotificationsView key={doctorOwner} userId={doctorOwner} />;
  if (adminOwner) return <AdminNotificationsView key={adminOwner} userId={adminOwner} />;
  return <ExistingNotificationsView />;
}

const adminFilters = [
  { id: 'all', label: 'Tất cả' },
  { id: 'unread', label: 'Chưa đọc' },
];
const adminLimit = 20;

function AdminNotificationsView({ userId }: { userId: string }) {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [readError, setReadError] = useState('');
  const { data, error, reload } = useAdminNotifications(
    userId,
    page,
    adminLimit,
    filter,
  );
  const items = data?.items ?? [];
  const hasUnreadOnPage = items.some((item) => !item.isRead);

  function markRead(ids: string[]) {
    setReadError('');
    void markAdminNotificationsRead(ids).catch((failure: Error) =>
      setReadError(failure.message),
    );
  }

  return (
    <DashboardPageShell containerClassName="max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200/70 bg-gradient-to-br from-white to-blue-50/70 p-5 sm:p-7">
        <div className="flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#0046c0] text-white">
            <Bell size={23} aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Thông báo Quản trị viên
            </h1>
            <p className="text-sm text-slate-600">
              Theo dõi sự cố bác sĩ, hợp đồng, đối soát thanh toán và khiếu nại tranh chấp trên toàn hệ thống.
            </p>
            {Boolean(data?.unreadCount) && (
              <p className="text-xs font-semibold text-rose-700 tabular-nums">
                {data?.unreadCount} thông báo chưa đọc
              </p>
            )}
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/admin">Bảng điều khiển</Link>
        </Button>
      </header>

      <Card className="gap-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Lọc thông báo quản trị viên"
          >
            {adminFilters.map((tab) => (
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
                {tab.label}
              </Button>
            ))}
          </div>
          {hasUnreadOnPage && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                markRead(
                  items.filter((item) => !item.isRead).map((item) => item.id),
                )
              }
            >
              Đọc tất cả trên trang
            </Button>
          )}
        </div>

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
          <div className="p-6">
            <EmptyState
              icon="notifications_none"
              title="Chưa có thông báo mới"
              description="Các sự cố bác sĩ, hợp đồng, đối soát thanh toán và khiếu nại mới sẽ hiển thị tại đây."
              className="rounded-none border-0 shadow-none"
            />
          </div>
        )}

        <ul className="divide-y divide-slate-100">
          {items.map((item) => {
            const action = getAdminNotificationAction(item);
            return (
              <li
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5 ${item.isRead ? '' : 'bg-blue-50/40'}`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span
                      className={`rounded-full border px-2 py-0.5 font-medium ${action.badgeClass}`}
                    >
                      {action.type}
                    </span>
                    <time dateTime={item.createdAt} className="tabular-nums">
                      {getAdminNotificationTime(item)}
                    </time>
                    {!item.isRead && (
                      <span className="font-medium text-rose-700">Chưa đọc</span>
                    )}
                  </div>
                  <h2 className="text-sm font-semibold text-slate-950">
                    {item.title}
                  </h2>
                  <p className="break-words text-sm text-slate-600">
                    {item.content}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!item.isRead && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => markRead([item.id])}
                    >
                      Đánh dấu đã đọc
                    </Button>
                  )}
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={action.href}
                      onClick={() => {
                        if (!item.isRead) markRead([item.id]);
                      }}
                    >
                      {action.label}
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {(page > 1 || (data?.total ?? 0) > page * adminLimit) && (
        <nav
          aria-label="Phân trang thông báo"
          className="flex items-center justify-between gap-3"
        >
          <Button
            type="button"
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Trang trước
          </Button>
          <span className="text-sm text-slate-600 tabular-nums">Trang {page}</span>
          <Button
            type="button"
            variant="outline"
            disabled={(data?.total ?? 0) <= page * adminLimit}
            onClick={() => setPage(page + 1)}
          >
            Trang sau
          </Button>
        </nav>
      )}
    </DashboardPageShell>
  );
}

function DoctorNotificationsView({ userId }: { userId: string }) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const notifications = useDoctorNotifications(userId, 1, 20, filter);
  const items = notifications.data?.items ?? [];
  const unreadCount = notifications.data?.unreadCount ?? 0;

  const markRead = (ids: string[]) => {
    void markDoctorNotificationsRead(ids).catch((error: Error) => toast.error(error.message));
  };

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 font-sans antialiased">
      <main className="w-full max-w-4xl mx-auto py-5 sm:py-8 px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Trung tâm thông báo Bác sĩ
            </h1>
            <p className="text-sm text-slate-500">
              Theo dõi lịch hẹn, xác nhận từ gia đình và nhắc hạn hồ sơ bệnh án.
            </p>
          </div>
          {items.some((item) => !item.isRead) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => markRead(items.filter((i) => !i.isRead).map((i) => i.id))}
              className="rounded-xl bg-white"
            >
              Đánh dấu tất cả đã đọc ({unreadCount})
            </Button>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={filter === 'all' ? 'default' : 'outline'}
            onClick={() => setFilter('all')}
            className="rounded-xl"
          >
            Tất cả
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filter === 'unread' ? 'default' : 'outline'}
            onClick={() => setFilter('unread')}
            className="rounded-xl"
          >
            Chưa đọc ({unreadCount})
          </Button>
        </div>

        <Card className="overflow-hidden border border-slate-200/80 bg-white shadow-xs">
          {items.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon="notifications_none"
                title="Chưa có thông báo mới"
                description="Các cập nhật về ca khám và hồ sơ bệnh án sẽ hiển thị tại đây."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {items.map((item) => {
                const action = getDoctorNotificationAction(item);
                return (
                  <div
                    key={item.id}
                    className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      !item.isRead ? 'bg-indigo-50/40' : ''
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-[11px]">
                          {action.type}
                        </Badge>
                        <span className="text-xs text-slate-400">
                          {getDoctorNotificationTime(item)}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                      <p className="text-xs text-slate-600">{item.content}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!item.isRead && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => markRead([item.id])}
                          className="text-xs"
                        >
                          Đã đọc
                        </Button>
                      )}
                      <Button asChild size="sm" variant="secondary" className="rounded-xl text-xs">
                        <Link href={action.href}>{action.label}</Link>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}

function ExistingNotificationsView() {
  const { role } = useAuth();
  const isAdmin = role === 'ADMIN';

  const [notifications, setNotifications] = useState<NotificationItem[]>(
    isAdmin ? [] : FAMILY_NOTIFICATIONS,
  );
  const [activeFilter, setActiveFilter] = useState<string>('all');

  useEffect(() => {
    setNotifications(isAdmin ? [] : FAMILY_NOTIFICATIONS);
    setActiveFilter('all');
  }, [isAdmin]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    toast.success('Đã đánh dấu tất cả thông báo là đã đọc.');
  };

  const markAsRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    );
  };

  const deleteNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    toast.success('Đã xóa thông báo.');
  };

  const filteredNotifications = notifications.filter((item) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'unread') return !item.isRead;
    return item.category === activeFilter;
  });

  const getCategoryStyle = (category: NotificationCategory, isUrgent?: boolean) => {
    if (category === 'payment_error') {
      return {
        icon: 'credit_card_off',
        badgeBg: 'bg-rose-50 text-rose-700 border-rose-200/80',
        tagText: 'text-rose-700 bg-rose-50',
      };
    }
    if (category === 'dispute') {
      return {
        icon: 'gavel',
        badgeBg: 'bg-purple-50 text-purple-700 border-purple-200/80',
        tagText: 'text-purple-700 bg-purple-50',
      };
    }
    if (isUrgent || category === 'vitals') {
      return {
        icon: 'vital_signs',
        badgeBg: 'bg-rose-50 text-rose-600 border-rose-200/80',
        tagText: 'text-rose-700 bg-rose-50',
      };
    }
    if (category === 'appointment') {
      return {
        icon: 'calendar_month',
        badgeBg: 'bg-blue-50 text-primary border-blue-200/80',
        tagText: 'text-primary bg-blue-50',
      };
    }
    if (category === 'medication') {
      return {
        icon: 'medication',
        badgeBg: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
        tagText: 'text-emerald-700 bg-emerald-50',
      };
    }
    return {
      icon: 'receipt_long',
      badgeBg: 'bg-amber-50 text-amber-700 border-amber-200/80',
      tagText: 'text-amber-800 bg-amber-50',
    };
  };

  const adminTabs = [
    { id: 'all', label: `Tất cả (${notifications.length})` },
    { id: 'unread', label: `Chưa xử lý (${unreadCount})` },
    { id: 'payment_error', label: '1. Đơn thanh toán lỗi (Gia đình)' },
    { id: 'dispute', label: '2. Khiếu nại tranh chấp (Gia đình - Bác sĩ)' },
  ];

  const familyTabs = [
    { id: 'all', label: `Tất cả (${notifications.length})` },
    { id: 'unread', label: `Chưa đọc (${unreadCount})` },
    { id: 'vitals', label: 'Sức khỏe' },
    { id: 'appointment', label: 'Lịch khám' },
    { id: 'medication', label: 'Đơn thuốc' },
    { id: 'billing', label: 'Thanh toán' },
  ];

  const currentTabs = isAdmin ? adminTabs : familyTabs;

  return (
    <div className="min-h-screen bg-[#f5f6f8] font-sans text-slate-900 antialiased">
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        <Card className="rounded-2xl border-slate-200/80 bg-white py-5 shadow-[0_2px_8px_rgba(0,0,0,0.03)] sm:py-6">
          <CardContent className="flex flex-col justify-between gap-4 px-5 sm:flex-row sm:items-center sm:px-6">
            <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-xs text-white ${
                  isAdmin ? 'bg-[#0046c0]' : 'bg-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[24px]">
                  {isAdmin ? 'admin_panel_settings' : 'notifications_active'}
                </span>
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                    {isAdmin ? 'Thông Báo Quản Trị Viên' : 'Thông Báo Gia Đình'}
                  </h1>
                  {unreadCount > 0 ? (
                    <Badge
                      variant="outline"
                      className="rounded-full border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 tabular-nums"
                    >
                      {unreadCount} {isAdmin ? 'sự vụ cần xử lý' : 'tin chưa đọc'}
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="rounded-full border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700"
                    >
                      {isAdmin ? 'Đã xử lý tất cả' : 'Đã xem tất cả'}
                    </Badge>
                  )}
                </div>

                <p className="text-xs text-slate-500">
                  {isAdmin
                    ? 'Kênh tiếp nhận chính thức chỉ gồm 2 luồng sự vụ khẩn cấp: (1) Đơn thanh toán lỗi của gia đình và (2) Đơn khiếu nại tranh chấp giữa gia đình và bác sĩ.'
                    : 'Cập nhật cảnh báo chỉ số sức khỏe, lịch hẹn bác sĩ, đơn thuốc và biên lai của gia đình'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 self-start sm:self-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={markAllAsRead}
                disabled={unreadCount === 0}
                className="h-9 cursor-pointer rounded-xl border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <span className="material-symbols-outlined text-[17px] text-primary">
                  done_all
                </span>
                <span>{isAdmin ? 'Đã xem tất cả' : 'Đọc tất cả'}</span>
              </Button>

              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-9 rounded-xl border-blue-200/80 bg-blue-50/80 px-3.5 text-xs font-bold text-primary hover:bg-blue-100"
              >
                <Link href={isAdmin ? '/admin' : '/settings'}>
                  <span className="material-symbols-outlined text-[17px]">
                    {isAdmin ? 'dashboard' : 'tune'}
                  </span>
                  <span>{isAdmin ? 'Bảng điều khiển' : 'Cài đặt'}</span>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200/80 bg-white py-0 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between gap-3 overflow-x-auto border-b border-slate-100 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-1.5 text-xs">
              {currentTabs.map((tab) => {
                const isActive = activeFilter === tab.id;
                return (
                  <Button
                    key={tab.id}
                    type="button"
                    size="sm"
                    variant={isActive ? 'default' : 'ghost'}
                    onClick={() => setActiveFilter(tab.id)}
                    className={`h-8 cursor-pointer rounded-xl px-3 text-xs font-bold whitespace-nowrap ${
                      isActive
                        ? 'bg-[#0046c0] hover:bg-[#0037c1] text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </Button>
                );
              })}
            </div>

            <span className="hidden shrink-0 text-xs text-slate-400 md:inline">
              Bấm vào thông báo để xử lý sự vụ
            </span>
          </div>

          {filteredNotifications.length === 0 ? (
            <EmptyState
              icon="notifications_off"
              title="Không có thông báo nào trong mục này"
              description={
                isAdmin
                  ? 'Hiện không có đơn lỗi thanh toán hoặc khiếu nại tranh chấp nào cần giải quyết.'
                  : 'Khi có lịch khám hoặc cập nhật sức khỏe mới, hệ thống sẽ hiển thị tại đây.'
              }
              className="rounded-none border-0 shadow-none"
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredNotifications.map((item) => {
                const style = getCategoryStyle(item.category, item.isUrgent);

                return (
                  <div
                    key={item.id}
                    onClick={() => markAsRead(item.id)}
                    className={`flex cursor-pointer flex-col justify-between gap-4 p-4 transition-colors sm:flex-row sm:items-center sm:px-6 ${
                      !item.isRead
                        ? 'bg-blue-50/25 hover:bg-blue-50/40'
                        : 'bg-white hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <div
                        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${style.badgeBg}`}
                      >
                        <span className="material-symbols-outlined text-[20px]">
                          {style.icon}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className={`rounded-md px-2 py-0.5 font-bold ${style.tagText}`}>
                            {item.categoryLabel}
                          </span>
                          <span className="font-medium text-slate-400 tabular-nums">
                            • {item.timestamp}
                          </span>
                          {!item.isRead && (
                            <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
                              Cần xử lý
                            </span>
                          )}
                        </div>

                        <h3
                          className={`text-sm leading-snug ${
                            !item.isRead
                              ? 'font-bold text-slate-900'
                              : 'font-semibold text-slate-700'
                          }`}
                        >
                          {item.title}
                        </h3>

                        <p className="text-xs leading-relaxed text-slate-500">
                          {item.message}
                        </p>

                        {item.metaInfo && (
                          <p className="text-[11px] font-medium text-slate-600 tabular-nums pt-0.5">
                            {item.metaInfo}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-2 pl-13 sm:pl-0">
                      <Button
                        asChild
                        size="sm"
                        variant="secondary"
                        onClick={(e) => e.stopPropagation()}
                        className={`h-8 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
                          item.category === 'payment_error'
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white border border-rose-200'
                            : item.category === 'dispute'
                            ? 'bg-purple-50 text-purple-700 hover:bg-purple-600 hover:text-white border border-purple-200'
                            : 'bg-slate-100/90 text-slate-700 hover:bg-primary hover:text-primary-foreground'
                        }`}
                      >
                        <Link href={item.linkHref}>
                          <span>{item.linkLabel}</span>
                          <span className="material-symbols-outlined text-[15px]">
                            arrow_forward
                          </span>
                        </Link>
                      </Button>

                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNotification(item.id);
                        }}
                        className="cursor-pointer rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Xóa thông báo"
                        aria-label="Xóa thông báo"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          close
                        </span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
