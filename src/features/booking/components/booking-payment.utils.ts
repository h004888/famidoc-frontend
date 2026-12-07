import {
  contractsApi,
  type VietQRPaymentRequestDto,
} from '@/lib/api/contracts.api';
import {
  isOpenSupportCaseStatus,
  supportCasesApi,
  type SupportCaseSummary,
} from '@/lib/api/support-cases.api';
import { readBlockingReasonsFromError } from '@/lib/payment-blocking-reasons';

export type OpenPaymentIssue = Pick<
  SupportCaseSummary,
  'id' | 'caseCode' | 'status'
>;

export type PaymentLoadOutcome =
  | { kind: 'active'; payment: VietQRPaymentRequestDto | null }
  | {
      kind: 'payment';
      payment: VietQRPaymentRequestDto;
      openIssue?: OpenPaymentIssue;
    }
  | { kind: 'needs_signing'; message: string; blockingReasons: string[] }
  | { kind: 'error'; message: string; blockingReasons: string[] };

export const REVIEW_REASON_LABELS: Record<string, string> = {
  LATE_PAYMENT:
    'Giao dịch chuyển khoản đến sau khi mã VietQR hết hạn 15 phút.',
  WRONG_ACCOUNT:
    'Giao dịch chuyển sai số tài khoản hoặc ngân hàng thụ hưởng.',
  AMOUNT_MISMATCH:
    'Số tiền chuyển khoản không khớp với số tiền trên hóa đơn.',
  SUPERSEDED_REQUEST:
    'Giao dịch sử dụng mã thanh toán cũ đã được thay thế.',
  CANCELLED_REQUEST: 'Giao dịch chuyển vào mã thanh toán đã hủy.',
  ALREADY_PAID: 'Mã thanh toán này đã được ghi nhận giao dịch trước đó.',
  CONTRACT_UNAVAILABLE:
    'Hợp đồng hiện không ở trạng thái sẵn sàng kích hoạt.',
  BEFORE_REQUEST:
    'Thời gian giao dịch xảy ra trước khi mã thanh toán được tạo.',
  FUTURE_TRANSACTION: 'Thời gian giao dịch không hợp lệ.',
  DUPLICATE_BANK_REFERENCE: 'Mã tham chiếu ngân hàng bị trùng lặp.',
  MISSING_CODE: 'Nội dung chuyển khoản thiếu mã thanh toán.',
  AMBIGUOUS_CODE:
    'Nội dung chuyển khoản chứa nhiều mã thanh toán không rõ ràng.',
  UNKNOWN_CODE: 'Mã thanh toán trong nội dung chuyển khoản không khớp.',
};

export const GENERIC_BLOCKING_MESSAGE =
  'Hợp đồng chưa đủ điều kiện để thanh toán VietQR. Vui lòng xem chi tiết bên dưới.';

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')} đ`;
}

