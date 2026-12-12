import type { VideoPrescriptionDraft } from '../components/video-prescription-section';

const STORAGE_PREFIX = 'telehealth-rx-draft:';

function storageKey(encounterId: string): string {
  return `${STORAGE_PREFIX}${encounterId}`;
}

/** Đọc nháp đơn thuốc đã lưu tạm (dùng khi chuyển phòng gọi → hoàn tất hồ sơ). */
export function readVideoPrescriptionDraft(
  encounterId: string,
): VideoPrescriptionDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey(encounterId));
    if (!raw) return null;
    return JSON.parse(raw) as VideoPrescriptionDraft;
  } catch {
    return null;
  }
}

/** Lưu tạm nháp đơn thuốc; truyền null để xoá. */
export function writeVideoPrescriptionDraft(
  encounterId: string,
  draft: VideoPrescriptionDraft | null,
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = storageKey(encounterId);
    if (draft) {
      window.sessionStorage.setItem(key, JSON.stringify(draft));
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Bỏ qua lỗi quota/private mode — nháp vẫn nằm trong state của trang.
  }
}
