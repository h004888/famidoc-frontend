'use client';

import React from 'react';
import { Award, Building2, CheckCircle2, Stethoscope } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { B2bAppliedPricingDto } from '@/lib/api/contracts.api';

function formatSurcharge(vnd: number): string {
  const safe = Number.isFinite(vnd) ? Math.max(0, Math.round(vnd)) : 0;
  return safe === 0 ? '0đ (Mức cơ bản)' : `+${safe.toLocaleString('vi-VN')}đ`;
}

export function B2bPricingTierCard({
  appliedPricing,
  compact = false,
}: {
  appliedPricing?: B2bAppliedPricingDto | null;
  compact?: boolean;
}) {
  if (!appliedPricing) return null;

  return (
    <Card
      className="gap-0 rounded-2xl border-slate-200 bg-white shadow-xs"
      data-testid="b2b-pricing-tier-card"
    >
      <CardContent className={compact ? 'space-y-3 p-3.5' : 'space-y-4 p-4 sm:p-5'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-xs font-bold text-slate-900 sm:text-sm">
              Phân hạng Cơ sở Y tế &amp; Biểu phụ thu áp dụng
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {appliedPricing.policyVersion ? (
              <Badge
                variant="outline"
                className="border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 tabular-nums"
              >
                Chính sách giá v{appliedPricing.policyVersion}
              </Badge>
            ) : null}
            <Badge
              variant="outline"
              className={
                appliedPricing.facilityTierVerified
                  ? 'border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-[11px] font-semibold text-amber-800'
              }
            >
              {appliedPricing.facilityTierVerified ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Đã xác nhận hạng
                </span>
              ) : (
                'Mức mặc định'
              )}
            </Badge>
          </div>
        </div>

        {/* Hạng CSYT & Phụ thu */}
        <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-blue-100 bg-blue-50/45 p-3 sm:grid-cols-3">
          <div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Hạng CSYT (Bên B)</span>
            </p>
            <p className="mt-0.5 text-xs font-bold text-slate-900 sm:text-sm">
              {appliedPricing.facilityTierLabel}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              Phụ thu khám tại nhà
            </p>
            <p className="mt-0.5 text-xs font-bold text-primary tabular-nums sm:text-sm">
              {formatSurcharge(appliedPricing.facilitySurchargeHomeVnd)} / lượt
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              Phụ thu tư vấn Video
            </p>
            <p className="mt-0.5 text-xs font-bold text-primary tabular-nums sm:text-sm">
              {formatSurcharge(appliedPricing.facilitySurchargeVideoVnd)} / lượt
            </p>
          </div>
        </div>

        {/* Biểu phụ thu phân hạng Bác sĩ */}
        {appliedPricing.doctorGroups.length > 0 && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
              <Stethoscope className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Biểu phụ thu theo phân hạng trình độ Bác sĩ</span>
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Trình độ Bác sĩ</th>
                    <th className="px-3 py-2">Khám tại nhà</th>
                    <th className="px-3 py-2">Tư vấn Video</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {appliedPricing.doctorGroups.map((group) => (
                    <tr key={group.group} className="bg-white">
                      <td className="px-3 py-2 font-semibold text-slate-800">
                        {group.label}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-700 tabular-nums">
                        {formatSurcharge(group.homeVisitVnd)} / lượt
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-700 tabular-nums">
                        {formatSurcharge(group.videoVnd)} / lượt
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
