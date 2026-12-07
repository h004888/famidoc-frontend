import type { Metadata } from 'next';
import { FamilyConsultNotesView } from '@/features/family-consult-notes';

export const metadata: Metadata = {
  title: 'Lời dặn của bác sĩ | FamiDoc Pro',
  description:
    'Xem lại ghi chú bác sĩ sau các buổi Tư vấn Video: thuốc cần mua, chế độ ăn uống, vận động và dấu hiệu cần đi khám.',
};

export default function FamilyDoctorNotesPage() {
  return <FamilyConsultNotesView />;
}
