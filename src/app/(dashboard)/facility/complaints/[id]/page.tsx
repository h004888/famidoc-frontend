import { ComplaintDetailPage } from '@/features/admin-disputes/components/complaint-detail-page';

export const instant = false;

export const metadata = { title: 'Chi tiết phản ánh | Cơ sở y tế FamiDoc' };

export default async function FacilityComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ComplaintDetailPage complaintId={id} facility backHref="/facility/complaints" />;
}
