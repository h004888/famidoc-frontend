'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/features/auth/context/auth-context';
import {
  contractsApi,
  type FamilyGateActiveContractDto,
  type FamilyGatePendingContractDto,
  type FamilyGateStatusDto,
} from '@/lib/api/contracts.api';

export function getGateActiveContracts(
  gateStatus: FamilyGateStatusDto | null | undefined,
): FamilyGateActiveContractDto[] {
  if (!gateStatus) return [];
  if (Array.isArray(gateStatus.activeContracts) && gateStatus.activeContracts.length > 0) {
    return gateStatus.activeContracts;
  }
  return gateStatus.activeContract ? [gateStatus.activeContract] : [];
}

export function getGatePendingContracts(
  gateStatus: FamilyGateStatusDto | null | undefined,
): FamilyGatePendingContractDto[] {
  if (!gateStatus) return [];
  if (Array.isArray(gateStatus.pendingContracts) && gateStatus.pendingContracts.length > 0) {
    return gateStatus.pendingContracts;
  }
  return gateStatus.pendingContract ? [gateStatus.pendingContract] : [];
}

export function hasAnyActiveFamilyContract(
  gateStatus: FamilyGateStatusDto | null | undefined,
): boolean {
  if (!gateStatus) return false;
  return Boolean(gateStatus.hasActiveContract) || getGateActiveContracts(gateStatus).length > 0;
}

export function buildPendingContractHref(contract: {
  id: string;
  contractStatus?: string;
  upgradedFromId?: string | null;
}): string {
  const encodedContractId = encodeURIComponent(contract.id);
  if (contract.contractStatus === 'PENDING_ACTIVATION') {
    const targetId = contract.upgradedFromId || contract.id;
    return `/family/subscription/${encodeURIComponent(targetId)}`;
  }
  if (contract.contractStatus === 'PENDING_PAYMENT') {
    if (contract.upgradedFromId) {
      return `/family/subscription/${encodeURIComponent(contract.upgradedFromId)}`;
    }
    return `/booking/payment?contractId=${encodedContractId}`;
  }
  return `/booking/tracking?contractId=${encodedContractId}`;
}
import { ApiError } from '@/lib/http/errors';

export const FAMILY_GATE_REFRESH_EVENT = 'famidoc:family-gate-refresh';
export const SELECTED_FAMILY_CONTRACT_STORAGE_KEY = 'famidoc_selected_family_contract_id';

export function isUnauthorizedOrForbiddenError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 401 || error.status === 403;
  }
  if (typeof error === 'object' && error !== null) {
    const candidate = error as { status?: unknown; statusCode?: unknown };
    const status =
      typeof candidate.status === 'number'
        ? candidate.status
        : typeof candidate.statusCode === 'number'
          ? candidate.statusCode
          : null;
    return status === 401 || status === 403;
  }
  return false;
}

export function isFamilyRole(role: string | null | undefined): boolean {
  return role === 'FAMILY' || role === 'PATIENT' || role === 'FAMILY_REP';
}

function normalizePath(pathname: string | null | undefined): string {
  return (pathname ?? '').split('?')[0].replace(/\/+$/, '') || '/';
}

function hasSupportCaseQuery(
  pathname: string | null | undefined,
  search?: string | null,
): boolean {
  const inlineQuery = pathname?.includes('?')
    ? pathname.slice(pathname.indexOf('?') + 1)
    : '';
  const query = search?.trim() || inlineQuery;
  if (!query) return false;
  return Boolean(toSearchParams(query).get('supportCaseId')?.trim());
}

function hasFeedbackDisputeQuery(
  pathname: string | null | undefined,
  search?: string | null,
): boolean {
  const inlineQuery = pathname?.includes('?')
    ? pathname.slice(pathname.indexOf('?') + 1)
    : '';
  const query = search?.trim() || inlineQuery;
  if (!query) return false;
  const params = toSearchParams(query);
  return (
    params.get('tab')?.trim() === 'disputes' ||
    Boolean(params.get('complaintId')?.trim())
  );
}

export function canAccessFamilyBillingHistory(
  pathname: string | null | undefined,
  gateStatus: FamilyGateStatusDto | null,
): boolean {
  if (!pathname) return false;
  const normalized = normalizePath(pathname);
  return (
    (normalized === '/family/billing' || normalized.startsWith('/family/billing/')) &&
    Boolean(gateStatus?.hasHistoricalContracts)
  );
}

