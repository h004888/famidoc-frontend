export interface FacilityAddressValue {
  address?: string | null;
  provinceName?: string | null;
  wardName?: string | null;
}

/** Phần "số nhà, đường" của địa chỉ đầy đủ đang lưu (backend tự ghép đuôi Phường, Tỉnh). */
export function facilityStreetAddress({
  address,
  provinceName,
  wardName,
}: FacilityAddressValue): string {
  const full = (address ?? '').trim();
  if (!provinceName || !wardName) return full;
  const suffix = `, ${wardName}, ${provinceName}`;
  return full.toLowerCase().endsWith(suffix.toLowerCase()) ? full.slice(0, -suffix.length) : full;
}

export function composeFacilityAddress(street: string, wardName: string, provinceName: string): string {
  const base = street.trim().replace(/,+$/, '').trim();
  if (!wardName || !provinceName) return base;
  const suffix = `${wardName}, ${provinceName}`;
  return base.toLowerCase().endsWith(suffix.toLowerCase()) ? base : `${base}, ${suffix}`;
}

/** Lỗi Tỉnh/Phường; chỉ bắt buộc khi địa chỉ có thay đổi hoặc đã chọn một trong hai. */
export function validateFacilityArea(
  { provinceName, wardName }: { provinceName: string; wardName: string },
  addressChanged: boolean,
): Partial<Record<'provinceName' | 'wardName', string>> {
  if (!addressChanged && !provinceName && !wardName) return {};
  return {
    ...(provinceName ? {} : { provinceName: 'Vui lòng chọn Tỉnh/Thành phố' }),
    ...(wardName ? {} : { wardName: 'Vui lòng chọn Phường/Xã' }),
  };
}
