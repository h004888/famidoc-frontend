'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileWarning,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { doctorsApi, type DoctorProfileDto } from '@/lib/api/doctors.api';
import { CLINICAL_TIER_LABELS } from '@/lib/api/catalogs.api';
import { extractErrorMessage } from '@/lib/api';

export { CLINICAL_TIER_LABELS };
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DashboardPageShell,
  DoctorCredentialsList,
  DoctorReviewsSection,
} from '@/components/shared';
import { ProfileAvatar } from '@/components/shared/profile-avatar';

interface AdminDoctorDetailViewProps {
  doctorId: string;
}

const REQUIRED_APPROVAL_CREDENTIALS: Array<{
  type: 'PRACTICE_LICENSE_CCHN' | 'DEGREE' | 'FAMILY_MEDICINE_CERT';
  shortLabel: string;
}> = [
  {
    type: 'PRACTICE_LICENSE_CCHN',
    shortLabel: 'Chứng chỉ / Giấy phép hành nghề (CCHN/GPHN)',
  },
  { type: 'DEGREE', shortLabel: 'Bằng chuyên môn' },
  { type: 'FAMILY_MEDICINE_CERT', shortLabel: 'Chứng chỉ Y học gia đình' },
];

function renderStatusBadge(status: string) {
  switch (status) {
    case 'FACILITY_VERIFIED':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Chờ Admin duyệt Cấp 2</span>
        </span>
      );
    case 'ACTIVE':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Đang hoạt động</span>
        </span>
      );
    case 'PENDING_FACILITY_REVIEW':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Chờ CSYT duyệt Cấp 1</span>
        </span>
      );
    case 'PENDING_SUBMISSION':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
          <FileWarning className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Chưa nộp hồ sơ</span>
        </span>
      );
    case 'SUSPENDED':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Tạm đình chỉ</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
          <span>Chưa xác định</span>
        </span>
      );
  }
}

