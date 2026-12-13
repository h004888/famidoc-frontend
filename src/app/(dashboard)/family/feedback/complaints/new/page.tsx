import { FamilyCreateComplaintView } from '@/features/family-feedback/components/family-create-complaint-view';

export const instant = false;

export const metadata = {
  title: 'Gửi phản ánh dịch vụ y tế',
};

export default function FamilyCreateComplaintPage() {
  return <FamilyCreateComplaintView />;
}
