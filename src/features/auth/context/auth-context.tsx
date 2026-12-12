'use client';

import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoginRole } from '../schemas/auth.schema';
import {
  AuthUser,
  DEFAULT_USERS,
  saveAuthSession,
  clearAuthSession,
  getStoredAuthSession,
} from '@/lib/auth-storage';
import { httpClient } from '@/lib/api/http-client';
import { authApi, mapBackendRoleToFrontendRole } from '@/lib/api/auth.api';
import {
  getCurrentBrowserHost,
  getCurrentBrowserProto,
  getLoginUrlForRole,
  isRoleAllowedOnPortal,
  resolveClientActivePortal,
  resolveLogoutRedirectUrl,
  supportsSubdomainRouting,
} from '@/lib/portal-routing';
import { useInitialAuthSession } from './initial-auth-session-context';

interface AuthContextType {
  role: LoginRole;
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  applySession: (
    nextRole: LoginRole,
    nextUser: AuthUser,
    token?: string,
    rememberMe?: boolean,
    refreshToken?: string,
  ) => void;
  clearMustChangePassword?: () => void;
  /** Cập nhật ảnh đại diện trong phiên hiện tại sau khi tải ảnh mới. */
  updateAvatar?: (avatarUrl: string | null) => void;
  login: (
    roleOrIdentifier: string,
    passwordOrPhone?: string,
    password?: string,
    rememberMe?: boolean,
  ) => Promise<void>;
  logout: () => void;
  getDefaultPathForRole: (r: LoginRole) => string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function getDefaultPathForRole(r: LoginRole): string {
  switch (r) {
    case 'ADMIN':
      return '/admin';
    case 'FACILITY':
      return '/facility';
    case 'DOCTOR':
      return '/doctor';
    case 'FAMILY':
    case 'PATIENT':
    default:
      return '/family';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [role, setRole] = useState<LoginRole>('FAMILY');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Sync state từ cookies/localStorage khi mount, kèm Portal Audience Guard
  useEffect(() => {
    const session = getStoredAuthSession();
    if (session.role && session.token) {
      if (session.refreshToken) {
        httpClient.setRefreshToken(session.refreshToken);
      }
      const currentHost = getCurrentBrowserHost();
      const currentPathname = typeof window !== 'undefined' ? window.location.pathname : '';
      const subdomainMode = supportsSubdomainRouting(currentHost);
      const activePortal = resolveClientActivePortal(currentHost, currentPathname);
      const isSharedIpRoute =
        !subdomainMode &&
        (currentPathname === '/settings' ||
          currentPathname.startsWith('/settings/') ||
          currentPathname === '/notifications' ||
          currentPathname.startsWith('/notifications/'));

      if (!isSharedIpRoute && !isRoleAllowedOnPortal(session.role, activePortal)) {
        httpClient.clearToken();
        if (subdomainMode) {
          clearAuthSession();
        }
        setRole('FAMILY');
        setUser(null);
        setIsAuthenticated(false);
        setIsLoading(false);
        return;
      }

      setRole(session.role);
      setUser(session.user || DEFAULT_USERS[session.role]);
      setIsAuthenticated(true);
    } else {
      setRole('FAMILY');
      setUser(null);
      setIsAuthenticated(false);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    httpClient.setTokenRefreshedHandler((payload) => {
      const stored = getStoredAuthSession();
      const nextRole = stored.role || role;
      const nextUser = stored.user || user;
      if (nextUser) {
        const rememberMe =
          typeof window !== 'undefined' &&
          Boolean(localStorage.getItem('famidoc_token'));
        saveAuthSession(
          nextRole,
          nextUser,
          payload.accessToken,
          rememberMe,
          payload.refreshToken || stored.refreshToken || undefined,
        );
      }
    });

    httpClient.setUnauthorizedHandler(() => {
      clearAuthSession();
      httpClient.clearToken();
      setIsAuthenticated(false);
      setUser(null);
      setRole('FAMILY');

      if (typeof window !== 'undefined') {
        const currentPath = window.location.pathname;
        const isAlreadyAuth =
          currentPath === '/login' ||
          currentPath.endsWith('/login') ||
          currentPath.startsWith('/register') ||
          currentPath.startsWith('/verify-otp');
        if (!isAlreadyAuth) {
          const redirectParam = encodeURIComponent(
            `${window.location.pathname}${window.location.search}`,
          );
          const loginUrl = getLoginUrlForRole(
            role,
            getCurrentBrowserHost(),
            getCurrentBrowserProto(),
          );
          const sep = loginUrl.includes('?') ? '&' : '?';
          window.location.replace(`${loginUrl}${sep}redirect=${redirectParam}`);
        }
      }
    });

    return () => {
      httpClient.setTokenRefreshedHandler(null);
      httpClient.setUnauthorizedHandler(null);
    };
  }, [role, user]);

  const applySession = useCallback((
    nextRole: LoginRole,
    nextUser: AuthUser,
    token?: string,
    rememberMe = true,
    refreshToken?: string,
  ) => {
    if (token) {
      httpClient.setToken(token, rememberMe);
    }
    if (refreshToken) {
      httpClient.setRefreshToken(refreshToken, rememberMe);
    }
    if (refreshToken) {
      saveAuthSession(nextRole, nextUser, token, rememberMe, refreshToken);
    } else {
      saveAuthSession(nextRole, nextUser, token, rememberMe);
    }
    setRole(nextRole);
    setUser(nextUser);
    setIsAuthenticated(true);
    setIsLoading(false);
  }, []);

  const login = async (
    roleOrIdentifier: string,
    passwordOrPhone?: string,
    password?: string,
    rememberMe?: boolean,
  ) => {
    setIsLoading(true);
    const isRemember = rememberMe ?? true;
    try {
      const isRoleCall =
        ['FAMILY', 'PATIENT', 'DOCTOR', 'FACILITY', 'ADMIN'].includes(roleOrIdentifier.toUpperCase()) &&
        !password &&
        !passwordOrPhone?.includes('@') &&
        passwordOrPhone !== 'Password@123';

      if (isRoleCall) {
        const selectedRole = roleOrIdentifier.toUpperCase() as LoginRole;
        const assignedUser = DEFAULT_USERS[selectedRole];
        applySession(selectedRole, assignedUser, undefined, isRemember);

        const redirectPath = getDefaultPathForRole(selectedRole);
        if (typeof window !== 'undefined') {
          window.location.replace(redirectPath);
        } else {
          router.push(redirectPath);
        }
        return;
      }

      // Đăng nhập thực tế với Backend NestJS qua authApi.login
      const email = roleOrIdentifier.trim();
      const pwd = password || passwordOrPhone || '';

      const data = await authApi.login({
        email,
        password: pwd,
        rememberMe: isRemember,
      });
      const rawRole = (data.user?.role || data.role || 'FAMILY').toUpperCase();
      const assignedRole = (mapBackendRoleToFrontendRole(rawRole) as LoginRole) || 'FAMILY';
      const assignedUser: AuthUser = {
        id: data.user?.id || 'usr-1',
        name: data.user?.fullName || email,
        email: data.user?.email || email,
        phone: data.user?.phone || '0912345678',
        role: assignedRole,
        avatarText: (data.user?.fullName || email).slice(0, 2).toUpperCase(),
        avatarUrl: data.user?.avatarUrl ?? null,
        mustChangePassword: Boolean(data.user?.mustChangePassword),
      };

      applySession(
        assignedRole,
        assignedUser,
        data.accessToken,
        isRemember,
        data.refreshToken,
      );

      const redirectPath = getDefaultPathForRole(assignedRole);
      if (typeof window !== 'undefined') {
        window.location.replace(redirectPath);
      } else {
        router.push(redirectPath);
      }
    } catch (err) {
      setIsLoading(false);
      throw err;
    }
  };

  const clearMustChangePassword = () => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated: AuthUser = { ...prev, mustChangePassword: false };
      saveAuthSession(role, updated, httpClient.getToken() || undefined, true);
      return updated;
    });
  };