export function AdminDoctorDetailView({ doctorId }: AdminDoctorDetailViewProps) {
  const router = useRouter();
  const [doctor, setDoctor] = useState<DoctorProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Modal Phê duyệt Cấp 2 (DEC-02)
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [approveConfirmed, setApproveConfirmed] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  // Modal Từ chối (validate >= 5 ký tự)
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Modal Điều chỉnh hạn mức 1 - 10 hộ (IA-08)
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [quotaInput, setQuotaInput] = useState('5');
  const [quotaReason, setQuotaReason] = useState('');
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [savingQuota, setSavingQuota] = useState(false);

  // Thu gọn / mở rộng giới thiệu chuyên môn (IA-09 P2)
  const [bioExpanded, setBioExpanded] = useState(false);

  const loadDoctor = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await doctorsApi.getDoctorById(doctorId);
      if (data && (data.doctorName || data.id)) {
        setDoctor(data);
      } else {
        setDoctor(null);
      }
    } catch (err) {
      setLoadError(extractErrorMessage(err, 'Không thể tải hồ sơ bác sĩ.'));
      setDoctor(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    async function init() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await doctorsApi.getDoctorById(doctorId);
        if (isMounted) {
          if (data && (data.doctorName || data.id)) {
            setDoctor(data);
          } else {
            setDoctor(null);
          }
        }
      } catch (err) {
        if (isMounted) {
          setLoadError(extractErrorMessage(err, 'Không thể tải hồ sơ bác sĩ.'));
          setDoctor(null);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    void init();
    return () => {
      isMounted = false;
    };
  }, [doctorId]);

  const handleOpenApproveModal = () => {
    setApproveConfirmed(false);
    setApproveError(null);
    setShowApproveModal(true);
  };

  const handlePlatformApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctor) return;
    if (missingCredentials.length > 0) {
      setApproveError(
        `Hồ sơ chưa đủ 3/3 chứng chỉ bắt buộc (thiếu: ${missingCredentials.map((m) => m.shortLabel).join(', ')}).`,
      );
      return;
    }
    if (!approveConfirmed) {
      setApproveError(
        'Vui lòng xác nhận đã kiểm tra đủ 3 bản scan chứng chỉ hợp lệ và đã đối soát CCHN trên CSDL Quốc gia.',
      );
      return;
    }
    setApproveError(null);
    setIsActionLoading(true);
    try {
      const updated = await doctorsApi.platformApproveCredentials(doctor.id, {
        approved: true,
        backgroundCheckConsent: true,
      });
      setDoctor(updated);
      setShowApproveModal(false);
      toast.success(
        `Đã phê duyệt và kích hoạt bác sĩ ${doctor.doctorName} hoạt động trên nền tảng.`,
      );
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể phê duyệt hồ sơ bác sĩ.');
      setApproveError(msg);
      toast.error(msg);
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleOpenRejectModal = () => {
    setRejectReason('');
    setRejectError(null);
    setShowRejectModal(true);
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctor) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 5) {
      setRejectError('Vui lòng nhập lý do từ chối cụ thể (tối thiểu 5 ký tự).');
      return;
    }
    setRejectError(null);
    setIsActionLoading(true);
    try {
      const updated = await doctorsApi.platformApproveCredentials(doctor.id, {
        approved: false,
        rejectionReason: trimmed,
      });
      setDoctor(updated);
      setRejectReason('');
      setShowRejectModal(false);
      toast.success(
        'Đã gửi thông báo từ chối hồ sơ chuyên môn tới Cơ sở Y tế và Bác sĩ.',
      );
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể từ chối hồ sơ.');
      setRejectError(msg);
      toast.error(msg);
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleOpenQuotaModal = () => {
    if (!doctor) return;
    const current =
      typeof doctor.maxPanelCapacity === 'number' ? doctor.maxPanelCapacity : 5;
    setQuotaInput(String(Math.min(10, Math.max(1, current))));
    setQuotaReason('');
    setQuotaError(null);
    setShowQuotaModal(true);
  };

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctor) return;
    const parsed = Number(quotaInput);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10) {
      setQuotaError('Hạn mức hộ gia đình phải là số nguyên từ 1 đến 10.');
      return;
    }
    const trimmedReason = quotaReason.trim();
    if (trimmedReason.length < 5) {
      setQuotaError('Vui lòng nhập lý do điều chỉnh (tối thiểu 5 ký tự).');
      return;
    }
    setQuotaError(null);
    setSavingQuota(true);
    try {
      const updated = await doctorsApi.updateDoctorPanelCapacity(doctor.id, {
        maxPanelCapacity: parsed,
        reason: trimmedReason,
      });
      setDoctor((prev) =>
        prev
          ? {
              ...prev,
              maxPanelCapacity: updated.maxPanelCapacity,
              activePanelCount: updated.activePanelCount,
            }
          : prev,
      );
      setShowQuotaModal(false);
      toast.success(
        `Đã cập nhật hạn mức của ${doctor.doctorName} thành ${parsed} hộ.`,
      );
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể cập nhật hạn mức bác sĩ.');
      setQuotaError(msg);
      toast.error(msg);
    } finally {
      setSavingQuota(false);
    }
  };

  if (isLoading) {
    return (
      <DashboardPageShell containerClassName="pb-16">
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-8 text-slate-600"
        >
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm font-medium">Đang tải hồ sơ bác sĩ...</p>
        </div>
      </DashboardPageShell>
    );
  }

  if (loadError) {
    return (
      <DashboardPageShell containerClassName="pb-16">
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-rose-200 bg-white p-10 text-center"
        >
          <AlertCircle className="h-8 w-8 text-rose-600" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-900">{loadError}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDoctor()}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90 cursor-pointer"
            >
              Thử tải lại
            </button>
            <Link
              href="/admin/doctors"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Quay lại danh sách
            </Link>
          </div>
        </div>
      </DashboardPageShell>
    );
  }

  if (!doctor) {
    return (
      <DashboardPageShell containerClassName="pb-16">
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <FileWarning className="h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-900">
            Không tìm thấy hồ sơ bác sĩ này.
          </p>
          <p className="text-xs text-slate-600">
            Hồ sơ không tồn tại hoặc đã bị gỡ khỏi hệ thống.
          </p>
          <Link
            href="/admin/doctors"
            className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quay lại Danh sách bác sĩ</span>
          </Link>
        </div>
      </DashboardPageShell>
    );
  }

  const isFacilityReviewComplete =
    doctor.onboardingStatus === 'FACILITY_VERIFIED' ||
    doctor.onboardingStatus === 'ACTIVE';
  const clinicalTierLabel =
    (doctor.clinicalTier &&
      CLINICAL_TIER_LABELS[doctor.clinicalTier as keyof typeof CLINICAL_TIER_LABELS]) ||
    'Tiêu chuẩn';
  const maxPanelCapacity =
    typeof doctor.maxPanelCapacity === 'number' ? doctor.maxPanelCapacity : 5;
  const activePanelCount =
    typeof doctor.activePanelCount === 'number' ? doctor.activePanelCount : 0;
  const bioText = doctor.bio?.trim() ?? '';
  const isLongBio = bioText.length > 160;
  const displayedBio =
    isLongBio && !bioExpanded ? `${bioText.slice(0, 160).trim()}...` : bioText;

  const credentialChecklist = REQUIRED_APPROVAL_CREDENTIALS.map((def) => {
    const found = (doctor.credentials || []).find(
      (c) => c.credentialType === def.type,
    );
    const hasFile = Boolean(found && found.fileUrl?.trim());
    return {
      ...def,
      found,
      isComplete: hasFile,
      statusText: !found
        ? 'Chưa nộp'
        : hasFile
          ? 'Đã đủ hồ sơ'
          : 'Thiếu tệp scan',
    };
  });
  const missingCredentials = credentialChecklist.filter((c) => !c.isComplete);
  const allCredentialsComplete = missingCredentials.length === 0;

  return (
    <DashboardPageShell containerClassName="pb-16 space-y-6">
      {/* Header (IA-01, IA-04) — Không breadcrumb UUID, đưa nút duyệt lên thẳng Header */}
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => router.push('/admin/doctors')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-primary transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Danh sách bác sĩ</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <ProfileAvatar src={doctor.avatarUrl} name={doctor.doctorName} />
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {doctor.doctorName}
            </h1>
            {renderStatusBadge(doctor.onboardingStatus)}
          </div>

          <p className="text-sm text-slate-600">
            {doctor.specialty} · Hạng: {clinicalTierLabel} ·{' '}
            {doctor.experienceYears ?? 0} năm kinh nghiệm
          </p>
        </div>

        {doctor.onboardingStatus === 'FACILITY_VERIFIED' && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isActionLoading}
              onClick={handleOpenRejectModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              <span>Từ chối</span>
            </button>
            <button
              type="button"
              disabled={isActionLoading}
              onClick={handleOpenApproveModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Phê duyệt &amp; Kích hoạt</span>
            </button>
          </div>
        )}
      </header>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Thông tin đối chiếu & Liên hệ */}
        <div className="space-y-6">
          {/* Hồ sơ chuyên môn (IA-02, IA-09) */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Hồ sơ chuyên môn
            </h2>
            <dl className="space-y-3 text-xs">
              <div>
                <dt className="text-slate-500">Học hàm / Học vị</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                  {doctor.academicTitle || 'Bác sĩ'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Chuyên khoa đăng ký</dt>
                <dd className="mt-0.5 text-sm font-medium text-slate-900">
                  {doctor.specialty}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Hạng lâm sàng</dt>
                <dd className="mt-0.5 text-sm font-medium text-slate-900">
                  {clinicalTierLabel}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Kinh nghiệm lâm sàng</dt>
                <dd className="mt-0.5 text-sm font-medium text-slate-900">
                  {doctor.experienceYears ?? 0} năm
                </dd>
              </div>
              {doctor.email && (
                <div>
                  <dt className="text-slate-500">Email liên hệ</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-slate-800">
                    <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{doctor.email}</span>
                  </dd>
                </div>
              )}
              {doctor.phone && (
                <div>
                  <dt className="text-slate-500">Số điện thoại</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-slate-800 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{doctor.phone}</span>
                  </dd>
                </div>
              )}
              {(doctor.onboardingStatus === 'ACTIVE' || (doctor.totalReviews ?? 0) > 0) && (
                <div>
                  <dt className="text-slate-500">Điểm đánh giá từ hộ gia đình</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-slate-800 tabular-nums">
                    <span
                      className="material-symbols-outlined text-[16px] text-amber-400"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      star
                    </span>
                    <span>
                      {typeof doctor.ratingAvg === 'number' && (doctor.totalReviews ?? 0) > 0
                        ? `${doctor.ratingAvg.toFixed(1)} / 5.0`
                        : 'Chưa có đánh giá'}
                    </span>
                    {(doctor.totalReviews ?? 0) > 0 && (
                      <span className="text-slate-500">({doctor.totalReviews} lượt)</span>
                    )}
                  </dd>
                </div>
              )}
            </dl>

            {bioText && (
              <div className="border-t border-slate-100 pt-3 space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  Giới thiệu chuyên môn
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  {displayedBio}
                </p>
                {isLongBio && (
                  <button
                    type="button"
                    onClick={() => setBioExpanded((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <span>
                      {bioExpanded ? 'Thu gọn' : 'Xem toàn bộ giới thiệu'}
                    </span>
                    {bioExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Tải hộ gia đình & Lịch sử từ chối (IA-08) */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tải nhận hộ gia đình
            </h2>
            <p className="text-sm font-semibold text-slate-900 tabular-nums">
              Đang phụ trách {activePanelCount} / {maxPanelCapacity} hộ gia đình
            </p>
            <button
              type="button"
              onClick={handleOpenQuotaModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Điều chỉnh hạn mức (1 - 10 hộ)</span>
            </button>

            {doctor.rejectionReason && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1">
                <p className="font-bold text-rose-800">
                  Lý do từ chối gần nhất
                </p>
                <p className="leading-relaxed">{doctor.rejectionReason}</p>
              </div>
            )}
          </section>

          {/* Cơ sở Y tế trực thuộc (IA-06) — Không hiện UUID */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Cơ sở Y tế trực thuộc
            </h2>
            <div className="space-y-2 text-xs">
              <div className="flex items-start gap-2">
                <Building2
                  className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-slate-900">
                  {doctor.facility?.facilityName ||
                    doctor.facilityName ||
                    'Cơ sở Y tế Đối tác'}
                </span>
              </div>
              {doctor.facility?.address && (
                <div className="flex items-start gap-2 text-slate-600">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{doctor.facility.address}</span>
                </div>
              )}
              {doctor.facility?.hotline && (
                <div className="flex items-center gap-2 text-slate-600 tabular-nums">
                  <Phone
                    className="h-3.5 w-3.5 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>Hotline: {doctor.facility.hotline}</span>
                </div>
              )}
              <div className="pt-1">
                <Link
                  href={`/admin/facilities/${doctor.facilityId}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <span>Xem chi tiết Cơ sở Y tế</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Bộ 3 chứng chỉ & Tiến trình 2 cấp */}
        <div className="space-y-6 lg:col-span-2">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
                Bộ 3 Chứng chỉ Hành nghề &amp; Văn bằng Bắt buộc
              </h2>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
                {(doctor.credentials || []).length} / 3 loại
              </span>
            </div>

            <DoctorCredentialsList
              doctorId={doctor.id}
              credentials={doctor.credentials}
            />
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
                Tiến trình thẩm định 2 cấp
              </h2>
              {doctor.credentialsSubmittedAt && (
                <span className="text-xs text-slate-500 tabular-nums">
                  Nộp hồ sơ:{' '}
                  {new Date(doctor.credentialsSubmittedAt).toLocaleDateString(
                    'vi-VN',
                  )}
                </span>
              )}
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-bold ${
                    isFacilityReviewComplete
                      ? 'bg-emerald-100 text-emerald-700'
                      : doctor.onboardingStatus === 'PENDING_FACILITY_REVIEW'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isFacilityReviewComplete ? '✓' : '1'}
                </div>
                <div>
                  <p className="font-semibold text-slate-900">
                    Bước 1: Thẩm định nội bộ Cơ sở Y tế
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    {isFacilityReviewComplete
                      ? 'Đại diện CSYT đã đối chiếu văn bằng gốc, xác nhận bác sĩ trực thuộc và đề xuất kích hoạt lên FamiDoc.'
                      : doctor.onboardingStatus === 'PENDING_FACILITY_REVIEW'
                        ? 'Bác sĩ đã nộp đủ 3 chứng chỉ, đang chờ Cơ sở Y tế thẩm định Cấp 1.'
                        : 'Chờ bác sĩ nộp đủ 3 chứng chỉ để Cơ sở Y tế thẩm định Cấp 1.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-bold ${
                    doctor.onboardingStatus === 'ACTIVE'
                      ? 'bg-emerald-100 text-emerald-700'
                      : doctor.onboardingStatus === 'FACILITY_VERIFIED'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {doctor.onboardingStatus === 'ACTIVE' ? '✓' : '2'}
                </div>
                <div>
                  <p className="font-semibold text-slate-900">
                    Bước 2: Quản trị viên đối soát CSDL Quốc gia &amp; kích hoạt
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    {doctor.onboardingStatus === 'ACTIVE'
                      ? 'Admin đã hoàn tất tra cứu CSDL Quốc gia và phê duyệt chính thức.'
                      : doctor.onboardingStatus === 'FACILITY_VERIFIED'
                        ? 'Đang chờ Admin phê duyệt để cấp quyền mở lịch tư vấn và tiếp nhận bệnh nhân.'
                        : 'Mở sau khi Cơ sở Y tế hoàn tất duyệt Cấp 1.'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Đánh giá từ hộ gia đình: chỉ hiển thị khi bác sĩ đã duyệt ACTIVE hoặc đã có đánh giá */}
          {(doctor.onboardingStatus === 'ACTIVE' || (doctor.totalReviews ?? 0) > 0) && (
            <DoctorReviewsSection
              doctorId={doctor.id}
              ratingAvg={doctor.ratingAvg}
              totalReviews={doctor.totalReviews}
              autoFetch
              detailed
              title="Đánh giá từ hộ gia đình"
              subtitle="Chi tiết từng đánh giá kèm họ tên gia đình để Admin nhắc nhở và hỗ trợ bác sĩ. Bác sĩ chỉ xem được điểm trung bình."
              emptyMessage="Bác sĩ chưa có đánh giá nào từ hộ gia đình."
            />
          )}
        </div>
      </div>

      {/* Modal Xác nhận Phê duyệt Cấp 2 (DEC-02) */}
      <Dialog
        open={showApproveModal}
        onOpenChange={(open) => {
          if (!open) setShowApproveModal(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xác nhận Phê duyệt &amp; Kích hoạt bác sĩ</DialogTitle>
            <DialogDescription>
              Bạn chuẩn bị kích hoạt hoạt động cho{' '}
              <strong>{doctor.doctorName}</strong> tại{' '}
              {doctor.facility?.facilityName ||
                doctor.facilityName ||
                'Cơ sở Y tế Đối tác'}
              .
            </DialogDescription>
          </DialogHeader>
          <form
            noValidate
            onSubmit={(e) => void handlePlatformApprove(e)}
            className="space-y-4"
          >
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Kiểm tra điều kiện đủ 3/3 chứng chỉ bắt buộc:
              </p>
              <ul className="space-y-1.5" aria-label="Danh sách kiểm tra 3 chứng chỉ">
                {credentialChecklist.map((item) => (
                  <li
                    key={item.type}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      item.isComplete
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-rose-200 bg-rose-50 text-rose-900'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      {item.isComplete ? (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                      ) : (
                        <XCircle
                          className="h-4 w-4 shrink-0 text-rose-600"
                          aria-hidden="true"
                        />
                      )}
                      <span>{item.shortLabel}</span>
                    </span>
                    <span className="shrink-0 font-semibold">
                      {item.statusText}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {!allCredentialsComplete ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-1"
              >
                <p className="font-semibold">
                  Chưa đủ điều kiện phê duyệt kích hoạt
                </p>
                <p>
                  Bác sĩ bắt buộc phải nộp đủ 3/3 chứng chỉ kèm bản scan hợp lệ
                  trước khi kích hoạt.
                </p>
              </div>
            ) : (
              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={approveConfirmed}
                  onChange={(e) => {
                    setApproveConfirmed(e.target.checked);
                    if (e.target.checked) setApproveError(null);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                />
                <span className="leading-relaxed">
                  Tôi xác nhận đã kiểm tra đủ 3 bản scan chứng chỉ hợp lệ. 
                </span>
              </label>
            )}

            {approveError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {approveError}
              </p>
            )}

            <DialogFooter className="flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowApproveModal(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  isActionLoading || !allCredentialsComplete || !approveConfirmed
                }
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isActionLoading ? 'Đang kích hoạt...' : 'Xác nhận kích hoạt'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Từ chối hồ sơ (validate >= 5 ký tự) */}
      <Dialog
        open={showRejectModal}
        onOpenChange={(open) => {
          if (!open) setShowRejectModal(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Từ chối hồ sơ chuyên môn</DialogTitle>
            <DialogDescription>
              Nhập lý do cụ thể để Cơ sở Y tế và Bác sĩ nắm được và tải lại
              chứng chỉ hợp lệ.
            </DialogDescription>
          </DialogHeader>
          <form noValidate onSubmit={(e) => void handleReject(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="reject-reason-input"
                className="text-xs font-semibold text-slate-800"
              >
                Lý do từ chối (tối thiểu 5 ký tự) *
              </label>
              <textarea
                id="reject-reason-input"
                rows={3}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  if (e.target.value.trim().length >= 5) setRejectError(null);
                }}
                placeholder="Ví dụ: Số CCHN không khớp với họ tên trên Cổng dịch vụ công..."
                className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                required
              />
            </div>

            {rejectError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {rejectError}
              </p>
            )}

            <DialogFooter>
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isActionLoading || rejectReason.trim().length < 5}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isActionLoading ? 'Đang gửi...' : 'Xác nhận từ chối'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Điều chỉnh hạn mức hộ gia đình 1 - 10 hộ (IA-08) */}
      <Dialog
        open={showQuotaModal}
        onOpenChange={(open) => {
          if (!open) setShowQuotaModal(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Điều chỉnh hạn mức hộ gia đình</DialogTitle>
            <DialogDescription>
              Bác sĩ: <strong>{doctor.doctorName}</strong> (đang phụ trách{' '}
              {activePanelCount} hộ)
            </DialogDescription>
          </DialogHeader>
          <form noValidate onSubmit={(e) => void handleSaveQuota(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="detail-quota-input"
                className="text-xs font-semibold text-slate-800"
              >
                Hạn mức tối đa mới (1 - 10 hộ) *
              </label>
              <input
                id="detail-quota-input"
                type="number"
                min={1}
                max={10}
                value={quotaInput}
                onChange={(e) => {
                  setQuotaInput(e.target.value);
                  setQuotaError(null);
                }}
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="detail-quota-reason"
                className="text-xs font-semibold text-slate-800"
              >
                Lý do điều chỉnh (tối thiểu 5 ký tự - lưu vết kiểm toán) *
              </label>
              <textarea
                id="detail-quota-reason"
                rows={3}
                value={quotaReason}
                onChange={(e) => {
                  setQuotaReason(e.target.value);
                  if (e.target.value.trim().length >= 5) setQuotaError(null);
                }}
                placeholder="Nhập lý do Admin điều chỉnh hạn mức..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                required
              />
            </div>

            {quotaError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {quotaError}
              </p>
            )}

            <DialogFooter>
              <button
                type="button"
                onClick={() => setShowQuotaModal(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingQuota || quotaReason.trim().length < 5}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {savingQuota ? 'Đang lưu...' : 'Lưu hạn mức'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardPageShell>
  );
}
