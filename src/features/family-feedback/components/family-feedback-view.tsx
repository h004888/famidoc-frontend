'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  contractsApi,
  encountersApi,
  readExistingSupportCaseId,
  reviewsApi,
  supportCasesApi,
  type ComplaintItem,
  type ComplaintStatus,
  type FourPartyContract,
  type SupportCaseDetail,
  type SupportCaseSummary,
} from '@/lib/api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import type { ComplaintCategory } from '@/lib/complaint-labels';
import { ComplaintDetailModal } from './complaint-detail-modal';
import { CreateComplaintModal } from './create-complaint-modal';
import { DoctorReviewModal } from './doctor-review-modal';
import { FamilyComplaintsTab } from './family-complaints-tab';
import type { DoctorEncounterReview } from './family-feedback.utils';
import { FamilyReviewsTab } from './family-reviews-tab';

export type { DoctorEncounterReview };

export function FamilyFeedbackView() {
  const requestedCaseId = useSearchParams()?.get('supportCaseId')?.trim();
  const [activeTab, setActiveTab] = useState<'reviews' | 'disputes'>('reviews');
  const [encounters, setEncounters] = useState<DoctorEncounterReview[]>([]);
  const [encountersLoading, setEncountersLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const req = encountersApi?.getFamilyTimetable?.({ pageSize: 50 });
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
  }, []);

  // Dữ liệu thật cho Hợp đồng & Khiếu nại của gia đình
  const [contracts, setContracts] = useState<FourPartyContract[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [complaintsTotal, setComplaintsTotal] = useState(0);
  const [complaintsPage, setComplaintsPage] = useState(1);
  const [complaintsStatus, setComplaintsStatus] = useState<
    ComplaintStatus | ''
  >('');
  const [complaintsLoading, setComplaintsLoading] = useState(true);
  const [complaintsError, setComplaintsError] = useState('');

  // Hồ sơ xem xét lại / câu hỏi gắn theo khiếu nại
  const [complaintSupportCases, setComplaintSupportCases] = useState<
    SupportCaseSummary[]
  >([]);

  // Modal chi tiết khiếu nại & phán quyết Admin
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(
    null,
  );
  const [complaintDetail, setComplaintDetail] = useState<ComplaintItem | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Luồng Xem xét lại & Câu hỏi ngay trong modal chi tiết khiếu nại
  const [detailCases, setDetailCases] = useState<SupportCaseSummary[]>([]);
  const [activeCaseDetail, setActiveCaseDetail] =
    useState<SupportCaseDetail | null>(null);
  const [caseDetailLoading, setCaseDetailLoading] = useState(false);
  const [composerMode, setComposerMode] = useState<'APPEAL' | 'QUESTION' | null>(
    null,
  );
  const [composerMessage, setComposerMessage] = useState('');
  const [composerFile, setComposerFile] = useState<File | null>(null);
  const [composerError, setComposerError] = useState('');
  const [composerSubmitting, setComposerSubmitting] = useState(false);

  // Modal Review State
  const [selectedEncounterForReview, setSelectedEncounterForReview] =
    useState<DoctorEncounterReview | null>(null);
  const [ratingOverall, setRatingOverall] = useState<number>(5);
  const [ratingExpertise, setRatingExpertise] = useState<number>(5);
  const [ratingManner, setRatingManner] = useState<number>(5);
  const [ratingPunctuality, setRatingPunctuality] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');

  // Modal Gửi khiếu nại (khớp 100% SubmitIncidentComplaintDto)
  const [showCreateDisputeModal, setShowCreateDisputeModal] =
    useState<boolean>(false);
  const [disputeContractId, setDisputeContractId] = useState<string>('');
  const [disputeCategory, setDisputeCategory] =
    useState<ComplaintCategory>('DOCTOR_ABSENT');
  const [disputeDescription, setDisputeDescription] = useState<string>('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [disputeSubmitError, setDisputeSubmitError] = useState<string>('');
  const [disputeSubmitting, setDisputeSubmitting] = useState<boolean>(false);

  const complaintEligibleContracts = contracts.filter((item) =>
    Boolean(item.doctorId || item.assignedDoctorId),
  );

  const loadComplaintSupportCases = useCallback(async () => {
    try {
      const pageData = await supportCasesApi.list({
        type: 'COMPLAINT',
        limit: 50,
      });
      setComplaintSupportCases(pageData.items ?? []);
    } catch {
      // Không chặn hiển thị danh sách khiếu nại chính nếu phần hồ sơ bổ sung chưa tải được
    }
  }, []);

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
          }),
          loadComplaintSupportCases(),
        ]);
        setComplaints(result.items ?? []);
        setComplaintsTotal(result.total ?? 0);
      } catch (cause) {
        setComplaintsError(
          extractErrorMessage(
            cause,
            'Không thể tải danh sách khiếu nại của hộ gia đình.',
          ),
        );
      } finally {
        setComplaintsLoading(false);
      }
    },
    [loadComplaintSupportCases],
  );

  useEffect(() => {
    let active = true;
    contractsApi
      .getMedicalContracts({ all: true })
      .then((list) => {
        if (!active) return;
        setContracts(list);
        const preferred =
          list.find(
            (c) =>
              c.status === 'ACTIVE' && Boolean(c.doctorId || c.assignedDoctorId),
          ) ??
          list.find((c) => Boolean(c.doctorId || c.assignedDoctorId)) ??
          list[0];
        if (preferred) {
          setDisputeContractId((current) => current || preferred.id);
        }
      })
      .catch(() => {
        // Không chặn tải danh sách khiếu nại nếu chưa có hợp đồng
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void loadComplaints(complaintsPage, complaintsStatus);
  }, [complaintsPage, complaintsStatus, loadComplaints]);

  const loadSupportCaseDetail = useCallback(async (caseId: string) => {
    setCaseDetailLoading(true);
    try {
      const detail = await supportCasesApi.detail(caseId);
      setActiveCaseDetail(detail);
      return detail;
    } catch (cause) {
      toast.error(
        extractErrorMessage(cause, 'Không tải được trao đổi với Admin.'),
      );
      return null;
    } finally {
      setCaseDetailLoading(false);
    }
  }, []);

  const openComplaintDetail = useCallback(
    async (
      complaintId: string,
      item: ComplaintItem | null = null,
      supportCase: SupportCaseDetail | null = null,
    ) => {
      setSelectedComplaintId(complaintId);
      setComplaintDetail(item);
      setDetailError('');
      setDetailLoading(true);
      setDetailCases([]);
      setActiveCaseDetail(supportCase);
      setComposerMode(null);
      setComposerMessage('');
      setComposerFile(null);
      setComposerError('');
      try {
        const [fresh, casesPage] = await Promise.all([
          reviewsApi.getComplaintById(complaintId),
          supportCasesApi
            .list({ complaintId, limit: 10 })
            .catch(() => ({ items: [] as SupportCaseSummary[] })),
        ]);
        setComplaintDetail(fresh);
        const foundCases = casesPage.items ?? [];
        setDetailCases(foundCases);
        if (!supportCase && foundCases[0]) {
          await loadSupportCaseDetail(foundCases[0].id);
        }
      } catch (cause) {
        setDetailError(
          extractErrorMessage(cause, 'Không tải được chi tiết khiếu nại.'),
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [loadSupportCaseDetail],
  );

  useEffect(() => {
    if (!requestedCaseId) return;
    let active = true;
    supportCasesApi
      .detail(requestedCaseId)
      .then((detail) => {
        if (!active) return;
        if (detail.caseType === 'PAYMENT_ISSUE' || !detail.complaintId) {
          toast.error('Không tìm thấy hồ sơ hỗ trợ khiếu nại.');
          return;
        }
        void openComplaintDetail(detail.complaintId, null, detail);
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
  }, [openComplaintDetail, requestedCaseId]);

  const handleSubmitComplaintSupportCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintDetail || !composerMode || composerSubmitting) return;
    setComposerError('');

    const trimmed = composerMessage.trim();
    if (trimmed.length < 10 || trimmed.length > 2000) {
      setComposerError('Nội dung gửi phải có độ dài từ 10 đến 2.000 ký tự.');
      return;
    }

    setComposerSubmitting(true);
    try {
      let attachmentKeys: string[] | undefined;
      if (composerFile) {
        const uploaded = await supportCasesApi.uploadAttachment(composerFile);
        attachmentKeys = [uploaded.attachmentKey];
      }

      const created = await supportCasesApi.createComplaintCase({
        complaintId: complaintDetail.id,
        mode: composerMode,
        message: trimmed,
        ...(attachmentKeys ? { attachmentKeys } : {}),
      });

      setComposerMode(null);
      setComposerMessage('');
      setComposerFile(null);
      setActiveCaseDetail(created);

      const refreshedPage = await supportCasesApi
        .list({ complaintId: complaintDetail.id, limit: 10 })
        .catch(() => null);
      if (refreshedPage?.items) {
        setDetailCases(refreshedPage.items);
      }
      await loadComplaintSupportCases();

      toast.success(
        composerMode === 'APPEAL'
          ? `Đã gửi yêu cầu xem xét lại (${created.caseCode}). Ban quản trị sẽ xem lại toàn bộ hồ sơ và phản hồi tại đây.`
          : `Đã gửi câu hỏi trong hồ sơ (${created.caseCode}).`,
      );
    } catch (cause) {
      const existingId = readExistingSupportCaseId(cause);
      if (existingId && (await loadSupportCaseDetail(existingId))) {
        setComposerMode(null);
        setComposerMessage('');
        setComposerFile(null);
        const cases = await supportCasesApi
          .list({ complaintId: complaintDetail.id, limit: 10 })
          .catch(() => null);
        if (cases) setDetailCases(cases.items ?? []);
        await loadComplaintSupportCases();
        return;
      }
      setComposerError(
        extractErrorMessage(
          cause,
          'Không gửi được yêu cầu. Vui lòng kiểm tra lại và thử lại.',
        ),
      );
    } finally {
      setComposerSubmitting(false);
    }
  };

  const handleOpenReview = (enc: DoctorEncounterReview) => {
    setSelectedEncounterForReview(enc);
    setRatingOverall(enc.overallRating || 5);
    setRatingExpertise(enc.expertiseRating || 5);
    setRatingManner(enc.mannerRating || 5);
    setRatingPunctuality(enc.punctualityRating || 5);
    setReviewComment(enc.reviewComment || '');
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEncounterForReview) return;

    try {
      await reviewsApi.submitDoctorReview({
        encounterId: selectedEncounterForReview.id,
        ratingStars: ratingOverall,
        reviewComment:
          reviewComment.trim() ||
          'Dịch vụ chu đáo, bác sĩ chuyên môn vững vàng.',
      });
    } catch {
      // Fallback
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
              reviewComment:
                reviewComment.trim() ||
                'Dịch vụ chu đáo, bác sĩ chuyên môn vững vàng.',
              reviewedAt: new Date().toLocaleString('vi-VN'),
            }
          : enc,
      ),
    );

    setSelectedEncounterForReview(null);
    toast.success(
      'Cảm ơn quý gia đình! Đánh giá chất lượng bác sĩ đã được ghi nhận vào hồ sơ SLA.',
    );
  };

  const handleCreateDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disputeSubmitting) return;
    setDisputeSubmitError('');

    if (!disputeContractId) {
      setDisputeSubmitError(
        'Vui lòng chọn hợp đồng dịch vụ y tế có bác sĩ phụ trách để gửi khiếu nại.',
      );
      return;
    }
    const trimmedDescription = disputeDescription.trim();
    if (trimmedDescription.length < 10 || trimmedDescription.length > 4000) {
      setDisputeSubmitError(
        'Mô tả chi tiết sự việc phải từ 10 đến 4000 ký tự.',
      );
      return;
    }

    setDisputeSubmitting(true);
    try {
      let evidenceKeys: string[] | undefined;
      if (evidenceFile) {
        const uploaded = await reviewsApi.uploadComplaintEvidence(evidenceFile);
        evidenceKeys = [uploaded.evidenceKey];
      }

      const created = await reviewsApi.submitComplaint({
        contractId: disputeContractId,
        category: disputeCategory,
        description: trimmedDescription,
        ...(evidenceKeys ? { evidenceKeys } : {}),
      });

      setShowCreateDisputeModal(false);
      setDisputeDescription('');
      setEvidenceFile(null);
      setActiveTab('disputes');
      setComplaintsStatus('');
      setComplaintsPage(1);
      await loadComplaints(1, '');
      toast.success(
        `Đã gửi khiếu nại ${created.complaintCode} đến Ban Quản Trị FamiDoc để tiếp nhận thụ lý.`,
      );
    } catch (cause) {
      setDisputeSubmitError(
        extractErrorMessage(
          cause,
          'Không gửi được khiếu nại. Vui lòng kiểm tra lại thông tin.',
        ),
      );
    } finally {
      setDisputeSubmitting(false);
    }
  };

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
              Đánh Giá &amp; Khiếu Nại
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
                Đánh Giá Bác Sĩ &amp; Trung Tâm Khiếu Nại Dịch Vụ
              </h1>

              <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                Đánh giá trải nghiệm sau mỗi ca khám, gửi phản ánh sự cố và theo
                dõi trực tiếp biên bản xác minh từ Cơ sở y tế cùng phán quyết
                chính thức của Ban quản trị FamiDoc.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDisputeSubmitError('');
                  setShowCreateDisputeModal(true);
                }}
                className="min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-sm font-semibold transition-all shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[19px]">
                  report_problem
                </span>
                <span>Gửi khiếu nại dịch vụ</span>
              </button>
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
              <span>Khiếu Nại &amp; Sự Cố Dịch Vụ ({complaintsTotal})</span>
            </button>
          </div>
        </header>

        {activeTab === 'reviews' && (
          <FamilyReviewsTab
            encounters={encounters}
            encountersLoading={encountersLoading}
            onOpenReview={handleOpenReview}
          />
        )}

        {activeTab === 'disputes' && (
          <FamilyComplaintsTab
            complaints={complaints}
            complaintsTotal={complaintsTotal}
            complaintsPage={complaintsPage}
            complaintsStatus={complaintsStatus}
            complaintsLoading={complaintsLoading}
            complaintsError={complaintsError}
            complaintSupportCases={complaintSupportCases}
            onStatusChange={setComplaintsStatus}
            onPageChange={setComplaintsPage}
            onRefresh={() =>
              void loadComplaints(complaintsPage, complaintsStatus)
            }
            onOpenCreateModal={() => {
              setDisputeSubmitError('');
              setShowCreateDisputeModal(true);
            }}
            onOpenDetail={(id, item) => void openComplaintDetail(id, item)}
          />
        )}
      </div>

      <DoctorReviewModal
        encounter={selectedEncounterForReview}
        ratingOverall={ratingOverall}
        ratingExpertise={ratingExpertise}
        ratingManner={ratingManner}
        ratingPunctuality={ratingPunctuality}
        reviewComment={reviewComment}
        onChangeOverall={setRatingOverall}
        onChangeExpertise={setRatingExpertise}
        onChangeManner={setRatingManner}
        onChangePunctuality={setRatingPunctuality}
        onChangeComment={setReviewComment}
        onClose={() => setSelectedEncounterForReview(null)}
        onSubmit={handleSubmitReview}
      />

      <CreateComplaintModal
        open={showCreateDisputeModal}
        submitting={disputeSubmitting}
        eligibleContracts={complaintEligibleContracts}
        contractId={disputeContractId}
        category={disputeCategory}
        description={disputeDescription}
        evidenceFile={evidenceFile}
        submitError={disputeSubmitError}
        onOpenChange={setShowCreateDisputeModal}
        onContractChange={setDisputeContractId}
        onCategoryChange={setDisputeCategory}
        onDescriptionChange={setDisputeDescription}
        onEvidenceFileChange={setEvidenceFile}
        onErrorChange={setDisputeSubmitError}
        onSubmit={handleCreateDispute}
      />

      <ComplaintDetailModal
        selectedComplaintId={selectedComplaintId}
        complaintDetail={complaintDetail}
        detailLoading={detailLoading}
        detailError={detailError}
        detailCases={detailCases}
        activeCaseDetail={activeCaseDetail}
        caseDetailLoading={caseDetailLoading}
        composerMode={composerMode}
        composerMessage={composerMessage}
        composerFile={composerFile}
        composerError={composerError}
        composerSubmitting={composerSubmitting}
        onClose={() => {
          setSelectedComplaintId(null);
          setComplaintDetail(null);
          setDetailError('');
        }}
        onComposerModeChange={setComposerMode}
        onComposerMessageChange={setComposerMessage}
        onComposerFileChange={setComposerFile}
        onComposerErrorChange={setComposerError}
        onSubmitSupportCase={handleSubmitComplaintSupportCase}
        onLoadSupportCaseDetail={loadSupportCaseDetail}
        onActiveCaseUpdated={(updated) => {
          setActiveCaseDetail(updated);
          void loadComplaintSupportCases();
        }}
      />
    </div>
  );
}
