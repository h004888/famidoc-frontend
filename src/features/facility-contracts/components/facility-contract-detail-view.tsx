'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  MessageSquare,
  Percent,
  ShieldCheck,
} from 'lucide-react';
import {
  contractsApi,
  type StaffingContractItem,
  normalizeStaffingContract,
} from '@/lib/api/contracts.api';
import { extractErrorMessage } from '@/lib/api';
import { FACILITY_GATE_REFRESH_EVENT } from '@/components/layout/facility-verification-gate';
import { B2bPricingTierCard } from '@/components/shared/b2b-pricing-tier-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { B2bDocumensoSignPanel } from '@/features/admin-contracts/components/b2b-documenso-sign-panel';

interface FacilityContractDetailViewProps {
  contractId: string;
}

function formatDateVi(value?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getHeaderStatusBadge(contract: StaffingContractItem): {
  label: string;
  className: string;
} {
  if (contract.rawStatus === 'REVISION_REQUESTED') {
    return {
      label: 'Chờ điều chỉnh điều khoản',
      className: 'border-warning/30 bg-warning-subtle text-warning-text',
    };
  }
  if (contract.status === 'TERMINATED') {
    return {
      label: 'Đã chấm dứt',
      className: 'border-destructive/20 bg-destructive-subtle text-destructive',
    };
  }
  if (contract.status === 'ACTIVE') {
    return {
      label: 'Đang có hiệu lực',
      className: 'border-success/25 bg-success-subtle text-success',
    };
  }
  if (contract.facilitySigned) {
    return {
      label: 'Chờ Admin ký kích hoạt',
      className: 'border-warning/30 bg-warning-subtle text-warning-text',
    };
  }
  return {
    label: 'Chờ CSYT ký xác nhận',
    className: 'border-primary/20 bg-primary-soft text-primary',
  };
}

export function FacilityContractDetailView({
  contractId,
}: FacilityContractDetailViewProps) {
  const router = useRouter();
  const [contract, setContract] = useState<StaffingContractItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSigning, setIsSigning] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [showTermReqModal, setShowTermReqModal] = useState(false);
  const [termReqReason, setTermReqReason] = useState('');
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [isLoadingPdfPreview, setIsLoadingPdfPreview] = useState(false);
  const [pdfPreviewError, setPdfPreviewError] = useState<string | null>(null);
  const [pdfRetryCount, setPdfRetryCount] = useState(0);
  const requestSeqRef = useRef(0);

  const loadContract = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await contractsApi.getStaffingContractById(contractId, {
        throwOnError: true,
      });
      if (seq !== requestSeqRef.current) return;
      if (data && (data.id || data.contractNumber || data.contractCode)) {
        setContract(normalizeStaffingContract(data));
      } else {
        setContract(null);
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setLoadError(
        extractErrorMessage(
          err,
          'Không thể tải chi tiết hợp đồng hợp tác B2B từ máy chủ.'
        )
      );
      setContract(null);
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [contractId]);

  useEffect(() => {
    void loadContract();
    return () => {
      requestSeqRef.current += 1;
    };
  }, [loadContract]);

  const handleExecuteReject = async () => {
    const trimmed = rejectionReason.trim();
    if (!contract || trimmed.length < 5 || trimmed.length > 200) return;
    setIsSigning(true);
    try {
      await contractsApi.rejectStaffingContract(contract.id, trimmed);
      setContract((prev) =>
        prev
          ? {
              ...prev,
              rawStatus: 'REVISION_REQUESTED',
              revisionReason: trimmed,
              rejectionReason: trimmed,
            }
          : null
      );
      toast.success(
        'Đã gửi phản hồi yêu cầu đàm phán sửa đổi tới FamiDoc.'
      );
      setShowRejectModal(false);
      setRejectionReason('');
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể gửi yêu cầu chỉnh sửa hợp đồng.')
      );
    } finally {
      setIsSigning(false);
    }
  };

  const handleRequestTermination = async () => {
    const trimmed = termReqReason.trim();
    if (!contract || trimmed.length < 5 || trimmed.length > 200) return;
    setIsSigning(true);
    try {
      await contractsApi.requestStaffingTermination(contract.id, trimmed);
      setContract((prev) =>
        prev
          ? {
              ...prev,
              terminationRequestStatus: 'PENDING',
              terminationRequestReason: trimmed,
            }
          : null
      );
      toast.success(
        'Đã gửi đề nghị chấm dứt hợp đồng B2B tới Quản trị viên.'
      );
      setShowTermReqModal(false);
      setTermReqReason('');
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể gửi yêu cầu chấm dứt hợp đồng.')
      );
    } finally {
      setIsSigning(false);
    }
  };

  const handleDownloadProtectedSignedPdf = async () => {
    if (!contract) return;
    try {
      const url = await contractsApi.fetchStaffingSignedPdfBlobUrl(contract.id);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể tải PDF hợp đồng đã ký.')
      );
    }
  };

  const contractIdValue = contract?.id;
  const contractStatusValue = contract?.status;
  const contractSignedPdfUrl = contract?.signedPdfUrl;
  const contractDocumensoItemId = contract?.documensoItemId;

  useEffect(() => {
    const hasExternalUrl =
      Boolean(contractSignedPdfUrl) &&
      /^https?:\/\//i.test(contractSignedPdfUrl ?? '');
    if (
      !contractIdValue ||
      contractStatusValue !== 'ACTIVE' ||
      hasExternalUrl ||
      !contractDocumensoItemId
    ) {
      setPdfBlobUrl(null);
      setIsLoadingPdfPreview(false);
      setPdfPreviewError(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setPdfBlobUrl(null);
    setIsLoadingPdfPreview(true);
    setPdfPreviewError(null);

    void contractsApi
      .fetchStaffingSignedPdfBlobUrl(contractIdValue)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setPdfBlobUrl(url);
      })
      .catch((err) => {
        if (!cancelled) {
          setPdfPreviewError(
            extractErrorMessage(err, 'Không thể tải bản xem trước PDF hợp đồng.')
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingPdfPreview(false);
        }
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [
    contractIdValue,
    contractStatusValue,
    contractSignedPdfUrl,
    contractDocumensoItemId,
    pdfRetryCount,
  ]);

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen bg-canvas p-4 sm:p-6 lg:p-8"
      >
        <span className="sr-only">Đang tải hợp đồng hợp tác B2B...</span>
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="space-y-2">
              <div className="h-4 w-56 animate-pulse rounded-md bg-muted" />
              <div className="h-7 w-72 animate-pulse rounded-md bg-muted" />
            </div>
            <div className="h-10 w-36 animate-pulse rounded-md bg-muted" />
          </div>
          <div className="h-20 animate-pulse rounded-xl bg-muted" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="h-80 animate-pulse rounded-2xl bg-muted lg:col-span-8" />
            <div className="h-80 animate-pulse rounded-2xl bg-muted lg:col-span-4" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-canvas p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-3xl space-y-4">
          <Alert
            variant="destructive"
            className="rounded-xl border-destructive/20 bg-destructive-subtle text-destructive"
          >
            <AlertTriangle className="size-4" strokeWidth={2} />
            <AlertTitle className="text-sm font-semibold">
              Không thể tải hợp đồng hợp tác B2B
            </AlertTitle>
            <AlertDescription className="mt-1 text-sm text-destructive">
              {loadError}
            </AlertDescription>
          </Alert>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              onClick={() => void loadContract()}
              className="min-h-[44px] cursor-pointer rounded-md bg-primary text-sm font-semibold text-on-primary hover:bg-primary-hover"
            >
              Thử lại
            </Button>
            <Button
              asChild
              variant="outline"
              className="min-h-[44px] rounded-md border-border bg-background text-sm font-semibold text-primary hover:bg-primary-soft"
            >
              <Link href="/facility/contracts">Quay lại danh sách</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="min-h-screen bg-canvas p-4 sm:p-6 lg:p-8">
        <Card className="mx-auto max-w-xl rounded-2xl border-border bg-background p-8 text-center shadow-xs">
          <CardContent className="space-y-4 p-0">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
              <FileText className="size-6" strokeWidth={2} />
            </div>
            <p className="text-base font-semibold text-foreground">
              Không tìm thấy hợp đồng B2B được yêu cầu.
            </p>
            <Button
              asChild
              className="min-h-[44px] rounded-md bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
            >
              <Link href="/facility/contracts">Quay lại danh sách</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const externalPdfHref =
    contract.signedPdfUrl && /^https?:\/\//i.test(contract.signedPdfUrl)
      ? contract.signedPdfUrl
      : null;
  const hasSignedPdf =
    contract.status === 'ACTIVE' &&
    (Boolean(externalPdfHref) || Boolean(contract.documensoItemId));

  const isTerminatedOrRevision =
    contract.status === 'TERMINATED' ||
    contract.rawStatus === 'REVISION_REQUESTED';

  const headerStatus = getHeaderStatusBadge(contract);

  return (
    <div className="min-h-screen bg-canvas p-4 font-sans text-foreground antialiased sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-5 pb-16">
        {/* Compact Header */}
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <nav
              aria-label="Đường dẫn trang"
              className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <Link
                href="/facility"
                className="transition-colors hover:text-primary"
              >
                Cổng Cơ sở Y tế
              </Link>
              <span className="text-border-strong">/</span>
              <Link
                href="/facility/contracts"
                className="transition-colors hover:text-primary"
              >
                Hợp đồng Hợp tác B2B
              </Link>
            </nav>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                Hợp đồng Hợp tác B2B
              </h1>
              <span className="rounded-sm bg-muted px-2 py-0.5 text-xs font-semibold text-foreground-secondary tabular-nums">
                {contract.contractNumber}
              </span>
              <Badge
                variant="outline"
                className={`h-6 rounded-full px-2.5 text-xs font-semibold ${headerStatus.className}`}
              >
                {headerStatus.label}
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Button
              asChild
              variant="outline"
              className="min-h-[44px] cursor-pointer rounded-md border-indigo-200 bg-indigo-50/70 px-3.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Link
                href={`/facility/complaints?tab=B2B&b2bContractId=${encodeURIComponent(contract.id)}`}
              >
                <MessageSquare className="size-4" strokeWidth={2} />
                <span>Khiếu nại / Thương lượng giá &amp; HĐ</span>
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push('/facility/contracts')}
              className="min-h-[44px] cursor-pointer rounded-md border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-surface-subtle"
            >
              <ArrowLeft className="size-4" strokeWidth={2} />
              <span>Quay lại danh sách</span>
            </Button>
          </div>
        </header>

        {/* 1-Row Key-Terms Summary Strip */}
        <Card className="rounded-xl border-border bg-background shadow-xs">
          <CardContent className="grid grid-cols-1 divide-y divide-border p-0 md:grid-cols-3 md:divide-x md:divide-y-0">
            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-success-subtle text-success">
                <Percent className="size-4" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">
                  Tỷ lệ phân chia
                </p>
                <p className="text-sm font-semibold text-foreground tabular-nums">
                  {contract.facilitySharePercent}% CSYT /{' '}
                  {contract.platformSharePercent}% FamiDoc
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <Calendar className="size-4" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">
                  Kỳ đối soát tự động
                </p>
                <p className="text-sm font-semibold text-foreground tabular-nums">
                  Ngày 01–05 hằng tháng
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-primary">
                <ShieldCheck className="size-4" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">
                  Thời hạn hiệu lực
                </p>
                <p className="text-sm font-semibold text-foreground tabular-nums">
                  {formatDateVi(contract.validFrom)} –{' '}
                  {formatDateVi(contract.validTo)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Phân hạng Cơ sở Y tế & Biểu phụ thu áp dụng */}
        <B2bPricingTierCard appliedPricing={contract.appliedPricing} />

        {/* Full-Width Signed PDF Viewer when ACTIVE with PDF */}
        {hasSignedPdf ? (
          <div className="space-y-4">
            {contract.terminationRequestStatus === 'PENDING' && (
              <div className="rounded-xl border border-warning/30 bg-warning-subtle px-4 py-3 text-xs text-warning-text">
                <strong>Đã gửi đề nghị chấm dứt hợp đồng</strong> — Đang chờ
                Quản trị viên xem xét bàn giao. Lý do:{' '}
                {contract.terminationRequestReason}
              </div>
            )}

            <Card className="overflow-hidden rounded-2xl border-border bg-background shadow-xs">
              <CardContent className="p-0">
                {isLoadingPdfPreview ? (
                  <div
                    role="status"
                    aria-label="Đang tải bản PDF hợp đồng đã ký"
                    className="h-[calc(100vh-220px)] min-h-[760px] w-full animate-pulse bg-muted"
                  />
                ) : pdfPreviewError ? (
                  <div className="p-6">
                    <Alert
                      variant="destructive"
                      className="rounded-xl border border-destructive/20 bg-destructive-subtle text-destructive"
                    >
                      <AlertTitle className="text-sm font-semibold">
                        Không thể hiển thị bản xem trước PDF
                      </AlertTitle>
                      <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <span>{pdfPreviewError}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setPdfRetryCount((c) => c + 1)}
                          className="min-h-[44px] cursor-pointer rounded-md border-destructive/30 bg-background text-xs font-semibold text-destructive hover:bg-destructive/10"
                        >
                          Thử lại
                        </Button>
                      </AlertDescription>
                    </Alert>
                  </div>
                ) : externalPdfHref || pdfBlobUrl ? (
                  <iframe
                    title="Bản PDF Hợp đồng Hợp tác B2B đã ký"
                    src={externalPdfHref ?? pdfBlobUrl ?? undefined}
                    className="block h-[calc(100vh-220px)] min-h-[760px] w-full border-0 bg-surface-subtle"
                  />
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : (
          /* Action-First 2-Column Layout */
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Main Column: Primary Signing / Active / Status Action Panel */}
          <div className="space-y-4 lg:col-span-8">
            <Card className="rounded-2xl border-border bg-background p-5 shadow-xs sm:p-6">
              <CardContent className="space-y-4 p-0">
                {isTerminatedOrRevision ? (
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-destructive-subtle text-destructive">
                        <AlertTriangle className="size-5" strokeWidth={2} />
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-base font-semibold text-destructive">
                          Hợp đồng đã từ chối / đang chờ điều chỉnh
                        </h2>
                        {(contract.revisionReason || contract.rejectionReason) && (
                          <p className="text-sm text-muted-foreground">
                            Lý do:{' '}
                            {contract.revisionReason || contract.rejectionReason}
                          </p>
                        )}
                        {contract.terminatedReason && (
                          <p className="text-sm text-muted-foreground">
                            Lý do chấm dứt: {contract.terminatedReason}
                          </p>
                        )}
                      </div>
                    </div>

                    <Button
                      asChild
                      variant="outline"
                      className="min-h-[44px] shrink-0 rounded-md border-border bg-background text-sm font-semibold text-primary hover:bg-primary-soft"
                    >
                      <Link href="/facility/contracts">Quay lại danh sách</Link>
                    </Button>
                  </div>
                ) : contract.facilitySigned ? (
                  <div className="space-y-4">
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-subtle text-success">
                          <CheckCircle2 className="size-5" strokeWidth={2} />
                        </div>
                        <div className="space-y-1">
                          <h2 className="text-base font-semibold text-success">
                            {contract.status === 'ACTIVE'
                              ? 'Hợp đồng Hợp tác B2B đang có hiệu lực'
                              : 'Cơ sở y tế đã hoàn tất ký bước 1 — Chờ Admin ký kích hoạt'}
                          </h2>
                          <p className="text-sm text-muted-foreground">
                            {contract.status === 'ACTIVE'
                              ? 'Cơ sở y tế đã hoàn tất ký kết và có thể quản lý danh sách bác sĩ gia đình.'
                              : 'FamiDoc sẽ hoàn tất chữ ký bước 2 để kích hoạt hợp đồng trên hệ thống.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                      {contract.status === 'ACTIVE' && (
                        <Button
                          asChild
                          className="min-h-[44px] rounded-md bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
                        >
                          <Link href="/facility/doctors">
                            <span>Quản lý Bác sĩ &amp; CCHN</span>
                            <ArrowRight className="size-4" strokeWidth={2} />
                          </Link>
                        </Button>
                      )}

                      {externalPdfHref && (
                        <a
                          href={externalPdfHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-border bg-background px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary-soft"
                        >
                          <Download className="size-4" strokeWidth={2} />
                          <span>Tải bản PDF đã ký</span>
                        </a>
                      )}

                      {contract.status === 'ACTIVE' &&
                        contract.terminationRequestStatus !== 'PENDING' && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowTermReqModal(true)}
                            className="min-h-[44px] cursor-pointer rounded-md border-destructive/20 bg-destructive-subtle px-4 text-sm font-semibold text-destructive hover:bg-destructive/10"
                          >
                            Đề nghị chấm dứt hợp đồng
                          </Button>
                        )}
                    </div>

                    {contract.terminationRequestStatus === 'PENDING' && (
                      <div className="rounded-xl border border-warning/30 bg-warning-subtle px-4 py-3 text-xs text-warning-text">
                        <strong>Đã gửi đề nghị chấm dứt hợp đồng</strong> — Đang
                        chờ Quản trị viên xem xét bàn giao. Lý do:{' '}
                        {contract.terminationRequestReason}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <h2 className="text-base font-semibold text-foreground">
                          Xác nhận chấp thuận điều khoản &amp; Ký số tuần tự (Bước 1)
                        </h2>
                        <p className="text-sm text-muted-foreground tabular-nums">
                          Cơ sở y tế xác nhận tỷ lệ phân chia{' '}
                          {contract.facilitySharePercent}% CSYT /{' '}
                          {contract.platformSharePercent}% FamiDoc trước khi
                          Admin ký kích hoạt bước 2.
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setShowRejectModal(true)}
                        className="min-h-[44px] shrink-0 cursor-pointer rounded-md border-destructive/25 bg-destructive-subtle px-4 text-sm font-semibold text-destructive hover:bg-destructive/10"
                      >
                        Yêu cầu sửa điều khoản
                      </Button>
                    </div>

                    <B2bDocumensoSignPanel
                      contractId={contract.id}
                      onSyncCompleted={() => {
                        void loadContract();
                        if (typeof window !== 'undefined') {
                          window.dispatchEvent(
                            new Event(FACILITY_GATE_REFRESH_EVENT)
                          );
                        }
                      }}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Side Column: 2-Party Signature Progress + Partner Summary + Full Contract Modal Trigger */}
          <aside className="space-y-4 lg:col-span-4">
            {/* 2-Party Signature Progress */}
            <Card className="rounded-2xl border-border bg-background p-5 shadow-xs">
              <CardContent className="space-y-3.5 p-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground">
                    Tiến độ ký kết 2 bên
                  </h2>
                  <Badge
                    variant="outline"
                    className="h-6 rounded-full border-border bg-surface-subtle px-2.5 text-xs font-medium text-muted-foreground"
                  >
                    Luật GDĐT 20/2023
                  </Badge>
                </div>

                {/* Bên B (CSYT) */}
                <div
                  className={`space-y-2 rounded-xl border p-3.5 ${
                    contract.facilitySigned
                      ? 'border-success/25 bg-success-subtle'
                      : 'border-warning/30 bg-warning-subtle'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Bước 1 · Đại diện Bên B (CSYT)
                    </span>
                    {contract.facilitySigned ? (
                      <CheckCircle2
                        className="size-4 shrink-0 text-success"
                        strokeWidth={2}
                      />
                    ) : (
                      <Clock
                        className="size-4 shrink-0 text-warning-text"
                        strokeWidth={2}
                      />
                    )}
                  </div>
                  {contract.facilitySigned ? (
                    <Badge
                      variant="outline"
                      className="h-auto min-h-6 whitespace-normal rounded-full border-success/25 bg-background px-2.5 py-0.5 text-xs font-semibold text-success"
                    >
                      Đã ký số bởi {contract.facilityName}
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="h-auto min-h-6 whitespace-normal rounded-full border-warning/30 bg-background px-2.5 py-0.5 text-xs font-semibold text-warning-text"
                    >
                      Chờ đại diện CSYT ký xác nhận
                    </Badge>
                  )}
                </div>

                {/* Bên A (FamiDoc) */}
                <div
                  className={`space-y-2 rounded-xl border p-3.5 ${
                    contract.adminSigned
                      ? 'border-success/25 bg-success-subtle'
                      : 'border-warning/30 bg-warning-subtle'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Bước 2 · Đại diện Bên A (FamiDoc)
                    </span>
                    {contract.adminSigned ? (
                      <CheckCircle2
                        className="size-4 shrink-0 text-success"
                        strokeWidth={2}
                      />
                    ) : (
                      <Clock
                        className="size-4 shrink-0 text-warning-text"
                        strokeWidth={2}
                      />
                    )}
                  </div>
                  {contract.adminSigned ? (
                    <Badge
                      variant="outline"
                      className="h-auto min-h-6 whitespace-normal rounded-full border-success/25 bg-background px-2.5 py-0.5 text-xs font-semibold text-success"
                    >
                      Đã ký số bởi FamiDoc
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="h-auto min-h-6 whitespace-normal rounded-full border-warning/30 bg-background px-2.5 py-0.5 text-xs font-semibold text-warning-text"
                    >
                      Chờ FamiDoc ký duyệt
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>
        )}

        {/* Dialog: Đề nghị chấm dứt hợp đồng B2B đang hiệu lực */}
        <Dialog
          open={showTermReqModal}
          onOpenChange={(open) => {
            if (isSigning) return;
            setShowTermReqModal(open);
            if (!open) setTermReqReason('');
          }}
        >
          <DialogContent className="rounded-2xl border-border bg-background sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-lg font-semibold text-foreground">
                Đề nghị chấm dứt Hợp đồng B2B
              </DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                Hợp đồng vẫn tiếp tục có hiệu lực cho tới khi Quản trị viên
                FamiDoc kiểm tra ràng buộc và phê duyệt chấm dứt.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label
                htmlFor="detail-term-reason"
                className="text-xs font-semibold text-foreground"
              >
                Lý do đề nghị chấm dứt{' '}
                <span className="text-destructive">*</span>
              </Label>
              <textarea
                id="detail-term-reason"
                rows={3}
                minLength={5}
                maxLength={200}
                value={termReqReason}
                onChange={(e) => setTermReqReason(e.target.value)}
                placeholder="Nhập lý do từ 5 đến 200 ký tự..."
                className="w-full rounded-md border border-border bg-background p-3 text-sm text-foreground placeholder:text-placeholder focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20"
              />
              <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                <span>
                  {termReqReason.trim().length > 0 &&
                  termReqReason.trim().length < 5
                    ? 'Vui lòng nhập tối thiểu 5 ký tự.'
                    : 'Tối thiểu 5, tối đa 200 ký tự'}
                </span>
                <span>{termReqReason.trim().length}/200</span>
              </div>
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isSigning}
                onClick={() => setShowTermReqModal(false)}
                className="min-h-[44px] cursor-pointer rounded-md border-border text-sm font-semibold text-foreground"
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={
                  isSigning ||
                  termReqReason.trim().length < 5 ||
                  termReqReason.trim().length > 200
                }
                onClick={() => void handleRequestTermination()}
                className="min-h-[44px] cursor-pointer rounded-md text-sm font-semibold"
              >
                {isSigning ? 'Đang gửi...' : 'Gửi đề nghị chấm dứt'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog: Yêu cầu đàm phán sửa đổi */}
        <Dialog
          open={showRejectModal}
          onOpenChange={(open) => {
            if (isSigning) return;
            setShowRejectModal(open);
            if (!open) setRejectionReason('');
          }}
        >
          <DialogContent className="rounded-2xl border-border bg-background sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-lg font-semibold text-foreground">
                Yêu cầu điều chỉnh điều khoản B2B
              </DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                Nhập nội dung đề xuất điều chỉnh (5–200 ký tự) để gửi lại cho
                FamiDoc xem xét.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <Label
                htmlFor="detail-reject-reason"
                className="text-xs font-semibold text-foreground"
              >
                Nội dung đề xuất
              </Label>
              <textarea
                id="detail-reject-reason"
                rows={3}
                minLength={5}
                maxLength={200}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Ví dụ: Cơ sở y tế đề xuất điều chỉnh tỷ lệ phân chia hoặc ngày đối soát..."
                className="w-full rounded-md border border-border bg-background p-3 text-sm text-foreground placeholder:text-placeholder focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20"
              />
              <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                <span>
                  {rejectionReason.trim().length > 0 &&
                  rejectionReason.trim().length < 5
                    ? 'Vui lòng nhập tối thiểu 5 ký tự.'
                    : 'Tối thiểu 5, tối đa 200 ký tự'}
                </span>
                <span>{rejectionReason.trim().length}/200</span>
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (isSigning) return;
                  setShowRejectModal(false);
                  setRejectionReason('');
                }}
                disabled={isSigning}
                className="min-h-[44px] cursor-pointer rounded-md border-border text-sm font-semibold text-foreground"
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={
                  isSigning ||
                  rejectionReason.trim().length < 5 ||
                  rejectionReason.trim().length > 200
                }
                onClick={() => void handleExecuteReject()}
                className="min-h-[44px] cursor-pointer rounded-md text-sm font-semibold"
              >
                {isSigning ? 'Đang gửi...' : 'Gửi yêu cầu'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
