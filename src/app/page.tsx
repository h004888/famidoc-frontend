import { Suspense } from 'react';
import {
  LandingHero,
  LandingStats,
  LandingAbout,
  LandingProcess,
  LandingDoctors,
  LandingPackages,
  LandingCtaBanner,
  LandingFooter,
} from '@/features/landing';
import {
  LandingHeaderSkeleton,
  LandingHeaderWithSession,
} from '@/features/landing/components/landing-header-with-session';
import { ServerAuthSessionBoundary } from '@/features/auth/components/server-auth-session-boundary';
import { fetchHomePageData } from '@/features/landing/api/landing-queries';

async function HomeDynamicSections() {
  const { metrics, doctors, totalDoctors, packages } = await fetchHomePageData();

  return (
    <>
      {/* Số Liệu & Cam Kết Hệ Thống */}
      <LandingStats metrics={metrics} />

      {/* Giới Thiệu Hệ Thống FamiDoc */}
      <LandingAbout />

      {/* 4 Trụ Cột Chăm Sóc Y Tế Gia Đình */}
      <LandingProcess />

      {/* Đội Ngũ Bác Sĩ Tiêu Biểu */}
      <LandingDoctors doctors={doctors} totalDoctors={totalDoctors} />

      {/* Gói Chăm Sóc Sức Khỏe Gia Đình */}
      <ServerAuthSessionBoundary>
        <LandingPackages packages={packages} />
      </ServerAuthSessionBoundary>

      {/* Tư Vấn & Hotline 24/7 */}
      <LandingCtaBanner packages={packages} />
    </>
  );
}

function HomeDynamicFallback() {
  return (
    <>
      <LandingStats />
      <LandingAbout />
      <LandingProcess />
      <LandingDoctors />
      <LandingPackages />
      <LandingCtaBanner />
    </>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-background text-foreground font-sans antialiased selection:bg-primary-soft selection:text-primary-deep overflow-x-hidden pb-16 md:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-md focus:bg-primary focus:text-on-primary focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>
      <Suspense fallback={<LandingHeaderSkeleton />}>
        <LandingHeaderWithSession />
      </Suspense>
      <main id="main-content" className="flex-1">
        {/* Hero Banner & Giới Thiệu Dịch Vụ */}
        <LandingHero />

        <Suspense fallback={<HomeDynamicFallback />}>
          <HomeDynamicSections />
        </Suspense>
      </main>
      <LandingFooter />
    </div>
  );
}
