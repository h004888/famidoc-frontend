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
  pricingPolicyApi,
  type FacilityTier,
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

/** Admin: xem hạng CSYT tự khai, đặt lại và xác nhận / bỏ xác nhận. */
export function FacilityTierAdminCard({ facilityId }: { facilityId: string }) {
  const [view, setView] = useState<FacilityTierView | null>(null);
  const [tier, setTier] = useState<FacilityTier>('STANDARD_CLINIC');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await pricingPolicyApi.getFacilityTier(facilityId);
      setView(data);
      setTier(data.declaredTier);
    } catch (err) {
      setLoadError(extractErrorMessage(err, 'Không thể tải hạng cơ sở y tế.'));
    } finally {
      setIsLoading(false);
    }
  }, [facilityId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (verified: boolean) => {
    setIsSaving(true);
    try {
      const data = await pricingPolicyApi.setFacilityTier(facilityId, { facilityTier: tier, verified });
      setView(data);
      setTier(data.declaredTier);
      toast.success(verified ? 'Đã xác nhận hạng cơ sở y tế.' : 'Đã bỏ xác nhận hạng cơ sở y tế.');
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

  const isAlreadyVerifiedSameTier = Boolean(view.verifiedAt) && tier === view.declaredTier;
  const hasTierDifference = view.declaredTier !== view.effectiveTier;

  return (
    <div
      data-testid="facility-tier-admin-card"
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Hạng cơ sở y tế (tính giá gói)
          </h3>
          <p className="mt-1 text-sm text-slate-700">
            {hasTierDifference ? (
              <>
                CSYT tự khai: <span className="font-medium">{view.declaredTierLabel}</span> · Đang tính giá theo:{' '}
                <span className="font-medium">{view.effectiveTierLabel}</span>
              </>
            ) : (
              <>
                Đang áp dụng: <span className="font-medium">{view.effectiveTierLabel}</span>
              </>
            )}
          </p>
        </div>
        <TierStatusBadge view={view} />
      </div>
      <p className="text-xs text-slate-500">
        {!view.verifiedAt && view.declaredTier !== 'STANDARD_CLINIC'
          ? 'Chưa xác nhận — gói dịch vụ hiện áp dụng mức Phòng khám thông thường.'
          : 'Đối chiếu Giấy phép hoạt động ở mục Hồ sơ pháp lý trước khi xác nhận hạng.'}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <TierSelect id={`admin-tier-${facilityId}`} value={tier} onChange={setTier} disabled={isSaving} />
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
