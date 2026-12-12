import type { Metadata } from 'next';
import { FacilityRequestsWorkspace } from '@/features/facility-requests';

export const metadata: Metadata = {
  title: 'Yêu cầu từ CSYT | Quản trị FamiDoc',
};

export default function AdminFacilityRequestsPage() {
  return <FacilityRequestsWorkspace mode="admin" />;
}
