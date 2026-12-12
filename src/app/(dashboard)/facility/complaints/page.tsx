import { AdminDisputesView } from '@/features/admin-disputes/components/admin-disputes-view';

export const instant = false;

export const metadata = { title: 'Phản ánh | Cơ sở y tế FamiDoc' };

export default function FacilityComplaintsPage() {
  return <AdminDisputesView facility />;
}
