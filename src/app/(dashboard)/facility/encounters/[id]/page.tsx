import { FacilityEncounterDetailView } from '@/features/facility-oversight';

export const metadata = {
  title: 'Chi tiết ca khám | Cơ sở Y tế FamiDoc',
  description: 'Xem đầy đủ diễn biến buổi khám, bệnh án SOAP, sinh hiệu, đơn thuốc và đánh giá của ca khám.',
};

export default async function FacilityEncounterDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ doctorId?: string }>;
}) {
  const { id } = await params;
  const resolvedSearch = searchParams ? await searchParams : undefined;
  return <FacilityEncounterDetailView encounterId={id} backDoctorId={resolvedSearch?.doctorId} />;
}
