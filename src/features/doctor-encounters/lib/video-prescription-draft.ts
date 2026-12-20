import type { VideoPrescriptionDraft } from '../components/video-prescription-section';
import type { DraftDrugLine } from '../components/prescription-line-editor';
import type { emptyPrescriptionContext } from '../components/prescription-context-fields';

const STORAGE_PREFIX = 'telehealth-rx-draft:';
const UI_STORAGE_PREFIX = 'telehealth-rx-ui-draft:';

export interface VideoPrescriptionUiDraft {
  includeRx: boolean;
  drugs: DraftDrugLine[];
  rxContext: typeof emptyPrescriptionContext;
  instructions: string;
}

function storageKey(encounterId: string): string {
  return `${STORAGE_PREFIX}${encounterId}`;
}

function uiStorageKey(encounterId: string, patientId: string): string {
  return `${UI_STORAGE_PREFIX}${encounterId}:${patientId}`;
}

/** Đọc nháp đơn thuốc đã hợp lệ (dùng khi chuyển phòng gọi → hoàn tất hồ sơ). */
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

/** Lưu tạm nháp đơn thuốc đã hợp lệ; truyền null để xoá. */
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

/** Đọc nháp giao diện theo từng thành viên (giữ nguyên drugCatalogItemId & usageNote). */
export function readVideoPrescriptionUiDraft(
  encounterId: string,
  patientId: string,
): VideoPrescriptionUiDraft | null {
  if (typeof window === 'undefined' || !patientId) return null;
  try {
    const raw = window.sessionStorage.getItem(uiStorageKey(encounterId, patientId));
    if (!raw) return null;
    return JSON.parse(raw) as VideoPrescriptionUiDraft;
  } catch {
    return null;
  }
}

/** Lưu nháp giao diện theo từng thành viên; truyền null để xoá. */
export function writeVideoPrescriptionUiDraft(
  encounterId: string,
  patientId: string,
  draft: VideoPrescriptionUiDraft | null,
): void {
  if (typeof window === 'undefined' || !patientId) return;
  try {
    const key = uiStorageKey(encounterId, patientId);
    if (draft) {
      window.sessionStorage.setItem(key, JSON.stringify(draft));
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Bỏ qua lỗi quota/private mode.
  }
}