export function canAccessFamilyRenewalPages(
  pathname: string | null | undefined,
  gateStatus: FamilyGateStatusDto | null,
): boolean {
  if (!pathname) return false;
  const normalized = normalizePath(pathname);
  return (
    (normalized === '/family/subscription' ||
      normalized.startsWith('/family/subscription/')) &&
    Boolean(gateStatus?.hasHistoricalContracts)
  );
}

export function canAccessFamilyMessagesHistory(
  pathname: string | null | undefined,
  gateStatus: FamilyGateStatusDto | null,
): boolean {
  if (!pathname) return false;
  const normalized = normalizePath(pathname);
  return (
    (normalized === '/family/messages' ||
      normalized.startsWith('/family/messages/')) &&
    Boolean(gateStatus?.hasHistoricalContracts)
  );
}

/**
 * Các tính năng chăm sóc yêu cầu hợp đồng ACTIVE. Gia đình vẫn có thể xem
 * sổ khám và đơn đã chia sẻ sau khi gói hết hạn, hoặc mở trực tiếp một hồ sơ
 * hỗ trợ (`?supportCaseId=...`) từ thông báo.
 */
export function isRestrictedFamilyPath(
  pathname: string | null | undefined,
  search?: string | null,
): boolean {
  if (!pathname) return false;
  const normalized = normalizePath(pathname);
  if (normalized === '/family/medical-book') return false;
  if (
    (normalized === '/family/billing' || normalized === '/family/feedback') &&
    hasSupportCaseQuery(pathname, search)
  ) {
    return false;
  }
  if (
    normalized === '/family/feedback' &&
    hasFeedbackDisputeQuery(pathname, search)
  ) {
    return false;
  }
  if (normalized === '/family/prescriptions' || normalized.startsWith('/family/prescriptions/')) return false;
  return normalized === '/family' || normalized.startsWith('/family/');
}

export interface BlockedFamilyLocation {
  pathname?: string | null;
  search?: string | null;
}

function toSearchParams(search: string | null | undefined): URLSearchParams {
  const raw = (search ?? '').trim();
  return new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw);
}

/**
 * Xác định đích chuyển hướng ra luồng `/booking` khi tài khoản chưa có hợp đồng `ACTIVE`:
 * 1. Link đặt gói cũ `/family/subscription?packageId&doctorId&facilityId` -> `/booking` giữ nguyên query.
 * 2. Link kế thừa có `contractId` trên `/family/subscription/tracking` hoặc `/family/billing`.
 * 3. Hợp đồng chờ thanh toán (`PENDING_PAYMENT`) -> `/booking/payment`.
 * 4. Hợp đồng đang chờ ký -> `/booking/tracking`.
 * 5. Chưa có hợp đồng nào -> `/doctors`.
 */
export function resolveBlockedFamilyRedirect(
  gateStatus: FamilyGateStatusDto | null,
  location?: BlockedFamilyLocation,
): string {
  const pathname = location?.pathname ? normalizePath(location.pathname) : null;
  const params = toSearchParams(location?.search);
  const contractIdParam = params.get('contractId');

  if (pathname === '/family/subscription') {
    const hasBookingContext = Boolean(
      params.get('packageId') && params.get('doctorId') && params.get('facilityId'),
    );
    if (hasBookingContext) {
      return `/booking?${params.toString()}`;
    }
  }

  if (contractIdParam) {
    const encodedContractId = encodeURIComponent(contractIdParam);
    if (pathname === '/family/subscription/tracking') {
      return `/booking/tracking?contractId=${encodedContractId}`;
    }
    if (pathname === '/family/billing') {
      const addendumId = params.get('addendumId');
      const suffix = addendumId ? `&addendumId=${encodeURIComponent(addendumId)}` : '';
      return `/booking/payment?contractId=${encodedContractId}${suffix}`;
    }
    if (pathname === '/family/subscription' || pathname === '/family/subscription/contract') {
      return `/booking/tracking?contractId=${encodedContractId}`;
    }
  }

  const subscriptionDetailMatch = pathname?.match(/^\/family\/subscription\/([^/]+)$/);
  const pathContractId = subscriptionDetailMatch?.[1];
  const pendingContracts = getGatePendingContracts(gateStatus);
  if (pathContractId && pathContractId !== 'tracking' && pathContractId !== 'contract') {
    const matchedPending = pendingContracts.find((c) => c.id === pathContractId);
    if (matchedPending) {
      return buildPendingContractHref(matchedPending);
    }
    return `/booking/tracking?contractId=${encodeURIComponent(pathContractId)}`;
  }

  const prioritizedPending =
    pendingContracts.find((c) => c.contractStatus === 'PENDING_PAYMENT') ??
    pendingContracts[0] ??
    null;
  if (prioritizedPending?.id) {
    return buildPendingContractHref(prioritizedPending);
  }

  return '/doctors';
}

