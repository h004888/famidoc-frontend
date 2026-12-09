'use client';

import React from 'react';
import type { DoctorEncounterReview } from './family-feedback.utils';

interface DoctorReviewModalProps {
  encounter: DoctorEncounterReview | null;
  mode?: 'view' | 'edit';
  onSwitchToEdit?: () => void;
  ratingOverall: number;
  ratingExpertise: number;
  ratingManner: number;
  ratingPunctuality: number;
  reviewComment: string;
  submitting?: boolean;
  submitError?: string;
  onChangeOverall: (value: number) => void;
  onChangeExpertise: (value: number) => void;
  onChangeManner: (value: number) => void;
  onChangePunctuality: (value: number) => void;
  onChangeComment: (value: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function DoctorReviewModal({
  encounter,
  mode = 'edit',
  onSwitchToEdit,
  ratingOverall,
  ratingExpertise,
  ratingManner,
  ratingPunctuality,
  reviewComment,
  submitting = false,
  submitError = '',
  onChangeOverall,
  onChangeExpertise,
  onChangeManner,
  onChangePunctuality,
  onChangeComment,
  onClose,
  onSubmit,
}: DoctorReviewModalProps) {
  if (!encounter) return null;

  const isViewOnly = mode === 'view';

  const subCriteria = [
    {
      label: '1. Chuyên môn chẩn đoán & tư vấn:',
      value: ratingExpertise,
      onChange: onChangeExpertise,
    },
    {
      label: '2. Thái độ tận tâm, lắng nghe:',
      value: ratingManner,
      onChange: onChangeManner,
    },
    {
      label: '3. Đúng giờ & tác phong chuẩn mực:',
      value: ratingPunctuality,
      onChange: onChangePunctuality,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden my-auto animate-fade-in text-slate-900">
        <div className="p-5 bg-gradient-to-r from-[#2E37A4] to-[#3d47c2] text-white flex items-center justify-between">
          <div>
            <div className="text-xs text-blue-200 font-semibold uppercase">
              Chất Lượng Chuyên Môn &amp; Y Đức
            </div>
            <h3 className="text-base sm:text-lg font-bold mt-0.5">
              {isViewOnly
                ? `Chi Tiết Đánh Giá: ${encounter.doctorName}`
                : encounter.status === 'reviewed'
                  ? `Chỉnh Sửa Đánh Giá: ${encounter.doctorName}`
                  : `Đánh Giá Bác Sĩ: ${encounter.doctorName}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            if (isViewOnly) {
              e.preventDefault();
              return;
            }
            onSubmit(e);
          }}
          className="p-6 space-y-5 text-xs"
        >
          {submitError && !isViewOnly && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {submitError}
            </div>
          )}
          <div className="text-center space-y-2 pb-4 border-b border-slate-100">
            <label className="block text-xs font-semibold text-slate-700">
              Mức độ hài lòng chung của gia đình về ca khám:
            </label>
            <div className="flex items-center justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) =>
                isViewOnly ? (
                  <span
                    key={star}
                    style={
                      star <= ratingOverall
                        ? { fontVariationSettings: "'FILL' 1" }
                        : undefined
                    }
                    className={`material-symbols-outlined text-3xl p-1 ${
                      star <= ratingOverall
                        ? 'text-amber-400'
                        : 'text-slate-200'
                    }`}
                  >
                    star
                  </span>
                ) : (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Chọn ${star} sao chung`}
                    onClick={() => onChangeOverall(star)}
                    className="p-1 hover:scale-110 transition-transform cursor-pointer"
                  >
                    <span
                      style={
                        star <= ratingOverall
                          ? { fontVariationSettings: "'FILL' 1" }
                          : undefined
                      }
                      className={`material-symbols-outlined text-3xl ${
                        star <= ratingOverall
                          ? 'text-amber-400'
                          : 'text-slate-200'
                      }`}
                    >
                      star
                    </span>
                  </button>
                ),
              )}
            </div>
            <span className="text-xs font-bold text-amber-600 block">
              {ratingOverall === 5
                ? 'Rất hài lòng (5/5 sao)'
                : ratingOverall === 4
                  ? 'Hài lòng (4/5 sao)'
                  : ratingOverall === 3
                    ? 'Bình thường (3/5 sao)'
                    : 'Chưa đạt kỳ vọng'}
            </span>
          </div>

          <div className="space-y-3">
            {subCriteria.map((criterion) => (
              <div
                key={criterion.label}
                className="flex items-center justify-between gap-2"
              >
                <span className="font-semibold text-slate-700">
                  {criterion.label}
                </span>
                <div className="flex items-center gap-1 text-amber-400 shrink-0">
                  {[1, 2, 3, 4, 5].map((s) =>
                    isViewOnly ? (
                      <span
                        key={s}
                        style={
                          s <= criterion.value
                            ? { fontVariationSettings: "'FILL' 1" }
                            : undefined
                        }
                        className={`material-symbols-outlined text-[18px] ${
                          s <= criterion.value
                            ? 'text-amber-400'
                            : 'text-slate-200'
                        }`}
                      >
                        star
                      </span>
                    ) : (
                      <button
                        key={s}
                        type="button"
                        onClick={() => criterion.onChange(s)}
                        className="cursor-pointer"
                      >
                        <span
                          style={
                            s <= criterion.value
                              ? { fontVariationSettings: "'FILL' 1" }
                              : undefined
                          }
                          className={`material-symbols-outlined text-[18px] ${
                            s <= criterion.value
                              ? 'text-amber-400'
                              : 'text-slate-200'
                          }`}
                        >
                          star
                        </span>
                      </button>
                    ),
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {isViewOnly
                ? 'Nhận xét của gia đình:'
                : 'Nhận xét đóng góp ý kiến cho bác sĩ (tùy chọn):'}
            </label>
            {isViewOnly ? (
              <div className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 whitespace-pre-wrap break-words leading-relaxed min-h-[72px]">
                {reviewComment.trim() || 'Chưa có nhận xét chi tiết.'}
              </div>
            ) : (
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => onChangeComment(e.target.value)}
                placeholder="Ví dụ: Bác sĩ đến đúng giờ, khám kỹ và hướng dẫn bài tập phục hồi chức năng rất dễ hiểu..."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:border-[#2E37A4] outline-none"
              />
            )}
          </div>

          <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer disabled:opacity-50"
            >
              Đóng
            </button>
            {!isViewOnly && (
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-[#2E37A4] hover:bg-[#222982] text-white font-semibold shadow-xs cursor-pointer disabled:opacity-50"
              >
                {submitting
                  ? 'Đang lưu...'
                  : encounter.status === 'reviewed'
                    ? 'Cập nhật đánh giá'
                    : 'Gửi đánh giá'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
