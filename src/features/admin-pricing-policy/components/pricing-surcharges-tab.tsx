'use client';

import React from 'react';
import { ArrowRight } from 'lucide-react';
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
import type {
  DoctorPriceGroup,
  FacilityTier,
  PricingDoctorGroupOption,
  PricingFacilityTierOption,
} from '@/lib/api';
import { amountError } from '../lib/pricing-rules';
import { RateRow, type RateForm } from './rate-row';

function ColumnHeader() {
  return (
    <div className="hidden grid-cols-[1fr_140px_140px] gap-3 border-b border-slate-200 pb-2 text-xs font-medium uppercase tracking-wide text-slate-500 sm:grid">
      <span>Hạng</span>
      <span>Mỗi lượt tại nhà</span>
      <span>Mỗi lượt video</span>
    </div>
  );
}

const toZeroForm = (): RateForm => ({ homeVisitVnd: '0', videoVnd: '0' });

interface PricingSurchargesTabProps {
  isLoading: boolean;
  isSaving: boolean;
  canSave: boolean;
  facilityRows: PricingFacilityTierOption[];
  groupRows: PricingDoctorGroupOption[];
  facilityForm: Record<FacilityTier, RateForm>;
  groupForm: Record<DoctorPriceGroup, RateForm>;
  note: string;
  warnings: string[];
  onFacilityFormChange: React.Dispatch<React.SetStateAction<Record<FacilityTier, RateForm>>>;
  onGroupFormChange: React.Dispatch<React.SetStateAction<Record<DoctorPriceGroup, RateForm>>>;
  onNoteChange: (note: string) => void;
  onSave: () => void;
  onReset: () => void;
  onNavigateTab: (tab: 'facility-tiers' | 'doctor-tiers') => void;
}

export function PricingSurchargesTab({
  isLoading,
  isSaving,
  canSave,
  facilityRows,
  groupRows,
  facilityForm,
  groupForm,
  note,
  warnings,
  onFacilityFormChange,
  onGroupFormChange,
  onNoteChange,
  onSave,
  onReset,
  onNavigateTab,
}: PricingSurchargesTabProps) {
  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="text-base">Phụ thu theo hạng cơ sở y tế</CardTitle>
            <CardDescription>
              Chỉ áp dụng cho CSYT đã được Admin xác nhận hạng; chưa xác nhận thì tính như phòng
              khám thông thường.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-[#0037c1]"
            onClick={() => onNavigateTab('facility-tiers')}
          >
            Quản lý hạng CSYT
            <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent>
          <ColumnHeader />
          {facilityRows.map((o) => {
            const isDefaultBase = Boolean(o.isBase) || o.tier === 'STANDARD_CLINIC';
            const form = facilityForm[o.tier] ?? toZeroForm();
            return (
              <RateRow
                key={o.tier}
                id={`facility-${o.tier}`}
                label={o.label}
                details={o.items.join(' · ')}
                base={isDefaultBase}
                homeError={amountError(form.homeVisitVnd)}
                videoError={amountError(form.videoVnd)}
                value={form}
                onChange={(next) =>
                  onFacilityFormChange((f) => ({ ...f, [o.tier]: next }))
                }
              />
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="text-base">Phụ thu theo trình độ bác sĩ</CardTitle>
            <CardDescription>
              Chỉ áp dụng khi văn bằng của bác sĩ đã được nền tảng duyệt; chưa duyệt thì tính mức
              bác sĩ đa khoa.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-[#0037c1]"
            onClick={() => onNavigateTab('doctor-tiers')}
          >
            Quản lý hạng BS
            <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent>
          <ColumnHeader />
          {groupRows.map((o) => {
            const isDefaultBase = Boolean(o.isBase) || o.group === 'BASIC';
            const form = groupForm[o.group] ?? toZeroForm();
            return (
              <RateRow
                key={o.group}
                id={`group-${o.group}`}
                label={o.label}
                details={o.items?.length ? o.items.join(' · ') : undefined}
                base={isDefaultBase}
                homeError={amountError(form.homeVisitVnd)}
                videoError={amountError(form.videoVnd)}
                value={form}
                onChange={(next) => onGroupFormChange((f) => ({ ...f, [o.group]: next }))}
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
            onChange={(e) => onNoteChange(e.target.value)}
          />
          {warnings.length > 0 && (
            <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={onSave} disabled={isSaving || !canSave}>
              {isSaving ? 'Đang lưu…' : 'Lưu phiên bản mới'}
            </Button>
            <Button variant="outline" onClick={onReset} disabled={isSaving}>
              Hoàn tác
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
