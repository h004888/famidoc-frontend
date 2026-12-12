import { AdminDisputesView } from '@/features/admin-disputes';

export const metadata = {
  title: 'Xử lý phản ánh | FamiDoc Admin',
  description: 'Tiếp nhận và xử lý phản ánh do gia đình hoặc bác sĩ gửi.',
};

export default function AdminDisputesPage() {
  return <AdminDisputesView />;
}

