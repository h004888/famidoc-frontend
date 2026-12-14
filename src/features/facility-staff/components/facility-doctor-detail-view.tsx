'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { doctorsApi, type DoctorProfileDto } from '@/lib/api/doctors.api';
import { doctorGroupLabel } from '@/lib/api/pricing-policy.api';
import { extractErrorMessage } from '@/lib/api';
import { DoctorCredentialsList, DoctorReviewsSection } from '@/components/shared';
import { ProfileAvatar } from '@/components/shared/profile-avatar';
import { DoctorActivityPanel } from '@/features/facility-oversight';

interface FacilityDoctorDetailViewProps {
  doctorId: string;
}

export function FacilityDoctorDetailView({ doctorId }: FacilityDoctorDetailViewProps) {
  const router = useRouter();
  const [doctor, setDoctor] = useState<DoctorProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Modal Yêu cầu bổ sung
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    let isMounted = true;
    async function loadDoctor() {
      setIsLoading(true);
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
        console.warn('Lỗi tải thông tin bác sĩ CSYT:', err);
        if (isMounted) setDoctor(null);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadDoctor();
    return () => {
      isMounted = false;
    };
  }, [doctorId]);

  // Duyệt Cấp 1 (CSYT sơ duyệt)
  const handleFacilityApprove = async () => {
    if (!doctor) return;
    setIsActionLoading(true);
    try {
      await doctorsApi.facilityApproveCredentials(doctor.id, {
        approved: true,
        verificationNotes: 'Cơ sở Y tế đã kiểm tra tính xác thực của CCHN và hồ sơ nhân sự y tế.',
      });
      setDoctor((prev) =>
        prev
          ? {
              ...prev,
              onboardingStatus: 'FACILITY_VERIFIED',
              credentials: prev.credentials?.map((c) => ({ ...c, facilityVerified: true })),
            }
          : null
      );
      toast.success(
        `Đã hoàn tất duyệt Tầng 1! Hồ sơ của BS. ${doctor.doctorName} đã được chuyển lên Quản trị viên FamiDoc thẩm định Tầng 2.`
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể duyệt cấp 1 cho bác sĩ.'));
    } finally {
      setIsActionLoading(false);
    }
  };

  // Yêu cầu sửa đổi hồ sơ chuyên môn
  const handleReject = async () => {
    if (!doctor || !rejectReason.trim()) return;
    setIsActionLoading(true);
    try {
      await doctorsApi.facilityApproveCredentials(doctor.id, {
        approved: false,
        rejectionReason: rejectReason.trim(),
      });
      setDoctor((prev) =>
        prev
          ? {
              ...prev,
              onboardingStatus: 'PENDING_SUBMISSION',
              rejectionReason: rejectReason.trim(),
            }
          : null
      );
      toast.success('Đã gửi thông báo yêu cầu cập nhật lại hồ sơ tới bác sĩ.');
      setRejectReason('');
      setShowRejectModal(false);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể gửi yêu cầu chỉnh sửa.'));
    } finally {
      setIsActionLoading(false);
    }
  };

  if (isLoading) {
    return (
      <PageShell>
        <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-500 gap-3">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Đang tải hồ sơ bác sĩ trực thuộc...</p>
        </div>
      </PageShell>
    );
  }

  if (!doctor) {
    return (
      <PageShell>
        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
          <p className="text-slate-600 font-medium">Không tìm thấy thông tin bác sĩ.</p>
          <Link
            href="/facility/doctors"
            className="inline-flex items-center gap-2 mt-4 px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-medium"
          >
            Quay lại danh sách
          </Link>
        </div>
      </PageShell>
    );
  }

  const isReadyForFacilityReview = doctor.onboardingStatus === 'PENDING_FACILITY_REVIEW';

  return (
    <PageShell>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 font-medium">
            <Link href="/facility" className="hover:text-primary transition-colors">Portal Cơ sở Y tế</Link>
            <span aria-hidden="true">/</span>
            <Link href="/facility/doctors" className="hover:text-primary transition-colors">Bác sĩ</Link>
            <span aria-hidden="true">/</span>
            <span className="text-slate-900 font-semibold truncate max-w-[16rem]" title={doctor.id}>
              {doctor.doctorName}
            </span>
          </nav>
          <div className="flex flex-wrap items-center gap-3">
            <ProfileAvatar src={doctor.avatarUrl} name={doctor.doctorName} />
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight break-words">
              {doctor.doctorName}
            </h1>
            {doctor.onboardingStatus === 'ACTIVE' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Đang hoạt động khám chữa bệnh
              </span>
            ) : doctor.onboardingStatus === 'FACILITY_VERIFIED' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                CSYT đã duyệt Cấp 1 • Chờ FamiDoc duyệt Cấp 2
              </span>
            ) : isReadyForFacilityReview ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                Chờ CSYT thẩm định Cấp 1
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                Chờ Bác sĩ nộp đủ hồ sơ
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => router.push('/facility/doctors')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-sm self-start shrink-0 whitespace-nowrap cursor-pointer"
        >
          <span className="material-symbols-outlined text-sm">arrow_back</span>
          Danh sách Bác sĩ
        </button>
      </div>

      {/* Action Banner */}
      <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wider text-primary font-semibold">
              Thẩm định Hồ sơ Chuyên môn Tầng 1 (Facility Level - Flow 2.1)
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              {doctor.onboardingStatus === 'FACILITY_VERIFIED'
                ? 'Cơ sở Y tế đã duyệt sơ bộ thành công. Hồ sơ đang nằm ở hàng đợi thẩm định của Quản trị viên FamiDoc.'
                : doctor.onboardingStatus === 'ACTIVE'
                ? 'Bác sĩ đã hoàn tất cả 2 cấp thẩm định và sẵn sàng nhận phân công hợp đồng gia đình.'
                : isReadyForFacilityReview
                ? 'Vui lòng kiểm tra đủ 3 loại chứng chỉ và nhấn Duyệt Cấp 1 để chuyển tiếp lên FamiDoc.'
                : 'Bác sĩ chưa hoàn tất nộp hồ sơ chuyên môn (đang ở trạng thái chờ nộp).'}
            </p>
          </div>

          {isReadyForFacilityReview && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowRejectModal(true)}
                className="px-4 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                Yêu cầu bổ sung
              </button>
              <button
                type="button"
                disabled={isActionLoading}
                onClick={handleFacilityApprove}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">check_circle</span>
                Duyệt Cấp 1 (Chuyển tiếp lên FamiDoc)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Profile & Credentials Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Thông tin Bác sĩ
            </h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-500 block">Chức danh / Học vị</label>
                <p className="text-sm font-semibold text-slate-900 mt-0.5">{doctor.academicTitle || 'Chưa cập nhật'}</p>
              </div>
              <div>
                <label className="text-xs text-slate-500 block">Nhóm tính giá gói</label>
                <p className="text-sm font-medium text-slate-900 mt-0.5">
                  {doctorGroupLabel(doctor.doctorPriceGroup)}
                  {doctor.doctorDegree &&
                    doctor.doctorDegree !== 'BS' &&
                    (doctor.doctorPriceGroup ?? 'BASIC') === 'BASIC' && (
                      <span className="block text-xs font-normal text-amber-700">
                        Văn bằng chưa được nền tảng duyệt nên đang tính mức bác sĩ đa khoa.
                      </span>
                    )}
                </p>
              </div>
              <div>
                <label className="text-xs text-slate-500 block">Khoa phòng &amp; Chuyên khoa</label>
                <p className="text-sm font-medium text-slate-900 mt-0.5">{doctor.specialty}</p>
              </div>
              <div>
                <label className="text-xs text-slate-500 block">Kinh nghiệm lâm sàng</label>
                <p className="text-sm font-medium text-slate-900 mt-0.5">{doctor.experienceYears ?? 0} năm</p>
              </div>
              {doctor.bio && (
                <div>
                  <label className="text-xs text-slate-500 block">Giới thiệu chuyên môn</label>
                  <p className="text-xs text-slate-700 mt-0.5 leading-relaxed whitespace-pre-line break-words">{doctor.bio}</p>
                </div>
              )}
              <div>
                <label className="text-xs text-slate-500 block">Định mức dung lượng Panel (BR-04)</label>
                <p className="text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded inline-block mt-1">
                  {doctor.activePanelCount || 0} / {doctor.maxPanelCapacity || 5} Hộ gia đình
                </p>
              </div>
            </div>
          </div>

          {doctor.rejectionReason && (
            <div className="bg-rose-50 p-4 rounded-2xl border border-rose-200 text-xs text-rose-900 space-y-1">
              <p className="font-bold text-rose-800">Lý do yêu cầu bổ sung / từ chối gần nhất</p>
              <p className="leading-relaxed">{doctor.rejectionReason}</p>
            </div>
          )}
        </div>

        {/* Right Column: Credentials */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-700 min-w-0">
                Bộ 3 Chứng chỉ &amp; Văn bằng Bắt buộc của Bác sĩ
              </h3>
              <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded font-semibold shrink-0 whitespace-nowrap">
                {(doctor.credentials || []).length} / 3 loại
              </span>
            </div>

            <DoctorCredentialsList doctorId={doctor.id} credentials={doctor.credentials} />
          </div>
        </div>
      </div>

      {/* Giám sát hoạt động chuyên môn: chỉ hiển thị khi bác sĩ đã được duyệt ACTIVE */}
      {doctor.onboardingStatus === 'ACTIVE' && (
        <DoctorActivityPanel doctorId={doctor.id} />
      )}

      {/* Chi tiết đánh giá của các hộ gia đình: CSYT xem để nhắc nhở và hỗ trợ bác sĩ */}
      {doctor.onboardingStatus === 'ACTIVE' && (
        <DoctorReviewsSection
          doctorId={doctor.id}
          ratingAvg={doctor.ratingAvg}
          totalReviews={doctor.totalReviews}
          autoFetch
          detailed
          title="Đánh giá từ hộ gia đình"
          subtitle="Chi tiết từng đánh giá kèm họ tên gia đình để cơ sở nhắc nhở và hỗ trợ bác sĩ. Bác sĩ chỉ xem được điểm trung bình."
          emptyMessage="Bác sĩ chưa có đánh giá nào từ hộ gia đình."
        />
      )}

      {/* Modal Yêu cầu bổ sung */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-2xl">cancel</span>
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Yêu cầu Bác sĩ bổ sung / sửa đổi CCHN
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Nhập nội dung cần chỉnh sửa để bác sĩ nhận được thông báo trong Portal của mình.
              </p>
            </div>
            <div>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Ví dụ: Ảnh chụp CCHN bị mờ phần số quyết định và ngày cấp, vui lòng scan lại..."
                className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isActionLoading || !rejectReason.trim()}
                onClick={handleReject}
                className="px-4 py-2 text-xs sm:text-sm font-semibold bg-rose-600 text-white rounded-xl hover:bg-rose-700 disabled:opacity-50"
              >
                {isActionLoading ? 'Đang gửi...' : 'Gửi yêu cầu'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}

/** Khung trang đồng bộ với các trang CSYT khác (nền xám, max-w-7xl, lề 2 bên). */
function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full bg-[#f5f6f8] text-slate-900 font-sans antialiased">
      <div className="max-w-7xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8 space-y-6 pb-16">
        {children}
      </div>
    </div>
  );
}
