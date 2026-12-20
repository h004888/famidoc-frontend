'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DashboardPageShell } from '@/components/shared/dashboard-page-shell';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { catalogsApi, type PublicCatalogsResponse } from '@/lib/api/catalogs.api';
import { amountError, monotonicWarnings } from '../lib/pricing-rules';
import { DoctorTiersCrudTab } from './doctor-tiers-crud-tab';
import { FacilityTiersCrudTab } from './facility-tiers-crud-tab';
import { PricingSurchargesTab } from './pricing-surcharges-tab';
import { type RateForm } from './rate-row';

const fmt = (n: number) => n.toLocaleString('vi-VN');

const toForm = (r?: SurchargeRate): RateForm => ({
  homeVisitVnd: fmt(r?.homeVisitVnd ?? 0),
  videoVnd: fmt(r?.videoVnd ?? 0),
});

const parseRate = (v: string): number | null => {
  const n = Number(v.replace(/[.,\s]/g, ''));
  return Number.isInteger(n) && n >= 0 && n <= 50_000_000 ? n : null;
};

/** Danh mục dự phòng khi API options lỗi: ưu tiên danh mục từ catalogsApi nếu có. */
function buildFallbackOptions(catalogs?: PublicCatalogsResponse | null): PricingPolicyOptions {
  const facilityTiersFromCatalog =
    catalogs?.facilityTiers?.length
      ? FACILITY_TIER_OPTIONS.map<PricingFacilityTierOption>((o, idx) => {
          const matched = catalogs.facilityTiers.filter(
            (c) => (c.pricingTier ?? c.code) === o.value,
          );
          return {
            tier: o.value,
            label: o.label,
            isBase: o.value === 'STANDARD_CLINIC',
            sortOrder: idx + 1,
            items: matched.map((c) => c.nameVi),
          };
        })
      : FACILITY_TIER_OPTIONS.map<PricingFacilityTierOption>((o, idx) => ({
          tier: o.value,
          label: o.label,
          isBase: o.value === 'STANDARD_CLINIC',
          sortOrder: idx + 1,
          items: [],
        }));

  return {
    facilityTiers: facilityTiersFromCatalog,
    doctorGroups: DOCTOR_GROUP_OPTIONS.map<PricingDoctorGroupOption>((o, idx) => ({
      group: o.value,
      label: o.label,
      isBase: o.value === 'BASIC',
      rankOrder: idx + 1,
      sortOrder: idx + 1,
    })),
  };
}

export function AdminPricingPolicyView() {
  const [activeTab, setActiveTab] = useState('surcharges');
  const [active, setActive] = useState<PricingPolicySnapshot | null>(null);
  const [facilityForm, setFacilityForm] = useState<Record<FacilityTier, RateForm>>({});
  const [groupForm, setGroupForm] = useState<Record<DoctorPriceGroup, RateForm>>({});
  const [note, setNote] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [options, setOptions] = useState<PricingPolicyOptions | null>(null);

  const fillForm = useCallback(
    (policy: PricingPolicySnapshot, opts: PricingPolicyOptions) => {
      setFacilityForm(
        Object.fromEntries(
          opts.facilityTiers.map((o) => [
            o.tier,
            toForm(policy.facilityTierSurcharges[o.tier]),
          ]),
        ),
      );
      setGroupForm(
        Object.fromEntries(
          opts.doctorGroups.map((o) => [
            o.group,
            toForm(policy.doctorGroupSurcharges[o.group]),
          ]),
        ),
      );
    },
    [],
  );

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [data, optionData, catalogData] = await Promise.all([
        pricingPolicyApi.getAdmin(),
        pricingPolicyApi.getAdminOptions().catch(() => null),
        catalogsApi.getCatalogs().catch(() => null),
      ]);
      const resolved = optionData ?? buildFallbackOptions(catalogData);
      setActive(data.active);
      setOptions(resolved);
      fillForm(data.active, resolved);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải chính sách giá theo hạng.'));
    } finally {
      setIsLoading(false);
    }
  }, [fillForm]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolvedOptions = useMemo(
    () => options ?? buildFallbackOptions(),
    [options],
  );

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

  const hasFieldErrors = useMemo(() => {
    const anyError = (form: Record<string, RateForm>) =>
      Object.values(form).some(
        (v) => amountError(v.homeVisitVnd) !== null || amountError(v.videoVnd) !== null,
      );
    return anyError(facilityForm) || anyError(groupForm);
  }, [facilityForm, groupForm]);

  const warnings = useMemo(
    () =>
      parsed.facility && parsed.group
        ? monotonicWarnings(parsed.facility, parsed.group, resolvedOptions)
        : [],
    [parsed, resolvedOptions],
  );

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
            <p className="mt-1 text-sm text-slate-500">
              Quản lý bậc phân hạng, danh mục chuẩn và mức phụ thu áp dụng cho hợp đồng mới.
            </p>
          </div>
          {active && (
            <Badge variant="outline" className="w-fit">
              {active.version > 0
                ? `Đang áp dụng: phiên bản ${active.version}`
                : 'Chưa có chính sách (phụ thu 0 đ)'}
            </Badge>
          )}
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="surcharges">Bảng phụ thu</TabsTrigger>
            <TabsTrigger value="facility-tiers">Phân hạng CSYT</TabsTrigger>
            <TabsTrigger value="doctor-tiers">Phân hạng &amp; Trình độ BS</TabsTrigger>
          </TabsList>

          <TabsContent value="surcharges">
            <PricingSurchargesTab
              isLoading={isLoading}
              isSaving={isSaving}
              canSave={Boolean(parsed.facility && parsed.group && !hasFieldErrors)}
              facilityRows={resolvedOptions.facilityTiers}
              groupRows={resolvedOptions.doctorGroups}
              facilityForm={facilityForm}
              groupForm={groupForm}
              note={note}
              warnings={warnings}
              onFacilityFormChange={setFacilityForm}
              onGroupFormChange={setGroupForm}
              onNoteChange={setNote}
              onSave={handleSave}
              onReset={() => active && fillForm(active, resolvedOptions)}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          </TabsContent>

          <TabsContent value="facility-tiers">
            <FacilityTiersCrudTab onMutated={() => void load()} />
          </TabsContent>

          <TabsContent value="doctor-tiers">
            <DoctorTiersCrudTab onMutated={() => void load()} />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardPageShell>
  );
}
