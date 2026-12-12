import type { Metadata } from 'next';
import { FacilityRequestsWorkspace } from '@/features/facility-requests';

export const metadata: Metadata = {
  title: 'Yêu cầu gửi Nền tảng | Cơ sở Y tế FamiDoc',
};

export default function FacilitySupportPage() {
  return <FacilityRequestsWorkspace mode="facility" />;
}
