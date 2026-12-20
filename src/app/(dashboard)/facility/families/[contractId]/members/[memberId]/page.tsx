import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MemberEhrView } from '@/features/doctor-families';

export const instant = false;

export const metadata: Metadata = {
  title: 'Hồ sơ sức khỏe thành viên | Cơ sở Y tế FamiDoc',
};

interface FacilityMemberEhrPageProps {
  params: Promise<{ contractId: string; memberId: string }>;
  searchParams?: Promise<{ familyId?: string }>;
}

async function FacilityMemberEhrContent({
  params,
  searchParams,
}: FacilityMemberEhrPageProps) {
  const { contractId, memberId } = await params;
  const resolvedSearch = searchParams ? await searchParams : undefined;
  return (
    <MemberEhrView
      contractId={contractId}
      familyId={resolvedSearch?.familyId}
      memberId={memberId}
      viewerRole="HEALTHCARE_FACILITY"
      backHref="/facility/encounters"
    />
  );
}

export default function FacilityMemberEhrPage(props: FacilityMemberEhrPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[300px] items-center justify-center text-sm text-slate-500">
          Đang tải hồ sơ sức khỏe thành viên...
        </div>
      }
    >
      <FacilityMemberEhrContent {...props} />
    </Suspense>
  );
}
