import { FacilityStaffView } from '@/features/facility-staff';
import { RevisionReviewTabs } from '@/features/profile-revision/components/revision-review-tabs';

export const instant = false;

export const metadata = {
  title: 'Quản lý Bác sĩ Trực thuộc | Cơ Sở Y Tế FamiDoc',
  description: 'Khởi tạo tài khoản Bác sĩ trực thuộc (Flow 2.1 - API 14) và thẩm định hồ sơ CCHN',
};

export default function FacilityDoctorsPage() {
  return (
    <RevisionReviewTabs listLabel="Đội ngũ bác sĩ" scope={{ reviewer: 'facility' }}>
      <FacilityStaffView />
    </RevisionReviewTabs>
  );
}
