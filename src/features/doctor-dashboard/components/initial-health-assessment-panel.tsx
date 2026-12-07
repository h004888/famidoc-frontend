'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  HeartPulse,
  Pill,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  contractsApi,
  patientsApi,
  type CareNeedsSummaryDto,
} from '@/lib/api';
import { cn } from '@/lib/utils';

export interface InitialHealthAssessmentPanelProps {
  contractId: string;
  /** Mặc định mở rộng toàn bộ khi đang ở bước thẩm định lâm sàng tiền-ký. */
  defaultExpanded?: boolean;
  isPendingClinicalReview?: boolean;
  /** Trạng thái hợp đồng thô (ví dụ APPROVAL_REJECTED / APPROVAL_EXPIRED) để ẩn/chặn tải tệp khi hợp đồng đã đóng. */
  contractStatus?: string;
}

const RELATIONSHIP_LABELS: Record<string, string> = {
  SELF: 'Chủ hộ',
  SPOUSE: 'Vợ / Chồng',
  CHILD: 'Con',
  PARENT: 'Bố / Mẹ',
  RELATIVE: 'Người thân',
  MEMBER: 'Thành viên',
  OTHER: 'Thành viên khác',
};

const GENDER_LABELS: Record<string, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};

const SPECIAL_CONDITION_LABELS: Record<string, string> = {
  ROUTINE_PREVENTIVE: 'Chăm sóc dự phòng & theo dõi định kỳ',
  RECENT_SURGERY_RECOVERY: 'Đang hồi phục sau phẫu thuật / nhập viện',
  BEDRIDDEN: 'Có thành viên nằm tại chỗ / phụ thuộc',
  MEDICAL_DEVICE_SUPPORT: 'Cần hỗ trợ thiết bị y tế tại nhà',
  HIGH_RISK_PREGNANCY: 'Phụ nữ mang thai nguy cơ cao',
  PALLIATIVE_CARE: 'Chăm sóc giảm nhẹ / bệnh nặng tiến triển',
  ACTIVE_CANCER_DIALYSIS: 'Đang điều trị ung thư / chạy thận',
};

const ALLERGY_SEVERITY_META: Record<
  string,
  { label: string; className: string; isCritical?: boolean }
> = {
  LIFE_THREATENING_ANAPHYLAXIS: {
    label: 'Nguy hiểm tính mạng / Sốc phản vệ',
    className: 'border-rose-300 bg-rose-100 text-rose-900',
    isCritical: true,
  },
  SEVERE: {
    label: 'Dị ứng nặng',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
    isCritical: true,
  },
  MODERATE: {
    label: 'Mức độ trung bình',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  MILD: {
    label: 'Mức độ nhẹ',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  },
};

const AGE_GROUP_LABELS: Record<string, string> = {
  CHILD: 'Trẻ em (<12t)',
  ADOLESCENT: 'Thanh thiếu niên (12–17t)',
  ADULT: 'Người trưởng thành (18–59t)',
  ELDERLY: 'Người cao tuổi (≥60t)',
  UNKNOWN: 'Chưa rõ tuổi',
};

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  LAB_RESULT: 'Kết quả xét nghiệm',
  IMAGING_XRAY_CT: 'Chẩn đoán hình ảnh',
  DISCHARGE_SUMMARY: 'Giấy ra viện / Tóm tắt bệnh án',
  PRESCRIPTION: 'Đơn thuốc cũ',
  OTHER: 'Tài liệu y tế khác',
};

function computeBmi(heightCm?: number | null, weightKg?: number | null): string | null {
  if (!heightCm || !weightKg || heightCm <= 0 || weightKg <= 0) return null;
  const meters = heightCm / 100;
  const bmi = weightKg / (meters * meters);
  if (!Number.isFinite(bmi)) return null;
  return bmi.toFixed(1);
}

function formatViDate(value?: string | null): string | null {
  if (!value) return null;
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return null;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(ts));
}