  const updateAvatar = useCallback(
    (avatarUrl: string | null) => {
      setUser((prev) => {
        if (!prev) return prev;
        const updated: AuthUser = { ...prev, avatarUrl };
        const rememberMe =
          typeof window !== 'undefined' &&
          Boolean(localStorage.getItem('famidoc_token'));
        saveAuthSession(
          role,
          updated,
          httpClient.getToken() || undefined,
          rememberMe,
          httpClient.getRefreshToken() || undefined,
        );
        return updated;
      });
    },
    [role],
  );

  const logout = () => {
    const storedSession = getStoredAuthSession();
    const activeRole = user?.role || storedSession.role || role;
    const activeToken = httpClient.getToken() || storedSession.token;
    const activeRefreshToken =
      httpClient.getRefreshToken() || storedSession.refreshToken;
    const redirectUrl = resolveLogoutRedirectUrl(
      activeRole,
      getCurrentBrowserHost(),
      getCurrentBrowserProto(),
    );

    // Chặn onUnauthorized race khi các request nền trả 401 trong lúc đang đăng xuất
    httpClient.setUnauthorizedHandler(null);

    if (activeToken && !activeToken.startsWith('jwt-token-')) {
      void authApi.logout(activeToken, activeRefreshToken).catch(() => {});
    }

    clearAuthSession();
    httpClient.clearToken();
    if (typeof window !== 'undefined' && window.localStorage) {
      for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('famidoc:exam-draft:')) {
          window.localStorage.removeItem(k);
        }
      }
    }
    setIsAuthenticated(false);
    setUser(null);
    setRole('FAMILY');

    if (typeof window !== 'undefined') {
      window.location.replace(redirectUrl);
    } else {
      router.push(redirectUrl);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        role,
        user,
        isAuthenticated,
        isLoading,
        applySession,
        clearMustChangePassword,
        updateAvatar,
        login,
        logout,
        getDefaultPathForRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Fallback an toàn cho test hoặc ngoài provider
const fallbackAuthContext: AuthContextType = {
  role: 'FAMILY',
  user: null,
  isAuthenticated: false,
  isLoading: false,
  applySession: (nextRole, nextUser, token, rememberMe = true, refreshToken) => {
    if (token) {
      httpClient.setToken(token, rememberMe);
    }
    if (refreshToken) {
      httpClient.setRefreshToken(refreshToken, rememberMe);
      saveAuthSession(nextRole, nextUser, token, rememberMe, refreshToken);
    } else {
      saveAuthSession(nextRole, nextUser, token, rememberMe);
    }
  },
  clearMustChangePassword: () => {},
  login: async () => {},
  logout: () => {},
  getDefaultPathForRole: () => '/family',
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  const initialSession = useInitialAuthSession();

  if (!context) {
    if (initialSession) {
      return {
        ...fallbackAuthContext,
        role: initialSession.role,
        user: initialSession.user,
        isAuthenticated: true,
        isLoading: false,
      };
    }
    return fallbackAuthContext;
  }

  if (context.isLoading && initialSession) {
    return {
      ...context,
      role: initialSession.role,
      user: initialSession.user,
      isAuthenticated: true,
      isLoading: false,
    };
  }

  return context;
}