export interface FamilySubscriptionGateContextValue {
  hasProvider: boolean;
  gateStatus: FamilyGateStatusDto | null;
  activeContracts: FamilyGateActiveContractDto[];
  pendingContracts: FamilyGatePendingContractDto[];
  openContractCount: number;
  maxOpenContracts: number | null;
  selectedContractId: string | null;
  selectedContract: FamilyGateActiveContractDto | null;
  setSelectedContractId: (contractId: string) => void;
  isLoadingGate: boolean;
  gateError: string | null;
  isPermissionDenied: boolean;
  isFamilyLocked: boolean;
  unlockTargetHref: string;
  refreshGateStatus: (options?: { silent?: boolean }) => Promise<void>;
}

const DEFAULT_GATE_CONTEXT: FamilySubscriptionGateContextValue = {
  hasProvider: false,
  gateStatus: null,
  activeContracts: [],
  pendingContracts: [],
  openContractCount: 0,
  maxOpenContracts: null,
  selectedContractId: null,
  selectedContract: null,
  setSelectedContractId: () => {},
  isLoadingGate: false,
  gateError: null,
  isPermissionDenied: false,
  isFamilyLocked: false,
  unlockTargetHref: '/doctors',
  refreshGateStatus: async () => {},
};

const FamilySubscriptionGateContext =
  createContext<FamilySubscriptionGateContextValue>(DEFAULT_GATE_CONTEXT);

export function useFamilySubscriptionGate() {
  return useContext(FamilySubscriptionGateContext);
}

