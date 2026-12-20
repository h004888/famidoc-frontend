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
  const availableOptions = options.filter((o) => {
    const badge = formatAvailabilityBadge(countOf?.(o.value));
    return !badge?.disabled || value === o.value;
  });
  const unavailableOptions = options.filter((o) => {
    const badge = formatAvailabilityBadge(countOf?.(o.value));
    return Boolean(badge?.disabled) && value !== o.value;
  });

  const renderOption = (o: { value: T; label: string; hint: string }) => {
    const active = value === o.value;
    const badge = formatAvailabilityBadge(countOf?.(o.value));
    const isDisabled = badge?.disabled ?? false;
    return (
      <label
        key={o.value}
        className={`rounded-xl border p-3.5 transition-all has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50 ${
          isDisabled
            ? 'cursor-not-allowed border-border bg-surface-subtle'
            : active
              ? 'cursor-pointer border-primary bg-background ring-2 ring-primary/25'
              : 'cursor-pointer border-border bg-background hover:border-border-strong'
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
        <span className="block text-xs font-bold text-foreground sm:text-sm">{o.label}</span>
        {o.hint && <span className="block text-xs text-muted-foreground mt-0.5">{o.hint}</span>}
        <span className="mt-1 block text-xs font-medium tabular-nums text-primary">
          {surchargeText(rateOf(o.value))}
        </span>
        {badge && (
          <span
            className={`mt-1 block text-xs font-medium ${
              badge.disabled ? 'text-warning-text' : 'text-success'
            }`}
          >
            {badge.text}
          </span>
        )}
      </label>
    );
  };

  return (
    <fieldset className="space-y-2.5">
      <legend className="text-xs font-semibold text-foreground-secondary">{legend}</legend>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {availableOptions.map(renderOption)}
      </div>
      {unavailableOptions.length > 0 && (
        <details className="group pt-1">
          <summary className="text-xs font-medium text-warning-text cursor-pointer select-none hover:underline list-none inline-flex items-center gap-1">
            <span>
              Các hạng nâng cao hiện tạm hết lịch — xem chi tiết ({unavailableOptions.length})
            </span>
          </summary>
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {unavailableOptions.map(renderOption)}
          </div>
        </details>
      )}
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
  const facilityOptions =
    policy?.facilityTiers?.length
      ? policy.facilityTiers.map((t) => ({
          value: t.tier,
          label: t.label,
          hint: t.homeVisitVnd === 0 && t.videoVnd === 0 ? 'Mức cơ bản' : '',
        }))
      : FACILITY_TIER_OPTIONS;
  const doctorOptions =
    policy?.doctorGroups?.length
      ? policy.doctorGroups.map((g) => ({
          value: g.group,
          label: g.label,
          hint: g.homeVisitVnd === 0 && g.videoVnd === 0 ? 'Mức cơ bản' : '',
        }))
      : DOCTOR_GROUP_OPTIONS;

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
        options={facilityOptions}
        value={facilityTier}
        rateOf={(t) => policy?.facilityTiers.find((x) => x.tier === t)}
        countOf={(t) => tierAvailability?.facilityTiers?.[t]}
        onChange={onFacilityTierChange}
      />
      <OptionGrid
        legend="Trình độ bác sĩ tối thiểu"
        name="doctor-group"
        options={doctorOptions}
        value={doctorGroup}
        rateOf={(g) => policy?.doctorGroups.find((x) => x.group === g)}
        countOf={(g) => tierAvailability?.doctorGroups?.[g]}
        onChange={onDoctorGroupChange}
      />
      <p
        data-testid="pricing-tier-estimate"
        className="pt-3 border-t border-border text-xs text-foreground-secondary leading-relaxed"
      >
        {!policy ? (
          'Chưa tải được bảng giá phụ thu hạng. Vui lòng thử lại sau ít phút — giá chính xác sẽ hiển thị ở bước hợp đồng.'
        ) : estimatedGrandTotal !== undefined ? (
          <>
            Tổng chi phí dự kiến:{' '}
            <span className="font-bold tabular-nums text-foreground">{vnd(estimatedGrandTotal)}</span> (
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
