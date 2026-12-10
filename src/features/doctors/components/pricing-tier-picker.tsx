'use client';

import React from 'react';
import {
  DOCTOR_GROUP_OPTIONS,
  FACILITY_TIER_OPTIONS,
  combineSurcharge,
  type DoctorPriceGroup,
  type FacilityTier,
  type PublicPricingPolicy,
  type SurchargeRate,
} from '@/lib/api/pricing-policy.api';

const vnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`;

function surchargeText(rate: SurchargeRate | undefined) {
  if (!rate || (rate.homeVisitVnd === 0 && rate.videoVnd === 0)) return 'Không phụ thu';
  const parts = [];
  if (rate.homeVisitVnd > 0) parts.push(`+${vnd(rate.homeVisitVnd)}/lượt tại nhà`);
  if (rate.videoVnd > 0) parts.push(`+${vnd(rate.videoVnd)}/lượt video`);
  return parts.join(' · ');
}

interface OptionGridProps<T extends string> {
  legend: string;
  name: string;
  options: Array<{ value: T; label: string; hint: string }>;
  value: T;
  rateOf: (v: T) => SurchargeRate | undefined;
  onChange: (v: T) => void;
}

function OptionGrid<T extends string>({ legend, name, options, value, rateOf, onChange }: OptionGridProps<T>) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-semibold text-slate-700">{legend}</legend>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {options.map((o) => {
          const active = value === o.value;
          return (
            <label
              key={o.value}
              className={`cursor-pointer rounded-xl border p-3 transition-all ${
                active
                  ? 'border-[#0037c1] bg-blue-50/60 ring-1 ring-[#0037c1]'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={active}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              <span className="block text-xs font-bold text-slate-900 sm:text-sm">{o.label}</span>
              {o.hint && <span className="block text-[11px] text-slate-500">{o.hint}</span>}
              <span className="mt-1 block text-[11px] font-medium tabular-nums text-[#0037c1]">
                {surchargeText(rateOf(o.value))}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface PricingTierPickerProps {
  policy: PublicPricingPolicy | null;
  facilityTier: FacilityTier;
  doctorGroup: DoctorPriceGroup;
  onFacilityTierChange: (v: FacilityTier) => void;
  onDoctorGroupChange: (v: DoctorPriceGroup) => void;
  /** Số lượt trong gói để ước tính phụ thu toàn kỳ. */
  homeVisits?: number;
  videoVisits?: number;
  /** `CONTRACT` nghĩa là số lượt video chốt theo hợp đồng nên không nhân theo hạn mức gói. */
  videoQuotaPolicy?: string | null;
}

/** Chọn hạng CSYT + trình độ bác sĩ; mặc định mức cơ bản (phòng khám thường + bác sĩ đa khoa). */
export function PricingTierPicker({
  policy,
  facilityTier,
  doctorGroup,
  onFacilityTierChange,
  onDoctorGroupChange,
  homeVisits = 0,
  videoVisits = 0,
  videoQuotaPolicy,
}: PricingTierPickerProps) {
  const perVisit = combineSurcharge(policy, facilityTier, doctorGroup);
  const videoCount = videoQuotaPolicy === 'CONTRACT' ? 0 : videoVisits;
  const total = perVisit.homeVisitVnd * homeVisits + perVisit.videoVnd * videoCount;

  return (
    <div className="space-y-4" data-testid="pricing-tier-picker">
      <OptionGrid
        legend="Hạng cơ sở y tế"
        name="facility-tier"
        options={FACILITY_TIER_OPTIONS}
        value={facilityTier}
        rateOf={(t) => policy?.facilityTiers.find((x) => x.tier === t)}
        onChange={onFacilityTierChange}
      />
      <OptionGrid
        legend="Trình độ bác sĩ tối thiểu"
        name="doctor-group"
        options={DOCTOR_GROUP_OPTIONS}
        value={doctorGroup}
        rateOf={(g) => policy?.doctorGroups.find((x) => x.group === g)}
        onChange={onDoctorGroupChange}
      />
      <p
        data-testid="pricing-tier-estimate"
        className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700"
      >
        {!policy ? (
          'Chưa tải được bảng giá phụ thu hạng. Vui lòng thử lại sau ít phút — giá chính xác sẽ hiển thị ở bước hợp đồng.'
        ) : total > 0 ? (
          <>
            Phụ thu ước tính cho gói đã chọn: <span className="font-bold tabular-nums">{vnd(total)}</span> (
            {homeVisits} lượt tại nhà × {vnd(perVisit.homeVisitVnd)}
            {videoCount > 0 && ` + ${videoCount} lượt video × ${vnd(perVisit.videoVnd)}`}). Giá chính xác hiển thị ở
            bước hợp đồng.
          </>
        ) : (
          'Mức cơ bản: không phụ thu ngoài giá gói.'
        )}
      </p>
    </div>
  );
}
