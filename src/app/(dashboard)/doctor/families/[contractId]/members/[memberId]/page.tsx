import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MemberEhrView } from '@/features/doctor-families';

export const instant = false;

export const metadata: Metadata = {
  title: 'Hồ sơ sức khỏe điện tử | FamiDoc Doctor',
  description: 'Dòng thời gian khám, đơn thuốc và tài liệu y tế của thành viên.',
};

interface MemberEhrPageProps {
  params: Promise<{ contractId: string; memberId: string }>;
}

async function MemberEhrContent({ params }: MemberEhrPageProps) {
  const { contractId, memberId } = await params;
  return <MemberEhrView contractId={contractId} memberId={memberId} />;
}

export default function MemberEhrPage({ params }: MemberEhrPageProps) {
  return (
    <Suspense
      fallback={
        <p className="px-6 py-12 text-center text-sm text-slate-500">Đang tải hồ sơ sức khỏe</p>
      }
    >
      <MemberEhrContent params={params} />
    </Suspense>
  );
}
