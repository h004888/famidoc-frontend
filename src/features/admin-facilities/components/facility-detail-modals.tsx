'use client';

import React, { useEffect } from 'react';
import { AlertCircle, FileSignature, ShieldCheck, X } from 'lucide-react';
import type { AdminFacilityItem } from '@/lib/api/facilities.api';

interface AccountStatusDialogProps {
  mode: 'SUSPEND' | 'RESTORE';
  facilityName: string;
  reason: string;
  isSubmitting: boolean;
  onReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export function AccountStatusDialog({
  mode,
  facilityName,
  reason,
  isSubmitting,
  onReasonChange,
  onClose,
  onConfirm,
}: AccountStatusDialogProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  const isSuspend = mode === 'SUSPEND';
  const isValid = reason.trim().length >= 5;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-status-dialog-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                isSuspend ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <span className="material-symbols-outlined text-2xl">
                {isSuspend ? 'pause_circle' : 'play_circle'}
              </span>
            </div>
            <div>
              <h3 id="account-status-dialog-title" className="text-base font-bold text-slate-900">
                {isSuspend ? 'Tạm ngưng hoạt động Cơ sở Y tế' : 'Mở lại hoạt động Cơ sở Y tế'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{facilityName}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            ✕
          </button>
        </div>

        <p
          className={`text-xs rounded-xl p-3 border ${
            isSuspend
              ? 'bg-amber-50 text-amber-900 border-amber-200'
              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
          }`}
        >
          {isSuspend
            ? 'Cơ sở sẽ tạm dừng đăng nhập Portal, tiếp nhận bác sĩ và ký hợp đồng mới cho đến khi Quản trị viên mở lại.'
            : 'Cơ sở sẽ được khôi phục quyền truy cập Portal và hoạt động bình thường trở lại.'}
        </p>

        <div className="space-y-1.5">
          <label htmlFor="account-status-reason" className="text-xs font-semibold text-slate-700 block">
            {isSuspend ? 'Lý do tạm ngưng *' : 'Ghi chú mở lại hoạt động *'} (tối thiểu 5 ký tự)
          </label>
          <textarea
            id="account-status-reason"
            rows={3}
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder={
              isSuspend
                ? 'Ví dụ: Tạm ngưng để rà soát lại giấy phép hành nghề chuyên khoa ngoại...'
                : 'Ví dụ: Cơ sở đã bổ sung và xác minh xong giấy phép hợp lệ...'
            }
            className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isSubmitting || !isValid}
            onClick={onConfirm}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold text-white rounded-xl disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${
              isSuspend
                ? 'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500'
                : 'bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-500'
            }`}
          >
            {isSubmitting
              ? 'Đang xử lý...'
              : isSuspend
                ? 'Xác nhận tạm ngưng'
                : 'Xác nhận mở lại'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface RejectLegalDialogProps {
  reason: string;
  isSubmitting: boolean;
  onReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export function RejectLegalDialog({
  reason,
  isSubmitting,
  onReasonChange,
  onClose,
  onConfirm,
}: RejectLegalDialogProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reject-legal-dialog-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
          <span className="material-symbols-outlined text-2xl">cancel</span>
        </div>
        <div>
          <h3 id="reject-legal-dialog-title" className="text-base font-bold text-slate-900">
            Từ chối / Yêu cầu bổ sung hồ sơ
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            Vui lòng nhập lý do cụ thể để gửi thông báo hướng dẫn lại cho cơ sở y tế.
          </p>
        </div>
        <div>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="Ví dụ: Giấy phép hoạt động mờ không đọc được số quyết định, vui lòng tải lại bản scan màu..."
            className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isSubmitting || !reason.trim()}
            onClick={onConfirm}
            className="px-4 py-2 text-xs sm:text-sm font-semibold bg-rose-600 text-white rounded-xl hover:bg-rose-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            {isSubmitting ? 'Đang gửi...' : 'Gửi thông báo'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface CreateB2bContractDialogProps {
  facility: AdminFacilityItem;
  facilityShare: number;
  platformShare: number;
  validFrom: string;
  validTo: string;
  contractTerms: string;
  isSubmitting: boolean;
  onFacilityShareChange: (val: number) => void;
  onPlatformShareChange: (val: number) => void;
  onValidFromChange: (val: string) => void;
  onValidToChange: (val: string) => void;
  onContractTermsChange: (val: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export function CreateB2bContractDialog({
  facility,
  facilityShare,
  platformShare,
  validFrom,
  validTo,
  contractTerms,
  isSubmitting,
  onFacilityShareChange,
  onPlatformShareChange,
  onValidFromChange,
  onValidToChange,
  onContractTermsChange,
  onClose,
  onConfirm,
}: CreateB2bContractDialogProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-b2b-dialog-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-2xl">handshake</span>
            </div>
            <div>
              <h3 id="create-b2b-dialog-title" className="text-base sm:text-lg font-bold text-slate-900">
                Thiết lập Hợp đồng Cung ứng Nhân lực B2B
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Hợp đồng nguyên tắc liên kết đối tác y tế gia đình
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4 text-xs sm:text-sm">
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
            <span className="text-xs text-slate-500 block">Cơ sở Y tế Đối tác (Bên B):</span>
            <p className="text-sm font-bold text-slate-900">{facility.facilityName}</p>
            <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <strong>Đại diện:</strong> {facility.representativeName}
              </span>
              <span>
                <strong>Email tiếp nhận:</strong> {facility.email}
              </span>
              <span>
                <strong>Tài khoản thụ hưởng:</strong> {facility.bankAccount || 'Chưa cập nhật'} (
                {facility.bankName || 'Chưa cập nhật'})
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Cơ chế Phân chia Doanh thu Gói dịch vụ Y tế:
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <span className="text-xs text-emerald-800 font-semibold block">Tỷ lệ CSYT hưởng (%)</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={facilityShare}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onFacilityShareChange(val);
                    onPlatformShareChange(100 - val);
                  }}
                  className="mt-1 w-full text-base font-bold text-emerald-900 bg-white border border-emerald-300 rounded-lg p-2 tabular-nums"
                />
              </div>

              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200">
                <span className="text-xs text-indigo-800 font-semibold block">Tỷ lệ FamiDoc hưởng (%)</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={platformShare}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onPlatformShareChange(val);
                    onFacilityShareChange(100 - val);
                  }}
                  className="mt-1 w-full text-base font-bold text-indigo-900 bg-white border border-indigo-300 rounded-lg p-2 tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Thời điểm có hiệu lực:</label>
              <input
                type="date"
                value={validFrom}
                onChange={(e) => onValidFromChange(e.target.value)}
                className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl p-2.5 tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Thời điểm hết hạn (01 năm):</label>
              <input
                type="date"
                value={validTo}
                onChange={(e) => onValidToChange(e.target.value)}
                className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl p-2.5 tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">
              Điều khoản bổ sung / Thỏa thuận đặc thù (tùy chọn):
            </label>
            <textarea
              rows={3}
              value={contractTerms}
              onChange={(e) => onContractTermsChange(e.target.value)}
              placeholder="Để trống nếu áp dụng nguyên văn 10 Điều khoản chuẩn B2B..."
              className="w-full text-xs border border-slate-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-primary/20 leading-relaxed"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-bold bg-primary text-white rounded-xl hover:bg-primary/90 shadow-md transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-sm">send</span>
            {isSubmitting ? 'Đang tạo & Gửi...' : 'Tạo & Gửi Dự Thảo tới CSYT'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ApproveLegalConfirmDialogProps {
  facilityName: string;
  facilityShare: number;
  platformShare: number;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function ApproveLegalConfirmDialog({
  facilityName,
  facilityShare,
  platformShare,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: ApproveLegalConfirmDialogProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="approve-legal-dialog-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-background rounded-xl max-w-lg w-full p-6 shadow-2xl border border-border space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
              <ShieldCheck className="size-6" strokeWidth={2} />
            </div>
            <div>
              <h3 id="approve-legal-dialog-title" className="text-base font-semibold text-foreground">
                Xác nhận duyệt pháp lý &amp; gửi hợp đồng B2B
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">{facilityName}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại"
            disabled={isSubmitting}
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1 rounded-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
          >
            <X className="size-4" strokeWidth={2} />
          </button>
        </div>

        <div className="rounded-xl border border-border bg-surface-subtle p-4 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <FileSignature className="size-4 text-primary shrink-0" strokeWidth={2} />
            <span>Tóm tắt Hợp đồng B2B tự động khởi tạo qua Documenso</span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <div>
              <dt className="text-muted-foreground">Tỷ lệ chia sẻ doanh thu</dt>
              <dd className="font-semibold text-foreground tabular-nums">
                {facilityShare}% CSYT / {platformShare}% FamiDoc
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Thời hạn hiệu lực</dt>
              <dd className="font-semibold text-foreground tabular-nums">2 năm (kể từ ngày duyệt)</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">Quy trình ký số tuần tự</dt>
              <dd className="text-foreground-secondary">
                Cơ sở y tế ký trước (Bước 1) → Quản trị viên FamiDoc ký đối ứng (Bước 2). Các phân hệ vận hành chỉ mở khóa sau khi 2 bên hoàn tất ký kết.
              </dd>
            </div>
          </dl>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive-subtle p-3 text-xs text-destructive"
          >
            <AlertCircle className="size-4 shrink-0 mt-0.5" strokeWidth={2} />
            <div className="space-y-0.5">
              <p className="font-semibold">Tạm dừng duyệt pháp lý do lỗi khởi tạo hợp đồng B2B</p>
              <p>{errorMessage}</p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-foreground-secondary hover:bg-muted rounded-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold bg-primary text-on-primary rounded-md hover:bg-primary-hover transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {isSubmitting ? 'Đang duyệt & gửi HĐ B2B...' : 'Xác nhận duyệt & gửi HĐ B2B'}
          </button>
        </div>
      </div>
    </div>
  );
}
