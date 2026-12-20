'use client';

import React from 'react';
import { Info } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  combineSurcharge,
  doctorGroupLabel,
  facilityTierLabel,
  type DoctorPriceGroup,
  type FacilityTier,
  type PublicPricingPolicy,
} from '@/lib/api/pricing-policy.api';

export interface DoctorTierBadgesProps {
  facilityTier?: FacilityTier | null;
  doctorGroup?: DoctorPriceGroup | null;
  policy?: PublicPricingPolicy | null;
  className?: string;
  /** Giới hạn số badge hiển thị trên card danh bạ (F14) để tránh rối mắt. */
  maxBadges?: number;
  /** Hiển thị nhãn trung tính khi bác sĩ thuộc mức tiêu chuẩn (dùng ở trang chi tiết). */
  showStandardBadge?: boolean;
}

/** Hạng CSYT + trình độ có hiệu lực tính giá, kèm phụ thu mỗi lượt khám tại nhà. */
export function DoctorTierBadges({
  facilityTier,
  doctorGroup,
  policy,
  className,
  maxBadges,
  showStandardBadge = false,
}: DoctorTierBadgesProps) {
  const tier = facilityTier ?? 'STANDARD_CLINIC';
  const group = doctorGroup ?? 'BASIC';
  const surcharge = policy ? combineSurcharge(policy, tier, group) : null;
  if (
    tier === 'STANDARD_CLINIC' &&
    group === 'BASIC' &&
    !surcharge?.homeVisitVnd &&
    !surcharge?.videoVnd
  ) {
    if (!showStandardBadge) return null;
    return (
      <div data-testid="doctor-tier-badges" className={`flex flex-wrap items-center justify-center gap-1.5 ${className ?? ''}`}>
        <span className="rounded-full border border-border bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-foreground-secondary">
          CSYT Tiêu chuẩn · Không phụ thu hạng
        </span>
      </div>
    );
  }

  const badges: Array<{ key: string; node: React.ReactNode }> = [];
  if (tier !== 'STANDARD_CLINIC') {
    badges.push({
      key: 'facility-tier',
      node: (
        <span className="rounded-full border border-emerald-200 bg-success-subtle px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
          {facilityTierLabel(tier)}
        </span>
      ),
    });
  }
  if (group !== 'BASIC') {
    badges.push({
      key: 'doctor-group',
      node: (
        <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-800">
          {doctorGroupLabel(group)}
        </span>
      ),
    });
  }
  if (surcharge && (surcharge.homeVisitVnd > 0 || surcharge.videoVnd > 0)) {
    const surchargeLabel =
      surcharge.homeVisitVnd > 0
        ? `+${surcharge.homeVisitVnd.toLocaleString('vi-VN')}đ/lượt tại nhà`
        : `+${surcharge.videoVnd.toLocaleString('vi-VN')}đ/lượt video`;
    badges.push({
      key: 'home-surcharge',
      node: (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="rounded-full border border-border bg-background hover:bg-surface-subtle px-2.5 py-0.5 text-xs font-medium tabular-nums text-foreground-secondary inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{surchargeLabel}</span>
              <Info className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="text-xs text-foreground-secondary leading-relaxed p-3 w-64">
            Phụ phí cộng thêm trên mỗi lượt khám tại nhà ngoài phạm vi gói tiêu chuẩn, tùy thuộc hạng cơ sở y tế và trình độ bác sĩ.
          </PopoverContent>
        </Popover>
      ),
    });
  }

  const visibleBadges = typeof maxBadges === 'number' ? badges.slice(0, maxBadges) : badges;
  if (visibleBadges.length === 0) return null;

  return (
    <div data-testid="doctor-tier-badges" className={`flex flex-wrap items-center justify-center gap-1.5 ${className ?? ''}`}>
      {visibleBadges.map((b) => (
        <React.Fragment key={b.key}>{b.node}</React.Fragment>
      ))}
    </div>
  );
}
