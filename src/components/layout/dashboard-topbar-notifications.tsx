'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  getNotificationAction,
  getNotificationTime,
  markAllFamilyNotificationsRead,
  markFamilyNotificationsRead,
  useFamilyNotificationOwner,
  useFamilyNotifications,
} from '@/features/notifications/hooks/use-family-notifications';
import {
  getFacilityNotificationAction,
  getFacilityNotificationTime,
  markAllFacilityNotificationsRead,
  markFacilityNotificationsRead,
  useFacilityNotificationOwner,
  useFacilityNotifications,
} from '@/features/notifications/hooks/use-facility-notifications';
import {
  getDoctorNotificationAction,
  getDoctorNotificationTime,
  markAllDoctorNotificationsRead,
  markDoctorNotificationsRead,
  useDoctorNotificationOwner,
  useDoctorNotifications,
} from '@/features/notifications/hooks/use-doctor-notifications';
import {
  getAdminNotificationAction,
  getAdminNotificationTime,
  markAllAdminNotificationsRead,
  markAdminNotificationsRead,
  useAdminNotificationOwner,
  useAdminNotifications,
} from '@/features/notifications/hooks/use-admin-notifications';
import type { NotificationItem } from '@/features/notifications/hooks/use-notification-feed';
import {
  getNotificationDetailHref,
  getNotificationSeverityBadgeClass,
  getSecondaryActionHref,
  type NotificationRole,
} from '@/features/notifications/hooks/notification-detail-links';

export interface TopbarNotificationItem {
  id: string;
  typeLabel: string;
  title: string;
  message: string;
  timestamp: string;
  isRead: boolean;
  /** Trang chi tiết của bản ghi (nút "Xem chi tiết"); null = chỉ đọc nội dung. */
  detailHref: string | null;
  /** Hành động theo nhóm, chỉ có khi dẫn tới nơi khác trang chi tiết. */
  secondaryHref: string | null;
  actionLabel: string;
  icon: string;
  badgeClass: string;
}

type TopbarFilter = 'all' | 'unread';

interface RoleFeed {
  key: NotificationRole;
  title: string;
  isAdmin: boolean;
  feed: {
    data?: { items: NotificationItem[]; total: number; unreadCount: number };
    error?: string;
    reload: () => void;
  };
  toItem: (item: NotificationItem) => TopbarNotificationItem;
  markRead: (ids: string[]) => Promise<void>;
  markAllRead: () => Promise<unknown>;
}

const TOPBAR_PAGE_SIZE = 8;

function baseItem(
  role: NotificationRole,
  item: NotificationItem,
  timestamp: string,
  actionHref: string | null | undefined,
) {
  const detailHref = getNotificationDetailHref(role, item, actionHref);
  return {
    detailHref,
    secondaryHref: getSecondaryActionHref(actionHref, detailHref),
    id: item.id,
    title: item.title,
    message: item.content,
    timestamp,
    isRead: item.isRead,
  };
}

interface TopbarNotificationContextValue {
  hasProvider: boolean;
  page: number;
  filter: TopbarFilter;
  role: RoleFeed | null;
  setPage: (nextPage: number) => void;
  setFilter: (nextFilter: TopbarFilter) => void;
  resetPage: () => void;
}

const DEFAULT_TOPBAR_CONTEXT: TopbarNotificationContextValue = {
  hasProvider: false,
  page: 1,
  filter: 'all',
  role: null,
  setPage: () => {},
  setFilter: () => {},
  resetPage: () => {},
};

const TopbarNotificationContext =
  createContext<TopbarNotificationContextValue>(DEFAULT_TOPBAR_CONTEXT);

