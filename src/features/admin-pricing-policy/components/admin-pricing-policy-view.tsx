'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { DashboardPageShell } from '@/components/shared/dashboard-page-shell';
import { AdminPageNavigation } from '@/components/shared/admin-page-navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
  type FacilityTierView,
  type PricingPolicySnapshot,
  type SurchargeRate,
} from '@/lib/api';

type RateForm = { homeVisitVnd: string; videoVnd: string };

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

const fmt = (n: number) => n.toLocaleString('vi-VN');

const toForm = (r?: SurchargeRate): RateForm => ({
  homeVisitVnd: fmt(r?.homeVisitVnd ?? 0),
  videoVnd: fmt(r?.videoVnd ?? 0),
});

/** Gõ số thì tự chèn dấu chấm ngăn cách hàng nghìn (giữ nguyên chuỗi nếu không phải số). */
const reformat = (v: string) => {
  const digits = v.replace(/[.,\s]/g, '');
  return /^\d+$/.test(digits) ? fmt(Number(digits)) : v;
};

const parseRate = (v: string): number | null => {
  const n = Number(v.replace(/[.,\s]/g, ''));
  return Number.isInteger(n) && n >= 0 && n <= 50_000_000 ? n : null;
};

interface RateRowProps {
  id: string;
  label: string;
  hint: string;
  value: RateForm;
  base?: boolean;
  onChange: (next: RateForm) => void;
}

function RateRow({ id, label, hint, value, base, onChange }: RateRowProps) {
  return (
    <div className="grid grid-cols-1 gap-3 border-b border-slate-100 py-3 last:border-0 sm:grid-cols-[1fr_140px_140px] sm:items-center">
      <div>
        <p className="text-sm font-medium text-slate-900">
          {label}
          {base && (
            <Badge variant="outline" className="ml-2 text-[11px] font-normal">
              Mức cơ bản
            </Badge>
          )}
        </p>
        {hint && !base && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-home`} className="text-xs text-slate-500 sm:sr-only">
          Mỗi lượt khám tại nhà (đ)
        </Label>
        <Input
          id={`${id}-home`}
          inputMode="numeric"
          aria-label={`${label} – phụ thu mỗi lượt khám tại nhà`}
          value={value.homeVisitVnd}
          onChange={(e) => onChange({ ...value, homeVisitVnd: reformat(e.target.value) })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-video`} className="text-xs text-slate-500 sm:sr-only">
          Mỗi lượt video (đ)
        </Label>
        <Input
          id={`${id}-video`}
          inputMode="numeric"
          aria-label={`${label} – phụ thu mỗi lượt tư vấn video`}
          value={value.videoVnd}
          onChange={(e) => onChange({ ...value, videoVnd: reformat(e.target.value) })}
        />
      </div>
    </div>
  );
}

function ColumnHeader() {
  return (
    <div className="hidden grid-cols-[1fr_140px_140px] gap-3 border-b border-slate-200 pb-2 text-xs font-medium uppercase tracking-wide text-slate-500 sm:grid">
      <span>Hạng</span>
      <span>Mỗi lượt tại nhà</span>
      <span>Mỗi lượt video</span>
    </div>
  );
}

const PRICING_LIST_PAGE_SIZE = 10;

