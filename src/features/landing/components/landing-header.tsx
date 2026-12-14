'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Bell,
  Building2,
  CalendarCheck,
  ChevronDown,
  Headset,
  Home,
  LogIn,
  LogOut,
  Menu,
  Package,
  PenLine,
  QrCode,
  Settings,
  Stethoscope,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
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

function renderGateIcon(iconName: string, className: string) {
  switch (iconName) {
    case 'event_available':
      return <CalendarCheck className={className} strokeWidth={2} aria-hidden="true" />;
    case 'group':
    case 'family_restroom':
      return <Users className={className} strokeWidth={2} aria-hidden="true" />;
    case 'qr_code_2':
      return <QrCode className={className} strokeWidth={2} aria-hidden="true" />;
    case 'timeline':
      return <Activity className={className} strokeWidth={2} aria-hidden="true" />;
    case 'stethoscope':
      return <Stethoscope className={className} strokeWidth={2} aria-hidden="true" />;
    case 'draw':
      return <PenLine className={className} strokeWidth={2} aria-hidden="true" />;
    case 'inventory_2':
      return <Package className={className} strokeWidth={2} aria-hidden="true" />;
    case 'home_health':
    default:
      return <Home className={className} strokeWidth={2} aria-hidden="true" />;
  }
}

function renderBottomNavIcon(iconName: string, isActive: boolean) {
  const className = `size-5 transition-transform ${isActive ? 'scale-110' : ''}`;
  switch (iconName) {
    case 'stethoscope':
      return <Stethoscope className={className} strokeWidth={2} aria-hidden="true" />;
    case 'inventory_2':
      return <Package className={className} strokeWidth={2} aria-hidden="true" />;
    case 'apartment':
      return <Building2 className={className} strokeWidth={2} aria-hidden="true" />;
    case 'support_agent':
      return <Headset className={className} strokeWidth={2} aria-hidden="true" />;
    case 'home':
    default:
      return <Home className={className} strokeWidth={2} aria-hidden="true" />;
  }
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
      <header className="sticky top-0 z-30 bg-background border-b border-border">
        {/* 1. Main Navigation Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 rounded-md">
            <img
              alt="FamiDoc Logo"
              className="h-10 sm:h-11 w-auto object-contain"
              src="/images/FamiDoc Healthcare Logo.png"
            />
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
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${isActive
                      ? 'text-primary font-semibold bg-primary-soft'
                      : 'text-foreground-secondary hover:text-primary hover:bg-surface-subtle'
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
                className="h-9 w-28 sm:w-36 rounded-md bg-muted animate-pulse"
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
                  className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-md bg-primary-soft text-primary hover:bg-primary-soft/80 text-xs sm:text-sm font-semibold transition-colors border border-primary/20 cursor-pointer focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <div
                    className="w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold tracking-tight shrink-0"
                    suppressHydrationWarning
                  >
                    {getUserInitials(user.name, user.avatarText)}
                  </div>
                  <span className="hidden sm:inline max-w-[120px] truncate" suppressHydrationWarning>
                    {user.name}
                  </span>
                  <ChevronDown className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                </button>

                {isUserMenuOpen && (
                  <div
                    id="landing-user-menu"
                    role="menu"
                    className="absolute right-0 mt-2 w-72 rounded-xl bg-popover text-popover-foreground border border-border shadow-glass py-1.5 z-40"
                  >
                    {/* Khối định danh tài khoản (không phải mục điều hướng) */}
                    <div role="presentation" className="px-3 pb-2.5 mb-1.5 border-b border-border">
                      <div className="flex items-start gap-2.5">
                        <div
                          className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold shrink-0"
                          suppressHydrationWarning
                        >
                          {getUserInitials(user.name, user.avatarText)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className="text-xs sm:text-sm font-semibold text-foreground truncate"
                            suppressHydrationWarning
                          >
                            {user.name}
                          </div>
                          <div className="text-xs text-muted-foreground truncate" suppressHydrationWarning>
                            {user.email || user.phone}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                            <span className="inline-flex items-center rounded-full bg-primary-soft border border-primary/20 px-2 py-0.5 text-xs font-semibold text-primary">
                              {roleLabel}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold border ${familyGate.state === 'active'
                                  ? 'bg-success-subtle text-success border-success/20'
                                  : familyGate.isResolved
                                    ? 'bg-warning-subtle text-warning-text border-warning/30'
                                    : 'bg-surface-subtle text-muted-foreground border-border'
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
                      className="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-semibold text-foreground hover:bg-muted transition-colors"
                    >
                      {renderGateIcon(primaryAction.icon, 'size-4 text-primary shrink-0')}
                      <span>{primaryAction.label}</span>
                    </Link>

                    {secondaryActions.map((action) => (
                      <Link
                        key={`${action.href}-${action.label}`}
                        href={action.href}
                        role="menuitem"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium text-foreground-secondary hover:bg-muted transition-colors"
                      >
                        {renderGateIcon(action.icon, 'size-4 text-muted-foreground shrink-0')}
                        <span>{action.label}</span>
                      </Link>
                    ))}

                    <div role="presentation" className="my-1.5 border-t border-border" />

                    <Link
                      href="/notifications"
                      role="menuitem"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium text-foreground-secondary hover:bg-muted transition-colors"
                    >
                      <Bell className="size-4 text-muted-foreground shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>Trung tâm thông báo</span>
                    </Link>

                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium text-foreground-secondary hover:bg-muted transition-colors"
                    >
                      <Settings className="size-4 text-muted-foreground shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>Cài đặt tài khoản &amp; bảo mật</span>
                    </Link>

                    <div role="presentation" className="my-1.5 border-t border-border" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium text-destructive hover:bg-destructive-subtle transition-colors cursor-pointer"
                    >
                      <LogOut className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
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
                  className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 sm:px-4 py-2 inline-flex items-center justify-center whitespace-nowrap text-xs sm:text-sm font-medium text-foreground-secondary hover:text-primary rounded-md transition-colors border border-border sm:border-transparent hover:border-border focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  Đăng nhập
                </Link>

                <Button
                  asChild
                  size="default"
                  className="inline-flex min-h-[44px] sm:min-h-0 px-3 sm:px-4 whitespace-nowrap rounded-md bg-primary hover:bg-primary-hover text-on-primary text-xs sm:text-sm font-medium gap-1.5 shadow-xs"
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
              className="md:hidden w-11 h-11 shrink-0 rounded-md border border-border text-foreground-secondary hover:bg-muted flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {isMobileMenuOpen ? (
                <X className="size-5" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Menu className="size-5" strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Collapsible Navigation Menu Drawer */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-border bg-background px-4 pt-3 pb-6 space-y-4 animate-in fade-in slide-in-from-top-2 duration-150 shadow-lg">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-2">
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
                    className={`px-4 py-2.5 rounded-md text-sm font-medium transition-colors ${isActive
                        ? 'text-primary font-semibold bg-primary-soft'
                        : 'text-foreground-secondary hover:bg-surface-subtle'
                      }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-border flex flex-col gap-2">
              {isLoading ? (
                <div
                  data-testid="landing-header-mobile-auth-skeleton"
                  aria-hidden="true"
                  className="h-10 w-full rounded-md bg-muted animate-pulse"
                />
              ) : isCustomerAuthenticated && user ? (
                <>
                  <div className="flex items-start gap-3 p-2.5 bg-surface-subtle rounded-xl border border-border">
                    <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold border border-border-strong shrink-0">
                      {user.avatarText || user.name.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-foreground truncate">{user.name}</div>
                      <div className="text-xs text-muted-foreground truncate">{user.email || user.phone}</div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                        <span className="inline-flex items-center rounded-full bg-primary-soft border border-primary/20 px-2 py-0.5 text-xs font-semibold text-primary">
                          {roleLabel}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold border ${familyGate.state === 'active'
                              ? 'bg-success-subtle text-success border-success/20'
                              : familyGate.isResolved
                                ? 'bg-warning-subtle text-warning-text border-warning/30'
                                : 'bg-surface-subtle text-muted-foreground border-border'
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
                    className="w-full min-h-[44px] py-2.5 rounded-md bg-primary hover:bg-primary-hover text-on-primary text-sm font-medium flex items-center justify-center gap-2 shadow-xs"
                  >
                    {renderGateIcon(primaryAction.icon, 'size-4 shrink-0')}
                    <span>{primaryAction.label}</span>
                  </Link>

                  {secondaryActions.map((action) => (
                    <Link
                      key={`mobile-${action.href}-${action.label}`}
                      href={action.href}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="w-full min-h-[44px] py-2.5 rounded-md border border-border text-sm font-medium text-foreground-secondary hover:bg-surface-subtle flex items-center justify-center gap-2"
                    >
                      {renderGateIcon(action.icon, 'size-4 text-muted-foreground shrink-0')}
                      <span>{action.label}</span>
                    </Link>
                  ))}

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/notifications"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="min-h-[44px] py-2.5 rounded-md border border-border text-sm font-medium text-foreground-secondary hover:bg-surface-subtle flex items-center justify-center gap-1.5"
                    >
                      <Bell className="size-4 text-muted-foreground shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>Thông báo</span>
                    </Link>

                    <Link
                      href="/settings"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="min-h-[44px] py-2.5 rounded-md border border-border text-sm font-medium text-foreground-secondary hover:bg-surface-subtle flex items-center justify-center gap-1.5"
                    >
                      <Settings className="size-4 text-muted-foreground shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>Cài đặt</span>
                    </Link>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      logout();
                    }}
                    className="w-full min-h-[44px] py-2 rounded-md border border-destructive/20 text-destructive hover:bg-destructive-subtle text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <LogOut className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                    <span>Đăng xuất tài khoản</span>
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="w-full min-h-[44px] py-2.5 rounded-md border border-border text-sm font-medium text-foreground-secondary hover:bg-surface-subtle flex items-center justify-center gap-2"
                  >
                    <LogIn className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                    <span>Đăng nhập tài khoản</span>
                  </Link>

                  <Link
                    href="/register"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="w-full min-h-[44px] py-2.5 rounded-md bg-primary hover:bg-primary-hover text-on-primary text-sm font-medium flex items-center justify-center gap-2 shadow-xs"
                  >
                    <UserPlus className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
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
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-background/95 backdrop-blur-md border-t border-border shadow-glass px-1.5 py-1"
        >
          <div className="grid grid-cols-5 items-center h-14 max-w-lg mx-auto">
            {bottomNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.ariaLabel}
                aria-current={item.isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center min-w-0 min-h-[44px] px-1 py-1 rounded-md transition-colors cursor-pointer ${item.isActive
                    ? 'text-primary font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                  }`}
              >
                <div className="relative flex items-center justify-center">
                  {renderBottomNavIcon(item.icon, item.isActive)}
                  {item.isActive && (
                    <span className="absolute -bottom-1 w-1.5 h-1.5 rounded-full bg-primary" />
                  )}
                </div>
                <span
                  className="text-xs mt-0.5 leading-tight tracking-tight max-w-full truncate text-center"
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