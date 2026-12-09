'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  FilePlus2,
  FileText,
  Home,
  Package,
  Printer,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  Users,
  Video,
} from 'lucide-react';
import {
  PaymentIssueDialog,
  type PaymentIssueContext,
} from '@/components/shared/payment-issue-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  paymentsApi,
  type FamilyPaymentRequestItem,
} from '@/lib/api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import { cn } from '@/lib/utils';
import { FamilyReceiptDetailDialog } from './family-receipt-detail-dialog';

interface FamilyBillingDetailViewProps {
  invoiceId: string;
}

const PAYMENT_STATUS_BADGE: Record<
  string,
  { label: string; className: string }
> = {
  PENDING: {
    label: 'Chờ thanh toán',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  PAID: {
    label: 'Đã thanh toán',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  EXPIRED: {
    label: 'Hết hạn mã QR',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'border-slate-300 bg-slate-100 text-slate-700',
  },
};

const dateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const shortDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function formatVnd(value: number | null | undefined): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `${safe.toLocaleString('vi-VN')} đ`;
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? dateTimeFormatter.format(parsed)
    : value;
}

function formatShortDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? shortDateFormatter.format(parsed)
    : value;
}

function getReceiptTypeLabel(item: FamilyPaymentRequestItem): string {
  if (!item.addendumId && !item.addendumNumber) {
    return 'Hợp đồng dịch vụ gốc';
  }
  const code = item.addendumNumber ? `#${item.addendumNumber}` : '';
  switch (item.addendumType) {
    case 'ADD_MEMBER':
      return `Phụ lục hợp đồng ${code} (Thêm thành viên)`.trim();
    case 'UPGRADE_PACKAGE':
      return `Phụ lục hợp đồng ${code} (Nâng cấp gói)`.trim();
    case 'ADD_HOME_VISITS':
      return `Phụ lục hợp đồng ${code} (Bổ sung lượt khám)`.trim();
    default:
      return `Phụ lục hợp đồng ${code}`.trim();
  }
}

function getAddendumTypeName(type?: string | null): string {
  switch (type) {
    case 'ADD_MEMBER':
      return 'Thêm thành viên';
    case 'UPGRADE_PACKAGE':
      return 'Nâng cấp gói dịch vụ';
    case 'ADD_HOME_VISITS':
      return 'Bổ sung lượt khám tại nhà';
    case 'EXTEND_TERM':
    case 'RENEW':
      return 'Gia hạn thời hạn hợp đồng';
    default:
      return 'Phụ lục hợp đồng';
  }
}

function getQuotaPeriodLabel(period?: string | null): string {
  if (period === 'PER_MONTH') return '/ tháng';
  return '/ trọn kỳ';
}

function isAddendumEntry(entry: FamilyPaymentRequestItem): boolean {
  return Boolean(entry.addendumId || entry.addendumNumber);
}

