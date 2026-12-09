'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DashboardPageShell } from '@/components/shared/dashboard-page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  DOCTOR_GROUP_OPTIONS,
  FACILITY_TIER_OPTIONS,
  extractErrorMessage,
  pricingPolicyApi,
  type DoctorPriceGroup,
  type FacilityTier,
  type PricingDoctorGroupOption,
  type PricingFacilityTierOption,
  type PricingPolicyOptions,
  type PricingPolicySnapshot,
  type SurchargeRate,
} from '@/lib/api';
import { amountError, monotonicWarnings } from '../lib/pricing-rules';
import { RateRow, type RateForm } from './rate-row';
import { catalogsApi, type PublicCatalogsResponse } from '@/lib/api/catalogs.api';

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

const fmt = (n: number) => n.toLocaleString('vi-VN');

const toForm = (r?: SurchargeRate): RateForm => ({
  homeVisitVnd: fmt(r?.homeVisitVnd ?? 0),
  videoVnd: fmt(r?.videoVnd ?? 0),
});

const parseRate = (v: string): number | null => {
  const n = Number(v.replace(/[.,\s]/g, ''));
  return Number.isInteger(n) && n >= 0 && n <= 50_000_000 ? n : null;
};

function ColumnHeader() {
  return (
    <div className="hidden grid-cols-[1fr_140px_140px] gap-3 border-b border-slate-200 pb-2 text-xs font-medium uppercase tracking-wide text-slate-500 sm:grid">
      <span>Hạng</span>
      <span>Mỗi lượt tại nhà</span>
      <span>Mỗi lượt video</span>
    </div>
  );
}

/** Danh mục dự phòng khi API options lỗi: ưu tiên danh mục từ catalogsApi nếu có. */
function buildFallbackOptions(catalogs?: PublicCatalogsResponse | null): PricingPolicyOptions {
  const facilityTiersFromCatalog =
    catalogs?.facilityTiers?.length
      ? FACILITY_TIER_OPTIONS.map<PricingFacilityTierOption>((o) => {
          const matched = catalogs.facilityTiers.filter(
            (c) => (c.pricingTier ?? c.code) === o.value,
          );
          return {
            tier: o.value,
            label: o.label,
            items: matched.map((c) => c.nameVi),
          };
        })
      : FACILITY_TIER_OPTIONS.map<PricingFacilityTierOption>((o) => ({
          tier: o.value,
          label: o.label,
          items: [],
        }));

  return {
    facilityTiers: facilityTiersFromCatalog,
    doctorGroups: DOCTOR_GROUP_OPTIONS.map<PricingDoctorGroupOption>((o) => ({
      group: o.value,
      label: o.label,
    })),
  };
}