function useFamilySubscriptionGateInternal(enabled: boolean): FamilySubscriptionGateContextValue {
  const { role, isAuthenticated, isLoading: authLoading } = useAuth();
  const isFamily = isAuthenticated && isFamilyRole(role);

  const [gateStatus, setGateStatus] = useState<FamilyGateStatusDto | null>(null);
  // Mặc định đang tải cho tài khoản gia đình để các view không render nhầm trạng thái rỗng trước khi gate trả về.
  const [isLoadingGate, setIsLoadingGate] = useState<boolean>(enabled && isFamily);
  const [gateError, setGateError] = useState<string | null>(null);
  const [isPermissionDenied, setIsPermissionDenied] = useState<boolean>(false);
  const [selectedContractIdState, setSelectedContractIdState] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const urlContractId = searchParams?.get('contractId')?.trim() || null;

  const refreshGateStatus = useCallback(async (options?: { silent?: boolean }) => {
    if (!enabled || !isFamily) {
      setGateStatus(null);
      setGateError(null);
      setIsPermissionDenied(false);
      setIsLoadingGate(false);
      return;
    }

    const silent = options?.silent ?? false;
    if (!silent) {
      setIsLoadingGate(true);
    }
    setGateError(null);
    setIsPermissionDenied(false);
    try {
      const status = await contractsApi.getFamilyGateStatus();
      setGateStatus(status);
      setIsPermissionDenied(false);
    } catch (error) {
      if (isUnauthorizedOrForbiddenError(error)) {
        setIsPermissionDenied(true);
        setGateStatus(null);
        setGateError(null);
        return;
      }
      const message =
        error instanceof Error ? error.message : 'Không thể kiểm tra trạng thái hợp đồng gia đình.';
      setGateError(message);
    } finally {
      if (!silent) {
        setIsLoadingGate(false);
      }
    }
  }, [enabled, isFamily]);

  useEffect(() => {
    if (!enabled || !isFamily) {
      setIsPermissionDenied(false);
      return;
    }
    if (authLoading) return;
    let active = true;
    async function loadInitialGateStatus() {
      setIsLoadingGate(true);
      try {
        const status = await contractsApi.getFamilyGateStatus();
        if (!active) return;
        setGateStatus(status);
        setGateError(null);
        setIsPermissionDenied(false);
      } catch (error) {
        if (!active) return;
        if (isUnauthorizedOrForbiddenError(error)) {
          setIsPermissionDenied(true);
          setGateStatus(null);
          setGateError(null);
          return;
        }
        const message =
          error instanceof Error ? error.message : 'Không thể kiểm tra trạng thái hợp đồng gia đình.';
        setGateError(message);
      } finally {
        if (active) {
          setIsLoadingGate(false);
        }
      }
    }
    void loadInitialGateStatus();
    return () => {
      active = false;
    };
  }, [enabled, authLoading, isFamily]);

  useEffect(() => {
    if (!enabled || !isFamily || typeof window === 'undefined') return;
    const handleRefresh = () => {
      void refreshGateStatus();
    };
    window.addEventListener(FAMILY_GATE_REFRESH_EVENT, handleRefresh);
    return () => {
      window.removeEventListener(FAMILY_GATE_REFRESH_EVENT, handleRefresh);
    };
  }, [enabled, isFamily, refreshGateStatus]);

  const effectiveGateStatus = enabled && isFamily ? gateStatus : null;
  const effectiveGateError = enabled && isFamily ? gateError : null;
  const effectivePermissionDenied = enabled && isFamily ? isPermissionDenied : false;
  const activeContracts = getGateActiveContracts(effectiveGateStatus);
  const pendingContracts = getGatePendingContracts(effectiveGateStatus);
  const openContractCount =
    effectiveGateStatus?.openContractCount ??
    activeContracts.length + pendingContracts.length;
  const maxOpenContracts = effectiveGateStatus?.maxOpenContracts ?? null;

  const setSelectedContractId = useCallback((contractId: string) => {
    setSelectedContractIdState(contractId);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SELECTED_FAMILY_CONTRACT_STORAGE_KEY, contractId);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled || !isFamily) {
      setSelectedContractIdState(null);
      return;
    }
    if (activeContracts.length === 0) {
      return;
    }
    const validIds = new Set(activeContracts.map((c) => c.id));
    if (urlContractId && validIds.has(urlContractId)) {
      if (selectedContractIdState !== urlContractId) {
        setSelectedContractId(urlContractId);
      }
      return;
    }
    if (selectedContractIdState && validIds.has(selectedContractIdState)) {
      return;
    }
    let storedId: string | null = null;
    if (typeof window !== 'undefined') {
      try {
        storedId = window.localStorage.getItem(SELECTED_FAMILY_CONTRACT_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
    const nextId =
      storedId && validIds.has(storedId) ? storedId : activeContracts[0]?.id ?? null;
    if (nextId) {
      setSelectedContractId(nextId);
    }
  }, [enabled, isFamily, activeContracts, selectedContractIdState, setSelectedContractId, urlContractId]);

  const selectedContract =
    activeContracts.find((c) => c.id === selectedContractIdState) ??
    activeContracts[0] ??
    null;
  const selectedContractId = selectedContract?.id ?? null;

  const isFamilyLocked =
    enabled &&
    isFamily &&
    !authLoading &&
    !isLoadingGate &&
    effectiveGateStatus !== null &&
    !hasAnyActiveFamilyContract(effectiveGateStatus);

  return {
    hasProvider: enabled,
    gateStatus: effectiveGateStatus,
    activeContracts,
    pendingContracts,
    openContractCount,
    maxOpenContracts,
    selectedContractId,
    selectedContract,
    setSelectedContractId,
    isLoadingGate: enabled && isFamily ? authLoading || isLoadingGate : false,
    gateError: effectiveGateError,
    isPermissionDenied: effectivePermissionDenied,
    isFamilyLocked,
    unlockTargetHref: resolveBlockedFamilyRedirect(effectiveGateStatus),
    refreshGateStatus,
  };
}

export function useFamilySubscriptionGateState(): FamilySubscriptionGateContextValue {
  const ctx = useFamilySubscriptionGate();
  const local = useFamilySubscriptionGateInternal(!ctx.hasProvider);
  return ctx.hasProvider ? ctx : local;
}

export function FamilySubscriptionGateProvider({ children }: { children: React.ReactNode }) {
  const value = useFamilySubscriptionGateInternal(true);
  return (
    <FamilySubscriptionGateContext.Provider value={value}>
      {children}
    </FamilySubscriptionGateContext.Provider>
  );
}

/**
 * Ẩn toàn bộ shell dashboard (sidebar, header, footer, nội dung) và chuyển hướng
 * sang `/403` khi kiểm tra quyền/gói ở route `/family/*` bị 401 hoặc 403.
 */
export function DashboardShellGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { role, isAuthenticated } = useAuth();
  const { isPermissionDenied } = useFamilySubscriptionGateState();

  const shouldDenyAccess =
    isPermissionDenied &&
    isAuthenticated &&
    isFamilyRole(role) &&
    isRestrictedFamilyPath(pathname, searchParams?.toString());

  useEffect(() => {
    if (shouldDenyAccess) {
      router.replace('/403');
    }
  }, [shouldDenyAccess, router]);

  if (shouldDenyAccess) {
    return null;
  }

  return <>{children}</>;
}

