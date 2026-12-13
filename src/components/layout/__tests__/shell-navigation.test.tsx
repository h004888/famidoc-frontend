import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DashboardSidebar } from '../dashboard-sidebar';
import { SiteHeader } from '../site-header';
import { FamilySubscriptionGateProvider } from '../family-subscription-gate';
import { SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { contractsApi } from '@/lib/api/contracts.api';

let mockPathname = '/admin/disputes';
let mockRole = 'ADMIN';
let mockGateStatus: {
  hasActiveContract: boolean;
  activeContract: null | {
    id: string;
    contractNumber: string;
    contractStatus: string;
    memberCount: number;
    endDate: string;
  };
  pendingContract: null | {
    id: string;
    contractNumber: string;
    contractStatus: string;
    memberCount: number;
  };
  patientCount: number;
} = {
  hasActiveContract: true,
  activeContract: null,
  pendingContract: null,
  patientCount: 1,
};

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const mockLogout = vi.fn();

vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({
    role: mockRole,
    isAuthenticated: true,
    isLoading: false,
    user: { name: 'Nguyễn Admin', avatarText: 'NA', phone: '0909000111' },
    logout: mockLogout,
  }),
  getDefaultPathForRole: (role: string) =>
    role === 'ADMIN' ? '/admin' : role === 'FACILITY' ? '/facility' : role === 'DOCTOR' ? '/doctor' : '/family',
}));

vi.mock('@/lib/api/contracts.api', () => ({
  contractsApi: {
    getFamilyGateStatus: vi.fn().mockImplementation(() => Promise.resolve(mockGateStatus)),
  },
}));

function renderShell() {
  return render(
    <FamilySubscriptionGateProvider>
      <TooltipProvider>
        <SidebarProvider defaultOpen={false}>
          <DashboardSidebar />
          <SiteHeader />
        </SidebarProvider>
      </TooltipProvider>
    </FamilySubscriptionGateProvider>
  );
}

