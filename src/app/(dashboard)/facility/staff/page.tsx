import { FacilityStaffView } from '@/features/facility-staff';
import { RevisionReviewTabs } from '@/features/profile-revision/components/revision-review-tabs';

export const instant = false;

export const metadata = {
  title: 'Quản lý Nhân sự Y tế | Bệnh viện Đối tác FamiDoc',
  description: 'Tiếp nhận, phân công và kiểm soát chỉ tiêu Panel Cap bác sĩ trực thuộc cơ sở y tế',
};

export default function FacilityStaffPage() {
  return (
    <RevisionReviewTabs listLabel="Đội ngũ bác sĩ" scope={{ reviewer: 'facility' }}>
      <FacilityStaffView />
    </RevisionReviewTabs>
  );
}

