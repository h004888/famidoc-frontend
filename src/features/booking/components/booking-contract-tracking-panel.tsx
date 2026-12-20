'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import {
  DocumensoSigningEmbed,
  openSignedPdf,
} from '@/features/four-party-contract';
import {
  contractsApi,
  type BackendSignerRole,
  type MedicalContractDetailDto,
} from '@/lib/api';
import { FAMILY_GATE_REFRESH_EVENT } from '@/components/layout/family-subscription-gate';

export interface BookingContractTrackingPanelProps {
  contract: MedicalContractDetailDto;
  /** Làm mới tiến độ thủ công (nút duy nhất của trang, không lặp trong khung ký). */
  isRefreshing: boolean;
  onRefresh: () => void;
  onProceedPayment: () => void;
}

/** Các trạng thái backend coi như hợp đồng đã dừng/không còn chờ ký. */
const TERMINATED_STATUSES = new Set(['EXPIRED', 'TERMINATED', 'CANCELLED']);
const REJECTED_OR_EXPIRED_REVIEW_STATUSES = new Set([
  'APPROVAL_REJECTED',
  'APPROVAL_EXPIRED',
]);
const TOTAL_REQUIRED_SIGNERS = 4;

/**
 * Định dạng mốc thời gian sang ngày giờ Việt Nam; trả `null` khi chuỗi không hợp lệ
 * để nơi gọi tự quyết định fallback.
 */
export function formatVietnameseDateTime(value?: string | null): string | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return null;
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(timestamp));
}

function formatAmount(value?: string | number): string | null {
  if (value === undefined || value === null || value === '') return null;
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount)) return null;
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
}

function signingStateOf(contract: MedicalContractDetailDto) {
  const signedRoles = new Set<BackendSignerRole>(
    (contract.signatures ?? []).map((signature) => signature.signerRole)
  );
  const signedCount = signedRoles.size;
  const hasAllFourSignatures = signedCount >= TOTAL_REQUIRED_SIGNERS;
  const status = contract.contractStatus;
  const isActive = status === 'ACTIVE';
  const isPendingDoctorReview = status === 'PENDING_DOCTOR_REVIEW';
  const isReviewRejectedOrExpired = REJECTED_OR_EXPIRED_REVIEW_STATUSES.has(status);
  const isTerminated = TERMINATED_STATUSES.has(status);
  const isPaymentReady = status === 'PENDING_PAYMENT' && hasAllFourSignatures;
  const isAwaitingSignatures =
    !isActive &&
    !isPendingDoctorReview &&
    !isReviewRejectedOrExpired &&
    !isTerminated &&
    !isPaymentReady;

  return {
    signedRoles,
    isActive,
    isPendingDoctorReview,
    isReviewRejectedOrExpired,
    isTerminated,
    isPaymentReady,
    isAwaitingSignatures,
    hasAllFourSignatures,
    signedCount,
  };
}

export function isAwaitingBookingSignatures(
  contract: MedicalContractDetailDto | null | undefined
): boolean {
  if (!contract) return false;
  const state = signingStateOf(contract);
  return state.isAwaitingSignatures || state.isPendingDoctorReview;
}

interface PartyDescriptor {
  role: BackendSignerRole;
  partyCode: string;
  title: string;
  /** Tên thật của bên ký, ưu tiên dữ liệu hợp đồng thay vì mô tả chung. */
  name?: string;
  description: string;
}

function buildParties(contract: MedicalContractDetailDto): PartyDescriptor[] {
  const familyRepresentative =
    contract.familyUnit?.representativeUser?.fullName?.trim() ||
    contract.familyUnit?.representativeUser?.email?.trim();
  const facilityName = contract.facility?.facilityName?.trim();
  const doctorName =
    contract.doctor?.doctorName?.trim() ||
    contract.doctor?.user?.fullName?.trim();

  return [
    {
      role: 'FAMILY_REP',
      partyCode: 'Bên A',
      title: 'Đại diện Hộ gia đình',
      name: familyRepresentative,
      description: 'Ký xác nhận gói chăm sóc, thành viên và điều khoản hợp đồng.',
    },
    {
      role: 'HEALTHCARE_FACILITY',
      partyCode: 'Bên B',
      title: 'Cơ sở y tế',
      name: facilityName,
      description: 'Xác nhận bảo trợ chuyên môn và cơ sở vật chất.',
    },
    {
      role: 'ASSIGNED_DOCTOR',
      partyCode: 'Bên C',
      title: 'Bác sĩ gia đình phụ trách',
      name: doctorName,
      description: 'Chấp thuận tiếp nhận theo dõi sức khỏe hộ gia đình.',
    },
    {
      role: 'ADMIN',
      partyCode: 'Bên D',
      title: 'Nền tảng FamiDoc',
      name: 'Nền tảng FamiDoc',
      description: 'Kiểm soát hợp đồng điện tử và lưu trữ hồ sơ.',
    },
  ];
}

function resolveStatusLabel(state: ReturnType<typeof signingStateOf>): string {
  if (state.isActive) return 'Đang hiệu lực';
  if (state.isPendingDoctorReview) return 'Chờ bác sĩ thẩm định sức khỏe';
  if (state.isReviewRejectedOrExpired) return 'Chưa thể tiếp nhận';
  if (state.isTerminated) return 'Đã kết thúc';
  if (state.isPaymentReady) return 'Sẵn sàng thanh toán';
  if (state.signedRoles.has('FAMILY_REP')) {
    const remaining = Math.max(0, TOTAL_REQUIRED_SIGNERS - state.signedCount);
    return `Đang chờ ${remaining} bên còn lại (${state.signedCount}/${TOTAL_REQUIRED_SIGNERS})`;
  }
  return 'Đang chờ đại diện hộ gia đình ký';
}

