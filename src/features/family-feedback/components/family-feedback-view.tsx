'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useFamilySubscriptionGate } from '@/components/layout/family-subscription-gate';
import { toast } from 'sonner';
import {
  encountersApi,
  reviewsApi,
  supportCasesApi,
  type ComplaintItem,
  type ComplaintStatus,
  type SupportCaseSummary,
} from '@/lib/api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import { DoctorReviewModal } from './doctor-review-modal';
import { FamilyComplaintsTab } from './family-complaints-tab';
import type { DoctorEncounterReview } from './family-feedback.utils';
import { FamilyReviewsTab } from './family-reviews-tab';

export type { DoctorEncounterReview };

export function FamilyFeedbackView() {
  const searchParams = useSearchParams();
  const { hasProvider: hasGateProvider, isLoadingGate, selectedContractId } =
    useFamilySubscriptionGate();
  const router = useRouter();
  const requestedCaseId = searchParams?.get('supportCaseId')?.trim();
  const requestedComplaintId = searchParams?.get('complaintId')?.trim() || '';
  const requestedTab = searchParams?.get('tab')?.trim();
  const [activeTab, setActiveTab] = useState<
    'reviews' | 'disputes' | 'doctor_reports'
  >(() =>
    requestedTab === 'doctor_reports'
      ? 'doctor_reports'
      : requestedTab === 'disputes' || Boolean(requestedComplaintId)
        ? 'disputes'
        : 'reviews',
  );
  const [encounters, setEncounters] = useState<DoctorEncounterReview[]>([]);
  const [encountersLoading, setEncountersLoading] = useState(true);

  useEffect(() => {
    if (hasGateProvider && isLoadingGate) return;
    let active = true;
    const req = encountersApi?.getFamilyTimetable?.({
      ...(selectedContractId ? { contractId: selectedContractId } : {}),
      pageSize: 50,
    });
    if (!req || typeof req.then !== 'function') {
      setEncountersLoading(false);
      return;
    }
    req
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const completed = list.filter((e) => e.encounterStatus === 'COMPLETED');
        setEncounters(
          completed.map((e) => ({
            id: e.id,
            encounterDate: e.scheduledDate ? e.scheduledDate.slice(0, 10) : '',
            encounterType:
              e.encounterType === 'TELEHEALTH' ? 'telehealth' : 'home_visit',
            doctorName: e.doctor?.doctorName || 'Bác sĩ phụ trách',
            doctorAvatar: '',
            hospital:
              e.doctor?.facility?.facilityName || 'Cơ sở y tế đối tác',
            memberTreated: e.patient?.fullName || 'Thành viên gia đình',
            status: e.doctorReview ? 'reviewed' : 'pending',
            ...(e.doctorReview
              ? {
                  overallRating: e.doctorReview.ratingStars,
                  reviewComment: e.doctorReview.reviewComment ?? '',
                  reviewedAt: e.doctorReview.createdAt,
                }
              : {}),
          })),
        );
      })
      .catch(() => {
        if (active) setEncounters([]);
      })
      .finally(() => {
        if (active) setEncountersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasGateProvider, isLoadingGate, selectedContractId]);

  // Dữ liệu thật cho Hợp đồng & Phản ánh của gia đình
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [complaintsTotal, setComplaintsTotal] = useState(0);
  const [complaintsPage, setComplaintsPage] = useState(1);
  const [complaintsStatus, setComplaintsStatus] = useState<
    ComplaintStatus | ''
  >('');
  const [complaintsLoading, setComplaintsLoading] = useState(true);
  const [complaintsError, setComplaintsError] = useState('');

  // Hồ sơ xem xét lại / câu hỏi gắn theo phản ánh
  const [complaintSupportCases, setComplaintSupportCases] = useState<
    SupportCaseSummary[]
  >([]);

  // Modal Review State
  const [selectedEncounterForReview, setSelectedEncounterForReview] =
    useState<DoctorEncounterReview | null>(null);
  const [reviewModalMode, setReviewModalMode] = useState<'view' | 'edit'>('edit');
  const [ratingOverall, setRatingOverall] = useState<number>(5);
  const [ratingExpertise, setRatingExpertise] = useState<number>(5);
  const [ratingManner, setRatingManner] = useState<number>(5);
  const [ratingPunctuality, setRatingPunctuality] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewSubmitting, setReviewSubmitting] = useState<boolean>(false);
  const [reviewSubmitError, setReviewSubmitError] = useState<string>('');

  // Đổi hợp đồng ở gate: đồng bộ hợp đồng phản ánh và quay về trang 1 để không giữ trang của hợp đồng cũ.
  useEffect(() => {
    if (!selectedContractId) return;
    setComplaintsPage(1);
  }, [selectedContractId]);

  const loadComplaintSupportCases = useCallback(async () => {
    try {
      const pageData = await supportCasesApi.list({
        type: 'COMPLAINT',
        limit: 50,
      });
      const items = pageData.items ?? [];
      setComplaintSupportCases(
        selectedContractId
          ? items.filter((item) => item.contractId === selectedContractId)
          : items,
      );
    } catch {
      // Không chặn hiển thị danh sách phản ánh chính nếu phần hồ sơ bổ sung chưa tải được
    }
  }, [selectedContractId]);

  const loadComplaints = useCallback(
    async (page: number, status: ComplaintStatus | '') => {
      setComplaintsLoading(true);
      setComplaintsError('');
      try {
        const [result] = await Promise.all([
          reviewsApi.listComplaints({
            page,
            limit: 20,
            status: status || undefined,
            ...(selectedContractId ? { contractId: selectedContractId } : {}),
          }),
          loadComplaintSupportCases(),
        ]);
        setComplaints(result.items ?? []);
        setComplaintsTotal(result.total ?? 0);
      } catch (cause) {
        setComplaintsError(
          extractErrorMessage(
            cause,
            'Không thể tải danh sách phản ánh của hộ gia đình.',
          ),
        );
      } finally {
        setComplaintsLoading(false);
      }
    },
    [loadComplaintSupportCases, selectedContractId],
  );

  useEffect(() => {
    if (hasGateProvider && isLoadingGate) return;
    void loadComplaints(complaintsPage, complaintsStatus);
  }, [hasGateProvider, isLoadingGate, complaintsPage, complaintsStatus, loadComplaints]);

  const openComplaintDetail = useCallback(
    (complaintId: string) => {
      router.push(`/family/feedback/complaints/${encodeURIComponent(complaintId)}`);
    },
    [router],
  );

  // Link cũ /family/feedback?complaintId=... và ?supportCaseId=... chuyển sang trang chi tiết riêng.
  useEffect(() => {
    if (requestedCaseId) return;
    if (requestedComplaintId) openComplaintDetail(requestedComplaintId);
  }, [openComplaintDetail, requestedCaseId, requestedComplaintId]);

  useEffect(() => {
    if (!requestedCaseId) return;
    let active = true;
    supportCasesApi
      .detail(requestedCaseId)
      .then((detail) => {
        if (!active) return;
        if (detail.caseType === 'PAYMENT_ISSUE' || !detail.complaintId) {
          toast.error('Không tìm thấy hồ sơ hỗ trợ phản ánh.');
          return;
        }
        router.replace(
          `/family/feedback/complaints/${encodeURIComponent(detail.complaintId)}?supportCaseId=${encodeURIComponent(detail.id)}`,
        );
      })
      .catch((cause) => {
        if (active) {
          toast.error(
            extractErrorMessage(cause, 'Không mở được hồ sơ từ thông báo.'),
          );
        }
      });
    return () => {
      active = false;
    };
  }, [requestedCaseId, router]);

  const handleOpenReview = (
    enc: DoctorEncounterReview,
    mode?: 'view' | 'edit',
  ) => {
    const baseRating = enc.overallRating ?? 5;
    setSelectedEncounterForReview(enc);
    setReviewModalMode(mode ?? (enc.status === 'reviewed' ? 'view' : 'edit'));
    setRatingOverall(baseRating);
    setRatingExpertise(enc.expertiseRating ?? baseRating);
    setRatingManner(enc.mannerRating ?? baseRating);
    setRatingPunctuality(enc.punctualityRating ?? baseRating);
    setReviewComment(enc.reviewComment || '');
    setReviewSubmitError('');
  };

  const handleChangeOverall = (value: number) => {
    setRatingOverall(value);
    setRatingExpertise(value);
    setRatingManner(value);
    setRatingPunctuality(value);
  };

  const handleChangeExpertise = (value: number) => {
    setRatingExpertise(value);
    setRatingOverall(Math.round((value + ratingManner + ratingPunctuality) / 3));
  };

  const handleChangeManner = (value: number) => {
    setRatingManner(value);
    setRatingOverall(Math.round((ratingExpertise + value + ratingPunctuality) / 3));
  };

  const handleChangePunctuality = (value: number) => {
    setRatingPunctuality(value);
    setRatingOverall(Math.round((ratingExpertise + ratingManner + value) / 3));
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEncounterForReview || reviewSubmitting) return;
    setReviewSubmitError('');
    setReviewSubmitting(true);

    const finalComment =
      reviewComment.trim() ||
      'Dịch vụ chu đáo, bác sĩ chuyên môn vững vàng.';
    const isEditing = selectedEncounterForReview.status === 'reviewed';

    try {
      if (isEditing) {
        await reviewsApi.updateDoctorReview(selectedEncounterForReview.id, {
          ratingStars: ratingOverall,
          reviewComment: finalComment,
        });
      } else {
        await reviewsApi.submitDoctorReview({
          encounterId: selectedEncounterForReview.id,
          ratingStars: ratingOverall,
          reviewComment: finalComment,
        });
      }

      setEncounters((prev) =>
        prev.map((enc) =>
          enc.id === selectedEncounterForReview.id
            ? {
                ...enc,
                status: 'reviewed',
                overallRating: ratingOverall,
                expertiseRating: ratingExpertise,
                mannerRating: ratingManner,
                punctualityRating: ratingPunctuality,
                reviewComment: finalComment,
                reviewedAt: new Date().toLocaleString('vi-VN'),
              }
            : enc,
        ),
      );

      setSelectedEncounterForReview(null);
      toast.success(
        isEditing
          ? 'Đã cập nhật đánh giá bác sĩ thành công.'
          : 'Cảm ơn quý gia đình! Đánh giá chất lượng bác sĩ đã được ghi nhận vào hồ sơ SLA.',
      );
    } catch (cause) {
      const msg = extractErrorMessage(
        cause,
        'Không lưu được đánh giá bác sĩ. Vui lòng thử lại.',
      );
      setReviewSubmitError(msg);
      toast.error(msg);
    } finally {
      setReviewSubmitting(false);
    }
  };

  const doctorComplaints = complaints.filter(
    (item) => item.complainantUser?.role === 'DOCTOR',
  );
  const pendingDoctorComplaints = doctorComplaints.filter(
    (item) => item.status === 'INVESTIGATING' && !item.familyRespondedAt,
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans antialiased">
      <div className="w-full max-w-7xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8 space-y-8">
        <header className="space-y-4">
          <nav className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <Link
              href="/family"
              className="hover:text-[#2E37A4] transition-colors"
            >
              Bảng Sức Khỏe Gia Đình
            </Link>
            <span>/</span>
            <span className="text-slate-800 font-semibold">
              Đánh Giá &amp; Phản Ánh
            </span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Tiếp nhận &amp; Theo dõi minh bạch 4 bước</span>
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                Đánh Giá Bác Sĩ &amp; Trung Tâm Phản Ánh Dịch Vụ
              </h1>

              <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                Đánh giá trải nghiệm sau mỗi ca khám, gửi phản ánh sự cố và theo
                dõi trực tiếp biên bản xác minh từ Cơ sở y tế cùng kết quả giải
                quyết chính thức của Admin FamiDoc.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-3 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('reviews')}
              className={`pb-3 px-1 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
                activeTab === 'reviews'
                  ? 'border-[#2E37A4] text-[#2E37A4]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span className="material-symbols-outlined text-[19px]">
                hotel_class
              </span>
              <span>Đánh Giá Bác Sĩ Sau Ca Khám ({encounters.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('disputes')}
              className={`pb-3 px-1 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
                activeTab === 'disputes'
                  ? 'border-[#2E37A4] text-[#2E37A4]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span className="material-symbols-outlined text-[19px]">
                gavel
              </span>
              <span>Phản Ánh &amp; Sự Cố Dịch Vụ ({complaintsTotal})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('doctor_reports')}
              className={`pb-3 px-1 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
                activeTab === 'doctor_reports'
                  ? 'border-rose-600 text-rose-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span className="material-symbols-outlined text-[19px]">
                rate_review
              </span>
              <span>Phản Ánh Từ Bác Sĩ &amp; Giải Trình ({doctorComplaints.length})</span>
              {pendingDoctorComplaints.length > 0 && (
                <span className="inline-flex items-center rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  {pendingDoctorComplaints.length} cần giải trình
                </span>
              )}
            </button>
          </div>

          {pendingDoctorComplaints.length > 0 && (
            <div
              role="status"
              className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-0.5 text-xs sm:text-sm text-rose-950">
                <p className="font-bold">
                  Bạn có {pendingDoctorComplaints.length} phản ánh từ Bác sĩ đang chờ gia đình gửi giải trình
                </p>
                <p className="text-xs text-rose-800">
                  Bấm nút bên cạnh để xem chi tiết nội dung bác sĩ phản ánh và gửi giải trình kèm ảnh bằng chứng trực tiếp cho Ban quản trị.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  openComplaintDetail(pendingDoctorComplaints[0].id);
                }}
                className="shrink-0 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors cursor-pointer"
              >
                Xem &amp; Gửi giải trình ngay
              </button>
            </div>
          )}
        </header>

        {activeTab === 'reviews' && (
          <FamilyReviewsTab
            encounters={encounters}
            encountersLoading={encountersLoading}
            onOpenReview={handleOpenReview}
          />
        )}

        {(activeTab === 'disputes' || activeTab === 'doctor_reports') && (
          <FamilyComplaintsTab
            complaints={
              activeTab === 'doctor_reports' ? doctorComplaints : complaints
            }
            complaintsTotal={
              activeTab === 'doctor_reports'
                ? doctorComplaints.length
                : complaintsTotal
            }
            complaintsPage={complaintsPage}
            complaintsStatus={complaintsStatus}
            complaintsLoading={complaintsLoading}
            complaintsError={complaintsError}
            complaintSupportCases={complaintSupportCases}
            mode={activeTab === 'doctor_reports' ? 'doctor_reports' : 'all'}
            onStatusChange={setComplaintsStatus}
            onPageChange={setComplaintsPage}
            onRefresh={() =>
              void loadComplaints(complaintsPage, complaintsStatus)
            }
            onOpenCreateModal={() =>
              router.push(
                selectedContractId
                  ? `/family/feedback/complaints/new?contractId=${encodeURIComponent(selectedContractId)}`
                  : '/family/feedback/complaints/new',
              )
            }
            onOpenDetail={(id) => openComplaintDetail(id)}
          />
        )}
      </div>

      <DoctorReviewModal
        encounter={selectedEncounterForReview}
        mode={reviewModalMode}
        onSwitchToEdit={() => setReviewModalMode('edit')}
        ratingOverall={ratingOverall}
        ratingExpertise={ratingExpertise}
        ratingManner={ratingManner}
        ratingPunctuality={ratingPunctuality}
        reviewComment={reviewComment}
        submitting={reviewSubmitting}
        submitError={reviewSubmitError}
        onChangeOverall={handleChangeOverall}
        onChangeExpertise={handleChangeExpertise}
        onChangeManner={handleChangeManner}
        onChangePunctuality={handleChangePunctuality}
        onChangeComment={setReviewComment}
        onClose={() => {
          setSelectedEncounterForReview(null);
          setReviewSubmitError('');
        }}
        onSubmit={handleSubmitReview}
      />
    </div>
  );
}
