'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { encountersApi, type EncounterItem } from '@/lib/api';
import { reviewsApi } from '@/lib/api/reviews.api';

export interface FamilyVisitConfirmModalProps {
  open: boolean;
  mode: 'ARRIVED' | 'NO_SHOW' | 'REVIEW';
  encounter: EncounterItem | null;
  onClose: () => void;
  onCompleted: (result: {
    action: 'ARRIVED' | 'NO_SHOW' | 'REVIEWED';
    reviewed?: boolean;
  }) => void;
}

const NO_SHOW_OPTIONS = [
  'Đã quá giờ hẹn, bác sĩ không đến',
  'Bác sĩ gọi báo bận sát giờ',
  'Lý do khác',
] as const;

const RATING_LABELS: Record<number, string> = {
  1: '1/5 - Chưa hài lòng',
  2: '2/5 - Tạm được',
  3: '3/5 - Bình thường',
  4: '4/5 - Hài lòng',
  5: '5/5 - Rất hài lòng',
};

export function FamilyVisitConfirmModal({
  open,
  mode,
  encounter,
  onClose,
  onCompleted,
}: FamilyVisitConfirmModalProps) {
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [noShowOption, setNoShowOption] = useState<string>(NO_SHOW_OPTIONS[0]);
  const [noShowDetail, setNoShowDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setRating(5);
    setComment('');
    setNoShowOption(NO_SHOW_OPTIONS[0]);
    setNoShowDetail('');
    setError('');
  }, [open, mode, encounter?.id]);

  if (!encounter) return null;

  const handleDismiss = () => {
    if (submitting) return;
    onClose();
  };

  const handleConfirmArrivalStep = async () => {
    setSubmitting(true);
    setError('');
    try {
      await encountersApi.confirmArrival(encounter.id);
      onCompleted({ action: 'ARRIVED', reviewed: false });
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể gửi xác nhận. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReviewStep = async () => {
    setSubmitting(true);
    setError('');
    try {
      if (encounter.doctorId) {
        const trimmedComment = comment.trim();
        await reviewsApi.submitDoctorReview({
          encounterId: encounter.id,
          ratingStars: rating,
          ...(trimmedComment ? { reviewComment: trimmedComment } : {}),
        });
      }
      onCompleted({
        action: mode === 'REVIEW' ? 'REVIEWED' : 'ARRIVED',
        reviewed: true,
      });
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể gửi đánh giá. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitNoShow = async () => {
    setSubmitting(true);
    setError('');
    const detail = noShowDetail.trim();
    const description = detail ? `${noShowOption} — ${detail}` : noShowOption;
    try {
      await reviewsApi.submitComplaint({
        contractId: encounter.contractId,
        encounterId: encounter.id,
        category: 'DOCTOR_ABSENT',
        description,
      });
      onCompleted({ action: 'NO_SHOW' });
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể gửi báo cáo sự cố. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderReviewForm = () => (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-sm font-medium text-slate-900">
          Gia đình thấy buổi khám thế nào?
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <Button
              key={star}
              type="button"
              size="sm"
              variant={rating >= star ? 'default' : 'outline'}
              aria-label={`${star} sao`}
              aria-pressed={rating === star}
              disabled={submitting}
              onClick={() => setRating(star)}
            >
              <Star className="h-4 w-4" />
            </Button>
          ))}
          <span className="ml-1 text-sm font-medium text-slate-700">
            {RATING_LABELS[rating]}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="family-review-comment">Lời nhắn thêm (không bắt buộc)</Label>
        <Textarea
          id="family-review-comment"
          rows={3}
          disabled={submitting}
          placeholder="Bác sĩ khám kỹ, hướng dẫn uống thuốc dễ hiểu..."
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button type="button" variant="outline" disabled={submitting} onClick={handleDismiss}>
          Để sau, đóng lại
        </Button>
        <Button type="button" disabled={submitting} onClick={handleSubmitReviewStep}>
          Gửi đánh giá
        </Button>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleDismiss()}>
      <DialogContent className="sm:max-w-lg">
        {mode === 'ARRIVED' ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Xác nhận bác sĩ đến thăm khám
              </DialogTitle>
              <DialogDescription>
                Xác nhận bác sĩ đã có mặt tại nhà để mở khóa Sổ khám sức khỏe gia đình.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-sm text-emerald-900">
                Hệ thống sẽ ghi nhận bác sĩ CÓ ĐẾN khám và mở khóa Sổ khám cho bác sĩ. Hồ sơ khám
                &amp; đơn thuốc sẽ hiển thị sau khi bác sĩ hoàn tất buổi khám.
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
                  Hủy
                </Button>
                <Button type="button" disabled={submitting} onClick={handleConfirmArrivalStep}>
                  Xác nhận bác sĩ đã đến
                </Button>
              </div>
            </div>
          </>
        ) : mode === 'REVIEW' ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg">
                <Star className="h-5 w-5 text-amber-500" />
                Đánh giá bác sĩ sau buổi khám
              </DialogTitle>
              <DialogDescription>
                Chia sẻ trải nghiệm của gia đình để giúp nâng cao chất lượng chăm sóc.
              </DialogDescription>
            </DialogHeader>

            {renderReviewForm()}
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg text-red-700">
                <AlertTriangle className="h-5 w-5" />
                Báo sự cố: Bác sĩ không đến khám
              </DialogTitle>
              <DialogDescription>
                Thông tin sẽ chuyển ngay tới bộ phận Vận hành để kiểm tra với cả hai bên.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs sm:grid-cols-2">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    Gia đình khiếu nại
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {encounter.contract?.familyUnit?.representativeUser?.fullName ||
                      encounter.contract?.familyRepresentativeName ||
                      encounter.contract?.careGroupName ||
                      'Đại diện hộ gia đình'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    Bác sĩ phụ trách (thuộc CSYT)
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {encounter.doctor?.doctorName ||
                      encounter.doctor?.user?.name ||
                      'Bác sĩ phụ trách'}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Thuộc: {encounter.doctor?.facility?.facilityName || 'Cơ sở y tế phụ trách'}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Lưu ý: Ca khám sẽ tạm khóa để Vận hành liên hệ xác minh với cả hai bên và không hiện
                mục đánh giá sao thông thường.
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-slate-900">
                  Chọn tình huống đúng nhất:
                </legend>
                {NO_SHOW_OPTIONS.map((option) => (
                  <label
                    key={option}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 p-2.5 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="radio"
                      name="no-show-option"
                      value={option}
                      checked={noShowOption === option}
                      disabled={submitting}
                      onChange={() => setNoShowOption(option)}
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </fieldset>

              <div className="space-y-1.5">
                <Label htmlFor="family-noshow-detail">Ghi thêm chi tiết (nếu có)</Label>
                <Textarea
                  id="family-noshow-detail"
                  rows={3}
                  disabled={submitting}
                  placeholder="Ví dụ: Gia đình đợi đến 15:00 không thấy bác sĩ..."
                  value={noShowDetail}
                  onChange={(e) => setNoShowDetail(e.target.value)}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
                  Quay lại
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={submitting}
                  onClick={handleSubmitNoShow}
                >
                  Gửi báo cáo sự cố
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
