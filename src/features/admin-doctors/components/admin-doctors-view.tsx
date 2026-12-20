'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  FileWarning,
  MoreHorizontal,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react';
import {
  doctorsApi,
  type AdminDoctorsStatusCounts,
  type DoctorCredentialDto,
  type DoctorProfileDto,
} from '@/lib/api/doctors.api';
import { facilitiesApi } from '@/lib/api/facilities.api';
import { CLINICAL_TIER_LABELS } from '@/lib/api/catalogs.api';
import { doctorContinuityApi, extractErrorMessage } from '@/lib/api';

export { CLINICAL_TIER_LABELS };
import { Pagination } from '@/components/ui/pagination';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DashboardPageShell } from '@/components/shared';

type OnboardingStatusFilter =
  | 'FACILITY_VERIFIED'
  | 'ALL'
  | 'PENDING_FACILITY_REVIEW'
  | 'ACTIVE'
  | 'PENDING_SUBMISSION'
  | 'SUSPENDED';

interface DoctorRow {
  id: string;
  doctorName: string;
  specialty: string;
  academicTitle: string | null;
  clinicalTierLabel: string;
  facilityName: string;
  cchnNumber: string;
  credentialsCount: number;
  onboardingStatus: string;
  submittedAtLabel: string | null;
  activePanelCount: number;
  maxPanelCapacity: number;
  remainingSlots: number;
  rejectionReason: string | null;
  acceptingNewContracts?: boolean;
  unavailableReason?: string | null;
}

interface FacilityOption {
  id: string;
  facilityName: string;
}

const OPEN_INCIDENT_STATUSES = new Set([
  'AWAITING_FAMILY_CHOICE',
  'OPEN',
  'PENDING_DOCTOR_ACCEPT',
  'PENDING_FAMILY_CONSENT',
  'ESCALATED_NO_REPLACEMENT',
]);

const ITEMS_PER_PAGE = 10;

const STATUS_FILTER_OPTIONS: Array<{
  key: OnboardingStatusFilter;
  label: string;
  mobileLabel: string;
}> = [
  { key: 'ALL', label: 'Tất cả', mobileLabel: 'Tất cả' },
  {
    key: 'FACILITY_VERIFIED',
    label: 'Chờ Admin duyệt',
    mobileLabel: 'Chờ Admin',
  },
  {
    key: 'PENDING_FACILITY_REVIEW',
    label: 'Chờ CSYT duyệt',
    mobileLabel: 'Chờ CSYT',
  },
  { key: 'ACTIVE', label: 'Đang hoạt động', mobileLabel: 'Hoạt động' },
  {
    key: 'PENDING_SUBMISSION',
    label: 'Chưa nộp hồ sơ',
    mobileLabel: 'Chưa nộp',
  },
  { key: 'SUSPENDED', label: 'Tạm đình chỉ', mobileLabel: 'Tạm đình chỉ' },
];

const EMPTY_COUNTS: AdminDoctorsStatusCounts = {
  ALL: 0,
  FACILITY_VERIFIED: 0,
  PENDING_FACILITY_REVIEW: 0,
  ACTIVE: 0,
  PENDING_SUBMISSION: 0,
  SUSPENDED: 0,
};

function formatRelativeSubmissionTime(raw?: string | null): string | null {
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 0) return date.toLocaleDateString('vi-VN');
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 1) return 'Vừa nộp';
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 30) return `${diffDays} ngày trước`;
  return date.toLocaleDateString('vi-VN');
}

