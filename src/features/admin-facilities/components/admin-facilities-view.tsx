'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Mail,
  PauseCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  facilitiesApi,
  type AdminFacilityItem,
  type AdminFacilitySummaryCounts,
} from '@/lib/api/facilities.api';
import { extractErrorMessage } from '@/lib/api';
import { EmptyState, PageHeader } from '@/components/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  CreateFacilityDialog,
  type CreateFacilityFormState,
} from './create-facility-dialog';
import { FacilityTechnicalInfoPopover } from './facility-technical-info-popover';
import {
  FACILITY_DEFAULT_SORT_BY_STATUS,
  FACILITY_PAGE_SIZE,
  FACILITY_SEARCH_DEBOUNCE_MS,
  FACILITY_SEARCH_MAX_LENGTH,
  FACILITY_SORT_OPTIONS,
  FACILITY_STATUS_FILTERS,
  FACILITY_WAITING_ALERT_HOURS,
  cleanFacilityField,
  mapCreateFacilityApiError,
  normalizeFacilityPage,
  normalizeFacilitySearch,
  normalizeFacilitySort,
  normalizeFacilityStatus,
  validateCreateFacilityField,
  validateCreateFacilityForm,
  type CreateFacilityField,
  type FacilityOnboardingStatus,
  type FacilitySortOption,
} from '../constants/facility-validation';

const EMPTY_FORM: CreateFacilityFormState = {
  facilityName: '',
  representativeName: '',
  email: '',
  phone: '',
  address: '',
};

const EMPTY_COUNTS: AdminFacilitySummaryCounts = {
  all: 0,
  legalSubmitted: 0,
  pendingLegal: 0,
  active: 0,
  rejected: 0,
  suspended: 0,
};

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const VN_TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** `dd/MM/yyyy` theo Asia/Ho_Chi_Minh; rơi về "Chưa rõ" nếu giá trị không hợp lệ. */
function formatDateVN(value?: string | null): string {
  if (!value) return 'Chưa rõ';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa rõ';
  return VN_DATE_FORMATTER.format(date);
}

/** `HH:mm` theo Asia/Ho_Chi_Minh (mốc "Cập nhật lúc"). */
function formatTimeVN(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const formatted = VN_TIME_FORMATTER.format(date);
  return formatted.startsWith('24:') ? `00:${formatted.slice(3)}` : formatted;
}

function hoursSince(value?: string | null): number | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return (Date.now() - date.getTime()) / 3_600_000;
}

const STATUS_BADGE_STYLES: Record<
  Exclude<FacilityOnboardingStatus, 'ALL'>,
  { label: string; className: string; Icon: typeof Clock }
> = {
  LEGAL_SUBMITTED: {
    label: 'Chờ duyệt hồ sơ',
    className: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    Icon: Clock,
  },
  PENDING_LEGAL: {
    label: 'Chờ nộp hồ sơ',
    className: 'border-sky-200 bg-sky-50 text-sky-800',
    Icon: AlertCircle,
  },
  ACTIVE: {
    label: 'Đang hoạt động',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Từ chối / Cần bổ sung',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
    Icon: XCircle,
  },
  SUSPENDED: {
    label: 'Tạm khóa / Đình chỉ',
    className: 'border-red-200 bg-red-50 text-red-800',
    Icon: PauseCircle,
  },
};

/** BR-LIST-01: nhãn tiếng Việt thuần kèm biểu tượng vector (không chỉ dựa vào màu). */
function FacilityStatusBadge({
  status,
}: {
  status: AdminFacilityItem['onboardingStatus'];
}) {
  const config = STATUS_BADGE_STYLES[status];
  const Icon = config.Icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        config.className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {config.label}
    </span>
  );
}

