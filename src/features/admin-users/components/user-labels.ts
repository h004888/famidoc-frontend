import type { AdminUserRole } from '@/lib/api/admin.api';

export const roleLabels: Record<AdminUserRole, string> = {
  ADMIN: 'Quản trị viên',
  HEALTHCARE_FACILITY: 'Cơ sở y tế',
  DOCTOR: 'Bác sĩ',
  FAMILY_REP: 'Đại diện hộ gia đình',
};