export function AdminPricingPolicyView() {
  const [active, setActive] = useState<PricingPolicySnapshot | null>(null);
  const [history, setHistory] = useState<PricingPolicySnapshot[]>([]);
  const [pending, setPending] = useState<FacilityTierView[]>([]);
  const [pendingPage, setPendingPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [facilityForm, setFacilityForm] = useState<Record<FacilityTier, RateForm>>(
    {} as Record<FacilityTier, RateForm>,
  );
  const [groupForm, setGroupForm] = useState<Record<DoctorPriceGroup, RateForm>>(
    {} as Record<DoctorPriceGroup, RateForm>,
  );
  const [note, setNote] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const fillForm = (policy: PricingPolicySnapshot) => {
    setFacilityForm(
      Object.fromEntries(
        FACILITY_TIER_OPTIONS.map((o) => [o.value, toForm(policy.facilityTierSurcharges[o.value])]),
      ) as Record<FacilityTier, RateForm>,
    );
    setGroupForm(
      Object.fromEntries(
        DOCTOR_GROUP_OPTIONS.map((o) => [o.value, toForm(policy.doctorGroupSurcharges[o.value])]),
      ) as Record<DoctorPriceGroup, RateForm>,
    );
  };

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [data, pendingTiers] = await Promise.all([
        pricingPolicyApi.getAdmin(),
        pricingPolicyApi.listPendingFacilityTiers().catch(() => []),
      ]);
      setActive(data.active);
      setHistory(data.history);
      setPending(pendingTiers);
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
          <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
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
                  {FACILITY_TIER_OPTIONS.map((o) => (
                    <RateRow
                      key={o.value}
                      id={`facility-${o.value}`}
                      label={o.label}
                      hint={o.hint}
                      base={o.value === 'STANDARD_CLINIC'}
                      value={facilityForm[o.value] ?? toForm()}
                      onChange={(next) => setFacilityForm((f) => ({ ...f, [o.value]: next }))}
                    />
                  ))}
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
                  {DOCTOR_GROUP_OPTIONS.map((o) => (
                    <RateRow
                      key={o.value}
                      id={`group-${o.value}`}
                      label={o.label}
                      hint={o.hint}
                      base={o.value === 'BASIC'}
                      value={groupForm[o.value] ?? toForm()}
                      onChange={(next) => setGroupForm((f) => ({ ...f, [o.value]: next }))}
                    />
                  ))}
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
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={handleSave} disabled={isSaving || !parsed.facility || !parsed.group}>
                      {isSaving ? 'Đang lưu…' : 'Lưu phiên bản mới'}
                    </Button>
                    <Button variant="outline" onClick={() => active && fillForm(active)} disabled={isSaving}>
                      Hoàn tác
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">CSYT chờ xác nhận hạng</CardTitle>
                  <CardDescription>CSYT tự khai hạng, Admin kiểm tra giấy phép rồi xác nhận.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {pending.length === 0 ? (
                    <p className="text-sm text-slate-500">Không có CSYT nào đang chờ.</p>
                  ) : (
                    <>
                      {pending
                        .slice(
                          (Math.min(pendingPage, Math.max(1, Math.ceil(pending.length / PRICING_LIST_PAGE_SIZE))) - 1) *
                            PRICING_LIST_PAGE_SIZE,
                          Math.min(pendingPage, Math.max(1, Math.ceil(pending.length / PRICING_LIST_PAGE_SIZE))) *
                            PRICING_LIST_PAGE_SIZE,
                        )
                        .map((f) => (
                          <Link
                            key={f.facilityId}
                            href={`/admin/facilities/${f.facilityId}`}
                            className="block rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50"
                          >
                            <span className="font-medium text-slate-900">{f.facilityName}</span>
                            <span className="block text-xs text-amber-700">Khai: {f.declaredTierLabel}</span>
                          </Link>
                        ))}
                      {pending.length > PRICING_LIST_PAGE_SIZE && (
                        <div className="border-t border-slate-100 pt-1">
                          <AdminPageNavigation
                            page={Math.min(pendingPage, Math.max(1, Math.ceil(pending.length / PRICING_LIST_PAGE_SIZE)))}
                            total={pending.length}
                            limit={PRICING_LIST_PAGE_SIZE}
                            onPage={setPendingPage}
                          />
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Lịch sử phiên bản</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {history.length === 0 ? (
                    <p className="text-sm text-slate-500">Chưa có phiên bản nào.</p>
                  ) : (
                    <>
                      {history
                        .slice(
                          (Math.min(historyPage, Math.max(1, Math.ceil(history.length / PRICING_LIST_PAGE_SIZE))) - 1) *
                            PRICING_LIST_PAGE_SIZE,
                          Math.min(historyPage, Math.max(1, Math.ceil(history.length / PRICING_LIST_PAGE_SIZE))) *
                            PRICING_LIST_PAGE_SIZE,
                        )
                        .map((h) => (
                          <div key={h.version} className="border-b border-slate-100 pb-2 text-sm last:border-0">
                            <p className="font-medium text-slate-900">
                              Phiên bản {h.version}
                              {h.createdAt && (
                                <span className="ml-2 text-xs font-normal text-slate-500">
                                  {new Date(h.createdAt).toLocaleString('vi-VN')}
                                </span>
                              )}
                            </p>
                            {h.note && <p className="text-xs text-slate-600">{h.note}</p>}
                          </div>
                        ))}
                      {history.length > PRICING_LIST_PAGE_SIZE && (
                        <div className="border-t border-slate-100 pt-1">
                          <AdminPageNavigation
                            page={Math.min(historyPage, Math.max(1, Math.ceil(history.length / PRICING_LIST_PAGE_SIZE)))}
                            total={history.length}
                            limit={PRICING_LIST_PAGE_SIZE}
                            onPage={setHistoryPage}
                          />
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </DashboardPageShell>
  );
}
