import React, { Suspense, cache } from 'react';
import { Metadata } from 'next';
import { PackageDetailView } from '@/features/packages/components/package-detail-view';
import { ServerAuthSessionBoundary } from '@/features/auth/components/server-auth-session-boundary';
import { publicApi } from '@/lib/api';

export const instant = false;

const getCachedPackageDetail = cache(async (id: string) => {
  try {
    return await publicApi.getPackageDetail(id);
  } catch {
    return null;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const pkg = await getCachedPackageDetail(id);

  if (pkg) {
    return {
      title: `${pkg.packageName} | FamiDoc`,
      description:
        pkg.description ||
        `Quyền lợi y tế, ${pkg.periodicVisitsQuota} lượt khám tại nhà, ${pkg.telehealthQuota} lượt Telehealth và cam kết dịch vụ của ${pkg.packageName}.`,
    };
  }

  return {
    title: 'Chi Tiết Gói Chăm Sóc Sức Khỏe | FamiDoc',
    description:
      'Bảng đối chiếu quyền lợi y tế, hạn mức khám tại nhà, Telehealth và cam kết dịch vụ gói bác sĩ gia đình FamiDoc.',
  };
}

async function PackageDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const initialPackage = await getCachedPackageDetail(id);
  return <PackageDetailView packageId={id} initialPackage={initialPackage} />;
}

export default function PackageDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white">
          <div className="h-56 bg-gradient-to-b from-primary-soft/60 via-surface-subtle to-background border-b border-border animate-pulse" />
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
              <div className="h-56 rounded-2xl bg-slate-100 animate-pulse" />
            </div>
            <div className="lg:col-span-5 h-96 rounded-2xl bg-slate-100 animate-pulse" />
          </div>
        </div>
      }
    >
      <ServerAuthSessionBoundary>
        <PackageDetailContent params={params} />
      </ServerAuthSessionBoundary>
    </Suspense>
  );
}
