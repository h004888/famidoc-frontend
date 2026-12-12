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

import type { TierAvailabilityDto } from '@/lib/api/matching.api';

const vnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`;

function surchargeText(rate: SurchargeRate | undefined) {
  if (!rate || (rate.homeVisitVnd === 0 && rate.videoVnd === 0)) return 'Không phụ thu';
  const parts = [];
  if (rate.homeVisitVnd > 0) parts.push(`+${vnd(rate.homeVisitVnd)}/lượt tại nhà`);
  if (rate.videoVnd > 0) parts.push(`+${vnd(rate.videoVnd)}/lượt video`);
  return parts.join(' · ');
}

function formatAvailabilityBadge(count: number | undefined): {
  text: string;
  disabled: boolean;
} | null {
  if (count === undefined) return null;
  if (count <= 0) {
    return { text: 'Tạm hết bác sĩ nhận mới', disabled: true };
  }
  return { text: `${count} bác sĩ sẵn sàng`, disabled: false };
}

interface OptionGridProps<T extends string> {
  legend: string;
  name: string;
  options: Array<{ value: T; label: string; hint: string }>;
  value: T;
  rateOf: (v: T) => SurchargeRate | undefined;
  countOf?: (v: T) => number | undefined;
  onChange: (v: T) => void;
}

function OptionGrid<T extends string>({
  legend,
  name,
  options,
  value,
  rateOf,
  countOf,
  onChange,
}: OptionGridProps<T>) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-semibold text-slate-700">{legend}</legend>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {options.map((o) => {
          const active = value === o.value;
          const badge = formatAvailabilityBadge(countOf?.(o.value));
          const isDisabled = badge?.disabled ?? false;
          return (
            <label
              key={o.value}
              className={`rounded-xl border p-3 transition-all ${
                isDisabled
                  ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
                  : active
                    ? 'cursor-pointer border-[#0037c1] bg-blue-50/60 ring-1 ring-[#0037c1]'
                    : 'cursor-pointer border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={active}
                disabled={isDisabled}
                onChange={() => {
                  if (!isDisabled) onChange(o.value);
                }}
                className="sr-only"
              />
              <span className="block text-xs font-bold text-slate-900 sm:text-sm">{o.label}</span>
              {o.hint && <span className="block text-[11px] text-slate-500">{o.hint}</span>}
              <span className="mt-1 block text-[11px] font-medium tabular-nums text-[#0037c1]">
                {surchargeText(rateOf(o.value))}
              </span>
              {badge && (
                <span
                  className={`mt-1 block text-[11px] font-medium ${
                    badge.disabled ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {badge.text}
                </span>
              )}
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
  /** Số lượng bác sĩ còn slot theo từng hạng CSYT & nhóm trình độ. */
  tierAvailability?: TierAvailabilityDto;
  /** Tổng giá gói cơ bản (gồm thành viên thêm) để hiển thị tổng chi phí dự kiến. */
  packageTotalBaseVnd?: number;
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
  tierAvailability,
  packageTotalBaseVnd,
}: PricingTierPickerProps) {
  const perVisit = combineSurcharge(policy, facilityTier, doctorGroup);
  const videoCount = videoQuotaPolicy === 'CONTRACT' ? 0 : videoVisits;
  const total = perVisit.homeVisitVnd * homeVisits + perVisit.videoVnd * videoCount;
  const estimatedGrandTotal =
    packageTotalBaseVnd !== undefined ? packageTotalBaseVnd + total : undefined;

  return (
    <div className="space-y-4" data-testid="pricing-tier-picker">
      <OptionGrid
        legend="Hạng cơ sở y tế"
        name="facility-tier"
        options={FACILITY_TIER_OPTIONS}
        value={facilityTier}
        rateOf={(t) => policy?.facilityTiers.find((x) => x.tier === t)}
        countOf={(t) => tierAvailability?.facilityTiers?.[t]}
        onChange={onFacilityTierChange}
      />
      <OptionGrid
        legend="Trình độ bác sĩ tối thiểu"
        name="doctor-group"
        options={DOCTOR_GROUP_OPTIONS}
        value={doctorGroup}
        rateOf={(g) => policy?.doctorGroups.find((x) => x.group === g)}
        countOf={(g) => tierAvailability?.doctorGroups?.[g]}
        onChange={onDoctorGroupChange}
      />
      <p
        data-testid="pricing-tier-estimate"
        className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700"
      >
        {!policy ? (
          'Chưa tải được bảng giá phụ thu hạng. Vui lòng thử lại sau ít phút — giá chính xác sẽ hiển thị ở bước hợp đồng.'
        ) : estimatedGrandTotal !== undefined ? (
          <>
            Tổng chi phí dự kiến:{' '}
            <span className="font-bold tabular-nums text-slate-900">{vnd(estimatedGrandTotal)}</span> (
            {total > 0
              ? `gói cơ bản ${vnd(packageTotalBaseVnd!)} + phụ thu hạng ${vnd(total)}`
              : `Mức cơ bản: gói ${vnd(packageTotalBaseVnd!)}, không phụ thu hạng`}
            ). Giá chính xác hiển thị ở bước hợp đồng.
          </>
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
