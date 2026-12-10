export interface DoctorSpecialtyLike {
  id?: string;
  code?: string;
  nameVi?: string | null;
  isPrimary?: boolean;
}

export interface DoctorSpecialtySource {
  specialty?: string | null;
  specialties?: DoctorSpecialtyLike[] | null;
}

/**
 * Định dạng an toàn danh sách chuyên khoa của bác sĩ từ mảng chuẩn hóa `specialties[]`
 * hoặc chuỗi phẳng `specialty` cũ, đảm bảo luôn trả về chuỗi hợp lệ (không crash `.toLowerCase()`).
 */
export function formatDoctorSpecialties(
  doc?: DoctorSpecialtySource | null,
  fallback = 'Y học Gia đình',
): string {
  if (!doc) return fallback;

  if (Array.isArray(doc.specialties) && doc.specialties.length > 0) {
    const sorted = [...doc.specialties].sort((a, b) => {
      if (a.isPrimary && !b.isPrimary) return -1;
      if (!a.isPrimary && b.isPrimary) return 1;
      return 0;
    });
    const names = sorted
      .map((item) => (typeof item?.nameVi === 'string' ? item.nameVi.trim() : ''))
      .filter((name) => name.length > 0);
    if (names.length > 0) {
      return names.join(' & ');
    }
  }

  if (typeof doc.specialty === 'string' && doc.specialty.trim().length > 0) {
    return doc.specialty.trim();
  }

  return fallback;
}