const STATUS_TONE: Record<'active' | 'payment' | 'waiting' | 'closed', string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  payment: 'border-primary/25 bg-primary/10 text-primary',
  waiting: 'border-amber-200 bg-amber-50 text-amber-800',
  closed: 'border-slate-200 bg-slate-100 text-slate-600',
};

function statusToneOf(
  state: ReturnType<typeof signingStateOf>
): keyof typeof STATUS_TONE {
  if (state.isActive) return 'active';
  if (state.isTerminated || state.isReviewRejectedOrExpired) return 'closed';
  if (state.isPaymentReady) return 'payment';
  return 'waiting';
}

function PartyProgressCard({
  party,
  signed,
  canSign,
  signedAt,
}: {
  party: PartyDescriptor;
  signed: boolean;
  canSign: boolean;
  signedAt?: string | null;
}) {
  return (
    <li
      data-testid={`booking-party-${party.role}`}
      data-signed={signed ? 'true' : 'false'}
      className={cn(
        'rounded-xl border p-3.5 space-y-1.5',
        signed
          ? 'border-emerald-200 bg-emerald-50/60'
          : 'border-slate-200 bg-white'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-500">{party.partyCode}</p>
          <p className="break-words text-sm font-bold text-slate-900">
            {party.name || party.title}
          </p>
          {party.name && party.name !== party.title && (
            <p className="text-xs text-slate-600">{party.title}</p>
          )}
        </div>
        <span
          className={cn(
            'shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold',
            signed
              ? 'bg-emerald-100 text-emerald-800'
              : canSign
                ? 'bg-amber-50 text-amber-800'
                : 'bg-slate-100 text-slate-600'
          )}
        >
          {signed ? 'Đã ký' : canSign ? 'Chờ ký' : 'Chờ Bên A'}
        </span>
      </div>
      {signed && signedAt && (
        <p className="text-xs text-emerald-800">
          Ký lúc <span className="font-semibold">{signedAt}</span>
        </p>
      )}
    </li>
  );
}

/** Lấy thời điểm ký (đã định dạng `vi-VN`) theo vai trò từ danh sách chữ ký. */
function buildSignedAtByRole(
  contract: MedicalContractDetailDto
): Map<BackendSignerRole, string | null> {
  const map = new Map<BackendSignerRole, string | null>();
  for (const signature of contract.signatures ?? []) {
    map.set(signature.signerRole, formatVietnameseDateTime(signature.signedAt));
  }
  return map;
}

/**
 * Cột chính của `/booking/tracking` sau khi Bên A đã ký xong: thay khung nhúng
 * Documenso bằng bảng theo dõi tiến độ 2 giai đoạn (Bên A hoàn tất -> 3 bên ký song song).
 */
function PostFamilySigningCard({
  parties,
  state,
  signedAtByRole,
  familySignedAt,
}: {
  parties: PartyDescriptor[];
  state: ReturnType<typeof signingStateOf>;
  signedAtByRole: Map<BackendSignerRole, string | null>;
  familySignedAt: string | null;
}) {
  const totalParties = TOTAL_REQUIRED_SIGNERS;
  const progressPercent = Math.min(
    100,
    Math.round((state.signedCount / totalParties) * 100)
  );
  const familyParty = parties.find((party) => party.role === 'FAMILY_REP');
  const parallelParties = parties.filter((party) => party.role !== 'FAMILY_REP');
  const parallelSignedCount = parallelParties.filter((party) =>
    state.signedRoles.has(party.role)
  ).length;

  return (
    <section
      data-testid="booking-post-family-signing-card"
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
        <span
          aria-hidden="true"
          className="material-symbols-outlined shrink-0 text-[22px] text-emerald-700"
        >
          verified
        </span>
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-emerald-900 sm:text-base">
            Đại diện hộ gia đình (Bên A) đã ký thành công
          </h2>
          <p
            data-testid="booking-post-family-signed-at"
            className="text-xs leading-relaxed text-emerald-800 sm:text-sm"
          >
            {familySignedAt
              ? `Ghi nhận chữ ký số lúc ${familySignedAt}.`
              : 'Đã ghi nhận chữ ký số hợp đồng.'}{' '}
            Hợp đồng sẽ sẵn sàng thanh toán ngay khi đủ 4/4 bên ký.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-slate-900">Tiến độ ký 4 bên</p>
          <span
            role="status"
            aria-atomic="true"
            data-testid="booking-post-signing-progress"
            className="text-xs font-semibold tabular-nums text-slate-700"
          >
            Đã ký {state.signedCount}/{totalParties} bên ({progressPercent}%)
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={totalParties}
          aria-valuenow={state.signedCount}
          aria-label="Tiến độ ký hợp đồng 4 bên"
          className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {familyParty && (
        <div
          data-testid="booking-post-signing-stage-1"
          className="space-y-2"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            Giai đoạn 1 · Đại diện hộ gia đình (Đã hoàn tất)
          </p>
          <ul className="space-y-2">
            <li
              data-testid={`booking-post-signing-party-${familyParty.role}`}
              data-signed="true"
              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined mt-0.5 shrink-0 text-[18px] text-emerald-700"
                >
                  check_circle
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-emerald-800">
                    {familyParty.partyCode} · Bạn
                  </p>
                  <p className="break-words text-sm font-bold text-slate-900">
                    {familyParty.name || familyParty.title}
                  </p>
                  {familyParty.name && familyParty.name !== familyParty.title && (
                    <p className="text-xs text-slate-600">{familyParty.title}</p>
                  )}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <span className="inline-flex rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                  Đã ký
                </span>
                {familySignedAt && (
                  <p className="mt-1 text-xs tabular-nums text-emerald-900">
                    {familySignedAt}
                  </p>
                )}
              </div>
            </li>
          </ul>
        </div>
      )}

      <div
        data-testid="booking-post-signing-stage-2"
        className="space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Giai đoạn 2 · Các bên đang ký song song
          </p>
          <span className="text-xs font-semibold tabular-nums text-amber-800">
            {parallelSignedCount}/{parallelParties.length} hoàn tất
          </span>
        </div>
        <ul className="space-y-2.5">
          {parallelParties.map((party) => {
            const signed = state.signedRoles.has(party.role);
            const signedAt = signedAtByRole.get(party.role) ?? null;
            return (
              <li
                key={party.role}
                data-testid={`booking-post-signing-party-${party.role}`}
                data-signed={signed ? 'true' : 'false'}
                className={cn(
                  'flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3.5',
                  signed
                    ? 'border-emerald-200 bg-emerald-50/60'
                    : 'border-slate-200 bg-white'
                )}
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'material-symbols-outlined mt-0.5 shrink-0 text-[18px]',
                      signed ? 'text-emerald-700' : 'text-amber-600'
                    )}
                  >
                    {signed ? 'check_circle' : 'schedule'}
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-slate-500">
                      {party.partyCode}
                    </p>
                    <p className="break-words text-sm font-bold text-slate-900">
                      {party.name || party.title}
                    </p>
                    {party.name && party.name !== party.title && (
                      <p className="text-xs text-slate-600">{party.title}</p>
                    )}
                    <p className="text-xs leading-relaxed text-slate-600">
                      {party.description}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span
                    className={cn(
                      'inline-flex rounded-md px-2 py-0.5 text-xs font-semibold',
                      signed
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-50 text-amber-800'
                    )}
                  >
                    {signed ? 'Đã ký' : 'Đang chờ ký'}
                  </span>
                  {signed && signedAt && (
                    <p className="mt-1 text-xs tabular-nums text-emerald-900">
                      {signedAt}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function PendingDoctorReviewCard({
  contract,
  remaining,
  isPastDeadline,
  onRefresh,
}: {
  contract: MedicalContractDetailDto;
  remaining: number | null;
  isPastDeadline: boolean;
  onRefresh: () => void;
}) {
  const [isCancelling, setIsCancelling] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const rawDoctorName =
    contract.doctor?.doctorName?.trim() ||
    contract.doctor?.user?.fullName?.trim() ||
    'Bác sĩ Gia đình phụ trách';
  const doctorName = /^(?:Bác sĩ(?:\s|$)|(?:BS\.?|ThS|TS|PGS|GS|CKI|CKII)(?:[\s.]|$))/i.test(
    rawDoctorName
  )
    ? rawDoctorName
    : `Bác sĩ ${rawDoctorName}`;
  const reviewDeadline = formatVietnameseDateTime(contract.approvalDeadlineAt ?? contract.holdExpiresAt);
  const snapshot = contract.initialHealthSnapshot as
    | {
        members?: Array<{
          fullName?: string;
          relationshipToHead?: string | null;
          dateOfBirth?: string | null;
          gender?: string | null;
          bloodType?: string | null;
          heightCm?: number | null;
          weightKg?: number | null;
          chronicDiseases?: string | null;
          chronicConditions?: Array<{ conditionName?: string; icd10Code?: string | null }>;
          allergies?: Array<{
            allergenName?: string;
            severity?: string | null;
            clinicalManifestation?: string | null;
          }>;
          currentMedications?: string | null;
          surgicalAndHospitalHistory?: string | null;
          documents?: Array<{ id?: string; documentName?: string; documentType?: string }>;
        }>;
        householdScreening?: {
          ageGroups?: string[];
          careCategories?: string[];
          specialConditions?: string[];
          careGoals?: string | null;
          additionalNotes?: string | null;
        };
      }
    | null
    | undefined;

  const relationshipLabel: Record<string, string> = {
    SELF: 'Chủ hộ (Bản thân)',
    SPOUSE: 'Vợ / Chồng',
    CHILD: 'Con',
    PARENT: 'Bố / Mẹ',
    RELATIVE: 'Người thân',
    MEMBER: 'Thành viên',
    OTHER: 'Người thân khác',
  };
  const genderLabel: Record<string, string> = {
    MALE: 'Nam',
    FEMALE: 'Nữ',
    OTHER: 'Khác',
  };
  const ageGroupLabel: Record<string, string> = {
    CHILD: 'Trẻ em (<12t)',
    ADOLESCENT: 'Thanh thiếu niên (12–17t)',
    ADULT: 'Người trưởng thành (18–59t)',
    ELDERLY: 'Người cao tuổi (≥60t)',
    UNKNOWN: 'Chưa rõ tuổi',
  };
  const specialConditionLabel: Record<string, string> = {
    ROUTINE_PREVENTIVE: 'Chăm sóc dự phòng & theo dõi định kỳ',
    RECENT_SURGERY_RECOVERY: 'Đang hồi phục sau phẫu thuật / nhập viện',
    BEDRIDDEN: 'Có thành viên nằm tại chỗ / phụ thuộc',
    MEDICAL_DEVICE_SUPPORT: 'Cần hỗ trợ thiết bị y tế tại nhà',
    HIGH_RISK_PREGNANCY: 'Phụ nữ mang thai nguy cơ cao',
    PALLIATIVE_CARE: 'Chăm sóc giảm nhẹ / bệnh nặng tiến triển',
    ACTIVE_CANCER_DIALYSIS: 'Đang điều trị ung thư / chạy thận',
  };
  const allergySeverityLabel: Record<string, string> = {
    LIFE_THREATENING_ANAPHYLAXIS: 'Nguy hiểm tính mạng',
    SEVERE: 'Nặng',
    MODERATE: 'Trung bình',
    MILD: 'Nhẹ',
  };

  const handleCancel = async () => {
    setIsCancelling(true);
    setCancelError(null);
    try {
      await contractsApi.cancelDraftContract(
        contract.id,
        'Gia đình hủy yêu cầu thẩm định để chỉnh sửa hồ sơ hoặc chọn bác sĩ khác'
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(FAMILY_GATE_REFRESH_EVENT));
      }
      onRefresh();
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : 'Không thể hủy yêu cầu thẩm định. Vui lòng thử lại.'
      );
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <section
      data-testid="booking-pending-doctor-review"
      className="flex h-full flex-col gap-4 rounded-2xl border border-amber-200 bg-white p-5 sm:p-6 shadow-xs"
    >
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-amber-950 sm:text-base">
            Đang chờ {doctorName} thẩm định hồ sơ sức khỏe ban đầu
          </h2>
          <p className="text-xs leading-relaxed text-amber-900">
            Hồ sơ tiền sử bệnh của <strong>{contract.memberCount ?? 1}</strong> thành viên đã được gửi tới bác sĩ. Ngay khi bác sĩ xác nhận tiếp nhận, hệ thống sẽ tự động mở bước ký hợp đồng 4 bên trên Documenso.
          </p>
          {reviewDeadline && (
            <p className="text-xs font-semibold text-amber-950">
              Thời hạn phản hồi (24 giờ): {reviewDeadline}
            </p>
          )}
          {remaining !== null && (
            <p
              data-testid="booking-review-countdown"
              className="text-xs font-semibold tabular-nums text-amber-900"
            >
              {isPastDeadline
                ? 'Đã hết thời gian thẩm định 24 giờ. Hệ thống đang cập nhật kết quả...'
                : `Thời gian còn lại: ${Math.floor(remaining / 3600)} giờ ${Math.floor((remaining % 3600) / 60)} phút ${remaining % 60} giây`}
            </p>
          )}
        </div>
      </div>

      {snapshot?.members && snapshot.members.length > 0 && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Thông tin hồ sơ sức khỏe gia đình đã gửi ({snapshot.members.length} thành viên)
          </p>

          <div className="space-y-2.5">
            {snapshot.members.map((m, idx) => {
              const structuredNames = (m.chronicConditions ?? [])
                .map((c) =>
                  c.conditionName
                    ? c.icd10Code
                      ? `${c.conditionName} (${c.icd10Code})`
                      : c.conditionName
                    : ''
                )
                .filter(Boolean);
              const chronicSummary =
                structuredNames.length > 0
                  ? structuredNames.join(', ')
                  : m.chronicDiseases?.trim() || '';
              const dobDisplay = m.dateOfBirth
                ? /^\d{4}-\d{2}-\d{2}/.test(m.dateOfBirth)
                  ? m.dateOfBirth.slice(0, 10).split('-').reverse().join('/')
                  : m.dateOfBirth
                : null;
              const bmi =
                m.heightCm && m.weightKg && m.heightCm > 0 && m.weightKg > 0
                  ? (m.weightKg / Math.pow(m.heightCm / 100, 2)).toFixed(1)
                  : null;
              const allergies = (m.allergies ?? []).filter((a) => a.allergenName?.trim());
              const docs = (m.documents ?? []).filter((d) => d.documentName?.trim());

              return (
                <div
                  key={idx}
                  className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-900">
                        {m.fullName || `Thành viên ${idx + 1}`}
                      </span>
                      {m.relationshipToHead && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {relationshipLabel[m.relationshipToHead] || m.relationshipToHead}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      {m.gender && <span>{genderLabel[m.gender] || m.gender}</span>}
                      {dobDisplay && <span>· Sinh {dobDisplay}</span>}
                      {m.bloodType && <span>· Nhóm máu {m.bloodType}</span>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {(m.heightCm || m.weightKg) && (
                      <p>
                        <span className="font-semibold text-slate-900">Chỉ số cơ thể:</span>{' '}
                        {[
                          m.heightCm ? `${m.heightCm} cm` : null,
                          m.weightKg ? `${m.weightKg} kg` : null,
                          bmi ? `BMI ${bmi}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}

                    <p className={m.heightCm || m.weightKg ? '' : 'sm:col-span-2'}>
                      <span className="font-semibold text-slate-900">Bệnh nền:</span>{' '}
                      {chronicSummary || 'Không ghi nhận bệnh nền'}
                    </p>

                    <p className="sm:col-span-2">
                      <span className="font-semibold text-slate-900">Dị ứng:</span>{' '}
                      {allergies.length > 0
                        ? allergies
                            .map((a) => {
                              const sev = a.severity ? allergySeverityLabel[a.severity] : null;
                              const manifest = a.clinicalManifestation?.trim();
                              return `${a.allergenName}${sev ? ` (${sev})` : ''}${manifest ? ` - ${manifest}` : ''}`;
                            })
                            .join('; ')
                        : 'Chưa ghi nhận dị ứng'}
                    </p>

                    {m.currentMedications?.trim() && (
                      <p className="sm:col-span-2">
                        <span className="font-semibold text-slate-900">Thuốc đang dùng:</span>{' '}
                        {m.currentMedications.trim()}
                      </p>
                    )}

                    {m.surgicalAndHospitalHistory?.trim() && (
                      <p className="sm:col-span-2">
                        <span className="font-semibold text-slate-900">
                          Tiền sử phẫu thuật / nhập viện:
                        </span>{' '}
                        {m.surgicalAndHospitalHistory.trim()}
                      </p>
                    )}

                    {docs.length > 0 && (
                      <p className="sm:col-span-2">
                        <span className="font-semibold text-slate-900">
                          Tài liệu y tế đính kèm ({docs.length}):
                        </span>{' '}
                        {docs.map((d) => d.documentName).join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {snapshot.householdScreening &&
            ((snapshot.householdScreening.ageGroups?.length ?? 0) > 0 ||
              (snapshot.householdScreening.careCategories?.length ?? 0) > 0 ||
              (snapshot.householdScreening.specialConditions?.length ?? 0) > 0 ||
              Boolean(snapshot.householdScreening.careGoals?.trim()) ||
              Boolean(snapshot.householdScreening.additionalNotes?.trim())) && (
            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">Thông tin sàng lọc &amp; mục tiêu gia đình</p>
              {((snapshot.householdScreening.ageGroups?.length ?? 0) > 0 ||
                (snapshot.householdScreening.careCategories?.length ?? 0) > 0 ||
                (snapshot.householdScreening.specialConditions?.length ?? 0) > 0) && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {(snapshot.householdScreening.ageGroups ?? []).map((g) => (
                    <span
                      key={`ag-${g}`}
                      className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800"
                    >
                      {ageGroupLabel[g] || g}
                    </span>
                  ))}
                  {(snapshot.householdScreening.careCategories ?? []).map((c) => (
                    <span
                      key={`cat-${c}`}
                      className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-800"
                    >
                      {c}
                    </span>
                  ))}
                  {(snapshot.householdScreening.specialConditions ?? []).map((sc) => (
                    <span
                      key={`sc-${sc}`}
                      className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                    >
                      {specialConditionLabel[sc] || sc}
                    </span>
                  ))}
                </div>
              )}
              {snapshot.householdScreening.careGoals && (
                <p>
                  <span className="font-semibold text-slate-900">Mục tiêu chăm sóc:</span>{' '}
                  {snapshot.householdScreening.careGoals}
                </p>
              )}
              {snapshot.householdScreening.additionalNotes && (
                <p>
                  <span className="font-semibold text-slate-900">Ghi chú thêm:</span>{' '}
                  {snapshot.householdScreening.additionalNotes}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {cancelError && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {cancelError}
        </p>
      )}

      <div className="mt-auto space-y-3 pt-1">
        {!confirmingCancel && (
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={isCancelling}
              onClick={() => {
                setCancelError(null);
                setConfirmingCancel(true);
              }}
              className="inline-flex min-h-9 items-center justify-center rounded-lg border border-rose-200 bg-white px-3.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
            >
              Hủy yêu cầu để chỉnh sửa / đổi bác sĩ
            </button>
          </div>
        )}

        {confirmingCancel && (
          <div
            role="alertdialog"
            aria-label="Xác nhận hủy yêu cầu thẩm định"
            data-testid="booking-cancel-review-confirm"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5"
          >
            <p className="text-xs leading-relaxed text-rose-900">
              Bạn chắc chắn muốn hủy yêu cầu thẩm định hiện tại? Hồ sơ sức khỏe thành viên đã nhập vẫn được giữ nguyên.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => void handleCancel()}
                className="inline-flex min-h-9 items-center justify-center rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {isCancelling ? 'Đang hủy yêu cầu...' : 'Xác nhận hủy yêu cầu'}
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setConfirmingCancel(false)}
                className="inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
              >
                Giữ nguyên yêu cầu
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Giao diện Bước 2 `/booking/tracking` tách khỏi Dashboard: dùng trọn container
 * `max-w-7xl` của shell, bố cục 2 cột, không breadcrumb/hotline Dashboard.
 */
export function BookingContractTrackingPanel({
  contract,
  isRefreshing,
  onRefresh,
  onProceedPayment,
}: BookingContractTrackingPanelProps) {
  const [isOpeningPdf, setIsOpeningPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const state = signingStateOf(contract);
  const [clock, setClock] = useState(() => Date.now());
  const [serverOffset, setServerOffset] = useState(() => {
    const serverTime = Date.parse(contract.serverTime ?? '');
    return Number.isFinite(serverTime) ? serverTime - Date.now() : 0;
  });
  const refreshedDeadline = useRef<string | null>(null);
  const deadline = state.isAwaitingSignatures
    ? contract.signingDeadlineAt
    : state.isPendingDoctorReview
      ? (contract.approvalDeadlineAt ?? contract.holdExpiresAt ?? null)
      : null;
  const deadlineMs = deadline ? Date.parse(deadline) : NaN;
  const remaining = Number.isFinite(deadlineMs)
    ? Math.max(0, Math.ceil((deadlineMs - clock - serverOffset) / 1000))
    : null;
  const isPastDeadline = remaining === 0;
  useEffect(() => {
    const now = Date.now();
    const serverTime = Date.parse(contract.serverTime ?? '');
    setServerOffset(Number.isFinite(serverTime) ? serverTime - now : 0);
    setClock(now);
  }, [contract.id, contract.serverTime]);
  useEffect(() => {
    if (!deadline || isPastDeadline) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [deadline, isPastDeadline]);
  useEffect(() => {
    if (!deadline || !isPastDeadline) return;
    const key = `${contract.id}:${deadline}`;
    if (refreshedDeadline.current === key) return;
    refreshedDeadline.current = key;
    onRefresh();
  }, [contract.id, deadline, isPastDeadline, onRefresh]);
  /** Hợp đồng có bản Documenso để tải PDF đã ký (đủ 4/4 chữ ký mới tải được). */
  const hasDocumensoPdf = Boolean(
    (contract.documensoItemId || contract.signedPdfUrl) &&
      (state.isActive || state.hasAllFourSignatures)
  );
  const parties = buildParties(contract);
  const statusLabel = resolveStatusLabel(state);
  const statusTone = statusToneOf(state);
  const createdAt = formatVietnameseDateTime(contract.createdAt);
  const packageName =
    contract.billingSnapshot?.package?.name ||
    contract.servicePackage?.packageName ||
    'Gói chăm sóc gia đình';
  const packagePrice = formatAmount(
    contract.billingSnapshot?.pricing?.totalPriceVnd ?? contract.totalAmount
  );
  /** Pha hậu ký Bên A: Bên A đã ký nhưng hợp đồng chưa đủ 4/4 chữ ký. */
  const isPostFamilySigning =
    state.isAwaitingSignatures && state.signedRoles.has('FAMILY_REP');
  /** Cân bằng chiều cao 2 cột ở màn hình chờ / kết quả thẩm định (cả 2 cột đều gọn, không cần sticky). */
  const shouldBalanceColumns =
    state.isPendingDoctorReview || state.isReviewRejectedOrExpired;
  const signedAtByRole = buildSignedAtByRole(contract);
  const familySignedAt = signedAtByRole.get('FAMILY_REP') ?? null;
  const pageTitle = state.isPendingDoctorReview
    ? 'Chờ bác sĩ thẩm định hồ sơ sức khỏe'
    : state.isReviewRejectedOrExpired
      ? 'Kết quả thẩm định hồ sơ sức khỏe'
      : state.isTerminated
        ? 'Trạng thái hợp đồng chăm sóc'
        : state.isActive
          ? 'Trạng thái gói chăm sóc gia đình'
          : state.isPaymentReady
            ? 'Hoàn tất ký 4 bên — Sẵn sàng thanh toán'
            : isPostFamilySigning
              ? 'Theo dõi tiến độ ký hợp đồng 4 bên'
              : 'Ký hợp đồng điện tử 4 bên';
  const pageDescription = state.isPendingDoctorReview
    ? 'Hồ sơ sức khỏe ban đầu của hộ gia đình đã được gửi tới bác sĩ phụ trách để thẩm định trước khi mở ký hợp đồng 4 bên.'
    : state.isReviewRejectedOrExpired
      ? 'Bạn chưa phát sinh thanh toán nào. Toàn bộ hồ sơ sức khỏe thành viên đã khai báo vẫn được bảo toàn để chọn bác sĩ khác.'
      : state.isTerminated
        ? 'Hợp đồng không còn hiệu lực để tiếp tục ký hoặc thanh toán. Bạn có thể chọn bác sĩ và gói chăm sóc mới bất cứ lúc nào.'
        : state.isActive
          ? 'Hợp đồng 4 bên đã được kích hoạt thành công. Gia đình đã sẵn sàng sử dụng các quyền lợi chăm sóc sức khỏe.'
          : state.isPaymentReady
            ? 'Cả bốn bên đã hoàn tất ký số điện tử. Thanh toán VietQR để kích hoạt gói chăm sóc gia đình ngay.'
            : isPostFamilySigning
              ? 'Đại diện hộ gia đình đã ký xong. Trang tự kiểm tra tiến độ các bên còn lại và cập nhật ngay khi họ hoàn tất.'
              : 'Đại diện hộ gia đình ký trước, sau đó cơ sở y tế, bác sĩ phụ trách và nền tảng FamiDoc ký song song. Trang tự cập nhật khi các bên hoàn tất.';

  const handleViewSignedPdf = useCallback(async () => {
    setIsOpeningPdf(true);
    setPdfError(null);
    try {
      await openSignedPdf(contract.id);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? err.message
          : 'Không thể tải tệp PDF đã ký từ máy chủ. Vui lòng thử lại.'
      );
    } finally {
      setIsOpeningPdf(false);
    }
  }, [contract.id]);

  const viewSignedPdfButton = hasDocumensoPdf ? (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void handleViewSignedPdf()}
        disabled={isOpeningPdf}
        data-testid="booking-view-signed-pdf"
        className={cn(
          'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-50',
          state.isActive
            ? 'border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100'
            : 'border border-primary/30 bg-white text-primary hover:bg-primary/10'
        )}
      >
        <span className="material-symbols-outlined text-[18px]">
          {isOpeningPdf ? 'progress_activity' : 'picture_as_pdf'}
        </span>
        <span>{isOpeningPdf ? 'Đang mở PDF...' : 'Xem PDF đã ký 4 bên'}</span>
      </button>
      {pdfError && (
        <div
          role="alert"
          data-testid="booking-view-signed-pdf-error"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          <span className="material-symbols-outlined text-[14px]">error</span>
          <span className="min-w-0 flex-1">{pdfError}</span>
          <button
            type="button"
            onClick={() => void handleViewSignedPdf()}
            disabled={isOpeningPdf}
            data-testid="booking-view-signed-pdf-retry"
            className="inline-flex cursor-pointer items-center rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-100 disabled:opacity-50"
          >
            Thử lại
          </button>
        </div>
      )}
    </div>
  ) : null;

  return (
    <div data-testid="booking-tracking-panel" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            {pageTitle}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
            {pageDescription}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="booking-tracking-status"
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-semibold',
              STATUS_TONE[statusTone]
            )}
          >
            {statusLabel}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            data-testid="booking-tracking-refresh"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <span
              className={cn(
                'material-symbols-outlined text-[16px]',
                isRefreshing && 'animate-spin'
              )}
            >
              refresh
            </span>
            <span>{isRefreshing ? 'Đang cập nhật...' : 'Cập nhật tiến độ'}</span>
          </button>
        </div>
      </header>

      <div
        className={cn(
          'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]',
          shouldBalanceColumns ? 'lg:items-stretch' : 'lg:items-start'
        )}
      >
        <div
          className={cn(
            'min-w-0',
            shouldBalanceColumns ? 'flex flex-col gap-4' : 'space-y-4'
          )}
        >
          {state.isAwaitingSignatures && deadline && remaining !== null && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-semibold">Hạn ký: {formatVietnameseDateTime(deadline)} (giờ Việt Nam)</p>
              <p>
                {isPastDeadline
                  ? 'Đã hết thời gian ký. Hệ thống đang xác nhận kết quả.'
                  : `Còn ${Math.floor(remaining / 3600)} giờ ${Math.floor((remaining % 3600) / 60)} phút ${remaining % 60} giây.`}
              </p>
            </div>
          )}
          {state.isPendingDoctorReview && (
            <PendingDoctorReviewCard
              contract={contract}
              remaining={remaining}
              isPastDeadline={isPastDeadline}
              onRefresh={onRefresh}
            />
          )}

          {state.isReviewRejectedOrExpired && (
            <section
              data-testid="booking-clinical-review-rejected"
              className="flex flex-1 flex-col justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50/70 p-5 sm:p-6"
            >
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-rose-950">
                  {contract.contractStatus === 'APPROVAL_EXPIRED'
                    ? 'Yêu cầu thẩm định đã quá thời hạn 24 giờ'
                    : 'Bác sĩ chưa thể tiếp nhận hồ sơ này'}
                </h2>
                <p className="text-sm leading-relaxed text-rose-900">
                  {contract.contractStatus === 'APPROVAL_EXPIRED'
                    ? 'Bác sĩ chưa phản hồi hồ sơ sức khỏe ban đầu trong thời hạn 24 giờ.'
                    : contract.rejectionReason ||
                      'Bác sĩ hoặc Cơ sở y tế chưa thể tiếp nhận hồ sơ sức khỏe này.'}
                </p>
                <p className="text-xs text-rose-800">
                  Bạn chưa phát sinh thanh toán nào. Toàn bộ hồ sơ sức khỏe thành viên bạn đã khai báo vẫn được lưu giữ nguyên vẹn để chọn bác sĩ khác mà không cần nhập lại.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/doctors"
                  className="inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-primary/90"
                >
                  Chọn bác sĩ khác phù hợp hơn
                </Link>
                <Link
                  href="/doctors/matching"
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Ghép nối bác sĩ tự động
                </Link>
              </div>
            </section>
          )}

          {state.isAwaitingSignatures && !isPostFamilySigning && !isPastDeadline && (
            <DocumensoSigningEmbed
              contractId={contract.id}
              hideHeaderSyncButton
              onSyncCompleted={() => onRefresh()}
            />
          )}

          {isPostFamilySigning && (
            <PostFamilySigningCard
              parties={parties}
              state={state}
              signedAtByRole={signedAtByRole}
              familySignedAt={familySignedAt}
            />
          )}

          {state.isPaymentReady && (
            <div
              data-testid="booking-tracking-payment-ready"
              className="space-y-4 rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-primary" />
                  <h2 className="text-base font-bold text-slate-900">
                    Đã đủ 4/4 chữ ký
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-slate-600">
                  Cả bốn bên đã ký kết. Thanh toán VietQR để kích hoạt gói chăm sóc gia đình.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onProceedPayment}
                  data-testid="booking-proceed-payment"
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
                >
                  <span className="material-symbols-outlined text-[18px]">qr_code_2</span>
                  <span>Thanh toán VietQR ngay</span>
                </button>
                {viewSignedPdfButton}
              </div>
            </div>
          )}

          {state.isActive && (
            <div
              data-testid="booking-tracking-active"
              className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 sm:p-6"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-lg text-emerald-700">
                    verified
                  </span>
                  <h2 className="text-base font-bold text-emerald-900">
                    Gói chăm sóc gia đình đang có hiệu lực
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-emerald-800">
                  Hợp đồng 4 bên đã được kích hoạt. Bạn có thể quản lý hồ sơ thành viên
                  và bắt đầu sử dụng dịch vụ chăm sóc sức khỏe gia đình.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/family/members"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
                >
                  <span className="material-symbols-outlined text-[18px]">group_add</span>
                  <span>Quản lý thành viên</span>
                </Link>
                <Link
                  href={`/family/subscription/contract?contractId=${encodeURIComponent(contract.id)}`}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-100"
                >
                  <span className="material-symbols-outlined text-[18px]">description</span>
                  <span>Xem bản sao hợp đồng</span>
                </Link>
              </div>
              {viewSignedPdfButton}
            </div>
          )}

          {state.isTerminated && (
            <div
              data-testid="booking-tracking-terminated"
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
            >
              <h2 className="text-base font-bold text-slate-900">
                Hợp đồng này đã kết thúc
              </h2>
              {contract.terminationReason && (
                <p className="text-sm text-slate-700">{contract.terminationReason}</p>
              )}
              <p className="text-sm leading-relaxed text-slate-600">
                Hợp đồng không còn hiệu lực để tiếp tục ký hoặc thanh toán. Vui lòng chọn
                bác sĩ và gói chăm sóc mới nếu bạn muốn đăng ký lại.
              </p>
              <Link
                href="/doctors"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
              >
                <span className="material-symbols-outlined text-[18px]">search</span>
                <span>Chọn bác sĩ &amp; gói chăm sóc</span>
              </Link>
            </div>
          )}
        </div>

        <aside
          className={cn(
            'min-w-0',
            shouldBalanceColumns ? 'flex flex-col gap-4' : 'space-y-4 lg:sticky lg:top-6'
          )}
        >
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            {(contract.careGroupName || contract.isProxyRegistration) && (
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-2.5">
                {contract.careGroupName && (
                  <p className="text-sm font-bold text-slate-900">
                    {contract.careGroupName}
                  </p>
                )}
                {contract.isProxyRegistration && (
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                    Đăng ký hộ
                  </span>
                )}
              </div>
            )}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <dt className="text-slate-500">Gói chăm sóc</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900">{packageName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Giá trị gói</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-primary">
                  {packagePrice ?? 'Đang cập nhật'}
                </dd>
              </div>
              {contract.pricingBreakdown &&
                contract.pricingBreakdown.tierSurchargeTotalVnd > 0 && (
                  <div>
                    <dt className="text-slate-500">Phụ thu hạng</dt>
                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-amber-700">
                      +{contract.pricingBreakdown.tierSurchargeTotalVnd.toLocaleString('vi-VN')} đ
                    </dd>
                  </div>
                )}
              <div>
                <dt className="text-slate-500">Số thành viên</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">
                  {contract.memberCount ?? 'Đang cập nhật'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Khởi tạo</dt>
                <dd
                  data-testid="booking-tracking-created-at"
                  className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900"
                >
                  {createdAt ?? 'Đang cập nhật'}
                </dd>
              </div>
              {contract.homeVisitAddress && (
                <div className="col-span-2">
                  <dt className="text-slate-500">Địa chỉ khám tại nhà</dt>
                  <dd className="mt-0.5 text-xs font-medium text-slate-900">
                    {contract.homeVisitAddress}
                  </dd>
                </div>
              )}
              {(contract.onSiteContactName || contract.onSiteContactPhone) && (
                <div className="col-span-2">
                  <dt className="text-slate-500">Người liên hệ đón tiếp tại điểm khám</dt>
                  <dd className="mt-0.5 text-xs font-medium text-slate-900">
                    {[
                      contract.onSiteContactName,
                      contract.onSiteContactRelation
                        ? `(${contract.onSiteContactRelation})`
                        : null,
                      contract.onSiteContactPhone,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {state.isPendingDoctorReview || state.isReviewRejectedOrExpired ? (
            <section
              data-testid="booking-clinical-review-sidebar"
              className="flex-1 space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900">Tiến trình thẩm định</h2>
                <span className="text-xs font-semibold text-slate-500">Bước 2/5</span>
              </div>
              <ol className="space-y-2.5 text-xs">
                <li className="flex items-start gap-2.5 text-emerald-800">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-4 shrink-0 items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[16px] text-emerald-600">
                      check_circle
                    </span>
                  </span>
                  <span className="font-semibold leading-5">
                    Gia đình đã gửi hồ sơ sức khỏe ban đầu
                  </span>
                </li>
                <li
                  className={cn(
                    'flex items-start gap-2.5 font-semibold',
                    state.isReviewRejectedOrExpired ? 'text-rose-800' : 'text-amber-900'
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-4 shrink-0 items-center justify-center"
                  >
                    <span
                      className={cn(
                        'material-symbols-outlined text-[16px]',
                        state.isReviewRejectedOrExpired ? 'text-rose-600' : 'text-amber-600'
                      )}
                    >
                      {state.isReviewRejectedOrExpired ? 'cancel' : 'pending'}
                    </span>
                  </span>
                  <span className="leading-5">
                    {state.isReviewRejectedOrExpired
                      ? contract.contractStatus === 'APPROVAL_EXPIRED'
                        ? 'Quá thời hạn thẩm định 24 giờ'
                        : 'Bác sĩ chưa thể tiếp nhận hồ sơ'
                      : 'Bác sĩ thẩm định hồ sơ sức khỏe'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5 text-slate-500">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-4 shrink-0 items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[16px] text-slate-400">
                      radio_button_unchecked
                    </span>
                  </span>
                  <span className="leading-5">Ký hợp đồng điện tử 4 bên</span>
                </li>
                <li className="flex items-start gap-2.5 text-slate-500">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-4 shrink-0 items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[16px] text-slate-400">
                      radio_button_unchecked
                    </span>
                  </span>
                  <span className="leading-5">Thanh toán VietQR &amp; kích hoạt gói</span>
                </li>
              </ol>
            </section>
          ) : isPostFamilySigning ? (
            <section
              data-testid="booking-post-signing-next-step"
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <h2 className="text-sm font-bold text-slate-900">
                Bước tiếp theo
              </h2>
              <ol className="space-y-2.5 text-xs">
                <li className="flex items-start gap-2.5 text-emerald-800">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-4 shrink-0 items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[16px] text-emerald-600">
                      check_circle
                    </span>
                  </span>
                  <span className="font-semibold leading-5">Gia đình ký hợp đồng</span>
                </li>
                <li className="flex items-start gap-2.5 text-amber-900">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-4 shrink-0 items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[16px] text-amber-600">
                      pending
                    </span>
                  </span>
                  <span className="font-semibold leading-5">
                    3 bên còn lại ký song song
                  </span>
                </li>
                <li className="flex items-start gap-2.5 text-slate-500">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-4 shrink-0 items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[16px] text-slate-400">
                      radio_button_unchecked
                    </span>
                  </span>
                  <span className="leading-5">Thanh toán VietQR &amp; kích hoạt gói</span>
                </li>
              </ol>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  data-testid="booking-view-signed-pdf-locked"
                  className="inline-flex min-h-10 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-500"
                >
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[16px]"
                  >
                    lock
                  </span>
                  <span>Bản PDF đã ký 4 bên (chờ đủ 4/4)</span>
                </button>
                <p className="text-xs leading-relaxed text-slate-500">
                  Tự động mở khóa sau khi đủ 4/4 chữ ký điện tử.
                </p>
              </div>

              <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined mt-0.5 shrink-0 text-[16px] text-slate-500"
                >
                  info
                </span>
                <span>
                  Bạn có thể đóng trang này. FamiDoc sẽ gửi email ngay khi đủ 4/4 chữ ký.
                </span>
              </p>
            </section>
          ) : (
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900">Tiến trình 4 bên</h2>
                <span
                  data-testid="booking-tracking-signed-count"
                  className="text-xs font-semibold tabular-nums text-slate-500"
                >
                  Đã ký {state.signedCount}/4
                </span>
              </div>
              <ul className="space-y-2.5">
                {parties.map((party) => (
                  <PartyProgressCard
                    key={party.role}
                    party={party}
                    signed={state.signedRoles.has(party.role)}
                    canSign={
                      party.role === 'FAMILY_REP'
                        ? !state.signedRoles.has('FAMILY_REP')
                        : state.signedRoles.has('FAMILY_REP')
                    }
                    signedAt={signedAtByRole.get(party.role) ?? null}
                  />
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
