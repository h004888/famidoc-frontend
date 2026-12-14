import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DoctorDirectoryView } from '@/features/doctors';
import { LandingFloatingActions } from '@/features/landing';
import { ServerAuthSessionBoundary } from '@/features/auth/components/server-auth-session-boundary';

export const metadata: Metadata = {
  title: 'Đội ngũ Bác sĩ Gia đình & Chuyên gia Y tế',
  description:
    'Tra cứu danh bạ bác sĩ gia đình có chứng chỉ hành nghề, đặt lịch thăm khám tại nhà và tư vấn Telehealth trực tuyến cùng chuyên gia tại các cơ sở y tế đối tác FamiDoc.',
};

/**
 * Đọc `searchParams.packageId` bên trong `<Suspense>` để phần vỏ trang vẫn được
 * prerender tĩnh, chỉ phần phụ thuộc query string được stream ở thời điểm request.
 */
async function DoctorsDirectoryWithSearchParams({
  searchParams,
}: {
  searchParams: Promise<{
    packageId?: string | string[];
    members?: string | string[];
    specialty?: string | string[];
    q?: string | string[];
    degree?: string | string[];
    city?: string | string[];
    available?: string | string[];
    sort?: string | string[];
    page?: string | string[];
  }>;
}) {
  const resolvedSearchParams = await searchParams;
  const pickFirst = (val?: string | string[]) => (Array.isArray(val) ? val[0] : val);

  const packageId = pickFirst(resolvedSearchParams?.packageId);
  const membersStr = pickFirst(resolvedSearchParams?.members);
  const parsedMembers = membersStr ? Number(membersStr) : undefined;

  const specialty = pickFirst(resolvedSearchParams?.specialty);
  const q = pickFirst(resolvedSearchParams?.q);
  const degree = pickFirst(resolvedSearchParams?.degree);
  const city = pickFirst(resolvedSearchParams?.city);
  const available = pickFirst(resolvedSearchParams?.available);
  const sort = pickFirst(resolvedSearchParams?.sort);
  const pageStr = pickFirst(resolvedSearchParams?.page);
  const parsedPage = pageStr ? Number(pageStr) : undefined;

  return (
    <DoctorDirectoryView
      packageId={packageId ?? null}
      initialMembers={
        parsedMembers && Number.isFinite(parsedMembers)
          ? Math.trunc(parsedMembers)
          : null
      }
      initialFilters={{
        q: q ?? '',
        specialty: specialty ?? 'all',
        degree: degree ?? 'all',
        city: city ?? 'all',
        available: available === '1' || available === 'true',
        sort:
          sort === 'experienceYears' || sort === 'doctorName' || sort === 'ratingAvg'
            ? sort
            : 'ratingAvg',
        page:
          parsedPage && Number.isFinite(parsedPage) && parsedPage >= 1
            ? Math.trunc(parsedPage)
            : 1,
      }}
    />
  );
}

export default function DoctorsPage({
  searchParams,
}: {
  searchParams: Promise<{
    packageId?: string | string[];
    members?: string | string[];
    specialty?: string | string[];
    q?: string | string[];
    degree?: string | string[];
    city?: string | string[];
    available?: string | string[];
    sort?: string | string[];
    page?: string | string[];
  }>;
}) {
  return (
    <>
      <Suspense fallback={<div className="min-h-screen bg-white" />}>
        <ServerAuthSessionBoundary>
          <DoctorsDirectoryWithSearchParams searchParams={searchParams} />
        </ServerAuthSessionBoundary>
      </Suspense>
      <LandingFloatingActions />
    </>
  );
}