function mapDoctorRow(d: DoctorProfileDto): DoctorRow {
  const creds: DoctorCredentialDto[] = Array.isArray(d.credentials)
    ? d.credentials
    : [];
  const cchn = creds.find(
    (c) => c.credentialType === 'PRACTICE_LICENSE_CCHN',
  );
  const maxPanelCapacity =
    typeof d.maxPanelCapacity === 'number' ? d.maxPanelCapacity : 5;
  const activePanelCount =
    typeof d.activePanelCount === 'number' ? d.activePanelCount : 0;
  const remainingSlots =
    typeof d.remainingSlots === 'number'
      ? d.remainingSlots
      : Math.max(0, maxPanelCapacity - activePanelCount);

  const submittedRaw =
    d.credentialsSubmittedAt ||
    (d as DoctorProfileDto & { updatedAt?: string }).updatedAt ||
    null;

  return {
    id: d.id,
    doctorName: d.doctorName || 'Bác sĩ',
    specialty: d.specialty || 'Chưa cập nhật chuyên khoa',
    academicTitle: d.academicTitle || null,
    clinicalTierLabel:
      (d.clinicalTier && CLINICAL_TIER_LABELS[d.clinicalTier as keyof typeof CLINICAL_TIER_LABELS]) ||
      'Tiêu chuẩn',
    facilityName:
      d.facility?.facilityName || d.facilityName || 'Cơ sở Y tế Đối tác',
    cchnNumber: cchn?.certificateNumber || 'Chưa nộp CCHN',
    credentialsCount: creds.length,
    onboardingStatus: d.onboardingStatus || 'PENDING_SUBMISSION',
    submittedAtLabel: formatRelativeSubmissionTime(submittedRaw),
    activePanelCount,
    maxPanelCapacity,
    remainingSlots,
    rejectionReason: d.rejectionReason || null,
    acceptingNewContracts: d.acceptingNewContracts,
    unavailableReason: d.unavailableReason ?? null,
  };
}

function renderStatusBadge(status: string) {
  switch (status) {
    case 'FACILITY_VERIFIED':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Chờ Admin duyệt Cấp 2</span>
        </span>
      );
    case 'ACTIVE':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Đang hoạt động</span>
        </span>
      );
    case 'PENDING_FACILITY_REVIEW':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Chờ CSYT duyệt Cấp 1</span>
        </span>
      );
    case 'PENDING_SUBMISSION':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
          <FileWarning className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Chưa nộp hồ sơ</span>
        </span>
      );
    case 'SUSPENDED':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Tạm đình chỉ</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
          <span>Chưa xác định</span>
        </span>
      );
  }
}