describe('Dashboard Shell Navigation (Sidebar + SiteHeader)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = '/admin/disputes';
    mockRole = 'ADMIN';
    mockGateStatus = {
      hasActiveContract: true,
      activeContract: null,
      pendingContract: null,
      patientCount: 1,
    };
  });

  it('renders dynamic Breadcrumb in SiteHeader and toggles sidebar expansion with SidebarTrigger', async () => {
    const user = userEvent.setup();
    const { container } = renderShell();

    expect(screen.getByText('Quản trị viên')).toBeInTheDocument();
    expect(screen.getAllByText('Xử lý phản ánh').length).toBeGreaterThan(0);

    // Breadcrumb "Trang chủ" for Admin links to actual landing page "/" instead of platform overview "/admin"
    const header = container.querySelector('header')!;
    const breadcrumbHome = within(header)
      .getAllByRole('link')
      .find((el) => el.textContent === 'Trang chủ');
    expect(breadcrumbHome).toHaveAttribute('href', '/');

    const aside = container.querySelector('aside');
    expect(aside).toHaveAttribute('data-state', 'collapsed');

    const trigger = screen.getByRole('button', { name: 'Bật hoặc tắt thanh điều hướng' });
    await user.click(trigger);

    expect(aside).toHaveAttribute('data-state', 'expanded');
  });

  it('deduplicates FACILITY and DOCTOR contract routes and opens mobile Sheet when clicking "Thêm"', async () => {
    const user = userEvent.setup();
    mockRole = 'FACILITY';
    mockPathname = '/facility';
    const facilityRender = renderShell();

    await user.click(screen.getByRole('button', { name: 'Bật hoặc tắt thanh điều hướng' }));
    const facilityAside = facilityRender.container.querySelector('aside')!;
    const facilityContractLinks = within(facilityAside)
      .getAllByRole('link')
      .filter((el) => el.getAttribute('href') === '/facility/contracts');
    expect(facilityContractLinks).toHaveLength(1);
    facilityRender.unmount();

    mockRole = 'DOCTOR';
    mockPathname = '/doctor';
    const doctorRender = renderShell();
    await user.click(screen.getByRole('button', { name: 'Bật hoặc tắt thanh điều hướng' }));
    const doctorAside = doctorRender.container.querySelector('aside')!;
    const doctorContractLinks = within(doctorAside)
      .getAllByRole('link')
      .filter((el) => el.getAttribute('href') === '/doctor/contracts');
    expect(doctorContractLinks).toHaveLength(1);
    doctorRender.unmount();

    // Open mobile drawer via "Thêm" overflow tab on ADMIN (>5 items)
    mockRole = 'ADMIN';
    mockPathname = '/admin';
    renderShell();
    const moreBtn = screen.getByRole('button', { name: /Thêm/i });
    await user.click(moreBtn);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('omits "Trang chủ" and points SiteHeader "Hộ gia đình" plus the sidebar gate notice to /onboarding for a locked family account', async () => {
    mockRole = 'FAMILY';
    mockPathname = '/settings';
    mockGateStatus = {
      hasActiveContract: false,
      activeContract: null,
      pendingContract: null,
      patientCount: 2,
    };

    const { container } = renderShell();
    await userEvent.click(screen.getByRole('button', { name: 'Bật hoặc tắt thanh điều hướng' }));

    await waitFor(() => {
      expect(screen.getByTestId('sidebar-family-gate-notice')).toBeInTheDocument();
    });

    const notice = screen.getByTestId('sidebar-family-gate-notice');
    const onboardingLink = within(notice).getByRole('link', { name: /Chọn bác sĩ & gói ngay/i });
    expect(onboardingLink).toHaveAttribute('href', '/onboarding');

    // Family breadcrumb starts from "Hộ gia đình" (no "Trang chủ") and must not loop back into /family when locked
    const header = container.querySelector('header');
    expect(header).toBeTruthy();
    const headerLinks = within(header as HTMLElement).getAllByRole('link');
    expect(headerLinks.find((el) => el.textContent === 'Trang chủ')).toBeUndefined();
    const breadcrumbFamilyRoot = headerLinks.find((el) => el.textContent === 'Hộ gia đình');
    expect(breadcrumbFamilyRoot).toHaveAttribute('href', '/onboarding');
  });

  it('keeps the sidebar gate notice on the pending /booking step while offering the onboarding hub', async () => {
    mockRole = 'FAMILY';
    mockPathname = '/settings';
    mockGateStatus = {
      hasActiveContract: false,
      activeContract: null,
      pendingContract: {
        id: 'mc-pending-7',
        contractNumber: 'HD-4P-2026-0007',
        contractStatus: 'PENDING_PAYMENT',
        memberCount: 2,
      },
      patientCount: 2,
    };

    renderShell();
    await userEvent.click(screen.getByRole('button', { name: 'Bật hoặc tắt thanh điều hướng' }));

    await waitFor(() => {
      expect(screen.getByTestId('sidebar-family-gate-notice')).toBeInTheDocument();
    });

    const notice = screen.getByTestId('sidebar-family-gate-notice');
    expect(
      within(notice).getByRole('link', { name: /Theo dõi tiến trình hợp đồng/i })
    ).toHaveAttribute('href', '/booking/payment?contractId=mc-pending-7');
    expect(
      within(notice).getByRole('link', { name: /Không gian chuẩn bị/i })
    ).toHaveAttribute('href', '/onboarding');
  });

  it('treats 768px tablet as mobile drawer mode and 1024px as desktop sidebar mode', () => {
    const originalInnerWidth = window.innerWidth;
    const originalMatchMedia = window.matchMedia;

    const setViewportWidth = (width: number) => {
      Object.defineProperty(window, 'innerWidth', {
        writable: true,
        configurable: true,
        value: width,
      });
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: width < 1024 && query.includes('1023px'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));
    };

    function MobileProbe() {
      const { isMobile } = useSidebar();
      return <div data-testid="is-mobile-probe">{String(isMobile)}</div>;
    }

    try {
      setViewportWidth(768);
      const { unmount } = render(
        <SidebarProvider>
          <MobileProbe />
        </SidebarProvider>
      );
      expect(screen.getByTestId('is-mobile-probe')).toHaveTextContent('true');
      unmount();

      setViewportWidth(1024);
      render(
        <SidebarProvider>
          <MobileProbe />
        </SidebarProvider>
      );
      expect(screen.getByTestId('is-mobile-probe')).toHaveTextContent('false');
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        writable: true,
        configurable: true,
        value: originalInnerWidth,
      });
      window.matchMedia = originalMatchMedia;
    }
  });

  it('removes "Danh mục Gói Dịch vụ" from sidebar and provides Đăng xuất in DashboardTopbarUser dropdown', async () => {
    const user = userEvent.setup();
    mockRole = 'DOCTOR';
    mockPathname = '/doctor/profile';

    renderShell();

    expect(screen.queryByRole('link', { name: /Danh mục Gói Dịch vụ/i })).not.toBeInTheDocument();

    const [userMenuBtn] = screen.getAllByRole('button', { name: 'Mở menu tài khoản' });
    await user.click(userMenuBtn);

    const logoutItem = await screen.findByRole('menuitem', { name: /Đăng xuất/i });
    expect(logoutItem).toBeInTheDocument();

    await user.click(logoutItem);
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it('hides Breadcrumb on /family hub while keeping it on /family/* spoke pages', () => {
    mockRole = 'FAMILY';
    mockPathname = '/family';
    const hubRender = renderShell();

    const hubHeader = hubRender.container.querySelector('header')!;
    expect(within(hubHeader).queryByRole('navigation', { name: 'breadcrumb' })).not.toBeInTheDocument();
    expect(within(hubHeader).getByRole('button', { name: 'Bật hoặc tắt thanh điều hướng' })).toBeInTheDocument();
    hubRender.unmount();

    mockPathname = '/family/members';
    const spokeRender = renderShell();
    const spokeHeader = spokeRender.container.querySelector('header')!;
    const breadcrumbNav = within(spokeHeader).getByRole('navigation', { name: 'breadcrumb' });
    expect(breadcrumbNav).toBeInTheDocument();
    expect(within(breadcrumbNav).queryByText('Trang chủ')).not.toBeInTheDocument();
    expect(within(breadcrumbNav).getByRole('link', { name: 'Hộ gia đình' })).toHaveAttribute('href', '/family');
    expect(within(spokeHeader).getByText('Quản lý Thành viên')).toBeInTheDocument();
  });

  it('renders Quản lý Thành viên as a clickable parent breadcrumb link and only highlights member name on detail page', () => {
    mockRole = 'FAMILY';
    mockPathname = '/family/members/59bcb6b0-7b97-400c-860e-a9a9461c8bc4';
    window.localStorage.setItem('member_name_59bcb6b0-7b97-400c-860e-a9a9461c8bc4', 'Phạm Ngọc Thọ');

    try {
      const detailRender = renderShell();
      const detailHeader = detailRender.container.querySelector('header')!;
      const breadcrumbNav = within(detailHeader).getByRole('navigation', { name: 'breadcrumb' });

      const membersLink = within(breadcrumbNav).getByRole('link', { name: 'Quản lý Thành viên' });
      expect(membersLink).toHaveAttribute('href', '/family/members');
      expect(membersLink).toHaveClass('text-slate-500');
      expect(membersLink).not.toHaveClass('text-primary');

      const currentPage = within(breadcrumbNav).getByText('Phạm Ngọc Thọ');
      expect(currentPage).toHaveAttribute('aria-current', 'page');
      expect(currentPage).toHaveClass('font-semibold', 'text-primary');
      expect(within(breadcrumbNav).queryByText(/Quản lý Thành viên\s*›/)).not.toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('member_name_59bcb6b0-7b97-400c-860e-a9a9461c8bc4');
    }
  });

  it('shows only "Trang chủ" as current page in SiteHeader Breadcrumb on /doctor', () => {
    mockRole = 'DOCTOR';
    mockPathname = '/doctor';
    const doctorRender = renderShell();

    const header = doctorRender.container.querySelector('header')!;
    const breadcrumbNav = within(header).getByRole('navigation', { name: 'breadcrumb' });
    const home = within(breadcrumbNav).getByText('Trang chủ');
    expect(home).toHaveAttribute('aria-current', 'page');
    expect(within(breadcrumbNav).queryByText('Bác sĩ')).not.toBeInTheDocument();
    expect(within(breadcrumbNav).queryByText('Việc cần làm hôm nay')).not.toBeInTheDocument();
  });

  it('shows "Trang chủ › <trang hiện tại>" in SiteHeader Breadcrumb on /doctor/encounters', () => {
    mockRole = 'DOCTOR';
    mockPathname = '/doctor/encounters';
    const doctorRender = renderShell();

    const header = doctorRender.container.querySelector('header')!;
    const breadcrumbNav = within(header).getByRole('navigation', { name: 'breadcrumb' });
    const home = within(breadcrumbNav).getByText('Trang chủ');
    expect(home).toHaveClass('text-slate-500');
    expect(home.closest('a')).toHaveAttribute('href', '/doctor');
    expect(within(breadcrumbNav).queryByText('Bác sĩ')).not.toBeInTheDocument();
    const currentPage = within(breadcrumbNav).getByText('Sổ khám bệnh');
    expect(currentPage).toHaveAttribute('aria-current', 'page');
    expect(currentPage).toHaveClass('font-semibold', 'text-primary');
  });

  it('renders global package switcher in sidebar and mobile bar when family has > 1 active contract, and hides when 1', async () => {
    const user = userEvent.setup();
    mockRole = 'FAMILY';
    mockPathname = '/family/members';
    (mockGateStatus as Record<string, unknown>).activeContracts = [
      {
        id: 'ctr-1',
        contractNumber: 'MC-1',
        contractStatus: 'ACTIVE',
        careGroupName: 'Gia đình nhỏ Q.7',
        packageName: 'Gói Gia Đình',
        memberCount: 3,
        endDate: '2027-01-01T00:00:00.000Z',
        doctor: { id: 'd-1', fullName: 'BS. Nguyễn An', title: 'BS', hospitalName: 'BV', avatarUrl: null, phone: null, experienceYears: 5 },
      },
      {
        id: 'ctr-2',
        contractNumber: 'MC-2',
        contractStatus: 'ACTIVE',
        careGroupName: 'Bố mẹ Q.3',
        packageName: 'Gói Lão Khoa',
        memberCount: 2,
        endDate: '2027-02-01T00:00:00.000Z',
        doctor: { id: 'd-2', fullName: 'BS. Trần Bình', title: 'BS', hospitalName: 'BV', avatarUrl: null, phone: null, experienceYears: 8 },
      },
    ];
    mockGateStatus.activeContract = (mockGateStatus as any).activeContracts[0];

    const { unmount } = render(
      <FamilySubscriptionGateProvider>
        <TooltipProvider>
          <SidebarProvider defaultOpen={true}>
            <DashboardSidebar />
            <SiteHeader />
          </SidebarProvider>
        </TooltipProvider>
      </FamilySubscriptionGateProvider>,
    );

    const sidebarSwitcher = await screen.findByTestId('sidebar-package-switcher');
    const mobileSwitcher = await screen.findByTestId('mobile-package-switcher');
    expect(sidebarSwitcher).toHaveTextContent('Gia đình nhỏ Q.7');
    expect(sidebarSwitcher).toHaveTextContent('BS. Nguyễn An · 3 thành viên');
    expect(sidebarSwitcher).not.toHaveTextContent('MC-1');
    expect(mobileSwitcher).toHaveTextContent('Gia đình nhỏ Q.7');

    const trigger = within(sidebarSwitcher).getByRole('button', { name: 'Chuyển đổi gói chăm sóc' });
    await user.click(trigger);
    await user.click(within(sidebarSwitcher).getByText('Bố mẹ Q.3'));

    expect(sidebarSwitcher).toHaveTextContent('Bố mẹ Q.3');
    expect(mobileSwitcher).toHaveTextContent('Bố mẹ Q.3');

    unmount();
    vi.mocked(contractsApi.getFamilyGateStatus).mockClear();

    // Single contract -> hidden
    (mockGateStatus as Record<string, unknown>).activeContracts = [
      (mockGateStatus as any).activeContracts[0],
    ];
    render(
      <FamilySubscriptionGateProvider>
        <TooltipProvider>
          <SidebarProvider defaultOpen={true}>
            <DashboardSidebar />
            <SiteHeader />
          </SidebarProvider>
        </TooltipProvider>
      </FamilySubscriptionGateProvider>,
    );

    await waitFor(() => {
      expect(contractsApi.getFamilyGateStatus).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('sidebar-package-switcher')).not.toBeInTheDocument();
    expect(screen.queryByTestId('mobile-package-switcher')).not.toBeInTheDocument();
  });

  it('renders "Về trang chủ" link to "/" in FAMILY sidebar above Đăng xuất, and omits it for other roles', async () => {
    mockRole = 'FAMILY';
    mockPathname = '/family';
    const familyRender = renderShell();

    await userEvent.click(screen.getByRole('button', { name: 'Bật hoặc tắt thanh điều hướng' }));
    const familyAside = familyRender.container.querySelector('aside')!;
    const homeLink = within(familyAside).getByRole('link', { name: 'Về trang chủ' });
    expect(homeLink).toHaveAttribute('href', '/');
    expect(within(familyAside).getByText('Về trang chủ')).toBeInTheDocument();
    familyRender.unmount();

    mockRole = 'DOCTOR';
    mockPathname = '/doctor';
    const doctorRender = renderShell();
    await userEvent.click(screen.getByRole('button', { name: 'Bật hoặc tắt thanh điều hướng' }));
    const doctorAside = doctorRender.container.querySelector('aside')!;
    expect(within(doctorAside).queryByRole('link', { name: 'Về trang chủ' })).not.toBeInTheDocument();
  });
});
