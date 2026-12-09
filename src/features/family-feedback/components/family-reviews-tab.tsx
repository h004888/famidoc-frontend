'use client';

import { Eye, Pencil, RefreshCw } from 'lucide-react';
import type { DoctorEncounterReview } from './family-feedback.utils';

interface FamilyReviewsTabProps {
  encounters: DoctorEncounterReview[];
  encountersLoading: boolean;
  onOpenReview: (enc: DoctorEncounterReview, mode?: 'view' | 'edit') => void;
}

export function FamilyReviewsTab({
  encounters,
  encountersLoading,
  onOpenReview,
}: FamilyReviewsTabProps) {
  const reviewedEncounters = encounters.filter(
    (e) => e.status === 'reviewed' && typeof e.overallRating === 'number',
  );
  const averageRatingLabel =
    reviewedEncounters.length > 0
      ? `${(
          reviewedEncounters.reduce(
            (sum, e) => sum + (e.overallRating ?? 0),
            0,
          ) / reviewedEncounters.length
        ).toFixed(1)} / 5.0`
      : '— / 5.0';
  const satisfactionRateLabel =
    reviewedEncounters.length > 0
      ? `${Math.round(
          (reviewedEncounters.filter((e) => (e.overallRating ?? 0) >= 4)
            .length /
            reviewedEncounters.length) *
            100,
        )}%`
      : '—';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-200">
            <span
              className="material-symbols-outlined text-2xl"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              star
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold tabular-nums text-slate-900">
              {averageRatingLabel}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Điểm hài lòng trung bình toàn hộ
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#2E37A4] flex items-center justify-center shrink-0 border border-blue-200">
            <span className="material-symbols-outlined text-2xl">
              medical_services
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold tabular-nums text-slate-900">
              {reviewedEncounters.length} / {encounters.length}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Lượt khám đã gửi phản hồi
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
            <span className="material-symbols-outlined text-2xl">verified</span>
          </div>
          <div>
            <div className="text-2xl font-bold tabular-nums text-slate-900">
              {satisfactionRateLabel}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Lượt khám đạt hài lòng (≥ 4 sao)
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#2E37A4]">
            clinical_notes
          </span>
          <span>Lịch Sử Ca Khám Của Hộ Gia Đình</span>
        </h2>

        <div className="space-y-3">
          {encountersLoading ? (
            <div
              role="status"
              className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-600"
            >
              <RefreshCw
                className="size-4 animate-spin text-primary"
                aria-hidden="true"
              />
              <span>Đang tải lịch sử ca khám của gia đình…</span>
            </div>
          ) : encounters.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center space-y-1.5">
              <div className="text-sm font-semibold text-slate-800">
                Chưa có ca khám hoàn tất nào để đánh giá.
              </div>
              <p className="text-xs text-slate-500">
                Sau khi bác sĩ hoàn thành buổi khám tại nhà hoặc tư vấn video,
                ca khám sẽ xuất hiện tại đây để gia đình đánh giá.
              </p>
            </div>
          ) : (
            encounters.map((enc) => (
              <div
                key={enc.id}
                className="bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-slate-300 transition-all shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0">
                  {enc.doctorAvatar ? (
                    <img
                      src={enc.doctorAvatar}
                      alt={enc.doctorName}
                      className="w-12 h-12 rounded-xl object-cover ring-1 ring-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#2E37A4] ring-1 ring-blue-200/70 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-2xl">
                        stethoscope
                      </span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm sm:text-base">
                        {enc.doctorName}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-600 font-medium">
                        {enc.hospital}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          enc.encounterType === 'home_visit'
                            ? 'bg-blue-50 text-[#2E37A4] border border-blue-200/80'
                            : 'bg-teal-50 text-teal-700 border border-teal-200/80'
                        }`}
                      >
                        {enc.encounterType === 'home_visit'
                          ? 'Khám tại nhà'
                          : 'Tư vấn Video'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-3">
                      <span className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px] text-slate-400">
                          person
                        </span>
                        <span>
                          Thành viên: <strong>{enc.memberTreated}</strong>
                        </span>
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1 tabular-nums">
                        <span className="material-symbols-outlined text-[15px] text-slate-400">
                          calendar_today
                        </span>
                        <span>Ngày khám: {enc.encounterDate}</span>
                      </span>
                    </div>

                    {enc.status === 'reviewed' && enc.reviewComment && (
                      <div className="mt-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-700 italic">
                        &quot;{enc.reviewComment}&quot;
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end md:self-center">
                  {enc.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => onOpenReview(enc, 'edit')}
                      className="px-4 py-2 bg-[#2E37A4] hover:bg-[#222982] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        rate_review
                      </span>
                      <span>Đánh giá ca khám</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <div
                        className="flex items-center text-amber-500"
                        aria-label={`${enc.overallRating ?? 0} trên 5 sao`}
                      >
                        {[1, 2, 3, 4, 5].map((star) => {
                          const filled = star <= (enc.overallRating ?? 0);
                          return (
                            <span
                              key={star}
                              style={
                                filled
                                  ? { fontVariationSettings: "'FILL' 1" }
                                  : undefined
                              }
                              className={`material-symbols-outlined text-[18px] ${
                                filled ? 'text-amber-400' : 'text-slate-200'
                              }`}
                            >
                              star
                            </span>
                          );
                        })}
                        <span className="ml-1.5 text-xs font-bold tabular-nums text-slate-700">
                          {enc.overallRating ?? 0}/5
                        </span>
                      </div>
                      <div className="ml-1 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenReview(enc, 'view')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>Xem</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenReview(enc, 'edit')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#2E37A4]/25 bg-blue-50/70 px-2.5 py-1.5 text-xs font-semibold text-[#2E37A4] hover:bg-blue-100/80 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sửa</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
