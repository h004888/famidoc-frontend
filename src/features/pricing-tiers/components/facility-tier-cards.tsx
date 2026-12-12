'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  FACILITY_TIER_OPTIONS,
  extractErrorMessage,
  facilitiesApi,
  pricingPolicyApi,
  type FacilityTier,
  type FacilityTierCatalogItem,
  type FacilityTierView,
} from '@/lib/api';

function TierStatusBadge({ view }: { view: FacilityTierView }) {
  if (view.declaredTier === 'STANDARD_CLINIC') {
    return <Badge variant="outline">Mức cơ bản</Badge>;
  }
  return view.verifiedAt ? (
    <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700" variant="outline">
      Đã xác nhận {new Date(view.verifiedAt).toLocaleDateString('vi-VN')}
    </Badge>
  ) : (
    <Badge className="border-amber-200 bg-amber-50 text-amber-700" variant="outline">
      Chờ Admin xác nhận
    </Badge>
  );
}

function TierSelect({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: FacilityTier;
  onChange: (v: FacilityTier) => void;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as FacilityTier)} disabled={disabled}>
      <SelectTrigger id={id} className="w-full sm:w-72" aria-label="Hạng cơ sở y tế">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FACILITY_TIER_OPTIONS.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Admin: xem hạng CSYT, đặt lại theo danh mục chuẩn và xác nhận / bỏ xác nhận. */
export function FacilityTierAdminCard({
  facilityId,
  onUpdated,
}: {
  facilityId: string;
  onUpdated?: (view: FacilityTierView) => void;
}) {
  const [view, setView] = useState<FacilityTierView | null>(null);
  const [tier, setTier] = useState<FacilityTier>('STANDARD_CLINIC');
  const [catalog, setCatalog] = useState<FacilityTierCatalogItem[]>([]);
  const [selectedCatalogId, setSelectedCatalogId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [data, catalogItems] = await Promise.all([
        pricingPolicyApi.getFacilityTier(facilityId),
        facilitiesApi?.getFacilityTiers
          ? facilitiesApi.getFacilityTiers().catch(() => [] as FacilityTierCatalogItem[])
          : Promise.resolve([] as FacilityTierCatalogItem[]),
      ]);
      setView(data);
      setTier(data.declaredTier);
      setCatalog(catalogItems);
      if (data.facilityTierId) {
        setSelectedCatalogId(data.facilityTierId);
      } else if (catalogItems.length > 0) {
        const matched = catalogItems.find((c) => c.pricingTier === data.declaredTier);
        setSelectedCatalogId(matched?.id ?? catalogItems[0].id);
      }
    } catch (err) {
      setLoadError(extractErrorMessage(err, 'Không thể tải hạng cơ sở y tế.'));
    } finally {
      setIsLoading(false);
    }
  }, [facilityId]);

  useEffect(() => {
    void load();
  }, [load]);

  const useCatalogPicker = catalog.length > 0 && Boolean(selectedCatalogId);

  const save = async (verified: boolean) => {
    setIsSaving(true);
    try {
      const payload = useCatalogPicker
        ? { facilityTierId: selectedCatalogId, verified }
        : { facilityTier: tier, verified };
      const data = await pricingPolicyApi.setFacilityTier(facilityId, payload);
      setView(data);
      setTier(data.declaredTier);
      if (data.facilityTierId) {
        setSelectedCatalogId(data.facilityTierId);
      }
      onUpdated?.(data);
      toast.success(
        verified ? 'Đã cập nhật và xác nhận phân hạng cơ sở y tế.' : 'Đã bỏ xác nhận hạng cơ sở y tế.',
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể cập nhật hạng cơ sở y tế.'));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div
        data-testid="facility-tier-admin-card"
        className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500 shadow-sm"
      >
        Đang tải hạng cơ sở y tế...
      </div>
    );
  }

  if (loadError || !view) {
    return (
      <div
        data-testid="facility-tier-admin-card"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/60 p-6 text-xs text-rose-700 shadow-sm"
      >
        <span>{loadError ?? 'Không tải được hạng cơ sở y tế.'}</span>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          Thử lại
        </Button>
      </div>
    );
  }

  const isAlreadyVerifiedSameTier = useCatalogPicker
    ? Boolean(view.verifiedAt) && selectedCatalogId === (view.facilityTierId ?? '')
    : Boolean(view.verifiedAt) && tier === view.declaredTier;
  const currentDisplayLabel =
    view.facilityTierCatalog?.nameVi || view.effectiveTierLabel;

  return (
    <div
      data-testid="facility-tier-admin-card"
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Phân hạng Cơ sở Y tế
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            Đang áp dụng: <span className="font-semibold text-slate-900">{currentDisplayLabel}</span>
          </p>
        </div>
        <TierStatusBadge view={view} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {useCatalogPicker ? (
          <select
            id={`admin-tier-${facilityId}`}
            aria-label="Chọn hạng cơ sở y tế"
            value={selectedCatalogId}
            disabled={isSaving}
            onChange={(e) => setSelectedCatalogId(e.target.value)}
            className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-primary"
          >
            {catalog.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nameVi}
              </option>
            ))}
          </select>
        ) : (
          <TierSelect id={`admin-tier-${facilityId}`} value={tier} onChange={setTier} disabled={isSaving} />
        )}
        <Button onClick={() => save(true)} disabled={isSaving || isAlreadyVerifiedSameTier}>
          {isSaving ? 'Đang lưu…' : 'Xác nhận hạng'}
        </Button>
        {view.verifiedAt && (
          <Button variant="outline" onClick={() => save(false)} disabled={isSaving}>
            Bỏ xác nhận
          </Button>
        )}
      </div>
    </div>
  );
}

/** CSYT: tự khai hạng, chờ Admin xác nhận. */
export function FacilityTierDeclareCard() {
  const [view, setView] = useState<FacilityTierView | null>(null);
  const [tier, setTier] = useState<FacilityTier>('STANDARD_CLINIC');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    pricingPolicyApi
      .getMyFacilityTier()
      .then((data) => {
        if (cancelled) return;
        setView(data);
        setTier(data.declaredTier);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setIsSaving(true);
    try {
      const data = await pricingPolicyApi.declareMyFacilityTier(tier);
      setView(data);
      toast.success(
        data.pendingVerification
          ? 'Đã gửi hạng cơ sở. Quản trị viên sẽ đối chiếu giấy phép và xác nhận.'
          : 'Đã cập nhật hạng cơ sở.',
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể cập nhật hạng cơ sở y tế.'));
    } finally {
      setIsSaving(false);
    }
  };

  if (!view) return null;

  return (
    <div
      data-testid="facility-tier-declare-card"
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Hạng cơ sở y tế</h3>
          <p className="text-sm text-slate-600">
            Gia đình chọn hạng cơ sở khi mua gói; hạng cao hơn được cộng phụ thu mỗi lượt khám.
          </p>
        </div>
        <TierStatusBadge view={view} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <TierSelect id="facility-tier-declare" value={tier} onChange={setTier} disabled={isSaving} />
        <Button onClick={save} disabled={isSaving || tier === view.declaredTier}>
          {isSaving ? 'Đang lưu…' : 'Lưu hạng'}
        </Button>
      </div>
      {view.pendingVerification && (
        <p className="text-xs text-amber-700">
          Trong lúc chờ xác nhận, bác sĩ của cơ sở được tính giá như phòng khám thông thường.
        </p>
      )}
      {tier !== view.declaredTier && view.verifiedAt && (
        <p className="text-xs text-slate-500">Đổi hạng sẽ cần Quản trị viên xác nhận lại.</p>
      )}
    </div>
  );
}
