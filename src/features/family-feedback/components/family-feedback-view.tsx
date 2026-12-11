'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useFamilySubscriptionGate } from '@/components/layout/family-subscription-gate';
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
  const searchParams = useSearchParams();
  const { hasProvider: hasGateProvider, isLoadingGate, selectedContractId } =
    useFamilySubscriptionGate();
  const router = useRouter();
  const pathname = usePathname();
  const requestedCaseId = searchParams?.get('supportCaseId')?.trim();
  const requestedComplaintId = searchParams?.get('complaintId')?.trim() || '';
  const requestedTab = searchParams?.get('tab')?.trim();
  const handledComplaintIdRef = useRef<string | null>(null);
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
  const [composerFiles, setComposerFiles] = useState<File[]>([]);
  const [composerError, setComposerError] = useState('');
  const [composerSubmitting, setComposerSubmitting] = useState(false);
  const [closingComplaint, setClosingComplaint] = useState(false);
  const [familyExplainNotes, setFamilyExplainNotes] = useState('');
  const [familyExplainFiles, setFamilyExplainFiles] = useState<File[]>([]);
  const [familyExplainError, setFamilyExplainError] = useState('');
  const [familyExplainSubmitting, setFamilyExplainSubmitting] = useState(false);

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

  // Modal Gửi khiếu nại (khớp 100% SubmitIncidentComplaintDto)
  const [showCreateDisputeModal, setShowCreateDisputeModal] =
    useState<boolean>(false);
  const [disputeContractId, setDisputeContractId] = useState<string>('');
  const [disputeCategory, setDisputeCategory] =
    useState<ComplaintCategory>('DOCTOR_ABSENT');
  const [disputeDescription, setDisputeDescription] = useState<string>('');
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [disputeSubmitError, setDisputeSubmitError] = useState<string>('');
  const [disputeSubmitting, setDisputeSubmitting] = useState<boolean>(false);

  const complaintEligibleContracts = contracts.filter((item) =>
    Boolean(item.doctorId || item.assignedDoctorId),
  );

  // Đổi hợp đồng ở gate: đồng bộ hợp đồng khiếu nại và quay về trang 1 để không giữ trang của hợp đồng cũ.
  useEffect(() => {
    if (!selectedContractId) return;
    setDisputeContractId(selectedContractId);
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
      // Không chặn hiển thị danh sách khiếu nại chính nếu phần hồ sơ bổ sung chưa tải được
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
            'Không thể tải danh sách khiếu nại của hộ gia đình.',
          ),
        );
      } finally {
        setComplaintsLoading(false);
      }
    },
    [loadComplaintSupportCases, selectedContractId],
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
    if (hasGateProvider && isLoadingGate) return;
    void loadComplaints(complaintsPage, complaintsStatus);
  }, [hasGateProvider, isLoadingGate, complaintsPage, complaintsStatus, loadComplaints]);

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
      setComposerFiles([]);
      setComposerError('');
      setFamilyExplainNotes('');
      setFamilyExplainFiles([]);
      setFamilyExplainError('');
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

  const clearComplaintIdFromUrl = useCallback(() => {
    if (!requestedComplaintId) return;
    const next = new URLSearchParams(searchParams?.toString());
    next.delete('complaintId');
    const query = next.toString();
    router?.replace?.(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, requestedComplaintId, router, searchParams]);

  const clearComplaintIdRef = useRef(clearComplaintIdFromUrl);
  const openComplaintDetailRef = useRef(openComplaintDetail);
  useEffect(() => {
    clearComplaintIdRef.current = clearComplaintIdFromUrl;
    openComplaintDetailRef.current = openComplaintDetail;
  }, [clearComplaintIdFromUrl, openComplaintDetail]);

  useEffect(() => {
    if (!requestedComplaintId || requestedCaseId) {
      handledComplaintIdRef.current = null;
      return;
    }
    if (handledComplaintIdRef.current === requestedComplaintId) return;
    handledComplaintIdRef.current = requestedComplaintId;

    let active = true;
    reviewsApi
      .getComplaintById(requestedComplaintId)
      .then((fresh) => {
        if (!active) return;
        setActiveTab(
          fresh.complainantUser?.role === 'DOCTOR' ? 'doctor_reports' : 'disputes',
        );
        void openComplaintDetailRef.current(fresh.id, fresh);
      })
      .catch((cause) => {
        if (!active) return;
        toast.error(
          extractErrorMessage(
            cause,
            'Không tìm thấy hồ sơ khiếu nại tương ứng. Vui lòng xem trong danh sách bên dưới.',
          ),
        );
        clearComplaintIdRef.current();
      });
    return () => {
      active = false;
    };
  }, [requestedCaseId, requestedComplaintId]);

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
      if (composerFiles.length > 0) {
        const uploaded = await Promise.all(
          composerFiles.map((file) => supportCasesApi.uploadAttachment(file)),
        );
        attachmentKeys = uploaded.map((item) => item.attachmentKey);
      }

      const created = await supportCasesApi.createComplaintCase({
        complaintId: complaintDetail.id,
        mode: composerMode,
        message: trimmed,
        ...(attachmentKeys ? { attachmentKeys } : {}),
      });

      setComposerMode(null);
      setComposerMessage('');
      setComposerFiles([]);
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
        setComposerFiles([]);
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

  const handleSubmitFamilyExplanation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintDetail || familyExplainSubmitting) return;
    setFamilyExplainError('');
    const trimmed = familyExplainNotes.trim();
    if (trimmed.length < 10 || trimmed.length > 4000) {
      setFamilyExplainError('Nội dung giải trình phải từ 10 đến 4.000 ký tự.');
      return;
    }
    setFamilyExplainSubmitting(true);
    try {
      let evidenceKeys: string[] | undefined;
      if (familyExplainFiles.length > 0) {
        const uploaded = await Promise.all(
          familyExplainFiles.map((file) =>
            reviewsApi.uploadComplaintEvidence(file),
          ),
        );
        evidenceKeys = uploaded.map((u) => u.evidenceKey);
      }
      const updated = await reviewsApi.submitFamilyExplanation(
        complaintDetail.id,
        { notes: trimmed, evidenceKeys },
      );
      setComplaintDetail((prev) =>
        prev ? { ...prev, ...updated } : updated,
      );
      setFamilyExplainNotes('');
      setFamilyExplainFiles([]);
      await loadComplaints(complaintsPage, complaintsStatus);
      toast.success('Đã gửi giải trình của gia đình tới Ban quản trị FamiDoc.');
    } catch (cause) {
      setFamilyExplainError(
        extractErrorMessage(
          cause,
          'Không gửi được giải trình. Vui lòng thử lại.',
        ),
      );
    } finally {
      setFamilyExplainSubmitting(false);
    }
  };

  const handleConfirmCloseComplaint = async () => {
    if (!complaintDetail || closingComplaint) return;
    setClosingComplaint(true);
    try {
      const closed = await reviewsApi.confirmCloseComplaint(complaintDetail.id);
      setComplaintDetail((prev) =>
        prev ? { ...prev, ...closed, status: 'CLOSED' } : closed,
      );
      setComposerMode(null);
      setComposerMessage('');
      setComposerFiles([]);
      setComposerError('');
      setFamilyExplainNotes('');
      setFamilyExplainFiles([]);
      setFamilyExplainError('');
      await loadComplaints(complaintsPage, complaintsStatus);
      toast.success('Gia đình đã xác nhận đồng ý kết quả và đóng hồ sơ khiếu nại.');
    } catch (cause) {
      toast.error(
        extractErrorMessage(
          cause,
          'Không thể đóng hồ sơ khiếu nại lúc này. Vui lòng thử lại.',
        ),
      );
    } finally {
      setClosingComplaint(false);
    }
  };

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
      if (evidenceFiles.length > 0) {
        const uploaded = await Promise.all(
          evidenceFiles.map((file) => reviewsApi.uploadComplaintEvidence(file)),
        );
        evidenceKeys = uploaded.map((item) => item.evidenceKey);
      }

      const created = await reviewsApi.submitComplaint({
        contractId: disputeContractId,
        category: disputeCategory,
        description: trimmedDescription,
        ...(evidenceKeys ? { evidenceKeys } : {}),
      });

      setShowCreateDisputeModal(false);
      setDisputeDescription('');
      setEvidenceFiles([]);
      setActiveTab('disputes');
      setComplaintsStatus('');
      setComplaintsPage(1);
      await loadComplaints(1, '');
      toast.success(
        `Đã gửi khiếu nại ${created.complaintCode} đến Admin FamiDoc để xác nhận và xử lý.`,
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
              <span>Khiếu Nại &amp; Sự Cố Dịch Vụ ({complaintsTotal})</span>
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
                  setActiveTab('doctor_reports');
                  void openComplaintDetail(
                    pendingDoctorComplaints[0].id,
                    pendingDoctorComplaints[0],
                  );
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

      <CreateComplaintModal
        open={showCreateDisputeModal}
        submitting={disputeSubmitting}
        eligibleContracts={complaintEligibleContracts}
        contractId={disputeContractId}
        category={disputeCategory}
        description={disputeDescription}
        evidenceFiles={evidenceFiles}
        submitError={disputeSubmitError}
        onOpenChange={(nextOpen) => {
          setShowCreateDisputeModal(nextOpen);
          if (!nextOpen) {
            setEvidenceFiles([]);
            setDisputeSubmitError('');
          }
        }}
        onContractChange={setDisputeContractId}
        onCategoryChange={setDisputeCategory}
        onDescriptionChange={setDisputeDescription}
        onEvidenceFilesChange={setEvidenceFiles}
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
        composerFiles={composerFiles}
        composerError={composerError}
        composerSubmitting={composerSubmitting}
        closingComplaint={closingComplaint}
        familyExplainNotes={familyExplainNotes}
        familyExplainFiles={familyExplainFiles}
        familyExplainError={familyExplainError}
        familyExplainSubmitting={familyExplainSubmitting}
        onClose={() => {
          setSelectedComplaintId(null);
          setComplaintDetail(null);
          setDetailError('');
          setComposerMode(null);
          setComposerMessage('');
          setComposerFiles([]);
          setComposerError('');
          setFamilyExplainNotes('');
          setFamilyExplainFiles([]);
          setFamilyExplainError('');
          clearComplaintIdFromUrl();
        }}
        onConfirmCloseComplaint={() => void handleConfirmCloseComplaint()}
        onFamilyExplainNotesChange={setFamilyExplainNotes}
        onFamilyExplainFilesChange={setFamilyExplainFiles}
        onFamilyExplainErrorChange={setFamilyExplainError}
        onSubmitFamilyExplanation={handleSubmitFamilyExplanation}
        onComposerModeChange={setComposerMode}
        onComposerMessageChange={setComposerMessage}
        onComposerFilesChange={setComposerFiles}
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
