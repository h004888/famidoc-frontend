'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/context/auth-context';
import { mapBackendRoleToFrontendRole } from '@/lib/api/auth.api';
import { isFamilyPortalRole } from '@/lib/portal-routing';
import { resolveReturnUrl } from '@/features/auth/return-url';
import type { AuthUser } from '@/lib/auth-storage';
import type { LoginRole } from '@/features/auth/schemas/auth.schema';

export default function GoogleAuthCallbackPage() {
  const router = useRouter();
  const { applySession } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;
    const rawHash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(rawHash);
    const accessToken = params.get('accessToken');
    const refreshToken = params.get('refreshToken') || undefined;
    const rawRole = (params.get('role') || 'FAMILY').toUpperCase();
    const userJson = params.get('user');
    const redirect = resolveReturnUrl(params.get('redirect')) ?? '/';

    if (!accessToken || !userJson) {
      setError('Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn.');
      return;
    }

    try {
      const parsedUser = JSON.parse(userJson) as {
        id?: string;
        fullName?: string;
        email?: string;
        phone?: string | null;
        mustChangePassword?: boolean;
        avatarUrl?: string | null;
      };
      const role: LoginRole =
        (mapBackendRoleToFrontendRole(rawRole) as LoginRole) || 'FAMILY';
      if (!isFamilyPortalRole(role)) {
        setError('Đăng nhập Google chỉ áp dụng cho Khách hàng Gia đình.');
        return;
      }
      const authUser: AuthUser = {
        id: parsedUser.id || 'usr-google',
        name: parsedUser.fullName || parsedUser.email || 'Khách hàng',
        email: parsedUser.email || '',
        phone: parsedUser.phone || '',
        role,
        avatarText: (parsedUser.fullName || parsedUser.email || 'G').slice(0, 2).toUpperCase(),
        mustChangePassword: Boolean(parsedUser.mustChangePassword),
        avatarUrl: parsedUser.avatarUrl ?? null,
      };
      applySession(role, authUser, accessToken, true, refreshToken);
      router.replace(redirect);
    } catch {
      setError('Không thể xử lý dữ liệu phiên đăng nhập Google.');
    }
  }, [applySession, router]);

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-6 text-center shadow-sm">
        {error ? (
          <div role="alert" className="space-y-3">
            <p className="text-sm font-semibold text-red-600">{error}</p>
            <a
              href="/login"
              className="inline-block text-sm font-semibold text-primary hover:underline"
            >
              Quay lại trang đăng nhập
            </a>
          </div>
        ) : (
          <p className="text-sm font-medium text-slate-600">
            Đang hoàn tất đăng nhập Google...
          </p>
        )}
      </div>
    </div>
  );
}
