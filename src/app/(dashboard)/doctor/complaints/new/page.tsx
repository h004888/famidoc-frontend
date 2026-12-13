import { DoctorCreateComplaintView } from '@/features/doctor-complaints/components/doctor-create-complaint-view';

export const instant = false;

export const metadata = {
  title: 'Gửi phản ánh hộ gia đình | FamiDoc Bác sĩ',
};

export default function DoctorCreateComplaintPage() {
  return <DoctorCreateComplaintView />;
}
