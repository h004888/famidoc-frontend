'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { TelehealthQuotaCallout } from '@/features/appointments/components/telehealth-quota-callout';
import type { MedicalContractDetailDto } from '@/lib/api/contracts.api';
import type { EncounterItem } from '@/lib/api/encounters.api';
import { formatClock, formatRemaining } from './booking-payment.utils';

/**
 * Đồng hồ đếm ngược tính lại từ mốc tuyệt đối mỗi giây để không trôi khi tab bị treo.
 * Dừng khi hết hạn hoặc tab ẩn.
 */
export function PaymentCountdown({
  expiresAt,
  onExpire,
}: {
  expiresAt: string | undefined;
  onExpire: () => void;
}) {
  const [remainingMs, setRemainingMs] = useState(() =>
    formatRemaining(expiresAt),
  );
  const expiredRef = useRef(false);

  useEffect(() => {
    expiredRef.current = false;
    if (!expiresAt) return;

    const tick = () => {
      if (document.visibilityState === 'hidden') return;
      const next = formatRemaining(expiresAt);
      setRemainingMs(next);
      if (next <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpire();
      }
    };

    tick();

    const timer = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [expiresAt, onExpire]);

  const isUrgent = remainingMs > 0 && remainingMs <= 60_000;

  return (
    <span
      data-testid="payment-countdown"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm font-semibold tabular-nums ${
        isUrgent
          ? 'border-amber-300 bg-amber-50 text-amber-900'
          : 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <span className="material-symbols-outlined text-[16px]">timer</span>
      <span>Còn {formatClock(remainingMs)}</span>
    </span>
  );
}

interface BookingPaymentActivatedProps {
  firstEncounter: EncounterItem | null;
  scheduledEncounters: EncounterItem[];
  encountersLoaded: boolean;
  activatedContractDetail: MedicalContractDetailDto | null;
}

export function BookingPaymentActivated({
  firstEncounter,
  scheduledEncounters,
  encountersLoaded,
  activatedContractDetail,
}: BookingPaymentActivatedProps) {
  return (
    <section
      data-testid="booking-payment-success"
      className="rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8 text-center space-y-5"
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
        <span className="material-symbols-outlined text-[30px]">verified</span>
      </div>
      <div className="space-y-2">
        <h1 className="text-lg sm:text-xl font-bold text-slate-900">
          Chúc mừng! Gói chăm sóc gia đình đã được kích hoạt
        </h1>
        {activatedContractDetail?.careGroupName && (
          <p className="text-sm font-semibold text-primary">
            Nhóm chăm sóc: {activatedContractDetail.careGroupName}
            {activatedContractDetail.isProxyRegistration ? ' (Đăng ký hộ)' : ''}
          </p>
        )}
        <p className="mx-auto max-w-lg text-xs sm:text-sm text-slate-600 leading-relaxed">
          Hợp đồng 4 bên đã có hiệu lực. Bạn có thể quản lý hồ sơ thành viên và
          bắt đầu sử dụng toàn bộ tính năng chăm sóc sức khỏe gia đình.
        </p>
        {(activatedContractDetail?.homeVisitAddress ||
          activatedContractDetail?.onSiteContactPhone) && (
          <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left text-xs text-slate-700 space-y-1">
            {activatedContractDetail.homeVisitAddress && (
              <p>
                <span className="font-semibold text-slate-800">Địa chỉ khám tại nhà: </span>
                {activatedContractDetail.homeVisitAddress}
              </p>
            )}
            {(activatedContractDetail.onSiteContactName ||
              activatedContractDetail.onSiteContactPhone) && (
              <p>
                <span className="font-semibold text-slate-800">Người liên hệ đón tiếp: </span>
                {[
                  activatedContractDetail.onSiteContactName,
                  activatedContractDetail.onSiteContactRelation
                    ? `(${activatedContractDetail.onSiteContactRelation})`
                    : null,
                  activatedContractDetail.onSiteContactPhone,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        )}
      </div>
      {firstEncounter && (
        <div
          data-testid="booking-payment-first-encounter"
          className="mx-auto max-w-lg rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-left space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Lộ trình Khám tại nhà đã chốt sẵn ({scheduledEncounters.length}{' '}
              mốc)
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
              Đã xác nhận
            </span>
          </div>
          <div className="space-y-1.5">
            {scheduledEncounters.slice(0, 3).map((enc, idx) => {
              const rawTime = enc.scheduledTime?.includes('T')
                ? enc.scheduledTime.slice(11, 16)
                : enc.scheduledTime?.slice(0, 5) || '08:00';
              const hour = Number.parseInt(rawTime.split(':')[0] || '8', 10);
              const slotLabel =
                hour < 12
                  ? 'Khung Sáng (08:00 - 11:30)'
                  : 'Khung Chiều (13:30 - 17:30)';
              const isManual =
                enc.encounterStatus === 'REQUESTED' &&
                (enc.cancelReason?.includes('MANUAL_SLOT_REQUIRED') ||
                  String(enc.scheduleStage) === 'MANUAL_SLOT_REQUIRED');
              return (
                <div
                  key={enc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/90 border border-emerald-100 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-slate-900 tabular-nums">
                    Mốc {idx + 1}:{' '}
                    {enc.scheduledDate
                      ?.slice(0, 10)
                      .split('-')
                      .reverse()
                      .join('/')}{' '}
                    · {slotLabel}
                  </span>
                  <span
                    className={`font-semibold ${
                      isManual ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {isManual ? 'Chờ BS xếp tay' : 'Đã chốt'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {activatedContractDetail && (
        <div className="mx-auto max-w-lg">
          <TelehealthQuotaCallout
            contractId={activatedContractDetail.id}
            videoPolicy={
              activatedContractDetail.servicePackage?.videoQuotaPolicy ?? 'FIXED'
            }
            remainingTelehealth={
              activatedContractDetail.remainingTelehealth ?? 0
            }
            totalTelehealth={
              activatedContractDetail.servicePackage?.telehealthQuota ?? 0
            }
            doctorName={
              activatedContractDetail.doctor?.doctorName ||
              activatedContractDetail.doctor?.user?.fullName
            }
            canBook
          />
        </div>
      )}
      {encountersLoaded && scheduledEncounters.length === 0 && (
        <div className="mx-auto max-w-lg rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-left text-xs text-amber-900 space-y-1">
          <div className="font-bold">Lưu ý khởi tạo lịch Khám tại nhà</div>
          <p>
            Nếu gói có lượt Khám tại nhà nhưng chưa hiển thị lịch, vui lòng kiểm
            tra địa chỉ nhà hoặc bổ sung hồ sơ thành viên gia đình. Quỹ Tư vấn
            Video sẽ được đặt theo nhu cầu.
          </p>
        </div>
      )}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
        <Link
          href={
            activatedContractDetail?.id
              ? `/family/appointments?contractId=${encodeURIComponent(activatedContractDetail.id)}`
              : '/family/appointments'
          }
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-emerald-800"
        >
          <span className="material-symbols-outlined text-[18px]">
            calendar_month
          </span>
          <span>Xem lịch khám</span>
        </Link>
        <Link
          href="/family/members"
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-900 transition-colors hover:bg-emerald-50"
        >
          <span className="material-symbols-outlined text-[18px]">
            group_add
          </span>
          <span>Thêm hồ sơ thành viên</span>
        </Link>
        <Link
          href="/family"
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
        >
          <span className="material-symbols-outlined text-[18px]">
            dashboard
          </span>
          <span>Vào Bảng điều khiển Gia đình</span>
        </Link>
      </div>
    </section>
  );
}
