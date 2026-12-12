import type { TechnicalIssueArea, TechnicalIssueStatus } from '@/lib/api/technical-issues.api';

export const TECHNICAL_ISSUE_AREA_LABELS: Record<TechnicalIssueArea, string> = {
  VIDEO_CALL: 'Gọi video',
  CHAT: 'Nhắn tin',
  MEDICAL_RECORD: 'Lưu hồ sơ bệnh án',
  OTHER: 'Khác',
};

export const TECHNICAL_ISSUE_TYPE_OPTIONS: Record<
  TechnicalIssueArea,
  Array<{ value: string; label: string }>
> = {
  VIDEO_CALL: [
    { value: 'NO_AUDIO', label: 'Không nghe thấy / không nói được' },
    { value: 'NO_VIDEO', label: 'Không thấy hình' },
    { value: 'CONNECTION_DROPPED', label: 'Cuộc gọi bị rớt, mất kết nối' },
    { value: 'CANNOT_JOIN', label: 'Không vào được phòng khám' },
    { value: 'OTHER', label: 'Lỗi khác' },
  ],
  CHAT: [
    { value: 'MESSAGE_NOT_SENT', label: 'Gửi tin nhắn không được' },
    { value: 'MESSAGE_NOT_RECEIVED', label: 'Không nhận được tin nhắn' },
    { value: 'ATTACHMENT_FAILED', label: 'Gửi / tải tệp đính kèm lỗi' },
    { value: 'OTHER', label: 'Lỗi khác' },
  ],
  MEDICAL_RECORD: [
    { value: 'SAVE_FAILED', label: 'Không lưu được hồ sơ' },
    { value: 'DATA_LOST', label: 'Dữ liệu đã nhập bị mất' },
    { value: 'CANNOT_OPEN', label: 'Không mở được hồ sơ' },
    { value: 'OTHER', label: 'Lỗi khác' },
  ],
  OTHER: [{ value: 'OTHER', label: 'Lỗi khác' }],
};

export const TECHNICAL_ISSUE_STATUS_LABELS: Record<TechnicalIssueStatus, string> = {
  OPEN: 'Đã gửi, chờ nền tảng tiếp nhận',
  IN_REVIEW: 'Nền tảng đang xử lý',
  RESOLVED: 'Đã xử lý',
  CLOSED: 'Đã đóng',
};

export function technicalIssueTypeLabel(area: TechnicalIssueArea, type: string): string {
  return TECHNICAL_ISSUE_TYPE_OPTIONS[area]?.find((o) => o.value === type)?.label ?? type;
}
