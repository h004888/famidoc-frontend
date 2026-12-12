import type { Metadata } from 'next';
import { FamilyFeedbackView } from '@/features/family-feedback';

export const metadata: Metadata = {
  title: 'Đánh Giá Bác Sĩ & Phản Ánh Dịch Vụ',
  description:
    'Đánh giá chất lượng bác sĩ sau mỗi ca khám và gửi phản ánh dịch vụ bảo đảm quyền lợi hộ gia đình theo chuẩn SLA.',
};

export default function FamilyFeedbackPage() {
  return <FamilyFeedbackView />;
}