export function formatRemaining(expiresAt: string | undefined): number {
  if (!expiresAt) return 0;
  return Math.max(0, Date.parse(expiresAt) - Date.now());
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function isClosedPayment(payment: VietQRPaymentRequestDto) {
  return payment.status === 'EXPIRED' || payment.status === 'CANCELLED';
}

export async function isPaidContractActive(
  payment: VietQRPaymentRequestDto,
  contractId: string,
  addendumId?: string,
): Promise<boolean> {
  if (
    addendumId ||
    payment.addendumId ||
    payment.status !== 'PAID' ||
    payment.contractId !== contractId
  ) {
    return false;
  }
  if (payment.activation) return payment.activation.activated;

  const gate = await contractsApi.getFamilyGateStatus().catch(() => null);
  if (
    gate?.activeContracts?.some((c) => c.id === contractId) ||
    gate?.activeContract?.id === contractId
  ) {
    return true;
  }

  const detail = await contractsApi
    .getMedicalContractDetail(contractId)
    .catch(() => null);
  return detail?.contractStatus === 'ACTIVE';
}

async function resolveIssuedPayment(
  request: VietQRPaymentRequestDto,
  contractId: string,
  addendumId?: string,
): Promise<PaymentLoadOutcome> {
  const latest =
    request.status === 'PAID' && !addendumId && !request.activation
      ? await contractsApi.getPaymentStatus(request.id).catch(() => null)
      : null;
  const payment =
    latest?.status === 'PAID' && latest.id === request.id ? latest : request;
  return {
    kind: (await isPaidContractActive(payment, contractId, addendumId))
      ? 'active'
      : 'payment',
    payment,
  };
}

async function resolvePaymentOrContractState(
  contractId: string,
  addendumId?: string,
): Promise<PaymentLoadOutcome> {
  const storageKey = `famidoc:payment-request:${contractId}:${addendumId ?? ''}`;
  try {
    const openCases = await supportCasesApi
      .list({
        type: 'PAYMENT_ISSUE',
        contractId,
        onlyOpen: true,
        limit: 50,
      })
      .catch(() => null);
    const openIssue = openCases?.items.find(
      (item) =>
        item.invoiceId &&
        isOpenSupportCaseStatus(item.status) &&
        (item.invoice?.addendumId ?? undefined) === addendumId,
    );
    if (openIssue?.invoiceId) {
      const request = await contractsApi.getPaymentStatus(openIssue.invoiceId);
      const outcome = await resolveIssuedPayment(
        request,
        contractId,
        addendumId,
      );
      return outcome.kind === 'payment' ? { ...outcome, openIssue } : outcome;
    }

    const request = addendumId
      ? await contractsApi.createVietQRPayment(contractId, addendumId)
      : await contractsApi.createVietQRPayment(contractId);
    try {
      sessionStorage.setItem(storageKey, request.id);
    } catch {
      // Bộ nhớ trình duyệt có thể bị vô hiệu hóa.
    }
    return await resolveIssuedPayment(request, contractId, addendumId);
  } catch (error) {
    const blockingReasons = readBlockingReasonsFromError(error);
    try {
      const previousRequestId = sessionStorage.getItem(storageKey);
      if (previousRequestId) {
        const request = await contractsApi.getPaymentStatus(previousRequestId);
        if (
          request.status === 'PAID' &&
          request.contractId === contractId &&
          (request.addendumId ?? undefined) === addendumId
        ) {
          const active = await isPaidContractActive(
            request,
            contractId,
            addendumId,
          );
          return { kind: active ? 'active' : 'payment', payment: request };
        }
      }
    } catch {
      // Giữ lỗi khởi tạo nếu chưa lấy được trạng thái yêu cầu đã tạo.
    }
    try {
      const detail = await contractsApi.getMedicalContractDetail(contractId);
      if (!addendumId && detail?.contractStatus === 'PAID_PENDING_APPROVAL') {
        if (typeof window !== 'undefined') {
          window.location.assign(
            `/booking/status?contractId=${encodeURIComponent(contractId)}`,
          );
        }
        return { kind: 'active', payment: null };
      }
      if (!addendumId && detail?.contractStatus === 'ACTIVE') {
        return { kind: 'active', payment: null };
      }
      if (detail?.contractStatus === 'PENDING_DOCTOR_REVIEW') {
        return {
          kind: 'needs_signing',
          message:
            'Hồ sơ sức khỏe ban đầu đang chờ bác sĩ thẩm định trước khi mở ký hợp đồng 4 bên và thanh toán VietQR.',
          blockingReasons,
        };
      }
      if (detail?.contractStatus === 'APPROVAL_REJECTED') {
        return {
          kind: 'error',
          message: detail.rejectionReason
            ? `Hợp đồng đã bị từ chối ở bước thẩm định: ${detail.rejectionReason}`
            : 'Hợp đồng đã bị từ chối ở bước thẩm định sức khỏe ban đầu nên không thể thanh toán.',
          blockingReasons,
        };
      }
      if (detail?.contractStatus === 'APPROVAL_EXPIRED') {
        return {
          kind: 'error',
          message:
            'Hợp đồng đã quá thời hạn thẩm định 24 giờ và tự động hủy nên không thể thanh toán.',
          blockingReasons,
        };
      }
      if (detail?.contractStatus === 'PENDING_APPROVAL') {
        return {
          kind: 'needs_signing',
          message:
            'Hợp đồng chưa hoàn tất đủ 4 chữ ký số trên Documenso để mở thanh toán VietQR.',
          blockingReasons,
        };
      }
    } catch {
      // Giữ nguyên thông báo lỗi khởi tạo VietQR nếu không đọc được chi tiết hợp đồng.
    }
    return {
      kind: 'error',
      message:
        blockingReasons.length > 0
          ? GENERIC_BLOCKING_MESSAGE
          : error instanceof Error
            ? error.message
            : 'Không thể khởi tạo yêu cầu thanh toán VietQR.',
      blockingReasons,
    };
  }
}

const inFlightPaymentLoads = new Map<string, Promise<PaymentLoadOutcome>>();

export function loadPaymentStateSingleFlight(
  contractId: string,
  addendumId?: string,
): Promise<PaymentLoadOutcome> {
  const key = `${contractId}:${addendumId ?? ''}`;
  const existing = inFlightPaymentLoads.get(key);
  if (existing) {
    return existing;
  }
  const promise = resolvePaymentOrContractState(contractId, addendumId).finally(
    () => {
      if (inFlightPaymentLoads.get(key) === promise) {
        inFlightPaymentLoads.delete(key);
      }
    },
  );
  inFlightPaymentLoads.set(key, promise);
  return promise;
}

export function resetInFlightPaymentLoadsForTest() {
  inFlightPaymentLoads.clear();
}
