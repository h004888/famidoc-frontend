import { FacilityStaffView } from '@/features/facility-staff';

export const instant = false;

export const metadata = {
  title: 'Quản lý Nhân sự Y tế | Bệnh viện Đối tác FamiDoc',
  description: 'Tiếp nhận, phân công và kiểm soát chỉ tiêu Panel Cap bác sĩ trực thuộc cơ sở y tế',
};

export default function FacilityStaffPage() {
  return <FacilityStaffView />;
}