function useTopbarNotificationState(enabled: boolean): TopbarNotificationContextValue {
  const [page, setPageState] = useState(1);
  const [filter, setFilterState] = useState<TopbarFilter>('all');

  const rawFamilyOwner = useFamilyNotificationOwner();
  const rawFacilityOwner = useFacilityNotificationOwner();
  const rawDoctorOwner = useDoctorNotificationOwner();
  const rawAdminOwner = useAdminNotificationOwner();

  const familyOwner = enabled ? rawFamilyOwner : undefined;
  const facilityOwner = enabled ? rawFacilityOwner : undefined;
  const doctorOwner = enabled ? rawDoctorOwner : undefined;
  const adminOwner = enabled ? rawAdminOwner : undefined;

  const activeOwnerId = familyOwner ?? facilityOwner ?? doctorOwner ?? adminOwner ?? null;
  const lastOwnerRef = useRef<string | null>(activeOwnerId);

  useEffect(() => {
    if (lastOwnerRef.current !== activeOwnerId) {
      lastOwnerRef.current = activeOwnerId;
      setPageState(1);
      setFilterState('all');
    }
  }, [activeOwnerId]);

  const familyNotifications = useFamilyNotifications(familyOwner, page, TOPBAR_PAGE_SIZE, filter);
  const facilityNotifications = useFacilityNotifications(facilityOwner, page, TOPBAR_PAGE_SIZE, filter);
  const doctorNotifications = useDoctorNotifications(doctorOwner, page, TOPBAR_PAGE_SIZE, filter);
  const adminNotifications = useAdminNotifications(adminOwner, page, TOPBAR_PAGE_SIZE, filter);

  const setFilter = useCallback((nextFilter: TopbarFilter) => {
    setFilterState(nextFilter);
    setPageState(1);
  }, []);

  const resetPage = useCallback(() => {
    setPageState(1);
  }, []);

  const role: RoleFeed | null = familyOwner
    ? {
        key: 'family',
        title: 'Thông báo gia đình',
        isAdmin: false,
        feed: familyNotifications,
        markRead: markFamilyNotificationsRead,
        markAllRead: () => markAllFamilyNotificationsRead(),
        toItem: (item) => {
          const action = getNotificationAction(item);
          return {
            ...baseItem('family', item, getNotificationTime(item), action?.href),
            typeLabel: action?.type ?? 'Hệ thống',
            actionLabel: action?.label ?? 'Xem thông báo',
            icon: action?.icon ?? 'notifications',
            badgeClass: getNotificationSeverityBadgeClass(
              item.type,
              'bg-teal-50 text-teal-800 border-teal-200',
            ),
          };
        },
      }
    : facilityOwner
      ? {
          key: 'facility',
          title: 'Thông báo Cơ sở Y tế',
          isAdmin: false,
          feed: facilityNotifications,
          markRead: markFacilityNotificationsRead,
          markAllRead: () => markAllFacilityNotificationsRead(),
          toItem: (item) => {
            const action = getFacilityNotificationAction(item);
            return {
              ...baseItem('facility', item, getFacilityNotificationTime(item), action.href),
              typeLabel: action.type,
              actionLabel: action.label,
              icon: action.icon,
              badgeClass: getNotificationSeverityBadgeClass(
                item.type,
                'bg-blue-50 text-primary border-blue-200',
              ),
            };
          },
        }
      : doctorOwner
        ? {
            key: 'doctor',
            title: 'Thông báo Bác sĩ',
            isAdmin: false,
            feed: doctorNotifications,
            markRead: markDoctorNotificationsRead,
            markAllRead: () => markAllDoctorNotificationsRead(),
            toItem: (item) => {
              const action = getDoctorNotificationAction(item);
              return {
                ...baseItem('doctor', item, getDoctorNotificationTime(item), action.href),
                typeLabel: action.type,
                actionLabel: action.label,
                icon: action.icon,
                badgeClass: getNotificationSeverityBadgeClass(
                  item.type,
                  'bg-indigo-50 text-indigo-800 border-indigo-200',
                ),
              };
            },
          }
        : adminOwner
          ? {
              key: 'admin',
              title: 'Thông báo Quản trị viên',
              isAdmin: true,
              feed: adminNotifications,
              markRead: markAdminNotificationsRead,
              markAllRead: () => markAllAdminNotificationsRead(),
              toItem: (item) => {
                const action = getAdminNotificationAction(item);
                const defaultAdminBadge =
                  action.badgeClass ??
                  (action.href === '/admin/disputes'
                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                    : action.href === '/admin/reconciliation'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-blue-50 text-primary border-blue-200');
                return {
                  ...baseItem('admin', item, getAdminNotificationTime(item), action.href),
                  typeLabel: action.type,
                  actionLabel: action.label,
                  icon: action.icon,
                  badgeClass: action.badgeClass
                    ? defaultAdminBadge
                    : getNotificationSeverityBadgeClass(item.type, defaultAdminBadge),
                };
              },
            }
          : null;

  return {
    hasProvider: enabled,
    page,
    filter,
    role,
    setPage: setPageState,
    setFilter,
    resetPage,
  };
}

/**
 * Provider dùng chung giữa `SiteHeader` (desktop) và `DashboardSidebar` (mobile)
 * để tránh nhân đôi vòng polling GET /api/v1/notifications.
 */
export function TopbarNotificationProvider({ children }: { children: React.ReactNode }) {
  const value = useTopbarNotificationState(true);
  return (
    <TopbarNotificationContext.Provider value={value}>
      {children}
    </TopbarNotificationContext.Provider>
  );
}

export interface DashboardTopbarNotificationsProps {
  /** Nút gọn hơn cho thanh tiêu đề trên điện thoại/tablet hoặc LandingHeader. */
  compact?: boolean;
}

export function DashboardTopbarNotifications({ compact = false }: DashboardTopbarNotificationsProps = {}) {
  const shared = useContext(TopbarNotificationContext);
  const local = useTopbarNotificationState(!shared.hasProvider);
  const state = shared.hasProvider ? shared : local;
  const { page, filter, role, setPage, setFilter, resetPage } = state;

  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const visibleNotifications = role ? (role.feed.data?.items ?? []).map(role.toItem) : [];
  const totalCount = role?.feed.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / TOPBAR_PAGE_SIZE));
  const showDropdownPagination = totalCount > TOPBAR_PAGE_SIZE || page > 1;
  const unreadCount = role?.feed.data?.unreadCount ?? 0;

  const handlePageChange = (nextPage: number) => {
    setExpandedId(null);
    setPage(Math.max(1, Math.min(nextPage, totalPages)));
  };

  function markRead(ids: string[]) {
    if (!role || ids.length === 0) return;
    void role.markRead(ids).catch((error: Error) => toast.error(error.message));
  }

  const markAllAsRead = async () => {
    if (!role || unreadCount === 0 || isMarkingAll) return;
    setIsMarkingAll(true);
    try {
      await role.markAllRead();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Chưa thể đánh dấu tất cả thông báo đã đọc. Vui lòng thử lại.',
      );
    } finally {
      setIsMarkingAll(false);
    }
  };

  const markItemAsRead = (id: string) => {
    if (visibleNotifications.some((item) => item.id === id && !item.isRead)) markRead([id]);
  };

  const emptyMessage = !role
    ? 'Không có thông báo mới.'
    : role.feed.error && !role.feed.data
      ? role.feed.error
      : !role.feed.data
        ? 'Đang tải thông báo…'
        : filter === 'unread'
          ? 'Không có thông báo chưa đọc.'
          : 'Không có thông báo mới.';

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => {
          if (!isOpen) {
            setExpandedId(null);
            resetPage();
            role?.feed.reload();
          }
          setIsOpen(!isOpen);
        }}
        aria-label={
          mounted && unreadCount > 0
            ? `Thông báo hệ thống (${unreadCount} chưa đọc)`
            : 'Thông báo hệ thống'
        }
        title="Thông báo hệ thống"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={`relative flex items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-primary outline-hidden focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
          compact ? 'h-10 w-10' : 'h-9 w-9'
        }`}
      >
        <span className="material-symbols-outlined text-[20px]">notifications</span>
        {mounted && unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-1 -right-1 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Danh sách thông báo"
          // Điện thoại: neo cố định cách đều 2 mép (chuông nằm gần mép phải nên `absolute` sẽ tràn trái).
          className="fixed inset-x-3 top-16 z-50 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/10 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96"
        >
          {/* Header */}
          <div className="p-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-[#0046c0]">
                {role?.isAdmin ? 'admin_panel_settings' : 'notifications'}
              </span>
              <span className="truncate text-xs sm:text-sm font-bold text-slate-900">
                {role?.title ?? 'Thông báo hệ thống'}
              </span>
              {unreadCount > 0 && (
                <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200 tabular-nums">
                  {unreadCount} mới
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                disabled={isMarkingAll}
                onClick={() => void markAllAsRead()}
                className="shrink-0 text-[11px] font-semibold text-slate-600 hover:text-[#0046c0] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isMarkingAll ? 'Đang xử lý…' : 'Đánh dấu tất cả đã đọc'}
              </button>
            )}
          </div>

          {role?.isAdmin && (
            <div className="px-3.5 py-2 bg-blue-50/60 border-b border-blue-100 text-[11px] text-slate-600 leading-tight">
              Tiếp nhận: <strong>Sự cố bác sĩ</strong>, <strong>hợp đồng 4 bên &amp; B2B</strong>,{' '}
              <strong>hồ sơ CSYT/bác sĩ</strong>, <strong>đối soát &amp; quyết toán</strong>,{' '}
              <strong>khiếu nại</strong> &amp; <strong>cảnh báo ca khám</strong>.
            </div>
          )}

          {/* Bộ lọc nhanh Tất cả / Chưa đọc */}
          {role && (
            <div
              role="group"
              aria-label="Lọc nhanh thông báo"
              className="flex items-center gap-1.5 border-b border-slate-100 bg-white px-3.5 py-2"
            >
              <button
                type="button"
                aria-pressed={filter === 'all'}
                onClick={() => {
                  setExpandedId(null);
                  setFilter('all');
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  filter === 'all'
                    ? 'bg-[#0046c0] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                aria-pressed={filter === 'unread'}
                onClick={() => {
                  setExpandedId(null);
                  setFilter('unread');
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer tabular-nums ${
                  filter === 'unread'
                    ? 'bg-[#0046c0] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                Chưa đọc{unreadCount > 0 ? ` (${unreadCount})` : ''}
              </button>
            </div>
          )}

          {/* Danh sách thông báo */}
          <div className="divide-y divide-slate-100 max-h-[min(24rem,60dvh)] overflow-y-auto">
            {visibleNotifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">{emptyMessage}</div>
            ) : (
              visibleNotifications.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 transition-colors hover:bg-slate-50/80 ${
                    !item.isRead ? 'bg-blue-50/20' : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border mt-0.5 ${item.badgeClass}`}
                    >
                      <span className="material-symbols-outlined text-[16px]">{item.icon}</span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`truncate text-[10px] font-bold px-2 py-0.5 rounded-full border ${item.badgeClass}`}
                        >
                          {item.typeLabel}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                          {item.timestamp}
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-slate-900 leading-snug">{item.title}</p>

                      <p
                        className={`text-[11px] text-slate-600 leading-relaxed whitespace-pre-line break-words ${
                          expandedId === item.id ? '' : 'line-clamp-2'
                        }`}
                      >
                        {item.message}
                      </p>

                      <div className="pt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        {item.detailHref ? (
                          <Link
                            href={item.detailHref}
                            onClick={() => {
                              markItemAsRead(item.id);
                              setIsOpen(false);
                            }}
                            aria-label={`Xem chi tiết: ${item.title}`}
                            className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#0046c0] px-2.5 text-[11px] font-bold text-white shadow-2xs transition-colors hover:bg-[#0037c1] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0046c0]/40"
                          >
                            <span>Xem chi tiết</span>
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              arrow_forward
                            </span>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            aria-expanded={expandedId === item.id}
                            onClick={() => {
                              markItemAsRead(item.id);
                              setExpandedId(expandedId === item.id ? null : item.id);
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#0046c0]/30 bg-white px-2.5 text-[11px] font-bold text-[#0046c0] transition-colors hover:bg-blue-50 cursor-pointer"
                          >
                            <span>{expandedId === item.id ? 'Thu gọn' : 'Xem chi tiết'}</span>
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              {expandedId === item.id ? 'expand_less' : 'expand_more'}
                            </span>
                          </button>
                        )}

                        {item.secondaryHref && (
                          <Link
                            href={item.secondaryHref}
                            onClick={() => {
                              markItemAsRead(item.id);
                              setIsOpen(false);
                            }}
                            className="text-[11px] font-semibold text-[#0046c0] hover:text-[#0037c1] hover:underline"
                          >
                            {item.actionLabel}
                          </Link>
                        )}

                        {!item.isRead && (
                          <button
                            type="button"
                            onClick={() => markItemAsRead(item.id)}
                            className="ml-auto text-[10px] text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            Đã đọc
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Phân trang nhanh trong menu thông báo */}
          {showDropdownPagination && (
            <nav
              aria-label="Phân trang thông báo nhanh"
              className="flex items-center justify-between gap-2 border-t border-slate-100 bg-white px-3.5 py-2"
            >
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => handlePageChange(page - 1)}
                aria-label="Trang thông báo trước"
                className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-slate-200 px-2 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  chevron_left
                </span>
                <span>Trước</span>
              </button>

              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                Trang <strong className="font-semibold text-slate-800">{Math.min(page, totalPages)}</strong> /{' '}
                {totalPages} ({totalCount})
              </span>

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => handlePageChange(page + 1)}
                aria-label="Trang thông báo tiếp theo"
                className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-slate-200 px-2 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <span>Sau</span>
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </nav>
          )}

          {/* Footer */}
          <div className="p-2.5 bg-slate-50 border-t border-slate-100 text-center">
            <Link
              href="/notifications"
              onClick={() => setIsOpen(false)}
              className="text-xs font-bold text-[#0046c0] hover:text-[#0037c1] inline-flex items-center gap-1"
            >
              <span>Xem tất cả tại Trung tâm thông báo</span>
              <span className="material-symbols-outlined text-[15px]">open_in_new</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
