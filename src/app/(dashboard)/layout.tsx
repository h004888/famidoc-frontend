import React, { Suspense } from 'react';
import {
  DashboardShellGate,
  DashboardSidebar,
  DoctorVerificationGateGuard,
  DoctorVerificationGateProvider,
  FacilityVerificationGateGuard,
  FacilityVerificationGateProvider,
  FamilySubscriptionGateGuard,
  FamilySubscriptionGateProvider,
  MustChangePasswordBanner,
  SiteHeader,
  TopbarNotificationProvider,
} from '@/components/layout';
import { DashboardFooter, DashboardSidebarInset } from '@/components/layout/dashboard-footer';
import { SidebarProvider } from '@/components/ui/sidebar';
import { CareChatUnreadProvider } from '@/features/care-chat/context/care-chat-unread-context';
import { ServerAuthSessionBoundary } from '@/features/auth/components/server-auth-session-boundary';

export const instant = false;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <ServerAuthSessionBoundary>
        <FacilityVerificationGateProvider>
          <DoctorVerificationGateProvider>
            <FamilySubscriptionGateProvider>
              <CareChatUnreadProvider>
                <DashboardShellGate>
                <TopbarNotificationProvider>
                  <SidebarProvider defaultOpen={true}>
                  <div className="flex min-h-screen w-full flex-col overflow-x-clip bg-slate-100 font-sans text-slate-900 antialiased lg:flex-row">
                    {/* Sidenav - Thanh điều hướng dọc chuẩn Preclinic */}
                    <Suspense fallback={<div className="hidden lg:block w-64 bg-white border-r border-slate-200/90 shrink-0" />}>
                      <DashboardSidebar />
                    </Suspense>

                    {/* Main content wrapper */}
                    <Suspense fallback={null}>
                    <DashboardSidebarInset>
                      <Suspense fallback={<div className="hidden h-16 border-b border-slate-200/90 bg-white lg:block" />}>
                        <SiteHeader />
                      </Suspense>

                      {/* Nội dung trang */}
                      <div className="flex-1">
                        <MustChangePasswordBanner />
                        <Suspense fallback={null}>
                          <FamilySubscriptionGateGuard>
                            <FacilityVerificationGateGuard>
                              <DoctorVerificationGateGuard>{children}</DoctorVerificationGateGuard>
                            </FacilityVerificationGateGuard>
                          </FamilySubscriptionGateGuard>
                        </Suspense>
                      </div>

                      {/* Footer phong cách Preclinic (tự ẩn trên mobile khi đang ở phòng khám video) */}
                      <Suspense fallback={null}>
                        <DashboardFooter />
                      </Suspense>
                    </DashboardSidebarInset>
                    </Suspense>
                  </div>
                  </SidebarProvider>
                </TopbarNotificationProvider>
              </DashboardShellGate>
              </CareChatUnreadProvider>
            </FamilySubscriptionGateProvider>
          </DoctorVerificationGateProvider>
        </FacilityVerificationGateProvider>
      </ServerAuthSessionBoundary>
    </Suspense>
  );
}
