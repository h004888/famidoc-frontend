'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  doctorsApi,
  extractErrorMessage,
  type DoctorCredentialDto,
  type DoctorProfileDto,
} from '@/lib/api';
import { useAuth } from '@/features/auth/context/auth-context';
import {
  DashboardPageShell,
  DoctorReviewsSection,
  REQUIRED_CREDENTIAL_DEFS,
} from '@/components/shared';
import { DoctorBasicProfilePanel } from '@/features/profile-revision/components/basic-profile-panels';
import { DoctorRevisionSection } from '@/features/profile-revision/components/doctor-revision-section';
import { ProfileAvatar } from '@/components/shared/profile-avatar';

function formatDateVi(raw?: string | null): string {
  if (!raw) return '';
  const datePart = raw.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return raw;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function DoctorProfileView() {
  const { user } = useAuth();
  const [doctor, setDoctor] = useState<DoctorProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [openingCredKey, setOpeningCredKey] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadDoctor() {
      setIsLoading(true);
      try {
        const data = await doctorsApi.getDoctorMe();
        if (isMounted) {
          setDoctor(data && data.doctorName ? data : null);
        }
      } catch (err) {
        console.warn('Lỗi tải thông tin bác sĩ:', err);
        if (isMounted) setDoctor(null);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadDoctor();
    return () => {
      isMounted = false;
    };
    // Chỉ tải lại khi đổi người dùng: đổi ảnh cũng tạo object `user` mới, tải lại sẽ xóa
    // nội dung đang nhập ở form thông tin cơ bản.
  }, [user?.id]);

  const handleOpenCredentialFile = async (cred: DoctorCredentialDto) => {
    const key = cred.id || cred.credentialType;
    setOpeningCredKey(key);
    try {
      if (cred.id) {
        const blobUrl = await doctorsApi.fetchCredentialFileBlobUrl('me', cred.id);
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      } else if (cred.fileUrl && cred.fileUrl.startsWith('http')) {
        window.open(cred.fileUrl, '_blank', 'noopener,noreferrer');
      } else {
        toast.error('Không tìm thấy tệp chứng chỉ hợp lệ để mở.');
      }
    } catch (err: unknown) {
      toast.error(extractErrorMessage(err, 'Không thể tải tệp chứng chỉ từ máy chủ.'));
    } finally {
      setOpeningCredKey(null);
    }
  };

  if (isLoading) {
    return (
      <DashboardPageShell
        className="bg-gradient-to-b from-[#eef5ff]/80 via-[#f5f8fd] to-[#f8fafc]"
        containerClassName="pb-16"
      >
        <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-500 gap-3">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">Đang tải hồ sơ bác sĩ...</p>
        </div>
      </DashboardPageShell>
    );
  }

  if (!doctor) {
    return (
      <DashboardPageShell
        className="bg-gradient-to-b from-[#eef5ff]/80 via-[#f5f8fd] to-[#f8fafc]"
        containerClassName="pb-16"
      >
        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <span className="material-symbols-outlined text-4xl text-slate-400">person_off</span>
          <p className="text-slate-700 font-semibold">Không thể tải hồ sơ bác sĩ hiện tại.</p>
          <p className="text-xs text-slate-500">Vui lòng tải lại trang hoặc quay về trang chủ bác sĩ.</p>
          <div>
            <Link
              href="/doctor"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary-hover transition-colors"
            >
              Về Trang chủ Bác sĩ
            </Link>
          </div>
        </div>
      </DashboardPageShell>
    );
  }

  const maxCap = doctor.maxPanelCapacity || 5;
  const activeCount = doctor.activePanelCount ?? 0;
  const usagePercent = Math.min(100, Math.round((activeCount / maxCap) * 100));
  const facilityName =
    doctor.facilityName || doctor.facility?.facilityName || 'Chưa liên kết cơ sở y tế';
  const initials = doctor.doctorName
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const statusConfig =
    doctor.onboardingStatus === 'ACTIVE'
      ? {
          badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          dot: 'bg-emerald-500',
          badgeLabel: 'Đang hoạt động',
        }
      : doctor.onboardingStatus === 'FACILITY_VERIFIED'
      ? {
          badge: 'bg-amber-50 text-amber-800 border-amber-200',
          dot: 'bg-amber-500 animate-pulse',
          badgeLabel: 'Chờ duyệt cấp 2',
        }
      : {
          badge: 'bg-rose-50 text-rose-700 border-rose-200',
          dot: 'bg-rose-500',
          badgeLabel: 'Chưa hoàn tất hồ sơ',
        };

  return (
    <DashboardPageShell
      className="bg-gradient-to-b from-[#eef5ff]/80 via-[#f5f8fd] to-[#f8fafc]"
      containerClassName="pb-16 max-w-6xl space-y-5"
    >
      {/* Top Navigation & Title */}
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 tracking-tight">
          Hồ sơ Bác sĩ &amp; Trạng thái Hành nghề
        </h1>
        <p className="text-sm text-slate-500">
          Thông tin cơ bản và tình trạng hành nghề hiện tại của bác sĩ
        </p>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Cột trái (4/12): Định danh cá nhân & Cơ sở Y tế */}
        <div className="lg:col-span-4 space-y-5">
          {/* Card 1: Thông tin Bác sĩ */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
            <div className="flex flex-col items-center text-center pb-5 border-b border-slate-100">
              <div className="relative">
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-50 via-indigo-50 to-blue-100 border-4 border-white shadow-sm flex items-center justify-center text-2xl font-bold text-primary">
                  {doctor.avatarUrl ? (
                    <ProfileAvatar
                      src={doctor.avatarUrl}
                      name={doctor.doctorName}
                      className="size-full border-0"
                    />
                  ) : (
                    initials || 'BS'
                  )}
                </div>
                {doctor.onboardingStatus === 'ACTIVE' && (
                  <span
                    title="Đã xác thực hành nghề"
                    className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-full bg-emerald-500 text-white border-2 border-white flex items-center justify-center shadow-xs"
                  >
                    <span className="material-symbols-outlined text-[14px] font-bold">check</span>
                  </span>
                )}
              </div>

              <h2 className="text-lg font-bold text-slate-900 mt-3.5">{doctor.doctorName}</h2>
              <p className="text-sm text-slate-500 mt-0.5">{doctor.specialty}</p>
            </div>

            <div className="pt-4 space-y-3.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-slate-500">
                  <span className="material-symbols-outlined text-[18px] text-slate-400">school</span>
                  <span>Học hàm / Học vị</span>
                </div>
                <span className="font-semibold text-slate-900 text-right">
                  {doctor.academicTitle || 'BS'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-slate-500">
                  <span className="material-symbols-outlined text-[18px] text-slate-400">calendar_today</span>
                  <span>Kinh nghiệm</span>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums text-right">
                  {doctor.experienceYears} năm
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-slate-500">
                  <span
                    className="material-symbols-outlined text-[18px] text-amber-400"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    star
                  </span>
                  <span>Đánh giá hài lòng</span>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums text-right">
                  {typeof doctor.ratingAvg === 'number' && (doctor.totalReviews ?? 0) > 0
                    ? `${doctor.ratingAvg.toFixed(1)} / 5.0 (${doctor.totalReviews})`
                    : 'Chưa có'}
                </span>
              </div>

              {(doctor.phone || doctor.email) && (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-slate-500 shrink-0">
                    <span className="material-symbols-outlined text-[18px] text-slate-400">
                      {doctor.phone ? 'call' : 'mail'}
                    </span>
                    <span>Liên hệ</span>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums truncate text-right">
                    {doctor.phone || doctor.email}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Card 2: Cơ sở Y tế Trực thuộc */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-accent text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-lg">local_hospital</span>
              </div>
              <h2 className="text-sm font-bold text-slate-900">Cơ sở Y tế Trực thuộc</h2>
            </div>

            <div className="space-y-2.5">
              <div>
                <span className="text-xs text-slate-500 block">Đơn vị công tác</span>
                <p className="text-sm font-bold text-slate-900 mt-0.5">{facilityName}</p>
              </div>

              {doctor.facility?.address && (
                <div className="flex items-start gap-2 text-xs text-slate-600 pt-1">
                  <span className="material-symbols-outlined text-base text-blue-500 shrink-0">
                    location_on
                  </span>
                  <span>{doctor.facility.address}</span>
                </div>
              )}

              {doctor.facility?.hotline && (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="material-symbols-outlined text-base text-blue-500 shrink-0">
                    call
                  </span>
                  <span className="tabular-nums">Hotline: {doctor.facility.hotline}</span>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Cột phải (8/12): Trạng thái hành nghề & Chứng chỉ */}
        <div className="lg:col-span-8 space-y-5">
          {/* Card 1: Trạng thái hành nghề & Định mức phụ trách */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-xl text-primary">monitor_heart</span>
                <h2 className="text-base font-bold text-slate-900">Trạng thái hành nghề</h2>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${statusConfig.badge}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
                {statusConfig.badgeLabel}
              </span>
            </div>

            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-full bg-accent text-primary flex items-center justify-center shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-xl">calendar_month</span>
              </div>

              <div className="flex-1 min-w-0 space-y-2.5">
                <div>
                  <span className="text-xs text-slate-500 block">Định mức phụ trách</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">
                      {activeCount} / {maxCap}
                    </span>
                    <span className="text-sm text-slate-500">hộ gia đình</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex-1 bg-slate-100 rounded-full h-2.5 overflow-hidden">
                    <div
                      className={`h-2.5 rounded-full transition-all ${
                        activeCount >= maxCap
                          ? 'bg-rose-500'
                          : usagePercent >= 85
                          ? 'bg-amber-500'
                          : 'bg-primary'
                      }`}
                      style={{ width: `${usagePercent}%` }}
                    />
                  </div>
                  <span className="text-sm font-semibold text-slate-700 tabular-nums shrink-0">
                    {usagePercent}%
                  </span>
                </div>
              </div>
            </div>
          </section>

          {doctor.onboardingStatus === 'ACTIVE' && (
            <>
              <DoctorBasicProfilePanel
                doctorName={doctor.doctorName}
                avatarUrl={doctor.avatarUrl}
                bio={doctor.bio}
                experienceYears={doctor.experienceYears}
                onChanged={(patch) =>
                  setDoctor((prev) => (prev ? { ...prev, ...patch } : prev))
                }
              />
              <DoctorRevisionSection />
            </>
          )}

          {/* Card 2: Chứng chỉ & Văn bằng */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
            <Link
              href="/doctor/verification"
              className="flex items-center justify-between pb-4 border-b border-slate-100 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-xl text-primary">workspace_premium</span>
                <h2 className="text-base font-bold text-slate-900 group-hover:text-primary transition-colors">
                  Chứng chỉ &amp; Văn bằng
                </h2>
              </div>
              <span className="material-symbols-outlined text-xl text-primary group-hover:translate-x-0.5 transition-transform">
                chevron_right
              </span>
            </Link>

            <div className="divide-y divide-slate-100">
              {REQUIRED_CREDENTIAL_DEFS.map((def) => {
                const cred = (doctor.credentials ?? []).find((c) => c.credentialType === def.type);
                const credKey = cred?.id || def.type;
                const isOpening = openingCredKey === credKey;

                return (
                  <div
                    key={def.type}
                    className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          cred ? 'bg-accent text-primary' : 'bg-amber-50 text-amber-600'
                        }`}
                      >
                        <span className="material-symbols-outlined text-lg">
                          {cred ? 'description' : 'upload_file'}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {def.shortLabel}
                        </p>
                        {cred ? (
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            Số: {cred.certificateNumber}
                            {cred.issueDate ? ` · Cấp ngày ${formatDateVi(cred.issueDate)}` : ''}
                          </p>
                        ) : (
                          <p className="text-xs text-amber-700 mt-0.5">Chưa nộp hồ sơ</p>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {cred ? (
                        <button
                          type="button"
                          onClick={() => handleOpenCredentialFile(cred)}
                          disabled={isOpening}
                          className="text-xs font-semibold text-primary hover:text-primary/80 hover:underline disabled:opacity-50 px-2 py-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          {isOpening ? 'Đang mở...' : 'Xem tệp'}
                        </button>
                      ) : (
                        <Link
                          href="/doctor/verification"
                          className="text-xs font-semibold text-amber-700 hover:text-amber-800 hover:underline px-2 py-1 rounded"
                        >
                          Bổ sung
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Card 3: Điểm đánh giá trung bình (bác sĩ chỉ xem tổng hợp, không xem nội dung từng gia đình) */}
          <DoctorReviewsSection
            doctorId={doctor.id}
            ratingAvg={doctor.ratingAvg}
            totalReviews={doctor.totalReviews}
            summaryOnly
            title="Điểm đánh giá trung bình"
            subtitle="Trung bình điểm sao từ các hộ gia đình đã khám cùng bạn. Nội dung chi tiết từng đánh giá chỉ Admin và CSYT xem được để hỗ trợ bạn."
            emptyMessage="Chưa có đánh giá nào từ hộ gia đình."
          />
        </div>
      </div>
    </DashboardPageShell>
  );
}
