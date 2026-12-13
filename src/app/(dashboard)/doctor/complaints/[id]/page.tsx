import { DoctorComplaintDetailView } from '@/features/doctor-complaints/components/doctor-complaint-detail-view';

export const instant = false;

export const metadata = {
  title: 'Chi tiết phản ánh & giải trình | FamiDoc Bác sĩ',
};

export default async function DoctorComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DoctorComplaintDetailView complaintId={id} />;
}