function isExternalHttpUrl(url?: string | null): boolean {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

export function InitialHealthAssessmentPanel({
  contractId,
  defaultExpanded = true,
  isPendingClinicalReview = false,
  contractStatus,
}: InitialHealthAssessmentPanelProps) {
  const [summary, setSummary] = useState<CareNeedsSummaryDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  useEffect(() => {
    if (isPendingClinicalReview) {
      setExpanded(true);
    }
  }, [isPendingClinicalReview]);

  const fetchSummary = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await contractsApi.getCareSummary(contractId);
      setSummary(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Không thể tải hồ sơ sức khỏe ban đầu của hộ gia đình.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  const clinicalAlerts = useMemo(() => {
    if (!summary) return [];
    const alerts: string[] = [];
    const seenNormalized = new Set<string>();
    for (const alert of summary.clinicalAlerts ?? []) {
      const trimmed = alert?.trim();
      if (!trimmed) continue;
      const key = trimmed.toLocaleLowerCase('vi');
      if (seenNormalized.has(key)) continue;
      seenNormalized.add(key);
      alerts.push(trimmed);
    }

    for (const member of summary.members ?? []) {
      const memberNameLower = (member.fullName || '').trim().toLocaleLowerCase('vi');
      for (const allergy of member.allergies ?? []) {
        if (allergy.severity === 'LIFE_THREATENING_ANAPHYLAXIS') {
          const allergen = (allergy.allergenName || allergy.allergen || 'chất gây dị ứng').trim();
          const allergenLower = allergen.toLocaleLowerCase('vi');
          const alreadyCoveredByBackend = alerts.some((existing) => {
            const lower = existing.toLocaleLowerCase('vi');
            const mentionsAnaphylaxis =
              lower.includes('sốc phản vệ') || lower.includes('dị ứng nặng');
            if (!mentionsAnaphylaxis) return false;
            if (memberNameLower && !lower.includes(memberNameLower)) return false;
            return lower.includes(allergenLower) || !lower.includes('(');
          });
          if (!alreadyCoveredByBackend) {
            alerts.push(
              `Dị ứng nặng / Nguy cơ sốc phản vệ: ${member.fullName} (${allergen})`
            );
          }
        }
      }
    }
    return alerts;
  }, [summary]);

  const effectiveContractStatus = contractStatus ?? summary?.contractStatus;
  const isDocumentDownloadDisabled =
    effectiveContractStatus === 'APPROVAL_REJECTED' ||
    effectiveContractStatus === 'APPROVAL_EXPIRED';

  const handleOpenDocument = async (
    patientId: string,
    docId: string,
    fileName: string,
    fileUrl?: string | null
  ) => {
    if (isDocumentDownloadDisabled) return;
    setDocError(null);
    if (isExternalHttpUrl(fileUrl)) {
      window.open(fileUrl!.trim(), '_blank', 'noopener,noreferrer');
      return;
    }
    setBusyDocId(docId);
    try {
      const blob = await patientsApi.downloadDocumentFile(patientId, docId);
      const blobUrl = URL.createObjectURL(blob);
      const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName || 'tai-lieu-y-te';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      setDocError(
        err instanceof Error
          ? err.message
          : 'Không thể tải tài liệu y tế đính kèm. Vui lòng thử lại.'
      );
    } finally {
      setBusyDocId(null);
    }
  };

  const memberCount = summary?.totalMembers ?? summary?.members?.length ?? 0;

  const memberAgeGroupCounts = useMemo(() => {
    if (!summary?.members?.length) return [];
    const counts = new Map<string, number>();
    for (const member of summary.members) {
      let group = member.ageGroup;
      if (!group && member.age != null) {
        if (member.age < 12) group = 'CHILD';
        else if (member.age < 18) group = 'ADOLESCENT';
        else if (member.age >= 60) group = 'ELDERLY';
        else group = 'ADULT';
      }
      if (!group) group = 'UNKNOWN';
      counts.set(group, (counts.get(group) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([code, count]) => ({
      code,
      label: AGE_GROUP_LABELS[code] || code,
      count,
    }));
  }, [summary]);

  return (
    <Card
      data-testid="initial-health-assessment-panel"
      className={cn(
        'gap-0 overflow-hidden rounded-2xl bg-white py-0 shadow-xs',
        isPendingClinicalReview ? 'border-violet-200' : 'border-slate-200'
      )}
    >
      {/* Header */}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4',
          isPendingClinicalReview
            ? 'border-violet-100 bg-violet-50/50'
            : 'border-slate-200 bg-slate-50/60'
        )}
      >
        <div className="flex items-start gap-2.5">
          <div
            className={cn(
              'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
              isPendingClinicalReview
                ? 'bg-violet-100 text-violet-700'
                : 'bg-primary/10 text-primary'
            )}
          >
            <Stethoscope className="size-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Hồ sơ sức khỏe ban đầu &amp; Tiền sử bệnh gia đình
              </h2>
              {summary?.careGroupName && (
                <Badge
                  variant="outline"
                  className="rounded-full border-primary/25 bg-primary/5 px-2.5 py-0.5 text-[11px] font-semibold text-primary"
                >
                  {summary.careGroupName}
                </Badge>
              )}
              {summary?.isProxyRegistration && (
                <Badge
                  variant="outline"
                  className="rounded-full border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800"
                >
                  Đăng ký hộ
                </Badge>
              )}
              {summary && (
                <Badge
                  variant="outline"
                  className="rounded-full border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
                >
                  <Users className="mr-1 size-3" />
                  {memberCount} thành viên
                </Badge>
              )}
              {clinicalAlerts.length > 0 && (
                <Badge
                  variant="outline"
                  className="rounded-full border-rose-300 bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-900"
                >
                  <AlertTriangle className="mr-1 size-3" />
                  {clinicalAlerts.length} cảnh báo lâm sàng
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {isPendingClinicalReview
                ? 'Vui lòng đánh giá kỹ bệnh nền, dị ứng, thuốc đang dùng và tài liệu y tế của từng thành viên trước khi quyết định tiếp nhận.'
                : 'Bản lưu hồ sơ sức khỏe ban đầu gia đình đã khai báo khi yêu cầu hợp đồng.'}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="h-8 rounded-lg bg-white px-3 text-xs font-semibold"
        >
          {expanded ? (
            <>
              Thu gọn
              <ChevronUp className="ml-1 size-3.5" />
            </>
          ) : (
            <>
              Xem hồ sơ sức khỏe ban đầu
              <ChevronDown className="ml-1 size-3.5" />
            </>
          )}
        </Button>
      </div>

      {expanded && (
        <div className="space-y-5 p-5">
          {isLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Đang tải hồ sơ sức khỏe ban đầu của hộ gia đình...
            </div>
          ) : loadError ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-center">
              <p className="text-xs font-medium text-rose-800">{loadError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void fetchSummary()}
                className="h-8 rounded-lg bg-white text-xs font-semibold"
              >
                <RefreshCw className="mr-1.5 size-3.5" />
                Thử tải lại hồ sơ sức khỏe
              </Button>
            </div>
          ) : !summary ? null : (
            <>
              {(summary.homeVisitAddress ||
                summary.familyAddress ||
                summary.onSiteContactName ||
                summary.onSiteContactPhone ||
                summary.contractNumber) && (
                <div
                  data-testid="initial-assessment-care-group-meta"
                  className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-3"
                >
                  <div>
                    <p className="font-semibold text-slate-500">Hợp đồng / Nhóm chăm sóc</p>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {summary.careGroupName || summary.packageName}
                      {summary.contractNumber ? ` (#${summary.contractNumber})` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-500">Địa chỉ khám tại nhà</p>
                    <p className="mt-0.5 font-medium text-slate-800">
                      {summary.homeVisitAddress || summary.familyAddress || 'Chưa cập nhật'}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-500">Đầu mối đón tiếp tại điểm khám</p>
                    <p className="mt-0.5 font-medium text-slate-800">
                      {summary.onSiteContactName || summary.onSiteContactPhone
                        ? [
                            summary.onSiteContactName,
                            summary.onSiteContactRelation
                              ? `(${summary.onSiteContactRelation})`
                              : null,
                            summary.onSiteContactPhone,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : 'Chính người đại diện hộ gia đình'}
                    </p>
                  </div>
                </div>
              )}
              {/* Clinical Red Alerts */}
              {clinicalAlerts.length > 0 && (
                <div
                  data-testid="clinical-alerts-banner"
                  role="alert"
                  className="space-y-2 rounded-xl border border-rose-300 bg-rose-50 p-4"
                >
                  <div className="flex items-center gap-2 text-rose-900">
                    <ShieldAlert className="size-4 shrink-0 text-rose-600" />
                    <p className="text-xs font-bold uppercase tracking-wide sm:text-sm">
                      Cảnh báo lâm sàng cần lưu ý đặc biệt
                    </p>
                  </div>
                  <ul className="space-y-1 pl-6 text-xs font-medium text-rose-900 list-disc">
                    {clinicalAlerts.map((alert) => (
                      <li key={alert}>{alert}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Household Screening Overview */}
              {(summary.householdScreening ||
                summary.familyAddress ||
                memberAgeGroupCounts.length > 0) && (
                <div
                  data-testid="household-screening-overview"
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Tổng quan hộ gia đình &amp; Phiếu sàng lọc lâm sàng
                  </p>

                  {memberAgeGroupCounts.length > 0 && (
                    <div
                      data-testid="household-age-groups-summary"
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      <span className="text-xs font-semibold text-slate-600">
                        Phân bố nhóm tuổi:
                      </span>
                      {memberAgeGroupCounts.map((item) => (
                        <Badge
                          key={item.code}
                          variant="outline"
                          className="rounded-full border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700"
                        >
                          {item.label}: {item.count}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {(summary.familyAddress ||
                    summary.householdScreening?.careGoals ||
                    summary.householdScreening?.additionalNotes) && (
                    <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                      {summary.householdScreening?.careGoals && (
                        <div>
                          <span className="font-semibold text-slate-700">
                            Mục tiêu chăm sóc:{' '}
                          </span>
                          <span className="text-slate-800">
                            {summary.householdScreening.careGoals}
                          </span>
                        </div>
                      )}
                      {summary.familyAddress && (
                        <div data-testid="household-family-address">
                          <span className="font-semibold text-slate-700">
                            Địa chỉ thăm khám:{' '}
                          </span>
                          <span className="text-slate-800">
                            {summary.familyAddress}
                          </span>
                        </div>
                      )}
                      {summary.householdScreening?.additionalNotes && (
                        <div className="sm:col-span-2">
                          <span className="font-semibold text-slate-700">
                            Ghi chú từ gia đình:{' '}
                          </span>
                          <span className="text-slate-800">
                            {summary.householdScreening.additionalNotes}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {summary.householdScreening && (
                    <>

                      {((summary.householdScreening.ageGroups?.length ?? 0) > 0 ||
                        (summary.householdScreening.careCategories?.length ?? 0) > 0) && (
                        <div className="flex flex-wrap gap-1.5">
                          {(summary.householdScreening.ageGroups ?? []).map((group) => (
                            <Badge
                              key={`ag-${group}`}
                              variant="outline"
                              className="rounded-full border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-800"
                            >
                              {AGE_GROUP_LABELS[group] || group}
                            </Badge>
                          ))}
                          {(summary.householdScreening.careCategories ?? []).map((cat) => (
                            <Badge
                              key={`cat-${cat}`}
                              variant="outline"
                              className="rounded-full border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-medium text-violet-800"
                            >
                              {cat}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {summary.householdScreening.specialConditions?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {summary.householdScreening.specialConditions.map((code) => (
                            <Badge
                              key={code}
                              variant="outline"
                              className={cn(
                                'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                                code === 'ROUTINE_PREVENTIVE'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-amber-300 bg-amber-50 text-amber-900'
                              )}
                            >
                              {SPECIAL_CONDITION_LABELS[code] || code}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {docError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  {docError}
                </p>
              )}

              {/* Members Detail List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Chi tiết từng thành viên ({summary.members.length})
                  </h3>
                </div>

                {summary.members.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                    Chưa có dữ liệu hồ sơ thành viên đính kèm trên hợp đồng này.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {summary.members.map((member) => {
                      const bmi = computeBmi(member.heightCm, member.weightKg);
                      const dobText = formatViDate(member.dateOfBirth);
                      const hasStructuredChronic =
                        (member.chronicConditions?.length ?? 0) > 0;
                      const hasAllergies = (member.allergies?.length ?? 0) > 0;
                      const hasCriticalAllergy = (member.allergies ?? []).some(
                        (a) => a.severity === 'LIFE_THREATENING_ANAPHYLAXIS'
                      );

                      return (
                        <div
                          key={member.patientId}
                          data-testid={`health-member-card-${member.patientId}`}
                          className={cn(
                            'space-y-3 rounded-xl border p-4',
                            hasCriticalAllergy
                              ? 'border-rose-200 bg-rose-50/20'
                              : 'border-slate-200 bg-white'
                          )}
                        >
                          {/* Member Identity & Anthropometrics */}
                          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-bold text-slate-900">
                                  {member.fullName}
                                </p>
                                <Badge
                                  variant="outline"
                                  className="rounded-full border-slate-200 bg-slate-50 px-2 py-0 text-[11px] font-medium text-slate-700"
                                >
                                  {RELATIONSHIP_LABELS[member.relationshipToHead] ||
                                    member.relationshipToHead}
                                </Badge>
                                {member.bloodType && (
                                  <Badge
                                    variant="outline"
                                    className="rounded-full border-rose-200 bg-rose-50 px-2 py-0 text-[11px] font-semibold text-rose-800"
                                  >
                                    Nhóm máu {member.bloodType}
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-slate-500">
                                {member.gender
                                  ? GENDER_LABELS[member.gender] || member.gender
                                  : 'Chưa rõ giới tính'}
                                {member.age != null ? ` · ${member.age} tuổi` : ''}
                                {dobText ? ` (NS: ${dobText})` : ''}
                                {member.heightCm ? ` · Cao ${member.heightCm} cm` : ''}
                                {member.weightKg ? ` · Nặng ${member.weightKg} kg` : ''}
                                {bmi ? ` · BMI ${bmi}` : ''}
                              </p>
                            </div>
                          </div>

                          {/* Clinical Details Grid */}
                          <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                            {/* Chronic Conditions */}
                            <div className="space-y-1.5 rounded-lg bg-slate-50/80 p-3">
                              <p className="flex items-center gap-1.5 font-semibold text-slate-700">
                                <HeartPulse className="size-3.5 text-primary" />
                                Bệnh nền / Bệnh mạn tính
                              </p>
                              {hasStructuredChronic ? (
                                <ul className="space-y-1">
                                  {member.chronicConditions!.map((cond, idx) => (
                                    <li
                                      key={cond.id || `${cond.conditionName}-${idx}`}
                                      className="flex flex-wrap items-center gap-1.5 text-slate-800"
                                    >
                                      <span className="font-medium">
                                        • {cond.conditionName}
                                      </span>
                                      {cond.icd10Code && (
                                        <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-700">
                                          {cond.icd10Code}
                                        </span>
                                      )}
                                      {cond.notes && (
                                        <span className="text-slate-500">
                                          ({cond.notes})
                                        </span>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              ) : member.chronicDiseases?.trim() ? (
                                <p className="text-slate-800">
                                  {member.chronicDiseases}
                                </p>
                              ) : (
                                <p className="text-slate-500">
                                  Không có bệnh nền được ghi nhận
                                </p>
                              )}
                            </div>

                            {/* Allergies */}
                            <div className="space-y-1.5 rounded-lg bg-slate-50/80 p-3">
                              <p className="flex items-center gap-1.5 font-semibold text-slate-700">
                                <AlertTriangle className="size-3.5 text-amber-600" />
                                Tiền sử dị ứng
                              </p>
                              {hasAllergies ? (
                                <ul className="space-y-1.5">
                                  {member.allergies.map((allergy, idx) => {
                                    const meta = ALLERGY_SEVERITY_META[
                                      allergy.severity
                                    ] ?? {
                                      label: allergy.severity,
                                      className:
                                        'border-slate-200 bg-slate-100 text-slate-700',
                                    };
                                    const allergen =
                                      allergy.allergenName ||
                                      allergy.allergen ||
                                      'Dị nguyên';
                                    return (
                                      <li
                                        key={allergy.id || `${allergen}-${idx}`}
                                        className="flex flex-wrap items-center gap-1.5"
                                      >
                                        <span className="font-semibold text-slate-900">
                                          {allergen}
                                        </span>
                                        <Badge
                                          variant="outline"
                                          className={cn(
                                            'rounded-full px-2 py-0 text-[10px] font-semibold',
                                            meta.className
                                          )}
                                        >
                                          {meta.label}
                                        </Badge>
                                        {allergy.clinicalManifestation && (
                                          <span className="text-slate-600">
                                            — {allergy.clinicalManifestation}
                                          </span>
                                        )}
                                      </li>
                                    );
                                  })}
                                </ul>
                              ) : (
                                <p className="text-slate-500">
                                  Không ghi nhận dị ứng
                                </p>
                              )}
                            </div>

                            {/* Current Medications */}
                            <div className="space-y-1 rounded-lg bg-slate-50/80 p-3">
                              <p className="flex items-center gap-1.5 font-semibold text-slate-700">
                                <Pill className="size-3.5 text-emerald-600" />
                                Thuốc đang sử dụng
                              </p>
                              <p className="whitespace-pre-line text-slate-800">
                                {member.currentMedications?.trim() ||
                                  'Không có thuốc duy trì hàng ngày'}
                              </p>
                            </div>

                            {/* Surgical & Hospital History */}
                            <div className="space-y-1 rounded-lg bg-slate-50/80 p-3">
                              <p className="flex items-center gap-1.5 font-semibold text-slate-700">
                                <FileText className="size-3.5 text-sky-600" />
                                Tiền sử phẫu thuật / Nhập viện
                              </p>
                              <p className="whitespace-pre-line text-slate-800">
                                {member.surgicalAndHospitalHistory?.trim() ||
                                  'Chưa ghi nhận tiền sử phẫu thuật hoặc nhập viện'}
                              </p>
                            </div>
                          </div>

                          {/* Attached Initial Medical Documents */}
                          {(member.documents?.length ?? 0) > 0 && (
                            <div className="space-y-2 border-t border-slate-100 pt-3">
                              <p className="text-xs font-semibold text-slate-700">
                                Tài liệu y tế đính kèm ({member.documents.length})
                              </p>
                              {isDocumentDownloadDisabled ? (
                                <p className="text-xs text-slate-500">
                                  Tài liệu đính kèm không còn khả dụng do hợp đồng đã bị từ chối hoặc quá hạn thẩm định.
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  {member.documents.map((doc, idx) => {
                                    const docId = doc.id || `doc-${idx}`;
                                    const docName =
                                      doc.documentName || doc.title || 'Tài liệu y tế';
                                    const docTypeLabel =
                                      DOCUMENT_TYPE_LABELS[doc.documentType] ||
                                      doc.documentType;
                                    const canOpen = Boolean(doc.id || isExternalHttpUrl(doc.fileUrl));
                                    return (
                                      <Button
                                        key={docId}
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={!canOpen || busyDocId === doc.id}
                                        onClick={() => {
                                          if (canOpen) {
                                            void handleOpenDocument(
                                              member.patientId,
                                              doc.id || '',
                                              docName,
                                              doc.fileUrl
                                            );
                                          }
                                        }}
                                        className="h-8 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-primary/40 hover:text-primary"
                                      >
                                        <Download className="mr-1.5 size-3.5" />
                                        <span>{docName}</span>
                                        <span className="ml-1 text-[10px] text-slate-400">
                                          ({docTypeLabel})
                                        </span>
                                      </Button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
