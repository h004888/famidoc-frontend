import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MemberEhrView } from '@/features/doctor-families';

export const instant = false;

export const metadata: Metadata = {
  title: 'Hồ sơ sức khỏe thành viên | Quản trị FamiDoc',
};

interface AdminMemberEhrPageProps {
  params: Promise<{ contractId: string; memberId: string }>;
  searchParams?: Promise<{ familyId?: string }>;
}

async function AdminMemberEhrContent({
  params,
  searchParams,
}: AdminMemberEhrPageProps) {
  const { contractId, memberId } = await params;
  const resolvedSearch = searchParams ? await searchParams : undefined;
  return (
    <MemberEhrView
      contractId={contractId}
      familyId={resolvedSearch?.familyId}
      memberId={memberId}
      viewerRole="ADMIN"
      backHref="/admin/telehealth"
    />
  );
}

export default function AdminMemberEhrPage(props: AdminMemberEhrPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[300px] items-center justify-center text-sm text-slate-500">
          Đang tải hồ sơ sức khỏe thành viên...
        </div>
      }
    >
      <AdminMemberEhrContent {...props} />
    </Suspense>
  );
}
