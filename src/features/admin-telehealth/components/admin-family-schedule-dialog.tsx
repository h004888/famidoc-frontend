'use client';

import React, { useState } from 'react';
import {
  Building2,
  Calendar,
  Eye,
  Home,
  Package,
  Phone,
  Stethoscope,
  Users,
  Video,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type {
  EncounterStatus,
  TelehealthEncounterItem,
} from '@/lib/api/telehealth.api';
import { cn } from '@/lib/utils';
import {
  extractEncounterTimeHm,
  formatEncounterDateVi,
} from '@/lib/utils/encounter-format';

export interface FamilyContractQuotaSummary {
  contractId: string;
  contractNumber: string;
  contractStatus?: string;
  packageName: string;
  durationMonths?: number;
  startDate?: string | null;
  endDate?: string | null;
  memberCount?: number;
  doctorName: string;
  facilityName: string;
  remainingHomeVisits?: number;
  totalHomeVisits?: number;
  remainingTelehealth?: number;
  totalTelehealth?: number;
  videoQuotaPolicy?: string;
}

export interface FamilyScheduleGroup {
  familyKey: string;
  familyName: string;
  careGroupName?: string | null;
  familyPhone?: string | null;
  homeAddress?: string | null;
  primaryDoctorName: string;
  primaryFacilityName: string;
  contracts: FamilyContractQuotaSummary[];
  allEncounters: TelehealthEncounterItem[];
  onlineEncounters: TelehealthEncounterItem[];
  directEncounters: TelehealthEncounterItem[];
  inProgressCount: number;
  rescheduleCount: number;
}

interface AdminFamilyScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  family: FamilyScheduleGroup | null;
  renderStatusBadge: (status: EncounterStatus) => React.ReactNode;
  onOpenEncounterDetail: (encounter: TelehealthEncounterItem) => void;
}

function getEncounterDoctorName(item: TelehealthEncounterItem): string {
  return (
    item.doctor?.doctorName ||
    item.doctor?.user?.fullName ||
    item.contract?.doctor?.doctorName ||
    item.contract?.doctor?.user?.fullName ||
    'Chưa phân công bác sĩ'
  );
}

function getEncounterFacilityName(item: TelehealthEncounterItem): string {
  return (
    item.contract?.facility?.facilityName ||
    item.doctor?.facility?.facilityName ||
    'Chưa xác định CSYT'
  );
}

function getEncounterPatients(item: TelehealthEncounterItem): string {
  return (
    item.participants
      ?.map(({ patient }) => patient?.fullName)
      .filter(Boolean)
      .join(', ') ||
    item.patient?.fullName ||
    ''
  );
}

function formatShortDateVN(iso?: string | null): string {
  if (!iso) return '—';
  return formatEncounterDateVi(iso);
}

function EncounterRowCard({
  item,
  kind,
  renderStatusBadge,
  onOpenEncounterDetail,
}: {
  item: TelehealthEncounterItem;
  kind: 'online' | 'direct';
  renderStatusBadge: (status: EncounterStatus) => React.ReactNode;
  onOpenEncounterDetail: (encounter: TelehealthEncounterItem) => void;
}) {
  const doctorName = getEncounterDoctorName(item);
  const facilityName = getEncounterFacilityName(item);
  const patients = getEncounterPatients(item);
  const timeHm = extractEncounterTimeHm(item.scheduledTime) || '—';
  const subTypeLabel =
    kind === 'online'
      ? 'Khám Online (Telehealth)'
      : item.encounterType === 'FACILITY_VISIT'
        ? 'Khám trực tiếp tại CSYT'
        : 'Khám trực tiếp tại nhà';

  return (
    <article className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs transition-colors hover:border-blue-200 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-bold text-slate-900 tabular-nums">
            <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {formatEncounterDateVi(item.scheduledDate)} · {timeHm}
          </span>
          {renderStatusBadge(item.encounterStatus)}
          <Badge
            variant="outline"
            className={cn(
              'text-[10px] font-semibold',
              kind === 'online'
                ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800',
            )}
          >
            {subTypeLabel}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Stethoscope className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            Bác sĩ: <strong className="text-slate-900">{doctorName}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <Building2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            Thuộc: <strong className="text-slate-800">{facilityName}</strong>
          </span>
        </div>

        {patients && (
          <div className="text-[11px] text-slate-500">
            Thành viên khám: <span className="font-medium text-slate-700">{patients}</span>
          </div>
        )}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onOpenEncounterDetail(item)}
        className="shrink-0 self-start rounded-xl bg-white text-xs font-semibold text-primary hover:border-primary/40 hover:bg-blue-50/60 sm:self-center cursor-pointer"
      >
        <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        Hồ sơ ca khám
      </Button>
    </article>
  );
}

