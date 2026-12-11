'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { DashboardTopbarNotifications } from '@/components/layout/dashboard-topbar-notifications';
import { useAuth } from '@/features/auth/context/auth-context';
import { isFamilyPortalRole } from '@/lib/portal-routing';
import { useLandingFamilyGate } from '../hooks/use-landing-family-gate';

const NAV_LINKS = [
  { href: '/', label: 'Trang chủ' },
  { href: '/packages', label: 'Gói chăm sóc' },
  { href: '/doctors', label: 'Bác sĩ gia đình' },
  { href: '/facilities', label: 'Cơ sở y tế đối tác' },
  { href: '/contact', label: 'Liên hệ & Tư vấn' },
];

function getFamilyRoleLabel(role: string | null | undefined): string {
  return (role || '').trim().toUpperCase() === 'PATIENT'
    ? 'Thành viên Hộ gia đình'
    : 'Đại diện Hộ gia đình';
}

function getUserInitials(name?: string | null, fallback?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0]!.charAt(0).toUpperCase();
  }
  return (fallback ?? '').trim().slice(0, 2).toUpperCase() || 'U';
}

export interface LandingHeaderProps {
  /**
   * Ẩn thanh điều hướng di động ở chân trang. Dùng trong luồng `/booking` để
   * không đè lên thanh hành động thanh toán dính đáy của Bước 1.
   */
  hideMobileBottomNav?: boolean;
}