/** BR-LIST-02 / VAL-PROGRESS-FE-01..03 / DEC-06: nội dung cột Tiến độ / Ghi chú. */
function FacilityProgressNote({ facility }: { facility: AdminFacilityItem }) {
  if (facility.onboardingStatus === 'LEGAL_SUBMITTED') {
    const submittedAt = facility.legalSubmittedAt ?? null;
    const hours = hoursSince(submittedAt);
    const isOverdue =
      hours !== null && hours >= FACILITY_WAITING_ALERT_HOURS;

    let waitingLabel = 'Chưa rõ ngày nộp';
    if (hours !== null) {
      if (hours < 1) {
        waitingLabel = 'Chờ hôm nay';
      } else if (hours < 24) {
        waitingLabel = `Chờ ${Math.floor(hours)} giờ`;
      } else {
        waitingLabel = `Chờ ${Math.floor(hours / 24)} ngày`;
      }
    }

    return (
      <div className="space-y-0.5 text-[11px] tabular-nums">
        <div className="font-medium text-slate-700">
          Nộp {submittedAt ? formatDateVN(submittedAt) : 'Chưa rõ ngày nộp'}
        </div>
        <div
          className={cn(
            'inline-flex items-center gap-1',
            isOverdue ? 'font-semibold text-amber-700' : 'text-slate-500',
          )}
        >
          {waitingLabel}
          {isOverdue && (
            <span
              title={`Đã chờ từ ${FACILITY_WAITING_ALERT_HOURS} giờ trở lên`}
              aria-label="Cảnh báo chờ duyệt quá hạn"
            >
              (!)
            </span>
          )}
        </div>
      </div>
    );
  }

  if (facility.onboardingStatus === 'REJECTED') {
    const reason =
      facility.legalRejectionReason && facility.legalRejectionReason.trim()
        ? facility.legalRejectionReason.trim()
        : 'Chưa ghi chú';
    return (
      <p
        className="line-clamp-2 max-w-[240px] text-[11px] text-slate-600"
        title={reason}
      >
        <span className="font-medium text-rose-700">Lý do:</span> {reason}
      </p>
    );
  }

  return (
    <div className="text-[11px] text-slate-600 tabular-nums">
      Đăng ký {formatDateVN(facility.createdAt)}
    </div>
  );
}

function AdminFacilitiesViewInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname() || '/admin/facilities';

  // VAL-STATUSFILTER-FE-01 / VAL-SORT-FE-01 / VAL-PAGE-FE-01: đọc URL an toàn.
  const onboardingStatus = normalizeFacilityStatus(
    searchParams?.get('onboardingStatus'),
  );
  const sort = normalizeFacilitySort(searchParams?.get('sort'), onboardingStatus);
  const page = normalizeFacilityPage(searchParams?.get('page'));
  const search = normalizeFacilitySearch(searchParams?.get('search'));

  const [items, setItems] = useState<AdminFacilityItem[]>([]);
  const [summaryCounts, setSummaryCounts] =
    useState<AdminFacilitySummaryCounts>(EMPTY_COUNTS);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: FACILITY_PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState(search);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] =
    useState<CreateFacilityFormState>(EMPTY_FORM);
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [createGlobalError, setCreateGlobalError] = useState<string | null>(null);
  const [isCreatingFacility, setIsCreatingFacility] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  // Giữ ô tìm kiếm đồng bộ khi URL đổi (back/forward, Xóa bộ lọc).
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  // BR-FILTER-03: đồng bộ query string, luôn đặt page = 1 khi đổi bộ lọc/từ khóa.
  const pushQuery = useCallback(
    (next: {
      onboardingStatus: FacilityOnboardingStatus;
      sort: FacilitySortOption;
      search: string;
      page: number;
    }) => {
      const params = new URLSearchParams();
      params.set('onboardingStatus', next.onboardingStatus);
      if (next.search) params.set('search', next.search);
      params.set('sort', next.sort);
      params.set('page', String(next.page));
      params.set('limit', String(FACILITY_PAGE_SIZE));
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router],
  );

  const fetchFacilities = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await facilitiesApi.getAdminFacilitiesPaged({
        onboardingStatus,
        sort,
        page,
        limit: FACILITY_PAGE_SIZE,
        ...(search ? { search } : {}),
      });
      if (requestIdRef.current !== requestId) return;
      setItems(res.data);
      setSummaryCounts(res.summaryCounts);
      setPagination(res.pagination);
      setLastUpdatedAt(res.fetchedAt);
    } catch (err) {
      if (requestIdRef.current !== requestId) return;
      setLoadError(
        extractErrorMessage(
          err,
          'Không thể tải danh sách Cơ sở Y tế từ máy chủ.',
        ),
      );
      setItems([]);
    } finally {
      if (requestIdRef.current === requestId) setIsLoading(false);
    }
  }, [onboardingStatus, sort, page, search]);

  useEffect(() => {
    void fetchFacilities();
  }, [fetchFacilities]);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  const handleStatusChange = (value: FacilityOnboardingStatus) => {
    pushQuery({
      onboardingStatus: value,
      // BR-FILTER-02: người dùng chưa tự đổi sort → áp mặc định theo trạng thái.
      sort: FACILITY_DEFAULT_SORT_BY_STATUS[value],
      search,
      page: 1,
    });
  };

  const handleSortChange = (value: string) => {
    pushQuery({
      onboardingStatus,
      sort: value as FacilitySortOption,
      search,
      page: 1,
    });
  };

  const commitSearch = (value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const next = normalizeFacilitySearch(value).trim();
    if (next === search) return;
    pushQuery({ onboardingStatus, sort, search: next, page: 1 });
  };

  const handleSearchInput = (value: string) => {
    const clipped = value.slice(0, FACILITY_SEARCH_MAX_LENGTH);
    setSearchInput(clipped);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(
      () => commitSearch(clipped),
      FACILITY_SEARCH_DEBOUNCE_MS,
    );
  };

  const handleClearSearch = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSearchInput('');
    pushQuery({ onboardingStatus, sort, search: '', page: 1 });
    searchInputRef.current?.focus();
  };

  const handleClearFilters = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSearchInput('');
    pushQuery({
      onboardingStatus: 'ALL',
      sort: 'NEWEST',
      search: '',
      page: 1,
    });
  };

  const handleViewAllFacilities = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSearchInput('');
    pushQuery({
      onboardingStatus: 'ALL',
      sort: 'NEWEST',
      search: '',
      page: 1,
    });
  };

  const handlePageChange = (nextPage: number) => {
    pushQuery({ onboardingStatus, sort, search, page: nextPage });
  };

  // ---------------------------------------------------------------- Create CSYT
  const openCreateModal = () => {
    // BR-CREATE-04: mỗi lần mở modal sinh Idempotency-Key mới.
    idempotencyKeyRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `facility-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setCreateForm(EMPTY_FORM);
    setCreateErrors({});
    setCreateGlobalError(null);
    setShowCreateModal(true);
  };

  const handleChangeField = (field: CreateFacilityField, value: string) => {
    setCreateForm((prev) => ({ ...prev, [field]: value }));
    // C3: chỉ validate lại ngay khi gõ nếu ô đó đã từng lỗi.
    if (createErrors[field]) {
      const message = validateCreateFacilityField(field, value);
      setCreateErrors((prev) => {
        const next = { ...prev };
        if (message) next[field] = message;
        else delete next[field];
        return next;
      });
    }
  };

  const handleBlurField = (field: CreateFacilityField) => {
    const cleaned = cleanFacilityField(field, createForm[field] ?? '');
    setCreateForm((prev) => ({ ...prev, [field]: cleaned }));
    const message = validateCreateFacilityField(field, cleaned);
    setCreateErrors((prev) => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  };

  const handleCreateFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    const fieldErrors = validateCreateFacilityForm(createForm);
    if (Object.keys(fieldErrors).length > 0) {
      setCreateErrors(fieldErrors);
      setCreateGlobalError(null);
      return;
    }

    setCreateErrors({});
    setCreateGlobalError(null);
    setIsCreatingFacility(true);
    try {
      const created = await facilitiesApi.createFacilityByAdmin(
        {
          facilityName: cleanFacilityField(
            'facilityName',
            createForm.facilityName,
          ),
          representativeName: cleanFacilityField(
            'representativeName',
            createForm.representativeName,
          ),
          email: cleanFacilityField('email', createForm.email),
          phone: cleanFacilityField('phone', createForm.phone),
          ...(cleanFacilityField('address', createForm.address)
            ? { address: cleanFacilityField('address', createForm.address) }
            : {}),
        },
        { idempotencyKey: idempotencyKeyRef.current ?? undefined },
      );

      setShowCreateModal(false);
      setCreateForm(EMPTY_FORM);
      setCreateErrors({});
      setCreateGlobalError(null);

      if (created.emailDeliveryStatus === 'FAILED') {
        // DEC-08: tạo thành công nhưng chưa gửi được email mật khẩu.
        toast.warning(
          `Đã tạo tài khoản Cơ sở Y tế "${created.facilityName}", nhưng chưa gửi được email mật khẩu tới ${created.email}. Vui lòng kiểm tra cấu hình email hoặc gửi lại sau.`,
        );
      } else {
        toast.success(
          `Đã khởi tạo tài khoản Cơ sở Y tế "${created.facilityName}". Mật khẩu ngẫu nhiên đã được gửi tới email ${created.email}.`,
        );
      }

      await fetchFacilities();
    } catch (err) {
      // BR-CREATE-03: giữ nguyên dữ liệu đã nhập, không đóng modal.
      const mapped = mapCreateFacilityApiError(err);
      setCreateErrors(mapped.fieldErrors as Record<string, string>);
      setCreateGlobalError(mapped.globalMessage);
    } finally {
      setIsCreatingFacility(false);
    }
  };

  // ---------------------------------------------------------------- Derived UI
  const filterOptions = useMemo(
    () =>
      FACILITY_STATUS_FILTERS.map((option) => ({
        ...option,
        count: summaryCounts[option.countKey] ?? 0,
      })),
    [summaryCounts],
  );

  const activeStatusLabel =
    filterOptions.find((option) => option.value === onboardingStatus)?.label ??
    'Tất cả';
  const hasActiveFilter = onboardingStatus !== 'ALL' || search.trim() !== '';

  const showInboxZero =
    !isLoading &&
    items.length === 0 &&
    summaryCounts.all > 0 &&
    onboardingStatus === 'LEGAL_SUBMITTED' &&
    search === '';
  const showSystemEmpty =
    !isLoading && items.length === 0 && summaryCounts.all === 0;
  const showNoMatch =
    !isLoading &&
    items.length === 0 &&
    summaryCounts.all > 0 &&
    !showInboxZero;

  const from = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const to = Math.min(pagination.page * pagination.limit, pagination.total);

  const tableSkeleton = (
    <div className="hidden md:block" role="status" aria-label="Đang tải danh sách cơ sở y tế">
      <div className="divide-y divide-slate-100">
        {[0, 1, 2].map((row) => (
          <div key={row} className="grid grid-cols-5 gap-4 px-4 py-4">
            {[0, 1, 2, 3, 4].map((col) => (
              <div
                key={col}
                className="h-4 animate-pulse rounded bg-slate-200/80"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );

  const mobileSkeleton = (
    <div className="space-y-3 p-4 md:hidden" role="status" aria-label="Đang tải danh sách cơ sở y tế">
      {[0, 1, 2].map((card) => (
        <div key={card} className="space-y-2 rounded-xl border border-slate-200 p-3">
          <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200/80" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200/70" />
          <div className="h-3 w-3/4 animate-pulse rounded bg-slate-200/70" />
          <div className="h-9 w-full animate-pulse rounded-lg bg-slate-200/60" />
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-full bg-[#f8fafc] font-sans text-slate-900 antialiased">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* ------------------------------------------------------------------ HEADER */}
        <PageHeader
          breadcrumbs={[
            { label: 'Quản trị hệ thống', href: '/admin' },
            { label: 'Quản trị & Thẩm định Cơ sở Y tế' },
          ]}
          title="Quản trị & Thẩm định Cơ sở Y tế"
          actions={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                type="button"
                size="sm"
                onClick={openCreateModal}
                className="order-2 w-full cursor-pointer rounded-xl text-xs font-bold shadow-xs sm:order-none sm:w-auto"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sm:hidden">+ Tạo Cơ sở Y tế mới</span>
                <span className="hidden sm:inline">Tạo CSYT</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void fetchFacilities()}
                disabled={isLoading}
                aria-label="Làm mới danh sách"
                className="order-1 w-full cursor-pointer rounded-xl bg-white text-xs font-semibold shadow-xs sm:order-none sm:w-auto"
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5 text-slate-500', isLoading && 'animate-spin')}
                  aria-hidden="true"
                />
                <span className="ml-1.5">
                  {isLoading ? 'Đang tải…' : 'Làm mới'}
                </span>
              </Button>
              <span className="order-0 text-[11px] text-slate-500 tabular-nums sm:order-none">
                {lastUpdatedAt
                  ? `Cập nhật lúc ${formatTimeVN(lastUpdatedAt)}`
                  : 'Chưa cập nhật'}
              </span>
            </div>
          }
        />

        {/* ------------------------------------------------------------- ERROR ALERT */}
        {loadError && (
          <Alert
            variant="destructive"
            className="rounded-2xl border-rose-200 bg-rose-50 text-rose-900"
          >
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Không thể tải danh sách Cơ sở Y tế từ máy chủ.
              </span>
              <Button
                type="button"
                size="xs"
                variant="destructive"
                onClick={() => void fetchFacilities()}
                className="cursor-pointer rounded-lg text-xs font-semibold"
              >
                Thử lại
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* -------------------------------------------------- FILTER-SEARCH (BR-FILTER-01..03) */}
        <Card className="rounded-2xl border-slate-200/90 py-3.5 shadow-xs">
          <CardContent className="space-y-3 px-4">
            <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5">
              {filterOptions.map((option) => {
                const isActive = onboardingStatus === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleStatusChange(option.value)}
                    className={cn(
                      'inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40',
                      isActive
                        ? 'bg-primary text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900',
                    )}
                  >
                    <span>{option.label}</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                        isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-600',
                      )}
                    >
                      {option.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:max-w-md">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  ref={searchInputRef}
                  type="text"
                  value={searchInput}
                  maxLength={FACILITY_SEARCH_MAX_LENGTH}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitSearch(searchInput);
                    }
                  }}
                  aria-label="Tìm kiếm cơ sở y tế"
                  placeholder="Tìm tên CSYT, đại diện, email, SĐT..."
                  className="h-9 rounded-xl bg-slate-50/70 pl-9 pr-8 text-xs focus-visible:bg-white"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <Select value={sort} onValueChange={handleSortChange}>
                <SelectTrigger
                  aria-label="Sắp xếp danh sách cơ sở y tế"
                  className="h-9 w-full cursor-pointer rounded-xl border-slate-200 bg-white text-xs sm:w-56"
                >
                  <SelectValue placeholder="Sắp xếp" />
                </SelectTrigger>
                <SelectContent>
                  {FACILITY_SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {hasActiveFilter && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                <span>
                  Đang lọc: <strong className="font-semibold">{activeStatusLabel}</strong>{' '}
                  ({pagination.total} kết quả)
                  {search.trim() ? ` cho "${search.trim()}"` : ''}
                </span>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="cursor-pointer rounded-md px-1 py-0.5 font-semibold text-primary underline underline-offset-2 hover:text-primary/80"
                >
                  Xóa bộ lọc
                </button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ------------------------------------------------------- FACILITY-LIST (ST-LIST-01) */}
        {isLoading ? (
          <Card className="overflow-hidden rounded-2xl border-slate-200/90 py-0 shadow-xs">
            {tableSkeleton}
            {mobileSkeleton}
          </Card>
        ) : showSystemEmpty ? (
          <EmptyState
            icon="local_hospital"
            title="Chưa có Cơ sở Y tế nào trên hệ thống"
            description="Khởi tạo tài khoản Cơ sở Y tế đầu tiên để bắt đầu quy trình B2B."
            action={
              <Button
                type="button"
                size="sm"
                onClick={openCreateModal}
                className="min-h-11 cursor-pointer rounded-xl text-xs font-bold"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                + Tạo Cơ sở Y tế mới
              </Button>
            }
          />
        ) : showInboxZero ? (
          <EmptyState
            icon="check_circle"
            title="Đã xử lý hết hồ sơ chờ thẩm định"
            description="Hiện không có Cơ sở Y tế nào đang chờ duyệt hồ sơ pháp lý."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleViewAllFacilities}
                className="min-h-11 cursor-pointer rounded-xl text-xs font-semibold"
              >
                Xem tất cả cơ sở
              </Button>
            }
          />
        ) : showNoMatch ? (
          <EmptyState
            icon="search_off"
            title={
              search.trim()
                ? `Không tìm thấy Cơ sở Y tế phù hợp với "${search.trim()}"`
                : 'Không tìm thấy Cơ sở Y tế phù hợp với bộ lọc'
            }
            description="Thử đổi từ khóa hoặc xóa bộ lọc trạng thái hiện đang áp dụng."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClearFilters}
                className="min-h-11 cursor-pointer rounded-xl text-xs font-semibold"
              >
                Xóa bộ lọc
              </Button>
            }
          />
        ) : (
          <Card className="overflow-hidden rounded-2xl border-slate-200/90 py-0 gap-0 shadow-xs">
            {/* Desktop table: 5 cột theo đúng mockup */}
            <div className="hidden md:block">
              <Table className="text-xs sm:text-sm">
                <TableHeader>
                  <TableRow className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-600 hover:bg-slate-50/90">
                    <TableHead className="px-4 py-3.5 text-slate-600">Cơ sở Y tế</TableHead>
                    <TableHead className="px-4 py-3.5 text-slate-600">Đại diện &amp; Liên hệ</TableHead>
                    <TableHead className="px-4 py-3.5 text-slate-600">Trạng thái</TableHead>
                    <TableHead className="px-4 py-3.5 text-slate-600">Tiến độ / Ghi chú</TableHead>
                    <TableHead className="px-4 py-3.5 text-right text-slate-600">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100 text-slate-700">
                  {items.map((fac) => (
                    <TableRow key={fac.id} className="transition-colors hover:bg-slate-50/70">
                      <TableCell className="max-w-[290px] px-4 py-3.5 whitespace-normal">
                        <div className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-primary"
                            aria-hidden="true"
                          >
                            <Building2 className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div
                              className="truncate text-xs font-bold text-slate-900 sm:text-sm"
                              title={fac.facilityName}
                            >
                              {fac.facilityName}
                            </div>
                            <div
                              className="mt-0.5 truncate text-[11px] text-slate-500"
                              title={fac.address}
                            >
                              {fac.address || 'Chưa cập nhật địa chỉ'}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="max-w-[260px] px-4 py-3.5 whitespace-normal">
                        <div className="truncate text-xs font-semibold text-slate-800 sm:text-sm">
                          {fac.representativeName}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Phone className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                            <span>{fac.phone || 'Chưa cập nhật'}</span>
                          </span>
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <Mail className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                            <span className="truncate" title={fac.email}>
                              {fac.email || 'Chưa cập nhật'}
                            </span>
                          </span>
                        </div>
                      </TableCell>

                      <TableCell className="px-4 py-3.5 whitespace-nowrap">
                        <FacilityStatusBadge status={fac.onboardingStatus} />
                      </TableCell>

                      <TableCell className="px-4 py-3.5 whitespace-normal">
                        <FacilityProgressNote facility={fac} />
                      </TableCell>

                      <TableCell className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {fac.onboardingStatus === 'LEGAL_SUBMITTED' ? (
                            <Button
                              asChild
                              size="xs"
                              className="h-8 rounded-lg px-3 text-xs font-semibold"
                            >
                              <Link href={`/admin/facilities/${fac.id}`}>
                                Thẩm định
                              </Link>
                            </Button>
                          ) : (
                            <Button
                              asChild
                              size="xs"
                              variant="secondary"
                              className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Link href={`/admin/facilities/${fac.id}`}>
                                Xem hồ sơ
                              </Link>
                            </Button>
                          )}
                          <FacilityTechnicalInfoPopover
                            facilityId={fac.id}
                            createdAt={fac.createdAt}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile stacked cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {items.map((fac) => (
                <div key={fac.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm leading-snug font-bold text-slate-900">
                        {fac.facilityName}
                      </h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                        {fac.address || 'Chưa cập nhật địa chỉ'}
                      </p>
                    </div>
                    <FacilityTechnicalInfoPopover
                      facilityId={fac.id}
                      createdAt={fac.createdAt}
                    />
                  </div>

                  <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <span>{fac.representativeName}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        {fac.phone || 'Chưa cập nhật'}
                      </span>
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <Mail className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                        <span className="truncate">{fac.email || 'Chưa cập nhật'}</span>
                      </span>
                    </div>
                    <FacilityProgressNote facility={fac} />
                  </div>

                  <div className="space-y-2 pt-0.5">
                    <FacilityStatusBadge status={fac.onboardingStatus} />
                    {fac.onboardingStatus === 'LEGAL_SUBMITTED' ? (
                      <Button
                        asChild
                        size="sm"
                        className="min-h-11 w-full rounded-lg text-xs font-semibold"
                      >
                        <Link href={`/admin/facilities/${fac.id}`}>
                          Thẩm định hồ sơ
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        asChild
                        variant="secondary"
                        size="sm"
                        className="min-h-11 w-full rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Link href={`/admin/facilities/${fac.id}`}>Xem hồ sơ</Link>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Server-side pagination */}
            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3.5 sm:flex-row">
              <div className="text-xs text-slate-500 tabular-nums">
                <span className="hidden sm:inline">
                  Hiển thị {from}–{to} trên tổng số {pagination.total} cơ sở
                </span>
                <span className="sm:hidden">
                  Hiển thị {from}–{to} / {pagination.total}
                </span>
              </div>
              <Pagination
                currentPage={pagination.page}
                totalPages={Math.max(1, pagination.totalPages)}
                onPageChange={handlePageChange}
              />
            </div>
          </Card>
        )}

        <CreateFacilityDialog
          open={showCreateModal}
          onOpenChange={(open) => {
            if (!open && isCreatingFacility) return;
            setShowCreateModal(open);
            if (!open) {
              setCreateErrors({});
              setCreateGlobalError(null);
            }
          }}
          form={createForm}
          setForm={setCreateForm}
          errors={createErrors}
          globalError={createGlobalError}
          isSubmitting={isCreatingFacility}
          onSubmit={handleCreateFacility}
          onBlurField={handleBlurField}
          onChangeField={handleChangeField}
        />
      </div>
    </div>
  );
}

/**
 * `useSearchParams` yêu cầu Suspense boundary để route vẫn prerender được
 * (Next.js App Router) — bọc ngoài để không chặn Server Component.
 */
export function AdminFacilitiesView() {
  return (
    <Suspense fallback={null}>
      <AdminFacilitiesViewInner />
    </Suspense>
  );
}
