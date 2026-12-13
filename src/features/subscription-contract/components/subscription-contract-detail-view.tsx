'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { contractsApi, type MedicalContractDetailDto } from '@/lib/api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  describeSignedPdfError,
  openSignedPdf,
} from '@/features/four-party-contract/lib/open-signed-pdf';
import { ContractRenewalDialog } from './contract-renewal-dialog';
import { FamilyDoctorReplacementCard } from './family-doctor-replacement-card';
import {
  formatDoctorDisplayName,
  TelehealthQuotaCallout,
} from '@/features/appointments/components/telehealth-quota-callout';

interface SubscriptionContractDetailViewProps {
  contractId: string;
}

const shortDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function formatContractDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? shortDateFormatter.format(parsed)
    : value;
}

const STATUS_LABEL_MAP: Record<string, { label: string; className: string }> = {
  ACTIVE: {
    label: 'Đang hiệu lực',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  },
  PENDING_DOCTOR_REVIEW: {
    label: 'Chờ BS thẩm định',
    className: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  APPROVAL_REJECTED: {
    label: 'BS từ chối tiếp nhận',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  APPROVAL_EXPIRED: {
    label: 'Quá hạn thẩm định',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  PAID_PENDING_APPROVAL: {
    label: 'Đã thanh toán – chờ duyệt',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  EXPIRED: {
    label: 'Đã hết hạn',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  TERMINATED: {
    label: 'Đã chấm dứt',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  PENDING_PAYMENT: {
    label: 'Chờ thanh toán',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  PENDING_ACTIVATION: {
    label: 'Đã thanh toán – chờ hiệu lực',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  PENDING_APPROVAL: {
    label: 'Chờ ký 4 bên',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  DRAFT: {
    label: 'Bản nháp',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

const DRAFT_CANCELLABLE_STATUSES = new Set([
  'DRAFT',
  'PENDING_PAYMENT',
  'PENDING_APPROVAL',
  'PENDING_DOCTOR_REVIEW',
]);

const SELF_CANCELLABLE_STATUSES = new Set(['ACTIVE', 'PENDING_ACTIVATION']);

interface CancelTarget {
  id: string;
  contractNumber: string;
  contractStatus: string;
  isChildRenewal?: boolean;
}

export function SubscriptionContractDetailView({
  contractId,
}: SubscriptionContractDetailViewProps) {
  const [detail, setDetail] = useState<MedicalContractDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isRenewOpen, setIsRenewOpen] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelAck, setCancelAck] = useState(false);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [pdfNonce, setPdfNonce] = useState(0);

  const reloadDetail = useCallback(() => {
    return contractsApi
      .getMedicalContractDetail(contractId)
      .then((res) => setDetail(res))
      .catch(() => undefined);
  }, [contractId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    contractsApi
      .getMedicalContractDetail(contractId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch(() => {
        if (active) {
          setError('Không thể tải chi tiết gói dịch vụ và hợp đồng.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [contractId]);

  const canHaveSignedPdf = Boolean(
    detail &&
      (detail.signedPdfUrl ||
        (detail.documensoItemId &&
          (detail.contractStatus === 'ACTIVE' ||
            detail.contractStatus === 'EXPIRED' ||
            detail.contractStatus === 'TERMINATED'))),
  );

  useEffect(() => {
    if (!detail || !canHaveSignedPdf) {
      setPdfBlobUrl(null);
      setPdfError('');
      setPdfLoading(false);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setPdfLoading(true);
    setPdfError('');

    contractsApi
      .downloadSignedPdf(detail.id)
      .then((blob) => {
        if (!active) return;
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          createdUrl = URL.createObjectURL(blob);
          setPdfBlobUrl(createdUrl);
        } else {
          setPdfError('Trình duyệt hiện tại không hỗ trợ xem trực tiếp tệp PDF.');
        }
      })
      .catch((err) => {
        if (active) {
          setPdfBlobUrl(null);
          setPdfError(describeSignedPdfError(err));
        }
      })
      .finally(() => {
        if (active) setPdfLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [detail, canHaveSignedPdf, pdfNonce]);

  if (loading) {
    return (
      <div
        role="status"
        className="mx-auto flex max-w-6xl items-center justify-center gap-2 px-4 py-16 text-sm text-slate-500"
      >
        <RefreshCw className="size-4 animate-spin text-primary" aria-hidden="true" />
        <span>Đang tải chi tiết gói dịch vụ &amp; hợp đồng…</span>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <Link
          href="/family/subscription"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Quay lại danh sách Gói &amp; Hợp đồng</span>
        </Link>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          {error || 'Không tìm thấy hợp đồng này.'}
        </div>
      </div>
    );
  }

  const packageName =
    detail.servicePackage?.packageName ||
    detail.billingSnapshot?.package?.name ||
    'Gói Chăm Sóc Sức Khỏe Gia Đình';
  const totalAmount = Number(
    detail.totalAmount ?? detail.billingSnapshot?.pricing?.totalPriceVnd ?? 0,
  );
  const statusInfo = STATUS_LABEL_MAP[detail.contractStatus] ?? {
    label: 'Đang xử lý',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  const isEnded =
    detail.contractStatus === 'TERMINATED' ||
    detail.contractStatus === 'CANCELLED';

  const homeTotal = detail.servicePackage?.periodicVisitsQuota ?? 0;
  const homeRemaining = isEnded
    ? 0
    : Math.max(0, detail.remainingHomeVisits ?? homeTotal);
  const homeUsed = Math.max(0, homeTotal - homeRemaining);

  const teleTotal = detail.servicePackage?.telehealthQuota ?? 0;
  const teleRemaining = isEnded
    ? 0
    : Math.max(0, detail.remainingTelehealth ?? teleTotal);
  const teleUsed = Math.max(0, teleTotal - teleRemaining);
  const isUnlimitedTele = detail.servicePackage?.videoQuotaPolicy === 'UNLIMITED';

  const activeChildRenewal =
    detail.activeChildRenewal ??
    detail.upgrades?.find(
      (u) =>
        u.contractStatus === 'PENDING_PAYMENT' ||
        u.contractStatus === 'PENDING_ACTIVATION',
    ) ??
    null;

  const canCancelMainContract =
    SELF_CANCELLABLE_STATUSES.has(detail.contractStatus) ||
    DRAFT_CANCELLABLE_STATUSES.has(detail.contractStatus);

  const openCancelDialog = (target: CancelTarget) => {
    setCancelTarget(target);
    setCancelReason('');
    setCancelAck(false);
    setCancelError('');
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const isSelfCancel = SELF_CANCELLABLE_STATUSES.has(
      cancelTarget.contractStatus,
    );
    const trimmedReason = cancelReason.trim();
    if (isSelfCancel && trimmedReason.length < 10) {
      setCancelError('Vui lòng nhập lý do hủy gói tối thiểu 10 ký tự.');
      return;
    }
    if (isSelfCancel && !cancelAck) {
      setCancelError('Vui lòng xác nhận đã hiểu điều khoản hủy gói.');
      return;
    }

    setCancelSubmitting(true);
    setCancelError('');
    try {
      if (isSelfCancel) {
        await contractsApi.cancelFamilyContract(cancelTarget.id, trimmedReason);
      } else {
        await contractsApi.cancelDraftContract(
          cancelTarget.id,
          trimmedReason || 'Gia đình hủy yêu cầu chưa kích hoạt',
        );
      }
      await reloadDetail();
      setCancelTarget(null);
    } catch (err) {
      setCancelError(
        extractErrorMessage(err, 'Không thể hủy gói dịch vụ. Vui lòng thử lại.'),
      );
    } finally {
      setCancelSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 font-sans antialiased">
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <Link
            href="/family/subscription"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Quay lại danh sách Gói &amp; Hợp đồng</span>
          </Link>
        </div>

        {/* Header thông tin gói */}
        <header className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs lg:flex-row lg:items-center">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge
                variant="outline"
                className="rounded-full border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary tabular-nums"
              >
                #{detail.contractNumber}
              </Badge>
              {detail.careGroupName && (
                <Badge
                  variant="outline"
                  data-testid="contract-detail-care-group-name"
                  className="rounded-full border-slate-300 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800"
                >
                  {detail.careGroupName}
                </Badge>
              )}
              {detail.isProxyRegistration && (
                <Badge
                  variant="outline"
                  className="rounded-full border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800"
                >
                  Đăng ký hộ
                </Badge>
              )}
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${statusInfo.className}`}
              >
                <span>{statusInfo.label}</span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {packageName}
            </h1>

            <p className="text-sm text-slate-600">
              Hiệu lực từ{' '}
              <strong className="text-slate-800 tabular-nums">
                {formatContractDate(detail.startDate)} –{' '}
                {formatContractDate(detail.endDate)}
              </strong>{' '}
              · Tổng giá trị gói:{' '}
              <strong className="font-bold text-primary tabular-nums">
                {totalAmount.toLocaleString('vi-VN')} đ
              </strong>
              {detail.doctor?.doctorName
                ? ` · ${formatDoctorDisplayName(detail.doctor.doctorName)}`
                : ''}
              {detail.facility?.facilityName
                ? ` · ${detail.facility.facilityName}`
                : ''}
            </p>
            {detail.pricingBreakdown &&
              detail.pricingBreakdown.tierSurchargeTotalVnd > 0 && (
                <p className="mt-1 text-xs text-slate-600">
                  Phụ thu hạng (
                  {detail.pricingBreakdown.facilityTierLabel ?? '—'} ·{' '}
                  {detail.pricingBreakdown.doctorGroupLabel ?? '—'}):{' '}
                  <strong className="tabular-nums">
                    +{detail.pricingBreakdown.tierSurchargeTotalVnd.toLocaleString('vi-VN')} đ
                  </strong>{' '}
                  ({detail.pricingBreakdown.homeVisits} lượt tại nhà ×{' '}
                  {detail.pricingBreakdown.homeVisitPerVisitVnd.toLocaleString('vi-VN')}đ
                  {detail.pricingBreakdown.videoConsultations
                    ? ` + ${detail.pricingBreakdown.videoConsultations} lượt video × ${detail.pricingBreakdown.videoPerVisitVnd.toLocaleString('vi-VN')}đ`
                    : ''}
                  )
                </p>
              )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {(detail.contractStatus === 'ACTIVE' ||
              detail.contractStatus === 'EXPIRED') && (
              <Button
                type="button"
                onClick={() => setIsRenewOpen(true)}
                className="rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Gia hạn hợp đồng
              </Button>
            )}
            {detail.contractStatus === 'TERMINATED' && (
              <Button
                asChild
                className="rounded-xl text-xs sm:text-sm font-semibold"
              >
                <Link href="/doctors">Mua gói mới</Link>
              </Button>
            )}
            {canCancelMainContract && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  openCancelDialog({
                    id: detail.id,
                    contractNumber: detail.contractNumber,
                    contractStatus: detail.contractStatus,
                  })
                }
                className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Hủy gói dịch vụ
              </Button>
            )}
            <Button
              asChild
              variant="outline"
              className="rounded-xl text-xs sm:text-sm font-semibold"
            >
              <Link href={`/family/billing?contractId=${encodeURIComponent(detail.id)}`}>
                Xem biên lai
              </Link>
            </Button>
          </div>
        </header>

        {(detail.homeVisitAddress ||
          detail.onSiteContactName ||
          detail.onSiteContactPhone ||
          (detail.members && detail.members.length > 0)) && (
          <section
            data-testid="contract-detail-care-group-info"
            className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-3 text-xs"
          >
            <div className="space-y-1">
              <p className="font-semibold text-slate-500">Địa chỉ khám tại nhà</p>
              <p className="font-medium text-slate-900">
                {detail.homeVisitAddress || detail.familyUnit?.homeAddress || 'Chưa cập nhật'}
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-500">Người liên hệ đón tiếp tại điểm khám</p>
              <p className="font-medium text-slate-900">
                {detail.onSiteContactName || detail.onSiteContactPhone
                  ? [
                      detail.onSiteContactName,
                      detail.onSiteContactRelation
                        ? `(${detail.onSiteContactRelation})`
                        : null,
                      detail.onSiteContactPhone,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Chính người đại diện hộ gia đình'}
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-500">
                Thành viên thuộc gói ({detail.members?.length ?? detail.memberCount ?? 0})
              </p>
              <p className="font-medium text-slate-900">
                {detail.members && detail.members.length > 0
                  ? detail.members
                      .map((m) => m.patient?.fullName)
                      .filter(Boolean)
                      .join(', ')
                  : `${detail.memberCount ?? 1} thành viên`}
              </p>
            </div>
          </section>
        )}

        <FamilyDoctorReplacementCard
          contractId={contractId}
          onReplaced={() => {
            void reloadDetail();
          }}
        />

        {activeChildRenewal && (
          <section
            data-testid="active-child-renewal-card"
            className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-5 shadow-xs sm:flex-row sm:items-center"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={
                    activeChildRenewal.contractStatus === 'PENDING_PAYMENT'
                      ? 'border-amber-300 bg-amber-100 text-amber-900 text-xs'
                      : 'border-sky-300 bg-sky-100 text-sky-900 text-xs'
                  }
                >
                  {activeChildRenewal.contractStatus === 'PENDING_PAYMENT'
                    ? 'Kỳ gia hạn chờ thanh toán'
                    : 'Kỳ gia hạn đã thanh toán – chờ hiệu lực'}
                </Badge>
                <span className="text-xs font-semibold text-slate-600 tabular-nums">
                  #{activeChildRenewal.contractNumber}
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900">
                Thời hạn kỳ tiếp theo:{' '}
                <span className="tabular-nums">
                  {formatContractDate(activeChildRenewal.startDate)} –{' '}
                  {formatContractDate(activeChildRenewal.endDate)}
                </span>
              </p>
              {activeChildRenewal.contractStatus === 'PENDING_PAYMENT' &&
                activeChildRenewal.holdExpiresAt && (
                  <p className="flex items-center gap-1.5 text-xs text-amber-800">
                    <Clock className="size-3.5" aria-hidden="true" />
                    <span>
                      Hạn thanh toán:{' '}
                      {formatContractDate(activeChildRenewal.holdExpiresAt)}
                    </span>
                  </p>
                )}
              {activeChildRenewal.contractStatus === 'PENDING_ACTIVATION' && (
                <p className="text-xs text-sky-900">
                  Kỳ gia hạn sẽ tự động kích hoạt ngay sau khi kỳ hiện tại kết thúc.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeChildRenewal.contractStatus === 'PENDING_PAYMENT' && (
                <Button
                  type="button"
                  onClick={() => setIsRenewOpen(true)}
                  className="rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Tiếp tục thanh toán
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  openCancelDialog({
                    id: activeChildRenewal.id,
                    contractNumber: activeChildRenewal.contractNumber,
                    contractStatus: activeChildRenewal.contractStatus,
                    isChildRenewal: true,
                  })
                }
                className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
              >
                {activeChildRenewal.contractStatus === 'PENDING_PAYMENT'
                  ? 'Hủy gia hạn'
                  : 'Hủy kỳ gia hạn'}
              </Button>
            </div>
          </section>
        )}

        {/* Hạn mức quyền lợi */}
        <section className="space-y-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            {isEnded ? 'Quyền Lợi Gói Đã Kết Thúc' : 'Hạn Mức Quyền Lợi Gia Đình Đang Có'}
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-sm sm:text-base text-slate-900">
                  Bác Sĩ Thăm Khám Tại Nhà
                </h3>
                <Badge variant="outline" className="text-xs font-bold tabular-nums">
                  Còn {homeRemaining} / {homeTotal} lượt
                </Badge>
              </div>
              <p className="text-xs text-slate-500">
                {isEnded ? (
                  'Quyền lợi còn lại đã hết hiệu lực do hợp đồng kết thúc.'
                ) : (
                  <>
                    Đã dùng: <strong className="text-slate-800">{homeUsed}</strong> /{' '}
                    {homeTotal} lượt theo gói
                  </>
                )}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-sm sm:text-base text-slate-900">
                  Tư Vấn Video Telehealth
                </h3>
                <Badge variant="outline" className="text-xs font-bold tabular-nums">
                  {isUnlimitedTele && !isEnded
                    ? 'Không giới hạn lượt'
                    : `Còn ${teleRemaining} / ${teleTotal} lượt`}
                </Badge>
              </div>
              <p className="text-xs text-slate-500">
                {isEnded
                  ? 'Quyền lợi còn lại đã hết hiệu lực do hợp đồng kết thúc.'
                  : isUnlimitedTele
                  ? 'Kết nối trực tiếp bác sĩ gia đình không giới hạn trong kỳ'
                  : `Đã dùng: ${teleUsed} / ${teleTotal} lượt theo gói`}
              </p>
              {!isEnded && (
                <TelehealthQuotaCallout
                  contractId={detail.id}
                  variant="inline"
                  videoPolicy={detail.servicePackage?.videoQuotaPolicy ?? (isUnlimitedTele ? 'UNLIMITED' : 'FIXED')}
                  remainingTelehealth={teleRemaining}
                  totalTelehealth={teleTotal}
                  doctorName={detail.doctor?.doctorName || detail.doctor?.user?.fullName}
                  canBook={detail.contractStatus === 'ACTIVE'}
                />
              )}
            </div>
          </div>
        </section>

        {/* Trình xem trực tiếp Hợp đồng PDF */}
        <section
          aria-label="Xem trực tiếp hợp đồng điện tử PDF"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <FileText className="size-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Hợp Đồng Điện Tử (Bản PDF)
                </h2>
                <p className="text-xs text-slate-500">
                  Xem trực tiếp văn bản hợp đồng 4 bên có chữ ký số điện tử
                </p>
              </div>
            </div>

            {canHaveSignedPdf && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (pdfBlobUrl) {
                      window.open(pdfBlobUrl, '_blank', 'noopener,noreferrer');
                    } else {
                      void openSignedPdf(detail.id).catch((err) =>
                        setPdfError(err instanceof Error ? err.message : 'Không thể mở tệp PDF.'),
                      );
                    }
                  }}
                  className="rounded-xl text-xs cursor-pointer"
                >
                  <ExternalLink className="mr-1.5 size-3.5" aria-hidden="true" />
                  Mở ở tab mới
                </Button>
                {pdfBlobUrl && (
                  <Button asChild size="sm" className="rounded-xl text-xs font-semibold">
                    <a href={pdfBlobUrl} download={`hop-dong-${detail.contractNumber}.pdf`}>
                      <Download className="mr-1.5 size-3.5" aria-hidden="true" />
                      Tải bản PDF
                    </a>
                  </Button>
                )}
              </div>
            )}
            {!canHaveSignedPdf && (
              <p className="text-xs text-slate-500">
                Chưa có bản PDF đã ký: hợp đồng chưa được khởi tạo trên hệ thống ký số
                hoặc chưa hoàn tất đủ 4/4 chữ ký.
              </p>
            )}
          </div>

          <div className="p-4 sm:p-5">
            {detail.upgradedFromId && !detail.documensoItemId && !detail.signedPdfUrl ? (
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-5 text-sm text-sky-900 space-y-2">
                <p className="font-bold">Bản ghi xác nhận gia hạn trực tuyến</p>
                <p>
                  Kỳ hợp đồng gia hạn được đại diện gia đình xác nhận trực tuyến theo quy trình rút gọn (không ký lại 4 bên).
                </p>
                {detail.billingSnapshot?.renewalConfirmation?.confirmedAt && (
                  <p className="text-xs text-sky-800">
                    Thời điểm xác nhận: {formatContractDate(detail.billingSnapshot.renewalConfirmation.confirmedAt)}
                    {detail.billingSnapshot.renewalConfirmation.termsHash
                      ? ` · Mã điều khoản: ${detail.billingSnapshot.renewalConfirmation.termsHash.slice(0, 12)}…`
                      : ''}
                  </p>
                )}
              </div>
            ) : !canHaveSignedPdf ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
                File PDF hợp đồng sẽ hiển thị trực tiếp tại đây sau khi cả 4 bên
                hoàn tất ký số điện tử.
              </div>
            ) : pdfLoading ? (
              <div
                role="status"
                className="flex h-64 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500"
              >
                <RefreshCw className="size-4 animate-spin text-primary" aria-hidden="true" />
                <span>Đang tải bản PDF hợp đồng…</span>
              </div>
            ) : pdfError ? (
              <div
                role="alert"
                className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800"
              >
                <p>{pdfError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPdfNonce((n) => n + 1)}
                  className="rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Thử tải lại PDF
                </Button>
              </div>
            ) : pdfBlobUrl ? (
              <iframe
                title={`Bản PDF hợp đồng ${detail.contractNumber}`}
                src={pdfBlobUrl}
                className="h-[720px] w-full rounded-xl border border-slate-200 bg-slate-50"
              />
            ) : null}
          </div>
        </section>
      </main>

      {isRenewOpen && (
        <ContractRenewalDialog
          contractId={detail.id}
          onClose={() => setIsRenewOpen(false)}
          onSuccess={() => {
            setPdfNonce((n) => n + 1);
            void reloadDetail();
          }}
        />
      )}

      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận hủy gói dịch vụ"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {cancelTarget.isChildRenewal
                      ? 'Xác nhận hủy kỳ gia hạn'
                      : 'Xác nhận hủy gói dịch vụ'}
                  </h2>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Hợp đồng #{cancelTarget.contractNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                aria-label="Đóng hộp thoại hủy"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {SELF_CANCELLABLE_STATUSES.has(cancelTarget.contractStatus) && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1">
                <p className="font-bold">Lưu ý quan trọng khi hủy gói:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Toàn bộ quyền lợi khám tại nhà và tư vấn video còn lại sẽ bị mất ngay lập tức.</li>
                  <li>Các lịch hẹn sắp tới chưa diễn ra sẽ bị hủy tự động.</li>
                </ul>
              </div>
            )}

            {cancelError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                {cancelError}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="cancel-contract-reason"
                className="block text-xs font-semibold text-slate-700"
              >
                Lý do hủy gói{' '}
                {SELF_CANCELLABLE_STATUSES.has(cancelTarget.contractStatus)
                  ? '(bắt buộc, tối thiểu 10 ký tự)'
                  : '(không bắt buộc)'}
              </label>
              <textarea
                id="cancel-contract-reason"
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Nhập lý do hủy gói dịch vụ..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none"
              />
            </div>

            {SELF_CANCELLABLE_STATUSES.has(cancelTarget.contractStatus) && (
              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 text-xs text-slate-700 cursor-pointer">
                <Checkbox
                  checked={cancelAck}
                  onCheckedChange={(checked) => setCancelAck(Boolean(checked))}
                />
                <span>
                  Tôi hiểu rằng việc hủy gói sẽ làm mất toàn bộ quyền lợi còn lại, hủy các lịch hẹn tương lai.
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelTarget(null)}
                disabled={cancelSubmitting}
                className="rounded-xl text-xs"
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={
                  cancelSubmitting ||
                  (SELF_CANCELLABLE_STATUSES.has(cancelTarget.contractStatus) &&
                    (cancelReason.trim().length < 10 || !cancelAck))
                }
                onClick={() => void handleConfirmCancel()}
                className="rounded-xl text-xs font-semibold"
              >
                {cancelSubmitting ? 'Đang xử lý…' : 'Xác nhận hủy gói'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
