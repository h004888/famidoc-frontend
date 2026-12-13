'use client';

import React from 'react';
import { Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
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
  /** 'page': hiển thị form trực tiếp trong trang (không popup). */
  layout?: 'dialog' | 'page';
  open: boolean;
  submitting: boolean;
  eligibleContracts: FourPartyContract[];
  contractId: string;
  category: ComplaintCategory;
  description: string;
  evidenceFiles: File[];
  submitError: string;
  onOpenChange: (open: boolean) => void;
  onContractChange: (value: string) => void;
  onCategoryChange: (value: ComplaintCategory) => void;
  onDescriptionChange: (value: string) => void;
  onEvidenceFilesChange: (files: File[]) => void;
  onErrorChange: (message: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

const MAX_EVIDENCE_FILES = 5;

export function CreateComplaintModal({
  layout = 'dialog',
  open,
  submitting,
  eligibleContracts,
  contractId,
  category,
  description,
  evidenceFiles,
  submitError,
  onOpenChange,
  onContractChange,
  onCategoryChange,
  onDescriptionChange,
  onEvidenceFilesChange,
  onErrorChange,
  onSubmit,
}: CreateComplaintModalProps) {
  const selectedContract =
    eligibleContracts.find((item) => item.id === contractId) ?? null;

  const isPage = layout === 'page';

  const formEl = (
        <form
          noValidate
          onSubmit={onSubmit}
          className={
            isPage
              ? 'flex flex-col'
              : 'flex min-h-0 flex-1 flex-col overflow-hidden'
          }
        >
          <div
            className={
              isPage
                ? 'space-y-5 text-sm'
                : 'min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-xs sm:text-sm'
            }
          >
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
                      {item.facilityName ? ` (${item.facilityName})` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Gia đình hiện chưa có hợp đồng nào đã được phân công bác sĩ để
                  gửi phản ánh sự cố.
                </div>
              )}
            </div>

            {selectedContract && (
              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 text-xs sm:grid-cols-2">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    Gia đình phản ánh
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {selectedContract.familyRepresentativeName ||
                      selectedContract.careGroupName ||
                      'Đại diện hộ gia đình'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    Bác sĩ phụ trách (thuộc CSYT)
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {selectedContract.assignedDoctorName ||
                      selectedContract.doctorName ||
                      'Chưa phân công bác sĩ'}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Thuộc: {selectedContract.facilityName || 'Cơ sở y tế phụ trách'}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label
                htmlFor="dispute-category"
                className="text-xs font-semibold text-slate-800"
              >
                Loại sự cố / phản ánh <span className="text-rose-500">*</span>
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
              <p className="text-[11px] text-slate-500">
                {category === 'PLATFORM_SYSTEM_ERROR'
                  ? 'Lỗi hệ thống/nền tảng sẽ được gửi thẳng tới Admin để xử lý và gửi kết quả giải quyết trực tiếp cho gia đình.'
                  : 'Sự cố về khám chữa/lịch khám/dịch vụ sẽ được Admin xác nhận và chuyển tiếp tới CSYT & Bác sĩ xác minh trước khi giải quyết.'}
              </p>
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
                rows={isPage ? 10 : 4}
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

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="dispute-evidence-upload"
                  className="text-xs font-semibold text-slate-800"
                >
                  Ảnh / tài liệu bằng chứng đính kèm (tối đa {MAX_EVIDENCE_FILES} tệp, mỗi tệp tối đa 5 MB)
                </Label>
                <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  {evidenceFiles.length}/{MAX_EVIDENCE_FILES}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  id="dispute-evidence-upload"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg"
                  disabled={submitting || evidenceFiles.length >= MAX_EVIDENCE_FILES}
                  className="hidden"
                  onChange={(e) => {
                    const selected = Array.from(e.currentTarget.files ?? []);
                    e.currentTarget.value = '';
                    onErrorChange('');
                    if (!selected.length) return;
                    if (evidenceFiles.length + selected.length > MAX_EVIDENCE_FILES) {
                      onErrorChange(
                        `Chỉ được đính kèm tối đa ${MAX_EVIDENCE_FILES} ảnh/tệp bằng chứng.`,
                      );
                      return;
                    }
                    if (selected.some((file) => !isAllowedEvidenceFile(file))) {
                      onErrorChange(
                        'Chỉ chấp nhận tệp bằng chứng định dạng PDF, PNG hoặc JPEG.',
                      );
                      return;
                    }
                    if (
                      selected.some(
                        (file) => file.size === 0 || file.size > 5 * 1024 * 1024,
                      )
                    ) {
                      onErrorChange(
                        'Mỗi tệp bằng chứng phải có dung lượng từ 1 byte đến 5 MB.',
                      );
                      return;
                    }
                    onEvidenceFilesChange([...evidenceFiles, ...selected]);
                  }}
                />
                <label
                  htmlFor="dispute-evidence-upload"
                  className={`inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors ${
                    submitting || evidenceFiles.length >= MAX_EVIDENCE_FILES
                      ? 'cursor-not-allowed opacity-50'
                      : 'cursor-pointer hover:bg-slate-200'
                  }`}
                >
                  <Upload className="size-3.5" aria-hidden="true" />
                  <span>Chọn ảnh / tệp bằng chứng</span>
                </label>
                {evidenceFiles.length === 0 && (
                  <span className="text-xs text-slate-500">
                    Chưa chọn tệp nào (PNG, JPG hoặc PDF)
                  </span>
                )}
              </div>
              {evidenceFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {evidenceFiles.map((file, index) => (
                    <span
                      key={`${file.name}:${file.size}:${index}`}
                      className="inline-flex max-w-52 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900"
                    >
                      <span className="truncate">{file.name}</span>
                      <button
                        type="button"
                        disabled={submitting}
                        aria-label={`Xóa bằng chứng ${file.name}`}
                        onClick={() =>
                          onEvidenceFilesChange(
                            evidenceFiles.filter((_, pos) => pos !== index),
                          )
                        }
                        className="text-blue-700 hover:text-blue-950 cursor-pointer"
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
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

          <div
            className={
              isPage
                ? 'mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4'
                : 'shrink-0 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5'
            }
          >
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
              {submitting ? 'Đang gửi phản ánh…' : 'Gửi phản ánh'}
            </Button>
          </div>
        </form>
  );

  if (isPage) {
    return (
      <div className="space-y-4">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-rose-600">
            Bảo vệ quyền lợi hộ gia đình
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Tạo Phiếu Phản Ánh Dịch Vụ Y Tế
          </h2>
        </div>
        {formEl}
      </div>
    );
  }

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
            Tạo Phiếu Phản Ánh Dịch Vụ Y Tế
          </DialogTitle>
        </DialogHeader>
        {formEl}
      </DialogContent>
    </Dialog>
  );
}
