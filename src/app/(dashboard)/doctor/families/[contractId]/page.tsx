import { Suspense } from 'react';
import type { Metadata } from 'next';
import { DoctorFamilyDetailView } from '@/features/doctor-families';

export const instant = false;

export const metadata: Metadata = {
  title: 'Chi tiết gia đình | FamiDoc Doctor',
  description: 'Thông tin hộ gia đình và danh sách thành viên bác sĩ đang phụ trách.',
};

interface DoctorFamilyDetailPageProps {
  params: Promise<{ contractId: string }>;
}

async function DoctorFamilyDetailContent({ params }: DoctorFamilyDetailPageProps) {
  const { contractId } = await params;
  return <DoctorFamilyDetailView contractId={contractId} />;
}

export default function DoctorFamilyDetailPage({ params }: DoctorFamilyDetailPageProps) {
  return (
    <Suspense
      fallback={
        <p className="px-6 py-12 text-center text-sm text-slate-500">
          Đang tải thông tin gia đình
        </p>
      }
    >
      <DoctorFamilyDetailContent params={params} />
    </Suspense>
  );
}