export function AdminDoctorsView() {
  const [doctors, setDoctors] = useState<DoctorRow[]>([]);
  const [total, setTotal] = useState(0);
  const [statusCounts, setStatusCounts] =
    useState<AdminDoctorsStatusCounts>(EMPTY_COUNTS);
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [openIncidentDoctorIds, setOpenIncidentDoctorIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [reopeningDoctorId, setReopeningDoctorId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | undefined>();

  const [statusFilter, setStatusFilter] =
    useState<OnboardingStatusFilter>('ALL');
  const [facilityId, setFacilityId] = useState('');
  const [facilityPopoverOpen, setFacilityPopoverOpen] = useState(false);
  const [facilitySearch, setFacilitySearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [quotaTarget, setQuotaTarget] = useState<DoctorRow | null>(null);
  const [quotaInput, setQuotaInput] = useState('5');
  const [quotaReason, setQuotaReason] = useState('');
  const [savingQuota, setSavingQuota] = useState(false);

  const [rejectionTarget, setRejectionTarget] = useState<DoctorRow | null>(
    null,
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    async function loadAuxData() {
      try {
        if (typeof facilitiesApi?.getAdminFacilities === 'function') {
          const res = await facilitiesApi.getAdminFacilities({ limit: 50 });
          const list = Array.isArray(res) ? res : res?.data;
          if (active && Array.isArray(list)) {
            setFacilities(
              list.map((f) => ({ id: f.id, facilityName: f.facilityName })),
            );
          }
        }
      } catch {
        // Giữ dropdown trống nếu không tải được danh sách CSYT
      }
    }
    void loadAuxData();
    return () => {
      active = false;
    };
  }, []);

  const fetchDoctors = useCallback(async () => {
    setIsLoading(true);
    setLoadError(undefined);
    try {
      const res = await doctorsApi.getAdminDoctorsPaged({
        page: currentPage,
        limit: ITEMS_PER_PAGE,
        search: debouncedSearch || undefined,
        facilityId: facilityId || undefined,
        onboardingStatus: statusFilter === 'ALL' ? undefined : statusFilter,
      });
      const mapped = (res.items ?? []).map(mapDoctorRow);
      setDoctors(mapped);
      setTotal(res.total ?? mapped.length);
      if (res.statusCounts) {
        setStatusCounts(res.statusCounts);
      }
      if (typeof doctorContinuityApi?.listIncidents === 'function') {
        doctorContinuityApi
          .listIncidents({ limit: 50 })
          .then((incRes) => {
            const ids = new Set<string>(
              (incRes.items ?? [])
                .filter((inc) => OPEN_INCIDENT_STATUSES.has(inc.status))
                .map((inc) => inc.originalDoctorId),
            );
            setOpenIncidentDoctorIds(ids);
          })
          .catch(() => setOpenIncidentDoctorIds(new Set()));
      }
    } catch (err) {
      setLoadError(
        extractErrorMessage(err, 'Không thể tải danh sách bác sĩ.'),
      );
      setDoctors([]);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, debouncedSearch, facilityId, statusFilter]);

  useEffect(() => {
    void fetchDoctors();
  }, [fetchDoctors]);

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    Boolean(facilityId) ||
    statusFilter !== 'ALL';

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setFacilityId('');
    setStatusFilter('ALL');
    setCurrentPage(1);
  };

  const handleReopenAvailability = async (doctorId: string) => {
    setReopeningDoctorId(doctorId);
    try {
      await doctorContinuityApi.updateDoctorAvailability(doctorId, {
        acceptingNewContracts: true,
        reason: 'Admin mở lại quyền nhận hợp đồng mới',
      });
      toast.success('Đã mở lại quyền nhận hợp đồng mới cho bác sĩ.');
      await fetchDoctors();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể mở lại quyền nhận hợp đồng mới.'));
    } finally {
      setReopeningDoctorId(null);
    }
  };

  const handleOpenQuotaModal = (doc: DoctorRow) => {
    setOpenMenuId(null);
    setQuotaTarget(doc);
    setQuotaInput(String(Math.min(10, Math.max(1, doc.maxPanelCapacity))));
    setQuotaReason('');
  };

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotaTarget) return;
    const parsed = Number(quotaInput);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10) {
      toast.error('Hạn mức hộ gia đình phải là số nguyên từ 1 đến 10.');
      return;
    }
    if (quotaReason.trim().length < 5) {
      toast.error('Vui lòng nhập lý do điều chỉnh (tối thiểu 5 ký tự).');
      return;
    }
    setSavingQuota(true);
    try {
      await doctorsApi.updateDoctorPanelCapacity(quotaTarget.id, {
        maxPanelCapacity: parsed,
        reason: quotaReason.trim(),
      });
      toast.success(
        `Đã cập nhật hạn mức của ${quotaTarget.doctorName} thành ${parsed} hộ.`,
      );
      setQuotaTarget(null);
      await fetchDoctors();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể cập nhật hạn mức bác sĩ.'),
      );
    } finally {
      setSavingQuota(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));
  const rangeStart = total === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(total, currentPage * ITEMS_PER_PAGE);
  const selectedFacilityName = facilities.find(
    (f) => f.id === facilityId,
  )?.facilityName;
  const filteredFacilityOptions = facilities.filter((f) =>
    f.facilityName
      .toLowerCase()
      .includes(facilitySearch.trim().toLowerCase()),
  );

  const isCleanPendingQueue =
    !isLoading &&
    !loadError &&
    doctors.length === 0 &&
    statusFilter === 'FACILITY_VERIFIED' &&
    !debouncedSearch &&
    !facilityId;

  return (
    <DashboardPageShell containerClassName="pb-16 space-y-6">
      {/* Header */}
      <header className="border-b border-slate-200 pb-5">
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Thẩm định Hồ sơ Bác sĩ
          </h1>
          <p className="text-sm text-slate-600">
            Quản lý danh sách bác sĩ và ưu tiên hậu kiểm hồ sơ đã qua Cơ sở Y tế xác nhận.
          </p>
        </div>
      </header>

      {/* Bộ lọc 5 trạng thái + Tất cả (IA-01) & Tìm kiếm + Lọc CSYT (IA-02) */}
      <section
        aria-label="Bộ lọc và tìm kiếm hồ sơ bác sĩ"
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <div
          role="group"
          aria-label="Lọc theo trạng thái thẩm định"
          className="flex flex-wrap items-center gap-2.5"
        >
          {STATUS_FILTER_OPTIONS.map((opt) => {
            const isSelected = statusFilter === opt.key;
            const count = statusCounts[opt.key] ?? 0;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setStatusFilter(opt.key);
                  setCurrentPage(1);
                }}
                className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-primary bg-primary text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="hidden sm:inline">{opt.label}</span>
                <span className="sm:hidden">{opt.mobileLabel}</span>
                <span
                  className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Tìm theo tên bác sĩ hoặc số CCHN"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm theo tên bác sĩ, số CCHN..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="sm:w-72">
            <Popover
              open={facilityPopoverOpen}
              onOpenChange={(open) => {
                setFacilityPopoverOpen(open);
                if (!open) setFacilitySearch('');
              }}
            >
              <PopoverTrigger asChild>
                <button
                  type="button"
                  role="combobox"
                  aria-label="Lọc theo Cơ sở Y tế"
                  aria-expanded={facilityPopoverOpen}
                  className="inline-flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    <Building2
                      className="h-3.5 w-3.5 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {selectedFacilityName || 'Cơ sở Y tế: Tất cả CSYT'}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                      facilityPopoverOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-[var(--radix-popover-trigger-width)] min-w-[280px] max-w-[92vw] rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
              >
                <div className="relative mb-2">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    aria-label="Tìm nhanh Cơ sở Y tế"
                    value={facilitySearch}
                    onChange={(e) => setFacilitySearch(e.target.value)}
                    placeholder="Tìm nhanh Cơ sở Y tế..."
                    className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  {facilitySearch && (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa tìm CSYT"
                      onClick={() => setFacilitySearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div
                  role="listbox"
                  aria-label="Danh sách Cơ sở Y tế"
                  className="max-h-64 space-y-0.5 overflow-y-auto pr-0.5"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={facilityId === ''}
                    onClick={() => {
                      setFacilityId('');
                      setCurrentPage(1);
                      setFacilityPopoverOpen(false);
                    }}
                    className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                      facilityId === ''
                        ? 'bg-primary/10 font-semibold text-primary'
                        : 'text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Check
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        facilityId === '' ? 'opacity-100' : 'opacity-0'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">Tất cả Cơ sở Y tế</span>
                  </button>

                  {filteredFacilityOptions.length === 0 ? (
                    <p className="px-2.5 py-4 text-center text-xs text-slate-500">
                      Không tìm thấy cơ sở y tế phù hợp.
                    </p>
                  ) : (
                    filteredFacilityOptions.map((fac) => {
                      const isSelected = facilityId === fac.id;
                      return (
                        <button
                          key={fac.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setFacilityId(fac.id);
                            setCurrentPage(1);
                            setFacilityPopoverOpen(false);
                          }}
                          className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-primary/10 font-semibold text-primary'
                              : 'text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <Check
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              isSelected ? 'opacity-100' : 'opacity-0'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
                            {fac.facilityName}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Xóa lọc</span>
            </button>
          )}
        </div>

        <p className="text-xs font-medium text-slate-600 tabular-nums">
          Hiển thị {total} hồ sơ khớp bộ lọc
        </p>
      </section>

      {/* Danh sách hồ sơ bác sĩ + 4 trạng thái hệ thống (IA-03, IA-04, IA-05, IA-06, IA-07) */}
      <section
        aria-label="Danh sách hồ sơ bác sĩ"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        {isLoading ? (
          <div className="space-y-3 p-6" role="status" aria-live="polite">
            <p className="text-xs font-medium text-slate-600">
              Đang tải danh sách bác sĩ...
            </p>
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="h-14 w-full animate-pulse rounded-lg bg-slate-100"
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center gap-3 p-10 text-center"
          >
            <AlertCircle
              className="h-8 w-8 text-rose-600"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Không thể tải danh sách bác sĩ
              </p>
              <p className="text-xs text-slate-600">{loadError}</p>
            </div>
            <button
              type="button"
              onClick={() => void fetchDoctors()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Thử tải lại</span>
            </button>
          </div>
        ) : isCleanPendingQueue ? (
          <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
            <CheckCircle2
              className="h-8 w-8 text-emerald-600"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Đã xử lý hết hồ sơ chờ duyệt
              </p>
              <p className="text-xs text-slate-600">
                Hiện không còn hồ sơ nào ở trạng thái Chờ Admin duyệt Cấp 2.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setCurrentPage(1);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <span>Xem tất cả bác sĩ</span>
            </button>
          </div>
        ) : doctors.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
            <Search className="h-8 w-8 text-slate-400" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Không tìm thấy hồ sơ bác sĩ nào
              </p>
              <p className="text-xs text-slate-600">
                {[
                  debouncedSearch ? `Từ khóa: "${debouncedSearch}"` : null,
                  selectedFacilityName
                    ? `CSYT: ${selectedFacilityName}`
                    : null,
                  statusFilter !== 'ALL'
                    ? `Trạng thái: ${
                        STATUS_FILTER_OPTIONS.find((o) => o.key === statusFilter)
                          ?.label
                      }`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Không có dữ liệu phù hợp'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <span>Xóa toàn bộ bộ lọc</span>
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table (1280px–1440px) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-semibold">
                    <th className="px-4 py-3">Bác sĩ &amp; Chuyên môn</th>
                    <th className="px-4 py-3">Cơ sở Y tế</th>
                    <th className="px-4 py-3">Chứng chỉ (CCHN)</th>
                    <th className="px-4 py-3">Trạng thái &amp; Thời gian</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {doctors.map((doc) => (
                    <tr
                      key={doc.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3.5 align-top">
                        <div className="text-sm font-semibold text-slate-900">
                          {doc.academicTitle
                            ? `${doc.academicTitle} ${doc.doctorName}`
                            : doc.doctorName}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {doc.specialty}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          Hạng: {doc.clinicalTierLabel}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="inline-flex items-start gap-1.5 font-medium text-slate-800">
                          <Building2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                          <span>{doc.facilityName}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-slate-900 tabular-nums">
                          {doc.cchnNumber}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
                          {doc.credentialsCount === 3
                            ? 'Đủ 3/3 chứng chỉ'
                            : `${doc.credentialsCount}/3 chứng chỉ`}
                        </div>
                        {doc.onboardingStatus === 'ACTIVE' && (
                          <div className="mt-0.5 text-xs font-medium text-slate-700 tabular-nums">
                            Suất hộ: {doc.activePanelCount}/{doc.maxPanelCapacity}
                          </div>
                        )}
                        {doc.rejectionReason && (
                          <button
                            type="button"
                            onClick={() => setRejectionTarget(doc)}
                            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                          >
                            <span>Xem lý do trả lại</span>
                          </button>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <div>{renderStatusBadge(doc.onboardingStatus)}</div>
                        {doc.onboardingStatus === 'ACTIVE' &&
                          doc.acceptingNewContracts === false && (
                            <div className="mt-1 space-y-0.5">
                              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                Tạm ngưng nhận HĐ
                              </span>
                              {doc.unavailableReason && (
                                <div className="max-w-[200px] whitespace-normal text-[11px] text-slate-600 line-clamp-2">
                                  Lý do: {doc.unavailableReason}
                                </div>
                              )}
                            </div>
                          )}
                        <div className="mt-1 text-xs text-slate-600">
                          {doc.submittedAtLabel
                            ? `Cập nhật: ${doc.submittedAtLabel}`
                            : 'Chưa ghi nhận thời gian'}
                        </div>
                        {doc.onboardingStatus === 'ACTIVE' && (
                          <div className="mt-1 text-xs text-slate-600 tabular-nums">
                            {doc.remainingSlots > 0
                              ? `Còn ${doc.remainingSlots} suất`
                              : 'Đã đầy suất'}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                        <div className="relative inline-flex items-center gap-2">
                          {doc.onboardingStatus === 'ACTIVE' &&
                            doc.acceptingNewContracts === false && (
                              <button
                                type="button"
                                disabled={
                                  reopeningDoctorId === doc.id ||
                                  openIncidentDoctorIds.has(doc.id)
                                }
                                title={
                                  openIncidentDoctorIds.has(doc.id)
                                    ? 'Bác sĩ đang có sự cố hợp đồng chưa xử lý xong'
                                    : 'Mở lại quyền nhận hợp đồng mới'
                                }
                                onClick={() => handleReopenAvailability(doc.id)}
                                data-testid={`btn-admin-reopen-availability-${doc.id}`}
                                className="inline-flex h-9 items-center rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Mở nhận HĐ
                              </button>
                            )}
                          <Link
                            href={`/admin/doctors/${doc.id}`}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                              doc.onboardingStatus === 'FACILITY_VERIFIED'
                                ? 'bg-amber-600 text-white hover:bg-amber-700'
                                : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <Eye
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>
                              {doc.onboardingStatus === 'FACILITY_VERIFIED'
                                ? 'Hậu kiểm & Duyệt'
                                : 'Xem hồ sơ'}
                            </span>
                          </Link>

                          <button
                            type="button"
                            aria-label={`Thao tác khác cho ${doc.doctorName}`}
                            aria-expanded={openMenuId === doc.id}
                            onClick={() =>
                              setOpenMenuId((prev) =>
                                prev === doc.id ? null : doc.id,
                              )
                            }
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <MoreHorizontal
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          </button>

                          {openMenuId === doc.id && (
                            <div
                              role="menu"
                              className="absolute right-0 top-9 z-20 w-56 rounded-lg border border-slate-200 bg-white p-1 shadow-md text-left"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleOpenQuotaModal(doc)}
                                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                              >
                                <SlidersHorizontal
                                  className="h-3.5 w-3.5 text-slate-600"
                                  aria-hidden="true"
                                />
                                <span>Điều chỉnh hạn mức hộ gia đình</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards (375px) */}
            <div className="divide-y divide-slate-200 md:hidden">
              {doctors.map((doc) => (
                <article key={doc.id} className="space-y-3 p-4">
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold text-slate-900">
                      {doc.academicTitle
                        ? `${doc.academicTitle} ${doc.doctorName}`
                        : doc.doctorName}
                    </h2>
                    <p className="text-xs text-slate-600">
                      {doc.specialty} · Hạng: {doc.clinicalTierLabel}
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      {renderStatusBadge(doc.onboardingStatus)}
                      {doc.onboardingStatus === 'ACTIVE' &&
                        doc.acceptingNewContracts === false && (
                          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Tạm ngưng nhận HĐ
                          </span>
                        )}
                      {doc.onboardingStatus === 'ACTIVE' && (
                        <span className="text-xs font-medium text-slate-700 tabular-nums">
                          Suất hộ: {doc.activePanelCount}/{doc.maxPanelCapacity}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-700">
                    <p>
                      <span className="font-semibold">CSYT:</span>{' '}
                      {doc.facilityName}
                    </p>
                    <p className="tabular-nums">
                      <span className="font-semibold">CCHN:</span>{' '}
                      {doc.cchnNumber} (
                      {doc.credentialsCount === 3
                        ? 'Đủ 3/3 chứng chỉ'
                        : `${doc.credentialsCount}/3 chứng chỉ`}
                      )
                    </p>
                    {doc.submittedAtLabel && (
                      <p>
                        <span className="font-semibold">Nộp hồ sơ:</span>{' '}
                        {doc.submittedAtLabel}
                      </p>
                    )}
                    {doc.rejectionReason && (
                      <button
                        type="button"
                        onClick={() => setRejectionTarget(doc)}
                        className="font-semibold text-[#0284C7] hover:underline cursor-pointer"
                      >
                        Xem lý do trả lại
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    {doc.onboardingStatus === 'ACTIVE' &&
                      doc.acceptingNewContracts === false && (
                        <button
                          type="button"
                          disabled={
                            reopeningDoctorId === doc.id ||
                            openIncidentDoctorIds.has(doc.id)
                          }
                          title={
                            openIncidentDoctorIds.has(doc.id)
                              ? 'Bác sĩ đang có sự cố hợp đồng chưa xử lý xong'
                              : 'Mở lại quyền nhận hợp đồng mới'
                          }
                          onClick={() => handleReopenAvailability(doc.id)}
                          data-testid={`btn-admin-reopen-availability-mobile-${doc.id}`}
                          className="inline-flex items-center rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Mở nhận HĐ
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => handleOpenQuotaModal(doc)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <SlidersHorizontal
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>Điều chỉnh hạn mức</span>
                    </button>
                    <Link
                      href={`/admin/doctors/${doc.id}`}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                        doc.onboardingStatus === 'FACILITY_VERIFIED'
                          ? 'bg-amber-600 text-white hover:bg-amber-700'
                          : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {doc.onboardingStatus === 'FACILITY_VERIFIED'
                          ? 'Hậu kiểm & Duyệt'
                          : 'Xem hồ sơ'}
                      </span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            {/* Phân trang phía máy chủ (IA-07) */}
            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row">
              <p className="text-xs text-slate-600 tabular-nums">
                Đang xem {rangeStart}-{rangeEnd} trên tổng số {total} bác sĩ
              </p>
              {totalPages > 1 && (
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={(page) => setCurrentPage(page)}
                />
              )}
            </div>
          </>
        )}
      </section>

      {/* P2 Dialog: Điều chỉnh hạn mức hộ gia đình (IA-08) */}
      <Dialog
        open={quotaTarget !== null}
        onOpenChange={(open) => {
          if (!open) setQuotaTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Điều chỉnh hạn mức hộ gia đình</DialogTitle>
            <DialogDescription>
              {quotaTarget
                ? `Bác sĩ: ${quotaTarget.doctorName} (đang phụ trách ${quotaTarget.activePanelCount} hộ)`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveQuota(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="quota-max-panel-input"
                className="text-xs font-semibold text-slate-800"
              >
                Hạn mức tối đa mới (1 - 10 hộ) *
              </label>
              <input
                id="quota-max-panel-input"
                type="number"
                min={1}
                max={10}
                value={quotaInput}
                onChange={(e) => setQuotaInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="quota-reason-input"
                className="text-xs font-semibold text-slate-800"
              >
                Lý do điều chỉnh (tối thiểu 5 ký tự - lưu vết kiểm toán) *
              </label>
              <textarea
                id="quota-reason-input"
                rows={3}
                value={quotaReason}
                onChange={(e) => setQuotaReason(e.target.value)}
                placeholder="Nhập lý do Admin điều chỉnh hạn mức..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
                required
              />
            </div>
            <DialogFooter>
              <button
                type="button"
                onClick={() => setQuotaTarget(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingQuota}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
              >
                {savingQuota ? 'Đang lưu...' : 'Lưu hạn mức'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* P2 Dialog: Xem nhanh lý do từ chối gần nhất (IA-09) */}
      <Dialog
        open={rejectionTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRejectionTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Lý do từ chối gần nhất</DialogTitle>
            <DialogDescription>
              {rejectionTarget ? `Bác sĩ: ${rejectionTarget.doctorName}` : ''}
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-800">
            {rejectionTarget?.rejectionReason}
          </p>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setRejectionTarget(null)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
            {rejectionTarget && (
              <Link
                href={`/admin/doctors/${rejectionTarget.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90"
              >
                <span>Mở hồ sơ</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardPageShell>
  );
}