export function FamilyBillingDetailView({
  invoiceId,
}: FamilyBillingDetailViewProps) {
  const [item, setItem] = useState<FamilyPaymentRequestItem | null>(null);
  const [allRequests, setAllRequests] = useState<FamilyPaymentRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);

  const [selectedAddendumReceipt, setSelectedAddendumReceipt] =
    useState<FamilyPaymentRequestItem | null>(null);

  const [issueOpen, setIssueOpen] = useState(false);
  const [issueContext, setIssueContext] = useState<PaymentIssueContext | null>(
    null,
  );
  const [issueCaseId, setIssueCaseId] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await paymentsApi.listMyPaymentRequests();
      const safeList = list ?? [];
      const matched = safeList.find((entry) => entry.id === invoiceId) ?? null;
      setAllRequests(safeList);
      setItem(matched);
    } catch (cause) {
      setError(
        extractErrorMessage(cause, 'Không thể tải chi tiết hóa đơn thanh toán.'),
      );
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleOpenIssueFor = (target: FamilyPaymentRequestItem) => {
    setIssueContext({
      contractId: target.contractId,
      contractNumber: target.contractNumber,
      packageName: target.packageName,
      invoiceId: target.id,
      paymentCode: target.paymentCode,
      transferContent: target.transferContent,
      amountVnd: target.amountVnd,
      paymentStatus: target.status,
      latestTransaction: target.latestTransaction,
    });
    setIssueCaseId(target.openSupportCase?.id ?? null);
    setIssueOpen(true);
  };

  const handleOpenIssue = () => {
    if (!item) return;
    handleOpenIssueFor(item);
  };

  if (loading) {
    return (
      <div
        role="status"
        className="mx-auto flex max-w-5xl items-center justify-center gap-2 px-4 py-16 text-sm text-slate-500"
      >
        <RefreshCw className="size-4 animate-spin text-primary" aria-hidden="true" />
        <span>Đang tải chi tiết hóa đơn…</span>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-6">
        <Link
          href="/family/billing"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Quay lại danh sách Hóa đơn</span>
        </Link>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          {error || 'Không tìm thấy thông tin hóa đơn này.'}
        </div>
      </div>
    );
  }

  const statusInfo = PAYMENT_STATUS_BADGE[item.status] ?? {
    label: item.status,
    className: 'border-slate-200 bg-slate-50 text-slate-700',
  };
  const totalAmount =
    typeof item.amountVnd === 'number' && Number.isFinite(item.amountVnd)
      ? item.amountVnd
      : 0;
  const grossAmount =
    typeof item.grossAmountVnd === 'number' && Number.isFinite(item.grossAmountVnd)
      ? item.grossAmountVnd
      : totalAmount;
  const vatAmount =
    typeof item.vatAmountVnd === 'number' && Number.isFinite(item.vatAmountVnd)
      ? item.vatAmountVnd
      : 0;
  const bankReference =
    item.latestTransaction?.referenceCode ||
    item.latestTransaction?.providerTransactionId ||
    '';
  const gatewayName =
    item.latestTransaction?.gateway || item.expectedGateway || 'VietQR';

  const currentIsAddendum = isAddendumEntry(item);
  const baseContractInvoice = currentIsAddendum
    ? allRequests.find(
        (entry) =>
          entry.contractId === item.contractId &&
          !isAddendumEntry(entry) &&
          entry.status === 'PAID',
      ) ??
      allRequests.find(
        (entry) => entry.contractId === item.contractId && !isAddendumEntry(entry),
      ) ??
      null
    : item;

  const contractAddenda = (() => {
    const raw = allRequests.filter(
      (entry) =>
        entry.contractId === item.contractId &&
        isAddendumEntry(entry) &&
        entry.id !== item.id,
    );
    const paidAddendumIds = new Set(
      raw
        .filter((a) => a.status === 'PAID' && a.addendumId)
        .map((a) => a.addendumId as string),
    );
    return raw.filter((a) => {
      if (
        (a.status === 'EXPIRED' || a.status === 'CANCELLED') &&
        a.addendumId &&
        paidAddendumIds.has(a.addendumId)
      ) {
        return false;
      }
      return true;
    });
  })();

  const paidAddendaTotal = contractAddenda
    .filter((a) => a.status === 'PAID')
    .reduce((sum, a) => sum + (Number.isFinite(a.amountVnd) ? a.amountVnd : 0), 0);
  const pkg = item.packageDetails;

  const handleCopyReference = async () => {
    if (!bankReference) return;
    try {
      await navigator.clipboard?.writeText(bankReference);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // Ignore clipboard error.
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href="/family/billing"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Quay lại danh sách Hóa đơn</span>
        </Link>
        {currentIsAddendum && baseContractInvoice && (
          <Link
            href={`/family/billing/${baseContractInvoice.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
          >
            <FileText className="size-3.5" aria-hidden="true" />
            <span>Xem hóa đơn Hợp đồng gốc #{baseContractInvoice.paymentCode}</span>
          </Link>
        )}
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
              Chi tiết Hóa đơn #{item.paymentCode}
            </h1>
            <Badge
              variant="outline"
              className={cn('text-xs font-semibold', statusInfo.className)}
            >
              {statusInfo.label}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            FamiDoc Pro · Xác nhận tự động qua {item.paymentGateway || 'VietQR'} / SePay · Ghi nhận lúc{' '}
            <span className="tabular-nums">
              {formatDateTime(item.paidAt || item.createdAt)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="rounded-xl text-xs font-semibold cursor-pointer"
          >
            <Printer className="mr-1.5 size-3.5" aria-hidden="true" />
            In / Lưu PDF
          </Button>
          <Button asChild size="sm" className="rounded-xl text-xs font-semibold">
            <Link href={`/family/subscription/${item.contractId}`}>
              <FileText className="mr-1.5 size-3.5" aria-hidden="true" />
              Xem gói &amp; Hợp đồng PDF
            </Link>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Thông tin gói & hợp đồng */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Thông tin gói &amp; Hợp đồng
          </h2>
          <dl className="space-y-2.5 text-xs sm:text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500">Gói dịch vụ</dt>
              <dd className="text-right font-semibold text-slate-900">
                {item.packageName}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500">Mã hợp đồng</dt>
              <dd className="text-right font-semibold text-slate-900 tabular-nums">
                #{item.contractNumber}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500">Loại thu</dt>
              <dd className="text-right font-semibold text-slate-900">
                {getReceiptTypeLabel(item)}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500">Cơ sở y tế</dt>
              <dd className="text-right font-semibold text-slate-900">
                {item.facilityName}
              </dd>
            </div>
            {item.doctorName && (
              <div className="flex items-start justify-between gap-4">
                <dt className="text-slate-500">Bác sĩ phụ trách</dt>
                <dd className="text-right font-semibold text-slate-900">
                  {item.doctorName}
                </dd>
              </div>
            )}
            {(item.contractStartDate || item.contractEndDate) && (
              <div className="flex items-start justify-between gap-4">
                <dt className="text-slate-500">Thời hạn hiệu lực</dt>
                <dd className="text-right font-semibold text-slate-900 tabular-nums">
                  {formatShortDate(item.contractStartDate)} –{' '}
                  {formatShortDate(item.contractEndDate)}
                </dd>
              </div>
            )}
            {typeof item.memberCount === 'number' && (
              <div className="flex items-start justify-between gap-4">
                <dt className="text-slate-500">Thành viên áp dụng</dt>
                <dd className="text-right font-semibold text-slate-900 tabular-nums">
                  {item.memberCount} thành viên
                </dd>
              </div>
            )}
          </dl>
        </section>

        {/* Chi tiết số tiền & Chứng từ giao dịch */}
        <div className="space-y-6">
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Chi tiết số tiền
            </h2>
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Giá gói dịch vụ (Gross)</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatVnd(grossAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Thuế GTGT (VAT)</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatVnd(vatAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-base font-bold text-slate-900">
                <span>Tổng đã thanh toán</span>
                <span className="text-primary tabular-nums">
                  {formatVnd(totalAmount)}
                </span>
              </div>
              {!currentIsAddendum && paidAddendaTotal > 0 && (
                <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/60 px-3 py-2 text-xs font-semibold text-indigo-950">
                  <span>Tổng gồm phụ lục đã thanh toán</span>
                  <span className="tabular-nums text-indigo-700">
                    {formatVnd(totalAmount + paidAddendaTotal)}
                  </span>
                </div>
              )}
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Chứng từ giao dịch ngân hàng (SePay)
            </h2>
            <dl className="space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Ngân hàng / STK nhận</dt>
                <dd className="font-semibold text-slate-900 tabular-nums">
                  {gatewayName}
                  {item.expectedAccountNumber
                    ? ` · ${item.expectedAccountNumber}`
                    : ''}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Mã giao dịch</dt>
                <dd className="flex items-center gap-1.5 font-semibold text-slate-900 tabular-nums">
                  <span>{bankReference || '—'}</span>
                  {bankReference && (
                    <button
                      type="button"
                      onClick={() => void handleCopyReference()}
                      aria-label="Sao chép mã giao dịch"
                      className="inline-flex items-center rounded border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100 print:hidden cursor-pointer"
                    >
                      {copiedRef ? (
                        <Check className="size-3 text-emerald-600" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                    </button>
                  )}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-slate-500">Nội dung CK</dt>
                <dd className="text-right font-medium text-slate-800 wrap-anywhere">
                  {item.transferContent}
                </dd>
              </div>
              {item.latestTransaction?.outcome && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Đối chiếu</dt>
                  <dd className="font-semibold text-emerald-700">
                    {item.latestTransaction.outcome}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </div>

      {/* Giá gói & Quyền lợi gói dịch vụ */}
      {pkg && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Package className="size-4 text-primary shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900">
                Giá gói &amp; Quyền lợi gói dịch vụ
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {pkg.packageCode && (
                <Badge
                  variant="outline"
                  className="border-slate-200 bg-slate-50 text-slate-700 text-[11px] font-semibold tabular-nums"
                >
                  {pkg.packageCode}
                </Badge>
              )}
              <Badge
                variant="outline"
                className="border-blue-200 bg-blue-50 text-blue-800 text-[11px] font-semibold"
              >
                Thời hạn {pkg.durationMonths} tháng
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Giá gói niêm yết
              </div>
              <div className="mt-1 text-base font-bold text-primary tabular-nums">
                {formatVnd(pkg.basePriceVnd)}
              </div>
              {pkg.additionalMemberMonthlyPriceVnd > 0 && (
                <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                  Thêm thành viên: +{formatVnd(pkg.additionalMemberMonthlyPriceVnd)}/người/tháng
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Home className="size-3.5 text-emerald-600" aria-hidden="true" />
                <span>Khám bác sĩ tại nhà</span>
              </div>
              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                {pkg.periodicVisitsQuota} lượt{' '}
                <span className="text-xs font-medium text-slate-500">
                  {getQuotaPeriodLabel(pkg.quotaPeriod)}
                </span>
              </div>
              {typeof pkg.homeVisitUnitPriceVnd === 'number' &&
                pkg.homeVisitUnitPriceVnd > 0 && (
                  <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    Đơn giá lượt lẻ: {formatVnd(pkg.homeVisitUnitPriceVnd)}
                  </div>
                )}
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Video className="size-3.5 text-indigo-600" aria-hidden="true" />
                <span>Tư vấn Video (Telehealth)</span>
              </div>
              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                {pkg.videoQuotaPolicy === 'UNLIMITED'
                  ? 'Không giới hạn'
                  : `${pkg.telehealthQuota} lượt`}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-600">
                {pkg.videoQuotaPolicy === 'UNLIMITED'
                  ? 'Gọi tư vấn từ xa miễn phí trong kỳ'
                  : `Áp dụng ${getQuotaPeriodLabel(pkg.quotaPeriod)}`}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Users className="size-3.5 text-amber-600" aria-hidden="true" />
                <span>Thành viên gia đình</span>
              </div>
              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                Tối đa {pkg.maxMembers} người
              </div>
              <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                Gói bao gồm sẵn {pkg.includedMembers} thành viên
              </div>
            </div>
          </div>

          {pkg.description.trim().length > 0 && (
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs text-slate-700 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <CheckCircle2 className="size-3.5 text-emerald-600" aria-hidden="true" />
                <span>Mô tả &amp; Quyền lợi chi tiết của gói {pkg.packageName}</span>
              </div>
              <p className="whitespace-pre-wrap leading-relaxed text-slate-600">
                {pkg.description}
              </p>
            </div>
          )}

          {item.doctorName && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 pt-1">
              <Stethoscope className="size-3.5 text-primary" aria-hidden="true" />
              <span>
                Bác sĩ gia đình phụ trách:{' '}
                <strong className="text-slate-900">{item.doctorName}</strong> (thuộc{' '}
                <strong className="text-slate-900">{item.facilityName}</strong>)
              </span>
            </div>
          )}
        </section>
      )}

      {/* Danh sách Phụ lục đi kèm của hợp đồng */}
      {!currentIsAddendum && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FilePlus2 className="size-4 text-indigo-600 shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900">
                Phụ lục đi kèm hợp đồng ({contractAddenda.length})
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Toàn bộ phụ lục phát sinh thuộc hợp đồng #{item.contractNumber}
            </span>
          </div>

          {contractAddenda.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center text-xs text-slate-500">
              Hợp đồng gốc này hiện chưa có phụ lục phát sinh nào đi kèm.
            </div>
          ) : (
            <div className="space-y-3">
              {contractAddenda.map((addendum) => {
                const addStatus = PAYMENT_STATUS_BADGE[addendum.status] ?? {
                  label: addendum.status,
                  className: 'border-slate-200 bg-slate-50 text-slate-700',
                };
                const details = addendum.addendumDetails;
                return (
                  <article
                    key={addendum.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/40 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className="border-indigo-200 bg-indigo-50 text-indigo-800 text-[11px] font-semibold"
                        >
                          {getAddendumTypeName(
                            details?.addendumType ?? addendum.addendumType,
                          )}
                        </Badge>
                        {(details?.addendumNumber || addendum.addendumNumber) && (
                          <span className="tabular-nums text-[11px] font-semibold text-slate-700">
                            #{details?.addendumNumber || addendum.addendumNumber}
                          </span>
                        )}
                        <Badge
                          variant="outline"
                          className={cn('text-[11px] font-semibold', addStatus.className)}
                        >
                          {addStatus.label}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 tabular-nums">
                        <span>
                          Mã hóa đơn:{' '}
                          <strong className="text-slate-900">
                            {addendum.paymentCode}
                          </strong>
                        </span>
                        <span>
                          Ghi nhận:{' '}
                          {formatDateTime(addendum.paidAt || addendum.createdAt)}
                        </span>
                      </div>

                      {details && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-slate-700">
                          {details.extraHomeVisits > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">
                              <Home className="size-3" aria-hidden="true" />+
                              {details.extraHomeVisits} lượt khám tại nhà
                            </span>
                          )}
                          {details.extraTelehealth > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-medium text-blue-800">
                              <Video className="size-3" aria-hidden="true" />+
                              {details.extraTelehealth} lượt tư vấn Video
                            </span>
                          )}
                          {details.extendedEndDate && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-medium text-indigo-800">
                              <CalendarClock className="size-3" aria-hidden="true" />
                              Gia hạn đến {formatShortDate(details.extendedEndDate)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-2 shrink-0">
                      <div className="text-sm font-bold text-primary tabular-nums">
                        {formatVnd(addendum.amountVnd)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 print:hidden">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedAddendumReceipt(addendum)}
                          className="rounded-xl bg-white text-xs font-semibold cursor-pointer"
                        >
                          Xem biên lai phụ lục
                        </Button>
                        {addendum.status === 'PENDING' && (
                          <Button
                            asChild
                            size="sm"
                            className="rounded-xl text-xs font-semibold"
                          >
                            <Link
                              href={`/family/billing?contractId=${addendum.contractId}&addendumId=${addendum.addendumId ?? ''}`}
                            >
                              Thanh toán ngay
                            </Link>
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      <div className="flex justify-end print:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleOpenIssue}
          className="rounded-xl border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
        >
          <ShieldAlert className="mr-1.5 size-3.5" aria-hidden="true" />
          {item.openSupportCase
            ? 'Xem trao đổi với Admin'
            : 'Báo lỗi chuyển khoản / Khiếu nại'}
        </Button>
      </div>

      <FamilyReceiptDetailDialog
        open={Boolean(selectedAddendumReceipt)}
        onOpenChange={(open) => {
          if (!open) setSelectedAddendumReceipt(null);
        }}
        item={selectedAddendumReceipt}
        onReportIssue={(target) => {
          setSelectedAddendumReceipt(null);
          handleOpenIssueFor(target);
        }}
      />

      <PaymentIssueDialog
        key={issueCaseId ?? issueContext?.invoiceId}
        open={issueOpen}
        onOpenChange={setIssueOpen}
        context={issueContext}
        existingCaseId={issueCaseId}
        onCaseChanged={() => {
          void loadDetail();
        }}
      />
    </div>
  );
}
