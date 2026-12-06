'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Lock,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  type DigitalSignature,
  type FourPartyContract,
  DocumensoSigningEmbed,
} from '@/features/four-party-contract';
import { contractsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { TOTAL_PARTIES, formatSignedDateTime, countSignedParties } from '@/features/four-party-contract/lib/contract-display';
import { InitialHealthAssessmentPanel } from './initial-health-assessment-panel';

const QUICK_REJECTION_REASONS = [
  'Bệnh lý phức tạp vượt phạm vi chăm sóc y học gia đình ngoại trú',
  'Thành viên cần theo dõi chuyên khoa sâu / điều trị nội trú tại bệnh viện',
  'Gia đình cần thiết bị y tế hỗ trợ chuyên biệt vượt khả năng hiện tại',
  'Lịch thăm khám tại nhà khu vực này hiện chưa thể đáp ứng an toàn',
];

export interface DoctorContractReviewViewProps {
  contract?: FourPartyContract;
  contractId?: string;
  onSignSuccess?: (updatedContract: FourPartyContract) => void;
  /** Chu kỳ tự cập nhật khi chờ đủ 4/4 chữ ký (ms). Mặc định 10000ms. */
  pollingIntervalMs?: number;
}

export function DoctorContractReviewView({
  contract,
  contractId,
  onSignSuccess,
  pollingIntervalMs = 10_000,
}: DoctorContractReviewViewProps) {
  const [currentContract, setCurrentContract] = useState<FourPartyContract | null>(
    contract ?? null
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean(contractId) && !contract
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfReloadTick, setPdfReloadTick] = useState(0);
  const [reviewNote, setReviewNote] = useState('');
  const [isAcceptingReview, setIsAcceptingReview] = useState(false);
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectFormError, setRejectFormError] = useState<string | null>(null);
  const [isRejectingReview, setIsRejectingReview] = useState(false);
  const [reviewActionError, setReviewActionError] = useState<string | null>(null);
  const [reviewActionSuccess, setReviewActionSuccess] = useState<string | null>(null);
  const hasLoadedContractRef = useRef<boolean>(Boolean(contract));

  useEffect(() => {
    hasLoadedContractRef.current = Boolean(currentContract);
  }, [currentContract]);

  const loadContractDetail = useCallback(
    async (options?: { showSpinner?: boolean }) => {
      if (!contractId) return;
      if (options?.showSpinner) {
        setIsRefreshing(true);
      }
      try {
        const data = await contractsApi.getMedicalContractById(contractId);
        setCurrentContract(data);
        setLoadError(null);
      } catch (err) {
        if (!hasLoadedContractRef.current) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Không thể tải chi tiết hợp đồng y tế 4 bên.'
          );
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [contractId]
  );

  useEffect(() => {
    if (!contractId || contract) return;
    let active = true;
    async function initLoad() {
      try {
        const data = await contractsApi.getMedicalContractById(contractId!);
        if (!active) return;
        setCurrentContract(data);
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Không thể tải chi tiết hợp đồng y tế 4 bên.'
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void initLoad();
    return () => {
      active = false;
    };
  }, [contract, contractId]);

  const isPendingClinicalReview =
    currentContract?.rawContractStatus === 'PENDING_DOCTOR_REVIEW';
  const isReviewRejected =
    currentContract?.rawContractStatus === 'APPROVAL_REJECTED';
  const isReviewExpired =
    currentContract?.rawContractStatus === 'APPROVAL_EXPIRED';
  const isRejectedOrExpired = isReviewRejected || isReviewExpired;
  const isCancelledOrTerminated = Boolean(
    !isRejectedOrExpired &&
      (currentContract?.rawContractStatus === 'TERMINATED' ||
        currentContract?.rawContractStatus === 'CANCELLED' ||
        currentContract?.status === 'CANCELLED')
  );

  const signedCount = currentContract ? countSignedParties(currentContract) : 0;
  const hasDoctorSigned = Boolean(
    !isPendingClinicalReview &&
      !isRejectedOrExpired &&
      !isCancelledOrTerminated &&
      (currentContract?.signatures?.doctor ||
        currentContract?.status === 'DOCTOR_ACCEPTED' ||
        currentContract?.status === 'ACTIVE')
  );
  const isAllFourSigned = Boolean(
    !isPendingClinicalReview &&
      !isRejectedOrExpired &&
      !isCancelledOrTerminated &&
      currentContract &&
      (signedCount >= TOTAL_PARTIES || currentContract.status === 'ACTIVE')
  );
  const isWaitingOthersAfterDoctorSigned =
    !isPendingClinicalReview &&
    !isRejectedOrExpired &&
    !isCancelledOrTerminated &&
    Boolean(currentContract) &&
    hasDoctorSigned &&
    !isAllFourSigned;

  // Tự động kiểm tra tiến độ mỗi 10s khi bác sĩ đã ký và đang chờ các bên còn lại.
  useEffect(() => {
    if (
      !contractId ||
      !isWaitingOthersAfterDoctorSigned ||
      pollingIntervalMs <= 0
    ) {
      return;
    }
    const timer = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return;
      }
      void loadContractDetail();
    }, pollingIntervalMs);
    return () => clearInterval(timer);
  }, [
    contractId,
    isWaitingOthersAfterDoctorSigned,
    loadContractDetail,
    pollingIntervalMs,
  ]);

  // Tải trực tiếp PDF đầy đủ chữ ký để preview ngay trên trang khi đủ 4/4 bên.
  const targetId = currentContract?.id;
  useEffect(() => {
    if (!targetId || !isAllFourSigned) {
      setPdfBlobUrl(null);
      setPdfError(null);
      return;
    }
    let active = true;
    let createdUrl: string | null = null;
    setIsLoadingPdf(true);
    setPdfError(null);

    contractsApi
      .downloadSignedPdf(targetId)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(createdUrl);
      })
      .catch((err) => {
        if (!active) return;
        setPdfError(
          err instanceof Error
            ? err.message
            : 'Không thể tải bản PDF hợp đồng đã ký.'
        );
      })
      .finally(() => {
        if (active) setIsLoadingPdf(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isAllFourSigned, pdfReloadTick, targetId]);

  const parties = useMemo(() => {
    if (!currentContract) return [];
    const sigs = currentContract.signatures;
    return [
      {
        key: 'family',
        label: 'Gia đình',
        name: currentContract.familyRepresentativeName || 'Đại diện Hộ gia đình',
        signature: sigs?.family,
      },
      {
        key: 'doctor',
        label: 'Bác sĩ phụ trách (Bạn)',
        name: currentContract.doctorName || 'Bác sĩ Gia đình phụ trách',
        signature: sigs?.doctor,
      },
      {
        key: 'facility',
        label: 'Cơ sở y tế điều phối',
        name: currentContract.facilityName || 'Cơ sở y tế đối tác',
        signature: sigs?.facility,
      },
      {
        key: 'platform',
        label: 'Nền tảng FamiDoc',
        name: 'Hệ thống FamiDoc',
        signature: sigs?.platform,
      },
    ];
  }, [currentContract]);

  const handleDownloadPdfFile = () => {
    if (!pdfBlobUrl || !currentContract) return;
    const link = document.createElement('a');
    link.href = pdfBlobUrl;
    link.download = `hop-dong-${currentContract.contractNumber}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleAcceptClinicalReview = async () => {
    if (!currentContract) return;
    const trimmedNote = reviewNote.trim();
    if (trimmedNote.length > 1000) {
      setReviewActionError('Ghi chú chuyên môn không được vượt quá 1000 ký tự.');
      return;
    }
    setIsAcceptingReview(true);
    setReviewActionError(null);
    setReviewActionSuccess(null);
    try {
      const res = await contractsApi.acceptClinicalReview(
        currentContract.id,
        trimmedNote || undefined
      );
      const updated: FourPartyContract = {
        ...currentContract,
        status: 'DRAFT',
        rawContractStatus: res.contractStatus || 'PENDING_APPROVAL',
        documensoEnvelopeId:
          res.documensoEnvelopeId ?? currentContract.documensoEnvelopeId,
        doctorReviewedAt: new Date().toISOString(),
        doctorReviewNote: trimmedNote || currentContract.doctorReviewNote,
      };
      setCurrentContract(updated);
      setReviewActionSuccess(
        'Đã chấp nhận tiếp nhận hồ sơ sức khỏe ban đầu và mở phiên ký hợp đồng 4 bên trên Documenso.'
      );
      onSignSuccess?.(updated);
      if (contractId) {
        void loadContractDetail();
      }
    } catch (err) {
      setReviewActionError(
        err instanceof Error
          ? err.message
          : 'Không thể chấp nhận thẩm định hồ sơ. Vui lòng thử lại.'
      );
    } finally {
      setIsAcceptingReview(false);
    }
  };

  const handleRejectClinicalReview = async () => {
    if (!currentContract) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectFormError(
        'Vui lòng nhập lý do chuyên môn trước khi xác nhận từ chối tiếp nhận.'
      );
      return;
    }
    if (trimmed.length < 5) {
      setRejectFormError('Lý do từ chối cần tối thiểu 5 ký tự.');
      return;
    }
    if (trimmed.length > 1000) {
      setRejectFormError('Lý do từ chối tiếp nhận không được vượt quá 1000 ký tự.');
      return;
    }
    setIsRejectingReview(true);
    setRejectFormError(null);
    setReviewActionError(null);
    try {
      const res = await contractsApi.rejectContract(currentContract.id, trimmed);
      const updated: FourPartyContract = {
        ...currentContract,
        status: 'CANCELLED',
        rawContractStatus: res.contractStatus || 'APPROVAL_REJECTED',
        rejectionReason: res.rejectionReason || trimmed,
      };
      setCurrentContract(updated);
      setIsRejectDialogOpen(false);
      setRejectReason('');
      setRejectFormError(null);
      onSignSuccess?.(updated);
      if (contractId) {
        void loadContractDetail();
      }
    } catch (err) {
      setRejectFormError(
        err instanceof Error
          ? err.message
          : 'Không thể từ chối tiếp nhận hồ sơ. Vui lòng thử lại.'
      );
    } finally {
      setIsRejectingReview(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50/50 p-6 text-xs text-slate-500">
        Đang tải chi tiết hợp đồng và hồ sơ sức khỏe...
      </div>
    );
  }

  if (loadError || !currentContract) {
    return (
      <div className="min-h-screen bg-[#f5f6f8] p-6">
        <Alert
          role="alert"
          variant="destructive"
          className="mx-auto max-w-3xl space-y-3 rounded-xl border-rose-200 bg-rose-50 p-6"
        >
          <AlertTitle className="text-sm font-bold text-rose-900">
            Không thể tải hợp đồng y tế
          </AlertTitle>
          <AlertDescription className="text-xs text-rose-800">
            {loadError || 'Không tìm thấy hợp đồng được yêu cầu.'}
          </AlertDescription>
          <div className="flex items-center gap-2 pt-1">
            {contractId && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => void loadContractDetail({ showSpinner: true })}
                className="rounded-lg text-xs font-semibold"
              >
                Thử lại
              </Button>
            )}
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-lg text-xs font-semibold"
            >
              <Link href="/doctor/contracts">Quay lại danh sách hợp đồng</Link>
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  const progressPercent = Math.min(
    100,
    Math.round((signedCount / TOTAL_PARTIES) * 100)
  );

  return (
    <div className="min-h-screen bg-slate-50/50 p-4 font-sans text-slate-800 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/doctor/contracts"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            Quay lại Danh sách Hợp đồng
          </Link>

          {isWaitingOthersAfterDoctorSigned && contractId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRefreshing}
              onClick={() => void loadContractDetail({ showSpinner: true })}
              className="h-8 rounded-lg bg-white text-xs font-semibold"
            >
              <RefreshCw
                className={cn('mr-1.5 size-3.5', isRefreshing && 'animate-spin')}
              />
              {isRefreshing ? 'Đang cập nhật...' : 'Cập nhật tiến độ'}
            </Button>
          )}

          {isPendingClinicalReview && (
            <Badge
              variant="outline"
              className="rounded-full border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800"
            >
              Chờ bác sĩ thẩm định sức khỏe ban đầu
            </Badge>
          )}

          {isAllFourSigned && (
            <Badge
              variant="outline"
              className="rounded-full border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
            >
              Đã đủ 4/4 chữ ký ·{' '}
              {currentContract.status === 'ACTIVE'
                ? 'Đang hiệu lực'
                : 'Chờ gia đình thanh toán'}
            </Badge>
          )}
        </div>

        {/* Hồ sơ sức khỏe ban đầu & tiền sử bệnh hộ gia đình */}
        <InitialHealthAssessmentPanel
          contractId={currentContract.id}
          defaultExpanded={isPendingClinicalReview}
          isPendingClinicalReview={isPendingClinicalReview}
          contractStatus={currentContract.rawContractStatus}
        />

        {reviewActionSuccess && (
          <Alert className="rounded-xl border-emerald-200 bg-emerald-50 text-emerald-900">
            <CheckCircle2 className="size-4 text-emerald-600" />
            <AlertDescription className="text-xs font-medium">
              {reviewActionSuccess}
            </AlertDescription>
          </Alert>
        )}

        {/* Ghi chú thẩm định chuyên môn sau khi bác sĩ đã chấp nhận */}
        {!isPendingClinicalReview &&
          !isRejectedOrExpired &&
          !isCancelledOrTerminated &&
          (currentContract.doctorReviewNote || currentContract.doctorReviewedAt) && (
            <Card
              data-testid="doctor-clinical-review-note-summary"
              className="gap-0 space-y-1.5 rounded-2xl border-emerald-200 bg-emerald-50/50 p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                  <span>Ghi chú thẩm định chuyên môn của bác sĩ</span>
                </p>
                {currentContract.doctorReviewedAt && (
                  <span className="text-[11px] font-medium tabular-nums text-emerald-800">
                    Thẩm định lúc{' '}
                    {formatSignedDateTime(currentContract.doctorReviewedAt) ||
                      currentContract.doctorReviewedAt}
                  </span>
                )}
              </div>
              {currentContract.doctorReviewNote && (
                <p className="whitespace-pre-line text-xs leading-relaxed text-emerald-900">
                  {currentContract.doctorReviewNote}
                </p>
              )}
            </Card>
          )}

        {/* Trạng thái 0: Chờ bác sĩ thẩm định sức khỏe ban đầu trước khi ký */}
        {isPendingClinicalReview && (
          <Card
            data-testid="doctor-clinical-review-actions"
            className="gap-0 space-y-4 rounded-2xl border-violet-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Quyết định tiếp nhận hộ gia đình 
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                Nếu đồng ý tiếp nhận, hệ thống sẽ tự động kết xuất hợp đồng 4 bên trên Documenso và mời đại diện gia đình ký trước. Nếu từ chối, slot giữ chỗ sẽ được giải phóng ngay và gia đình nhận được lý do chuyên môn để chọn bác sĩ phù hợp hơn.
              </p>
              {currentContract.approvalDeadlineAt && (
                <p className="text-xs font-semibold text-violet-800">
                  Hạn phản hồi thẩm định:{' '}
                  {formatSignedDateTime(currentContract.approvalDeadlineAt) ||
                    currentContract.approvalDeadlineAt}
                </p>
              )}
            </div>

            {reviewActionError && (
              <Alert
                role="alert"
                variant="destructive"
                className="rounded-xl border-rose-200 bg-rose-50 text-xs text-rose-800"
              >
                <AlertDescription>{reviewActionError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="doctor-review-note"
                className="block text-xs font-semibold text-slate-700"
              >
                Ghi chú chuyên môn khi tiếp nhận (tùy chọn)
              </label>
              <textarea
                id="doctor-review-note"
                rows={2}
                maxLength={1000}
                value={reviewNote}
                onChange={(e) => {
                  setReviewNote(e.target.value);
                  setReviewActionError(null);
                }}
                placeholder="Ví dụ: Đủ điều kiện quản lý ngoại trú định kỳ, lưu ý lịch tái khám tim mạch cho người cao tuổi..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                disabled={isAcceptingReview || isRejectingReview}
                onClick={() => void handleAcceptClinicalReview()}
                className="h-10 rounded-xl px-4 text-xs font-semibold"
              >
                <Check className="mr-1.5 size-4" />
                {isAcceptingReview
                  ? 'Đang mở phiên ký Documenso...'
                  : 'Chấp nhận tiếp nhận & Mở ký hợp đồng'}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isAcceptingReview || isRejectingReview}
                onClick={() => {
                  setReviewActionError(null);
                  setRejectFormError(null);
                  setIsRejectDialogOpen((prev) => {
                    if (prev) {
                      setRejectReason('');
                    }
                    return !prev;
                  });
                }}
                className="h-10 rounded-xl border-rose-200 bg-white px-4 text-xs font-semibold text-rose-700 hover:bg-rose-50 hover:text-rose-800"
              >
                <XCircle className="mr-1.5 size-4" />
                Từ chối tiếp nhận
              </Button>
            </div>

            {isRejectDialogOpen && (
              <div
                data-testid="doctor-reject-dialog"
                role="region"
                aria-label="Xác nhận từ chối tiếp nhận hồ sơ"
                className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/60 p-4"
              >
                <div className="flex items-start gap-2 text-rose-900">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="text-xs font-bold">
                      Nhập lý do chuyên môn từ chối tiếp nhận (bắt buộc)
                    </p>
                    <p className="text-[11px] text-rose-800">
                      Lý do này sẽ được gửi trực tiếp tới gia đình và cơ sở y tế để hỗ trợ chuyển hướng sang bác sĩ phù hợp hơn.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REJECTION_REASONS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setRejectReason(preset);
                        setRejectFormError(null);
                      }}
                      className="rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-800 transition-colors hover:bg-rose-100 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <textarea
                  id="doctor-rejection-reason"
                  aria-label="Lý do chuyên môn từ chối tiếp nhận"
                  rows={3}
                  maxLength={1000}
                  value={rejectReason}
                  onChange={(e) => {
                    setRejectReason(e.target.value);
                    setRejectFormError(null);
                  }}
                  placeholder="Mô tả rõ lý do chuyên môn (ví dụ: ca bệnh cần quản lý chuyên khoa sâu tại bệnh viện)..."
                  className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none"
                />

                {rejectFormError && (
                  <p role="alert" className="text-xs font-medium text-rose-700">
                    {rejectFormError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={isRejectingReview}
                    onClick={() => void handleRejectClinicalReview()}
                    className="h-9 rounded-lg px-3.5 text-xs font-semibold"
                  >
                    {isRejectingReview
                      ? 'Đang gửi từ chối...'
                      : 'Xác nhận từ chối tiếp nhận'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isRejectingReview}
                    onClick={() => {
                      setIsRejectDialogOpen(false);
                      setRejectReason('');
                      setRejectFormError(null);
                      setReviewActionError(null);
                    }}
                    className="h-9 rounded-lg bg-white px-3.5 text-xs font-semibold"
                  >
                    Hủy
                  </Button>
                </div>
              </div>
            )}
          </Card>
        )}

        {/* Trạng thái 0B: Đã từ chối hoặc quá hạn thẩm định */}
        {isRejectedOrExpired && (
          <Card
            data-testid="doctor-contract-rejected-banner"
            className="gap-0 space-y-2 rounded-2xl border-rose-200 bg-rose-50/70 p-5 shadow-xs"
          >
            <div className="flex items-start gap-2.5 text-rose-950">
              <XCircle className="mt-0.5 size-5 shrink-0 text-rose-600" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold">
                  {isReviewExpired
                    ? 'Hợp đồng đã quá thời hạn thẩm định 24 giờ'
                    : 'Đã từ chối tiếp nhận hồ sơ này'}
                </h2>
                <p className="text-xs leading-relaxed text-rose-900">
                  {isReviewExpired
                    ? 'Hệ thống đã tự động hủy yêu cầu và giải phóng slot giữ chỗ do quá 24 giờ chưa phản hồi.'
                    : currentContract.rejectionReason ||
                      'Yêu cầu hợp đồng đã bị từ chối ở bước thẩm định sức khỏe ban đầu.'}
                </p>
              </div>
            </div>
          </Card>
        )}

        {/* Trạng thái 0C: Hợp đồng đã bị hủy hoặc chấm dứt */}
        {isCancelledOrTerminated && (
          <Card
            data-testid="doctor-contract-cancelled-banner"
            className="gap-0 space-y-2 rounded-2xl border-slate-200 bg-slate-100/80 p-5 shadow-xs"
          >
            <div className="flex items-start gap-2.5 text-slate-900">
              <XCircle className="mt-0.5 size-5 shrink-0 text-slate-500" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold">
                  Hợp đồng đã kết thúc hoặc bị hủy
                </h2>
                <p className="text-xs leading-relaxed text-slate-600">
                  {currentContract.rejectionReason ||
                    'Yêu cầu hợp đồng này đã được hủy bởi gia đình hoặc hệ thống nên không còn hiệu lực ký kết.'}
                </p>
              </div>
            </div>
          </Card>
        )}

        {/* Trạng thái 1: Chưa ký -> Khung đọc & ký Documenso */}
        {!isPendingClinicalReview &&
          !isRejectedOrExpired &&
          !isCancelledOrTerminated &&
          !hasDoctorSigned && (
          <div data-testid="doctor-Documenso-signing-section">
            <DocumensoSigningEmbed
              contractId={currentContract.id}
              onSyncCompleted={(res) => {
                const updatedSignatures: FourPartyContract['signatures'] = {
                  ...currentContract.signatures,
                };
                const nowIso = new Date().toISOString();
                const makeSig = (
                  signerRole: DigitalSignature['signerRole'],
                  signedBy: string
                ): DigitalSignature => ({
                  signedBy,
                  signerRole,
                  signedAt: nowIso,
                  sha256Hash: 'Documenso-verified-signature',
                });

                if (res.signedRoles.includes('FAMILY_REP') && !updatedSignatures.family) {
                  updatedSignatures.family = makeSig(
                    'FAMILY',
                    currentContract.familyRepresentativeName || 'Đại diện Hộ gia đình'
                  );
                }
                if (
                  res.signedRoles.includes('HEALTHCARE_FACILITY') &&
                  !updatedSignatures.facility
                ) {
                  updatedSignatures.facility = makeSig(
                    'FACILITY',
                    currentContract.facilityName || 'Cơ sở y tế'
                  );
                }
                if (
                  res.signedRoles.includes('ASSIGNED_DOCTOR') &&
                  !updatedSignatures.doctor
                ) {
                  updatedSignatures.doctor = makeSig(
                    'DOCTOR',
                    currentContract.doctorName || 'Bác sĩ Gia đình phụ trách'
                  );
                }
                if (res.signedRoles.includes('ADMIN') && !updatedSignatures.platform) {
                  updatedSignatures.platform = makeSig('PLATFORM', 'Nền tảng FamiDoc');
                }

                const updated: FourPartyContract = {
                  ...currentContract,
                  status:
                    res.contractStatus === 'PENDING_PAYMENT'
                      ? 'PENDING_PAYMENT'
                      : res.contractStatus === 'ACTIVE'
                      ? 'ACTIVE'
                      : 'DOCTOR_ACCEPTED',
                  signatures: updatedSignatures,
                };
                setCurrentContract(updated);
                onSignSuccess?.(updated);
                if (contractId) {
                  void loadContractDetail();
                }
              }}
            />
          </div>
        )}

        {/* Trạng thái 2A: Bác sĩ đã ký xong, đang chờ các bên còn lại (2/4 hoặc 3/4) */}
        {isWaitingOthersAfterDoctorSigned && (
          <div
            data-testid="doctor-post-signing-tracking"
            className="space-y-4"
          >
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-emerald-900">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
              <div className="space-y-1">
                <p className="text-sm font-bold">
                  Bác sĩ phụ trách đã hoàn tất ký số
                </p>
                <p className="text-xs text-emerald-800">
                  Hợp đồng{' '}
                  <span className="font-semibold">{currentContract.contractNumber}</span>{' '}
                  đã ghi nhận chữ ký của bạn. Hệ thống sẽ tự động cập nhật khi các bên còn lại hoàn tất.
                </p>
              </div>
            </div>

            <Card className="gap-0 space-y-4 rounded-2xl border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    Tiến độ ký hợp đồng 4 bên
                  </h2>
                  <span
                    data-testid="doctor-signing-progress-count"
                    className="text-xs font-semibold tabular-nums text-slate-700"
                  >
                    {signedCount} / {TOTAL_PARTIES} bên ({progressPercent}%)
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={TOTAL_PARTIES}
                  aria-valuenow={signedCount}
                  className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              <ul className="space-y-2.5">
                {parties.map((party) => {
                  const isSigned = Boolean(party.signature);
                  const signedAt = formatSignedDateTime(party.signature?.signedAt);
                  return (
                    <li
                      key={party.key}
                      data-testid={`doctor-party-status-${party.key}`}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5',
                        isSigned
                          ? 'border-emerald-200 bg-emerald-50/50'
                          : 'border-slate-200 bg-white'
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {isSigned ? (
                          <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Clock className="size-4 shrink-0 text-amber-500" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 sm:text-sm">
                            {party.label}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {party.name}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <Badge
                          variant="outline"
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                            isSigned
                              ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          )}
                        >
                          {isSigned ? 'Đã ký' : 'Đang chờ ký'}
                        </Badge>
                        {isSigned && signedAt && (
                          <p className="mt-1 text-[11px] tabular-nums text-emerald-800">
                            {signedAt}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                <Lock className="size-4 shrink-0 text-slate-500" />
                <span>
                  Bản PDF hợp đồng đầy đủ 4 chữ ký sẽ tự động hiển thị trực tiếp tại đây ngay khi cả 4/4 bên hoàn tất ký số.
                </span>
              </div>
            </Card>
          </div>
        )}

        {/* Trạng thái 2B: Đủ 4/4 chữ ký -> Preview trực tiếp PDF đầy đủ chữ ký */}
        {isAllFourSigned && (
          <div
            data-testid="doctor-signed-pdf-preview-section"
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-emerald-900">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
                <div className="space-y-0.5">
                  <p className="text-sm font-bold">
                    Hợp đồng đã hoàn tất đủ 4/4 chữ ký
                  </p>
                  <p className="text-xs text-emerald-800">
                    Gia đình ✓ · Cơ sở y tế ✓ · Bác sĩ ✓ · Nền tảng FamiDoc ✓
                  </p>
                </div>
              </div>
            </div>

            <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white py-0 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2">
                  <FileText className="size-4 text-primary" />
                  <span className="text-xs font-bold text-slate-900 sm:text-sm">
                    Bản hợp đồng đã ký đầy đủ 4 bên ({currentContract.contractNumber})
                  </span>
                </div>

                {pdfBlobUrl && (
                  <div className="flex items-center gap-2">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-lg text-xs font-semibold"
                    >
                      <a
                        href={pdfBlobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="mr-1.5 size-3.5" />
                        Mở tab mới
                      </a>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleDownloadPdfFile}
                      className="h-8 rounded-lg text-xs font-semibold"
                    >
                      <Download className="mr-1.5 size-3.5" />
                      Tải PDF
                    </Button>
                  </div>
                )}
              </div>

              {isLoadingPdf ? (
                <div className="flex h-[520px] items-center justify-center bg-slate-50 text-xs text-slate-500">
                  Đang tải bản xem trước PDF hợp đồng đầy đủ chữ ký...
                </div>
              ) : pdfError ? (
                <div className="space-y-3 p-6 text-center">
                  <p className="text-xs font-medium text-rose-700">{pdfError}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPdfReloadTick((t) => t + 1)}
                    className="rounded-lg text-xs font-semibold"
                  >
                    <RefreshCw className="mr-1.5 size-3.5" />
                    Thử tải lại PDF
                  </Button>
                </div>
              ) : pdfBlobUrl ? (
                <iframe
                  data-testid="doctor-signed-pdf-iframe"
                  src={pdfBlobUrl}
                  title={`Bản hợp đồng đã ký ${currentContract.contractNumber}`}
                  className="h-[740px] w-full border-0 bg-slate-100"
                />
              ) : null}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