export function AdminPricingPolicyView() {
  const [active, setActive] = useState<PricingPolicySnapshot | null>(null);
  const [facilityForm, setFacilityForm] = useState<Record<FacilityTier, RateForm>>(
    {} as Record<FacilityTier, RateForm>,
  );
  const [groupForm, setGroupForm] = useState<Record<DoctorPriceGroup, RateForm>>(
    {} as Record<DoctorPriceGroup, RateForm>,
  );
  const [note, setNote] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [options, setOptions] = useState<PricingPolicyOptions | null>(null);

  const fillForm = (policy: PricingPolicySnapshot) => {
    setFacilityForm(
      Object.fromEntries(
        FACILITY_TIER_OPTIONS.map((o) => [
          o.value,
          // Dòng mức cơ bản luôn hiển thị và gửi 0 đ.
          o.value === 'STANDARD_CLINIC' ? toForm() : toForm(policy.facilityTierSurcharges[o.value]),
        ]),
      ) as Record<FacilityTier, RateForm>,
    );
    setGroupForm(
      Object.fromEntries(
        DOCTOR_GROUP_OPTIONS.map((o) => [
          o.value,
          o.value === 'BASIC' ? toForm() : toForm(policy.doctorGroupSurcharges[o.value]),
        ]),
      ) as Record<DoctorPriceGroup, RateForm>,
    );
  };

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [data, optionData, catalogData] = await Promise.all([
        pricingPolicyApi.getAdmin(),
        pricingPolicyApi.getAdminOptions().catch(() => null),
        catalogsApi.getCatalogs().catch(() => null),
      ]);
      setActive(data.active);
      setOptions(optionData ?? buildFallbackOptions(catalogData));
      fillForm(data.active);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải chính sách giá theo hạng.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const parsed = useMemo(() => {
    const parseAll = <K extends string>(form: Record<K, RateForm>) => {
      const out = {} as Record<K, SurchargeRate>;
      for (const [k, v] of Object.entries(form) as Array<[K, RateForm]>) {
        const home = parseRate(v.homeVisitVnd);
        const video = parseRate(v.videoVnd);
        if (home === null || video === null) return null;
        out[k] = { homeVisitVnd: home, videoVnd: video };
      }
      return out;
    };
    return { facility: parseAll(facilityForm), group: parseAll(groupForm) };
  }, [facilityForm, groupForm]);

  const maxExample = useMemo(() => {
    if (!parsed.facility || !parsed.group) return null;
    const f = parsed.facility.CENTRAL;
    const g = parsed.group.GROUP_3;
    if (!f || !g) return null;
    return { home: f.homeVisitVnd + g.homeVisitVnd, video: f.videoVnd + g.videoVnd };
  }, [parsed]);

  const hasFieldErrors = useMemo(() => {
    const anyError = (form: Record<string, RateForm>) =>
      Object.values(form).some(
        (v) => amountError(v.homeVisitVnd) !== null || amountError(v.videoVnd) !== null,
      );
    return anyError(facilityForm as Record<string, RateForm>) ||
      anyError(groupForm as Record<string, RateForm>);
  }, [facilityForm, groupForm]);

  const warnings = useMemo(
    () =>
      parsed.facility && parsed.group
        ? monotonicWarnings(parsed.facility, parsed.group)
        : [],
    [parsed],
  );

  const resolvedOptions = options ?? buildFallbackOptions();
  const facilityRows = resolvedOptions.facilityTiers;
  const groupRows = resolvedOptions.doctorGroups;

  const handleSave = async () => {
    if (!parsed.facility || !parsed.group) {
      toast.error('Phụ thu phải là số nguyên từ 0 đến 50.000.000 đ.');
      return;
    }
    setIsSaving(true);
    try {
      const saved = await pricingPolicyApi.publish({
        facilityTierSurcharges: parsed.facility,
        doctorGroupSurcharges: parsed.group,
        note: note.trim() || undefined,
      });
      toast.success(`Đã lưu chính sách giá phiên bản ${saved.version}.`);
      setNote('');
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể lưu chính sách giá.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DashboardPageShell>
      <div data-testid="admin-pricing-policy-view" className="space-y-6">
        <div className="flex flex-col gap-2 border-b border-slate-200/70 pb-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Giá theo hạng CSYT và trình độ bác sĩ
            </h1>
            {/* <p className="mt-1 max-w-3xl text-sm text-slate-600">
              Giá gói (trần lượt khám) giữ nguyên. Gia đình chọn hạng CSYT và trình độ bác sĩ; mỗi lượt khám
              trong gói được cộng phụ thu = phụ thu hạng CSYT + phụ thu trình độ. Hợp đồng đã ký giữ giá đã chốt.
            </p> */}
          </div>
          {active && (
            <Badge variant="outline" className="w-fit">
              {active.version > 0 ? `Đang áp dụng: phiên bản ${active.version}` : 'Chưa có chính sách (phụ thu 0 đ)'}
            </Badge>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Phụ thu theo hạng cơ sở y tế</CardTitle>
                <CardDescription>
                  Chỉ áp dụng cho CSYT đã được Admin xác nhận hạng; chưa xác nhận thì tính như phòng khám thông thường.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ColumnHeader />
                {facilityRows.map((o) => {
                  const locked = o.tier === 'STANDARD_CLINIC';
                  const form = facilityForm[o.tier] ?? toForm();
                  return (
                    <RateRow
                      key={o.tier}
                      id={`facility-${o.tier}`}
                      label={o.label}
                      details={o.items.join(' · ')}
                      base={locked}
                      locked={locked}
                      homeError={locked ? null : amountError(form.homeVisitVnd)}
                      videoError={locked ? null : amountError(form.videoVnd)}
                      value={form}
                      onChange={(next) => setFacilityForm((f) => ({ ...f, [o.tier]: next }))}
                    />
                  );
                })}
              </CardContent>
            </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Phụ thu theo trình độ bác sĩ</CardTitle>
              <CardDescription>
                Chỉ áp dụng khi văn bằng của bác sĩ đã được nền tảng duyệt; chưa duyệt thì tính mức bác sĩ đa khoa.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ColumnHeader />
              {groupRows.map((o) => {
                const locked = o.group === 'BASIC';
                const form = groupForm[o.group] ?? toForm();
                return (
                  <RateRow
                    key={o.group}
                    id={`group-${o.group}`}
                    label={o.label}
                    base={locked}
                    locked={locked}
                    homeError={locked ? null : amountError(form.homeVisitVnd)}
                    videoError={locked ? null : amountError(form.videoVnd)}
                    value={form}
                    onChange={(next) => setGroupForm((f) => ({ ...f, [o.group]: next }))}
                  />
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 pt-6">
              <Label htmlFor="pricing-note">Ghi chú phiên bản</Label>
              <Textarea
                id="pricing-note"
                maxLength={500}
                placeholder="VD: Điều chỉnh phụ thu tuyến trung ương từ 01/2027"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              {maxExample && (
                <p className="text-xs text-slate-500">
                  Ví dụ mức cao nhất (tuyến trung ương + PGS/GS): {vnd(maxExample.home)} mỗi lượt tại nhà,{' '}
                  {vnd(maxExample.video)} mỗi lượt video.
                </p>
              )}
              {warnings.length > 0 && (
                <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {warnings.map((w) => (
                    <p key={w}>{w}</p>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={handleSave}
                  disabled={isSaving || !parsed.facility || !parsed.group || hasFieldErrors}
                >
                  {isSaving ? 'Đang lưu…' : 'Lưu phiên bản mới'}
                </Button>
                <Button variant="outline" onClick={() => active && fillForm(active)} disabled={isSaving}>
                  Hoàn tác
                </Button>
              </div>
            </CardContent>
          </Card>
          </div>
        )}
      </div>
    </DashboardPageShell>
  );
}
