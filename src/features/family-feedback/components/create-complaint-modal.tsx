'use client';

import React from 'react';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { FourPartyContract } from '@/lib/api';
import {
  FAMILY_COMPLAINT_CATEGORIES,
  type ComplaintCategory,
} from '@/lib/complaint-labels';
import { isAllowedEvidenceFile } from './family-feedback.utils';

interface CreateComplaintModalProps {
  open: boolean;
  submitting: boolean;
  eligibleContracts: FourPartyContract[];
  contractId: string;
  category: ComplaintCategory;
  description: string;
  evidenceFile: File | null;
  submitError: string;
  onOpenChange: (open: boolean) => void;
  onContractChange: (value: string) => void;
  onCategoryChange: (value: ComplaintCategory) => void;
  onDescriptionChange: (value: string) => void;
  onEvidenceFileChange: (file: File | null) => void;
  onErrorChange: (message: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function CreateComplaintModal({
  open,
  submitting,
  eligibleContracts,
  contractId,
  category,
  description,
  evidenceFile,
  submitError,
  onOpenChange,
  onContractChange,
  onCategoryChange,
  onDescriptionChange,
  onEvidenceFileChange,
  onErrorChange,
  onSubmit,
}: CreateComplaintModalProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-lg sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
        <DialogHeader className="shrink-0 bg-gradient-to-r from-rose-700 to-rose-600 p-5 text-left text-white">
          <div className="pr-8 text-xs font-semibold text-rose-100">
            Bảo vệ quyền lợi hộ gia đình
          </div>
          <DialogTitle className="mt-0.5 text-base font-bold text-white sm:text-lg">
            Tạo Phiếu Khiếu Nại Dịch Vụ Y Tế
          </DialogTitle>
          <DialogDescription className="text-xs text-rose-100/90">
            Khiếu nại sẽ được Ban quản trị thụ lý, gửi Cơ sở y tế xác minh và
            công bố kết luận trực tiếp trên tài khoản của gia đình.
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          onSubmit={onSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-xs sm:text-sm">
            <div className="space-y-1.5">
              <Label
                htmlFor="dispute-contract"
                className="text-xs font-semibold text-slate-800"
              >
                Hợp đồng dịch vụ liên quan{' '}
                <span className="text-rose-500">*</span>
              </Label>
              {eligibleContracts.length > 0 ? (
                <select
                  id="dispute-contract"
                  required
                  disabled={submitting}
                  value={contractId}
                  onChange={(e) => onContractChange(e.target.value)}
                  className="h-10 w-full min-w-0 max-w-full truncate rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 sm:text-sm"
                >
                  <option value="">Chọn hợp đồng của gia đình</option>
                  {eligibleContracts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.careGroupName ? `${item.careGroupName} · ` : ''}
                      {item.contractNumber} · {item.packageName}
                      {item.assignedDoctorName || item.doctorName
                        ? ` · ${item.assignedDoctorName || item.doctorName}`
                        : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Gia đình hiện chưa có hợp đồng nào đã được phân công bác sĩ để
                  gửi khiếu nại sự cố.
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="dispute-category"
                className="text-xs font-semibold text-slate-800"
              >
                Loại sự cố / khiếu nại <span className="text-rose-500">*</span>
              </Label>
              <select
                id="dispute-category"
                disabled={submitting}
                value={category}
                onChange={(e) =>
                  onCategoryChange(e.target.value as ComplaintCategory)
                }
                className="h-10 w-full min-w-0 max-w-full truncate rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 sm:text-sm"
              >
                {FAMILY_COMPLAINT_CATEGORIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="dispute-description"
                className="text-xs font-semibold text-slate-800"
              >
                Mô tả chi tiết sự việc <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                id="dispute-description"
                rows={4}
                required
                minLength={10}
                maxLength={4000}
                disabled={submitting}
                value={description}
                onChange={(e) => onDescriptionChange(e.target.value)}
                placeholder="Vui lòng nêu rõ thời gian, nội dung sự việc và yêu cầu hỗ trợ để Ban quản trị và Cơ sở y tế xác minh nhanh chóng..."
                className="rounded-xl border-slate-200 text-xs sm:text-sm"
              />
              <p className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                <span>Tối thiểu 10 ký tự</span>
                <span>{description.trim().length}/4000</span>
              </p>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="dispute-evidence-upload"
                className="text-xs font-semibold text-slate-800"
              >
                Tệp bằng chứng đính kèm (tùy chọn, PDF/PNG/JPEG tối đa 5 MB)
              </Label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  id="dispute-evidence-upload"
                  accept=".pdf,.png,.jpg,.jpeg"
                  disabled={submitting}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    onErrorChange('');
                    if (file && !isAllowedEvidenceFile(file)) {
                      e.target.value = '';
                      onEvidenceFileChange(null);
                      onErrorChange(
                        'Chỉ chấp nhận tệp bằng chứng định dạng PDF, PNG hoặc JPEG.',
                      );
                      return;
                    }
                    if (
                      file &&
                      (file.size === 0 || file.size > 5 * 1024 * 1024)
                    ) {
                      e.target.value = '';
                      onEvidenceFileChange(null);
                      onErrorChange(
                        'Tệp bằng chứng phải có dung lượng từ 1 byte đến 5 MB.',
                      );
                      return;
                    }
                    onEvidenceFileChange(file);
                  }}
                />
                <label
                  htmlFor="dispute-evidence-upload"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200"
                >
                  <Upload className="size-3.5" aria-hidden="true" />
                  <span>Chọn tệp bằng chứng</span>
                </label>
                <span className="max-w-56 truncate text-xs text-slate-500">
                  {evidenceFile ? evidenceFile.name : 'Chưa chọn tệp'}
                </span>
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                {submitError}
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Hủy bỏ
            </Button>
            <Button
              type="submit"
              disabled={submitting || eligibleContracts.length === 0}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {submitting ? 'Đang gửi khiếu nại…' : 'Gửi khiếu nại'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