export function FamilySubscriptionGateGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { role, isAuthenticated, isLoading: authLoading } = useAuth();
  const { gateStatus, isLoadingGate, gateError, isPermissionDenied, refreshGateStatus } =
    useFamilySubscriptionGateState();

  const currentSearch = searchParams?.toString() ?? '';
  const isFamily = isAuthenticated && isFamilyRole(role);
  const isRestricted = isFamily && isRestrictedFamilyPath(pathname, currentSearch);
  const isPermissionDeniedForRoute = isRestricted && isPermissionDenied;
  const shouldBlock =
    isRestricted &&
    !authLoading &&
    !isLoadingGate &&
    gateStatus !== null &&
    !hasAnyActiveFamilyContract(gateStatus) &&
    !canAccessFamilyBillingHistory(pathname, gateStatus) &&
    !canAccessFamilyRenewalPages(pathname, gateStatus) &&
    !canAccessFamilyMessagesHistory(pathname, gateStatus);
  const redirectTarget = resolveBlockedFamilyRedirect(gateStatus, {
    pathname,
    search: currentSearch,
  });
  const lastPathnameRef = React.useRef<string | null>(pathname ?? null);
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  useEffect(() => {
    const currentPath = pathname ?? null;
    if (lastPathnameRef.current !== currentPath) {
      lastPathnameRef.current = currentPath;
      if (isFamily && !authLoading && !hasAnyActiveFamilyContract(gateStatus) && !isPermissionDenied) {
        void refreshGateStatus();
      }
    }
  }, [pathname, isFamily, authLoading, gateStatus, isPermissionDenied, refreshGateStatus]);

  useEffect(() => {
    if (isPermissionDeniedForRoute) {
      router.replace('/403');
      return;
    }
    if (shouldBlock) {
      router.replace(redirectTarget);
    }
  }, [isPermissionDeniedForRoute, shouldBlock, redirectTarget, router]);

  // Đợi mount xong trên client để lần render đầu khớp hoàn toàn HTML từ SSR, tránh hydration mismatch khi AuthProvider đọc localStorage.
  if (!hasMounted || !isRestricted) {
    return <>{children}</>;
  }

  if (isPermissionDeniedForRoute) {
    return null;
  }

  if (authLoading || isLoadingGate || (gateStatus === null && !gateError)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs space-y-3">
          <div className="w-10 h-10 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto" />
          <h2 className="text-base font-bold text-slate-900">
            Đang kiểm tra trạng thái kích hoạt gói
          </h2>
          <p className="text-sm text-slate-600">
            Hệ thống đang xác minh hợp đồng chăm sóc sức khỏe gia đình của bạn...
          </p>
        </div>
      </div>
    );
  }

  if (gateError && gateStatus === null) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-xs space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[24px]">error_outline</span>
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">
              Không thể xác minh trạng thái gói gia đình
            </h2>
            <p className="text-sm text-slate-600">{gateError}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void refreshGateStatus()}
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
            >
              Thử kiểm tra lại
            </button>
            <Link
              href="/doctors"
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Tìm bác sĩ &amp; đăng ký gói
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (shouldBlock) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6" data-testid="family-gate-blocked">
        <div className="max-w-md w-full rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-xs space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[24px]">lock</span>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">
              Cần kích hoạt gói chăm sóc gia đình
            </h2>
            <p className="text-sm text-slate-600">
              Tài khoản chưa có hợp đồng đang hiệu lực. Hệ thống đang chuyển hướng bạn đến bước tiếp theo để hoàn tất đăng ký và kích hoạt gói.
            </p>
          </div>
          <Link
            href={redirectTarget}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            {getGatePendingContracts(gateStatus).length > 0 ? 'Theo dõi & kích hoạt hợp đồng' : 'Tìm bác sĩ & đăng ký gói'}
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