export function AdminFamilyScheduleDialog({
  open,
  onOpenChange,
  family,
  renderStatusBadge,
  onOpenEncounterDetail,
}: AdminFamilyScheduleDialogProps) {
  const [sectionTab, setSectionTab] = useState<'ALL' | 'ONLINE' | 'DIRECT'>('ALL');

  if (!family) return null;

  const showOnline = sectionTab === 'ALL' || sectionTab === 'ONLINE';
  const showDirect = sectionTab === 'ALL' || sectionTab === 'DIRECT';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] w-[95vw] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-5xl sm:rounded-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
        <DialogHeader className="shrink-0 bg-gradient-to-r from-[#09253b] to-[#0037c1] p-5 text-left text-white sm:px-7 sm:py-6">
          <div className="flex flex-wrap items-center gap-2 pr-8 text-xs font-medium text-blue-100">
            <span>Chi tiết lịch khám theo hộ gia đình</span>
            <span aria-hidden="true">•</span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              Online: {family.onlineEncounters.length} ca · Trực tiếp: {family.directEncounters.length} ca
            </span>
          </div>
          <DialogTitle className="mt-1.5 text-lg font-bold text-white sm:text-2xl">
            {family.familyName}
            {family.careGroupName && family.careGroupName !== family.familyName
              ? ` (${family.careGroupName})`
              : ''}
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs sm:text-sm text-blue-100/95">
            Bác sĩ phụ trách:{' '}
            <strong className="text-white">{family.primaryDoctorName}</strong>{' '}
            (thuộc <strong className="text-white">{family.primaryFacilityName}</strong>)
            {family.familyPhone ? ` • SĐT: ${family.familyPhone}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 text-xs sm:p-7 sm:text-sm">
          {/* 1. Thông tin gói đã mua, bác sĩ phụ trách (CSYT) & số lượt khám còn lại */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
              <Package className="h-4 w-4 text-primary" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">
                Gói dịch vụ đã mua &amp; Số lượt khám còn lại
              </h3>
            </div>

            <div className="space-y-3">
              {family.contracts.map((ct) => {
                const isUnlimitedOnline =
                  ct.videoQuotaPolicy === 'UNLIMITED' ||
                  ct.videoQuotaPolicy === 'CONTRACT';
                return (
                  <div
                    key={ct.contractId}
                    className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {ct.packageName}
                          </span>
                          {ct.contractNumber && (
                            <Badge
                              variant="outline"
                              className="border-slate-200 bg-white text-[11px] font-semibold text-slate-700 tabular-nums"
                            >
                              #{ct.contractNumber}
                            </Badge>
                          )}
                          {ct.durationMonths ? (
                            <Badge
                              variant="outline"
                              className="border-blue-200 bg-blue-50 text-[11px] font-semibold text-blue-800"
                            >
                              {ct.durationMonths} tháng
                            </Badge>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Stethoscope className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            Bác sĩ: <strong className="text-slate-900">{ct.doctorName}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                            Thuộc CSYT: <strong className="text-slate-900">{ct.facilityName}</strong>
                          </span>
                          {(ct.startDate || ct.endDate) && (
                            <span className="tabular-nums text-slate-500">
                              Hiệu lực: {formatShortDateVN(ct.startDate)} – {formatShortDateVN(ct.endDate)}
                            </span>
                          )}
                        </div>
                      </div>

                      {typeof ct.memberCount === 'number' && ct.memberCount > 0 && (
                        <Badge
                          variant="outline"
                          className="gap-1 border-slate-200 bg-white text-xs text-slate-700"
                        >
                          <Users className="h-3 w-3" aria-hidden="true" />
                          {ct.memberCount} thành viên
                        </Badge>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-emerald-200/80 bg-white p-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                          <Home className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lượt khám trực tiếp (Tại nhà) còn lại</span>
                        </div>
                        <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                          {typeof ct.remainingHomeVisits === 'number' ? (
                            <>
                              <span className="text-emerald-700">
                                Còn {ct.remainingHomeVisits} lượt
                              </span>
                              {typeof ct.totalHomeVisits === 'number' && ct.totalHomeVisits > 0 && (
                                <span className="ml-1.5 text-xs font-medium text-slate-500">
                                  / {ct.totalHomeVisits} lượt theo gói
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-xs font-medium text-slate-500">
                              Chưa có dữ liệu hạn mức
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl border border-indigo-200/80 bg-white p-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-800">
                          <Video className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lượt khám Online (Telehealth) còn lại</span>
                        </div>
                        <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                          {isUnlimitedOnline ? (
                            <span className="text-indigo-700">Không giới hạn theo gói</span>
                          ) : typeof ct.remainingTelehealth === 'number' ? (
                            <>
                              <span className="text-indigo-700">
                                Còn {ct.remainingTelehealth} lượt
                              </span>
                              {typeof ct.totalTelehealth === 'number' && ct.totalTelehealth > 0 && (
                                <span className="ml-1.5 text-xs font-medium text-slate-500">
                                  / {ct.totalTelehealth} lượt theo gói
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-xs font-medium text-slate-500">
                              Chưa có dữ liệu hạn mức
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {family.homeAddress && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Home className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Địa chỉ khám tại nhà: <strong className="text-slate-800">{family.homeAddress}</strong>
                </span>
                {family.familyPhone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    SĐT liên hệ: <strong className="text-slate-800 tabular-nums">{family.familyPhone}</strong>
                  </span>
                )}
              </div>
            )}
          </section>

          {/* 2. Bộ chuyển nhanh Khám Online / Khám trực tiếp */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setSectionTab('ALL')}
              className={cn(
                'rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                sectionTab === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
              )}
            >
              Tất cả ({family.allEncounters.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('ONLINE')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                sectionTab === 'ONLINE'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100',
              )}
            >
              <Video className="h-3.5 w-3.5" aria-hidden="true" />
              Khám Online ({family.onlineEncounters.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('DIRECT')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                sectionTab === 'DIRECT'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
              )}
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              Khám trực tiếp ({family.directEncounters.length})
            </button>
          </div>

          {/* 3A. Phần Khám Online */}
          {showOnline && (
            <section
              aria-label="Lịch khám Online"
              className="space-y-2.5 rounded-2xl border border-indigo-200/80 bg-indigo-50/35 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-sm font-bold text-indigo-950">
                  <Video className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <span>Lịch khám Online ({family.onlineEncounters.length} ca)</span>
                </h4>
              </div>

              {family.onlineEncounters.length === 0 ? (
                <p className="rounded-xl border border-dashed border-indigo-200 bg-white/80 p-3.5 text-xs text-slate-500">
                  Hộ gia đình này chưa có lịch khám Online nào.
                </p>
              ) : (
                <div className="space-y-2">
                  {family.onlineEncounters.map((enc) => (
                    <EncounterRowCard
                      key={enc.id}
                      item={enc}
                      kind="online"
                      renderStatusBadge={renderStatusBadge}
                      onOpenEncounterDetail={onOpenEncounterDetail}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 3B. Phần Khám Trực tiếp */}
          {showDirect && (
            <section
              aria-label="Lịch khám trực tiếp"
              className="space-y-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/35 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-sm font-bold text-emerald-950">
                  <Home className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span>Lịch khám trực tiếp ({family.directEncounters.length} ca)</span>
                </h4>
              </div>

              {family.directEncounters.length === 0 ? (
                <p className="rounded-xl border border-dashed border-emerald-200 bg-white/80 p-3.5 text-xs text-slate-500">
                  Hộ gia đình này chưa có lịch khám trực tiếp (tại nhà / CSYT) nào.
                </p>
              ) : (
                <div className="space-y-2">
                  {family.directEncounters.map((enc) => (
                    <EncounterRowCard
                      key={enc.id}
                      item={enc}
                      kind="direct"
                      renderStatusBadge={renderStatusBadge}
                      onOpenEncounterDetail={onOpenEncounterDetail}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        <DialogFooter className="shrink-0 flex-row items-center justify-end border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-7">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