export function LandingHeader({ hideMobileBottomNav = false }: LandingHeaderProps = {}) {
  const pathname = usePathname() || '/';
  const { isAuthenticated, user, role, isLoading, logout } = useAuth();
  const familyGate = useLandingFamilyGate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const isFamilyRole = isFamilyPortalRole(role);
  const isCustomerAuthenticated = isAuthenticated && Boolean(user) && isFamilyRole;
  const roleLabel = getFamilyRoleLabel(role);
  const primaryAction = familyGate.primaryAction;
  const secondaryActions = familyGate.secondaryActions;

  useEffect(() => {
    if (!isUserMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsUserMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isUserMenuOpen]);

  const bottomNavItems = [
    {
      href: '/',
      label: 'Trang chủ',
      ariaLabel: 'Màn hình chính FamiDoc',
      icon: 'home',
      isActive: pathname === '/',
    },
    {
      href: '/doctors',
      label: 'Bác sĩ',
      ariaLabel: 'Đội ngũ bác sĩ gia đình FamiDoc',
      icon: 'stethoscope',
      isActive: pathname.startsWith('/doctors'),
    },
    {
      href: '/packages',
      label: 'Gói khám',
      ariaLabel: 'Danh mục gói khám FamiDoc',
      icon: 'inventory_2',
      isActive: pathname.startsWith('/packages'),
    },
    {
      href: '/facilities',
      label: 'Cơ sở',
      ariaLabel: 'Mạng lưới cơ sở y tế FamiDoc',
      icon: 'apartment',
      isActive: pathname.startsWith('/facilities'),
    },
    {
      href: '/contact',
      label: 'Tư vấn',
      ariaLabel: 'Gửi yêu cầu tư vấn FamiDoc',
      icon: 'support_agent',
      isActive: pathname.startsWith('/contact'),
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200">
        {/* 1. Main Navigation Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <img
              alt="FamiDoc Logo"
              className="h-10 sm:h-11 w-auto object-contain"
              src="/images/FamiDoc Healthcare Logo.png"
            />
            <span className="sr-only">FamiDoc Pro</span>
          </Link>

          {/* Navigation Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Điều hướng chính">
            {NAV_LINKS.map((item) => {
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${isActive
                      ? 'text-primary font-semibold bg-accent'
                      : 'text-slate-700 hover:text-primary hover:bg-slate-50'
                    }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Action Buttons: Khi đã đăng nhập hiển thị cụm Avatar + Tên mở dropdown (định danh, hành động theo vai trò/trạng thái gói, tiện ích, đăng xuất), ngược lại hiển thị Đăng nhập & Đăng ký */}
          <div className="flex items-center gap-2 sm:gap-3">
            {isLoading ? (
              <div
                data-testid="landing-header-auth-skeleton"
                aria-hidden="true"
                className="h-9 w-28 sm:w-36 rounded-lg bg-slate-100 animate-pulse"
              />
            ) : isCustomerAuthenticated && user ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <DashboardTopbarNotifications compact />
                <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen((prev) => !prev)}
                  title="Mở menu tài khoản"
                  aria-haspopup="menu"
                  aria-expanded={isUserMenuOpen}
                  aria-controls="landing-user-menu"
                  className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-accent text-primary hover:bg-accent/80 text-xs sm:text-sm font-semibold transition-colors border border-primary/20 cursor-pointer"
                >
                  <div
                    className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold tracking-tight shrink-0"
                    suppressHydrationWarning
                  >
                    {getUserInitials(user.name, user.avatarText)}
                  </div>
                  <span className="hidden sm:inline max-w-[120px] truncate" suppressHydrationWarning>
                    {user.name}
                  </span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    keyboard_arrow_down
                  </span>
                </button>

                {isUserMenuOpen && (
                  <div
                    id="landing-user-menu"
                    role="menu"
                    className="absolute right-0 mt-2 w-72 rounded-xl bg-white border border-slate-200 shadow-lg shadow-slate-900/5 py-1.5 z-50"
                  >
                    {/* Khối định danh tài khoản (không phải mục điều hướng) */}
                    <div role="presentation" className="px-3 pb-2.5 mb-1.5 border-b border-slate-100">
                      <div className="flex items-start gap-2.5">
                        <div
                          className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold shrink-0"
                          suppressHydrationWarning
                        >
                          {getUserInitials(user.name, user.avatarText)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className="text-xs sm:text-sm font-semibold text-slate-900 truncate"
                            suppressHydrationWarning
                          >
                            {user.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate" suppressHydrationWarning>
                            {user.email || user.phone}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                            <span className="inline-flex items-center rounded-full bg-accent border border-primary/20 px-2 py-0.5 text-[10px] font-semibold text-primary">
                              {roleLabel}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold border ${familyGate.state === 'active'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : familyGate.isResolved
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-slate-50 text-slate-600 border-slate-200'
                                }`}
                            >
                              {familyGate.statusLabel}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Hành động nghiệp vụ chính theo vai trò / trạng thái cổng gói */}
                    <Link
                      href={primaryAction.href}
                      role="menuitem"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px] text-primary">
                        {primaryAction.icon}
                      </span>
                      <span>{primaryAction.label}</span>
                    </Link>

                    {secondaryActions.map((action) => (
                      <Link
                        key={`${action.href}-${action.label}`}
                        href={action.href}
                        role="menuitem"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px] text-slate-500">
                          {action.icon}
                        </span>
                        <span>{action.label}</span>
                      </Link>
                    ))}

                    <div role="presentation" className="my-1.5 border-t border-slate-100" />

                    <Link
                      href="/notifications"
                      role="menuitem"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px] text-slate-500">notifications</span>
                      <span>Trung tâm thông báo</span>
                    </Link>

                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px] text-slate-500">settings</span>
                      <span>Cài đặt tài khoản &amp; bảo mật</span>
                    </Link>

                    <div role="presentation" className="my-1.5 border-t border-slate-100" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">logout</span>
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
                </div>
              </div>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-slate-700 hover:text-primary rounded-md transition-colors border border-slate-200 sm:border-transparent hover:border-slate-200"
                >
                  Đăng nhập
                </Link>

                <Button
                  asChild
                  size="sm"
                  className="hidden md:inline-flex rounded-md bg-primary hover:bg-primary-hover text-white text-xs sm:text-sm font-medium gap-1.5 shadow-xs"
                >
                  <Link href="/register">
                    <span>Đăng ký</span>
                  </Link>
                </Button>
              </>
            )}

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Mở menu điều hướng"
              aria-expanded={isMobileMenuOpen}
              className="md:hidden w-9 h-9 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-2xl">
                {isMobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Collapsible Navigation Menu Drawer */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-6 space-y-4 animate-in fade-in slide-in-from-top-2 duration-150 shadow-lg">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2">
              Dịch vụ &amp; Chăm sóc gia đình
            </div>

            <nav className="flex flex-col space-y-1" aria-label="Điều hướng di động">
              {NAV_LINKS.map((item) => {
                const isActive =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${isActive
                        ? 'text-primary font-semibold bg-accent'
                        : 'text-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
              {isLoading ? (
                <div
                  data-testid="landing-header-mobile-auth-skeleton"
                  aria-hidden="true"
                  className="h-10 w-full rounded-lg bg-slate-100 animate-pulse"
                />
              ) : isCustomerAuthenticated && user ? (
                <>
                  <div className="flex items-start gap-3 p-2 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold border border-slate-300 shrink-0">
                      {user.avatarText || user.name.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 truncate">{user.name}</div>
                      <div className="text-xs text-slate-500 truncate">{user.email || user.phone}</div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                        <span className="inline-flex items-center rounded-full bg-accent border border-primary/20 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          {roleLabel}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold border ${familyGate.state === 'active'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : familyGate.isResolved
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                        >
                          {familyGate.statusLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={primaryAction.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="w-full py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-medium flex items-center justify-center gap-2 shadow-xs"
                  >
                    <span className="material-symbols-outlined text-lg">{primaryAction.icon}</span>
                    <span>{primaryAction.label}</span>
                  </Link>

                  {secondaryActions.map((action) => (
                    <Link
                      key={`mobile-${action.href}-${action.label}`}
                      href={action.href}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="w-full py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2"
                    >
                      <span className="material-symbols-outlined text-lg text-slate-500">{action.icon}</span>
                      <span>{action.label}</span>
                    </Link>
                  ))}

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/notifications"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-lg text-slate-500">notifications</span>
                      <span>Thông báo</span>
                    </Link>

                    <Link
                      href="/settings"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-lg text-slate-500">settings</span>
                      <span>Cài đặt</span>
                    </Link>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      logout();
                    }}
                    className="w-full py-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg">logout</span>
                    <span>Đăng xuất tài khoản</span>
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="w-full py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-lg">login</span>
                    <span>Đăng nhập tài khoản</span>
                  </Link>

                  <Link
                    href="/register"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="w-full py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-medium flex items-center justify-center gap-2 shadow-xs"
                  >
                    <span className="material-symbols-outlined text-lg">person_add</span>
                    <span>Đăng ký Bác sĩ Gia đình</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 2. App-like Bottom Navigation Bar (Phương án A - 5 cột 1 hàng, Mobile Only) */}
      {!hideMobileBottomNav && (
        <nav
          aria-label="Thanh điều hướng di động chân trang"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] px-1.5 py-1"
        >
          <div className="grid grid-cols-5 items-center h-14 max-w-lg mx-auto">
            {bottomNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.ariaLabel}
                aria-current={item.isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center min-w-0 min-h-[44px] px-1 py-1 rounded-lg transition-colors cursor-pointer ${item.isActive
                    ? 'text-primary font-semibold'
                    : 'text-slate-600 hover:text-slate-800'
                  }`}
              >
                <div className="relative flex items-center justify-center">
                  <span
                    className={`material-symbols-outlined text-[22px] transition-transform ${item.isActive ? 'scale-110' : ''
                      }`}
                  >
                    {item.icon}
                  </span>
                  {item.isActive && (
                    <span className="absolute -bottom-1 w-1.5 h-1.5 rounded-full bg-primary" />
                  )}
                </div>
                <span
                  className="text-[10px] mt-0.5 leading-tight tracking-tight max-w-full truncate text-center"
                  aria-hidden="true"
                >
                  {item.label}
                </span>
              </Link>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}