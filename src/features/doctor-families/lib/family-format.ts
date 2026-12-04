import type {
  DoctorFamilyContractStatus,
  DoctorFamilyMemberGender,
} from '@/lib/api/doctors.api';

/** Nhãn + màu chấm trạng thái hợp đồng. Màu chỉ mang nghĩa, không trang trí. */
export const CONTRACT_STATUS_META: Record<
  DoctorFamilyContractStatus,
  { label: string; dot: string }
> = {
  PENDING_DOCTOR_REVIEW: { label: 'Chờ thẩm định sức khỏe', dot: 'bg-violet-500' },
  PENDING_APPROVAL: { label: 'Chờ duyệt', dot: 'bg-amber-500' },
  PENDING_PAYMENT: { label: 'Chờ thanh toán', dot: 'bg-amber-500' },
  PAID_PENDING_APPROVAL: { label: 'Đã thanh toán, chờ duyệt', dot: 'bg-amber-500' },
  PENDING_ACTIVATION: { label: 'Chờ kích hoạt', dot: 'bg-sky-500' },
  APPROVAL_REJECTED: { label: 'Bị từ chối', dot: 'bg-rose-500' },
  APPROVAL_EXPIRED: { label: 'Quá hạn duyệt', dot: 'bg-slate-400' },
  ACTIVE: { label: 'Đang hiệu lực', dot: 'bg-emerald-500' },
  EXPIRED: { label: 'Hết hạn', dot: 'bg-slate-400' },
  TERMINATED: { label: 'Đã chấm dứt', dot: 'bg-rose-500' },
  CANCELLED: { label: 'Đã hủy', dot: 'bg-slate-400' },
};

export const GENDER_LABEL: Record<DoctorFamilyMemberGender, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};

export const RELATIONSHIP_TO_HEAD_LABEL: Record<string, string> = {
  SELF: 'Chủ hộ',
  SPOUSE: 'Vợ / Chồng',
  CHILD: 'Con',
  PARENT: 'Bố / Mẹ',
  RELATIVE: 'Người thân',
  MEMBER: 'Thành viên',
  OTHER: 'Thành viên khác',
};

export function formatRelationshipToHead(value?: string | null): string {
  if (!value) return '—';
  const normalized = value.trim().toUpperCase();
  return RELATIONSHIP_TO_HEAD_LABEL[normalized] ?? value;
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(ts));
}

export function ageFrom(value: string | null): number | null {
  if (!value) return null;
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return null;
  const dob = new Date(ts);
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const beforeBirthday =
    now.getMonth() < dob.getMonth() ||
    (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate());
  if (beforeBirthday) age -= 1;
  return age;
}
