import { Suspense } from 'react';
import { DoctorComplaintsView } from '@/features/doctor-complaints/components/doctor-complaints-view';

export const instant = false;

export const metadata = {
  title: 'Phản ánh & Giải trình | FamiDoc Bác sĩ',
};

export default function DoctorComplaintsPage() {
  return (
    <Suspense fallback={null}>
      <DoctorComplaintsView />
    </Suspense>
  );
}
