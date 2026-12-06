'use client';

import React from 'react';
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
}

/** Hạng CSYT + trình độ có hiệu lực tính giá, kèm phụ thu mỗi lượt khám tại nhà. */
export function DoctorTierBadges({ facilityTier, doctorGroup, policy, className }: DoctorTierBadgesProps) {
  const tier = facilityTier ?? 'STANDARD_CLINIC';
  const group = doctorGroup ?? 'BASIC';
  const surcharge = policy ? combineSurcharge(policy, tier, group) : null;
  if (tier === 'STANDARD_CLINIC' && group === 'BASIC' && !surcharge?.homeVisitVnd) return null;

  return (
    <div data-testid="doctor-tier-badges" className={`flex flex-wrap items-center justify-center gap-1.5 ${className ?? ''}`}>
      {tier !== 'STANDARD_CLINIC' && (
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
          {facilityTierLabel(tier)}
        </span>
      )}
      {group !== 'BASIC' && (
        <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
          {doctorGroupLabel(group)}
        </span>
      )}
      {surcharge && surcharge.homeVisitVnd > 0 && (
        <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-700">
          +{surcharge.homeVisitVnd.toLocaleString('vi-VN')}đ/lượt tại nhà
        </span>
      )}
    </div>
  );
}
