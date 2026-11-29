import type { Metadata } from 'next';
import { DoctorFamiliesView } from '@/features/doctor-families';

export const instant = false;

export const metadata: Metadata = {
  title: 'Gia đình | FamiDoc Doctor',
  description: 'Danh sách hộ gia đình bác sĩ đang phụ trách theo hợp đồng y tế.',
};

export default function DoctorFamiliesPage() {
  return <DoctorFamiliesView />;
}
