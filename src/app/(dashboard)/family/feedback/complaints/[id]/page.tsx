import { FamilyComplaintDetailView } from '@/features/family-feedback/components/family-complaint-detail-view';

export const instant = false;

export const metadata = {
  title: 'Chi tiết phản ánh & giải trình',
};

export default async function FamilyComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <FamilyComplaintDetailView complaintId={id} />;
}
