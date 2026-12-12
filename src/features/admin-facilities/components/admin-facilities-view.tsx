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
  FileCheck2,
  Mail,
  MoreVertical,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  facilitiesApi,
  type AdminFacilityItem,
  type AdminFacilitySummaryCounts,
  type FacilityTierCatalogItem,
} from '@/lib/api/facilities.api';
import { adminApi } from '@/lib/api/admin.api';
import { extractErrorMessage } from '@/lib/api';
import { EmptyState, PageHeader } from '@/components/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import {
  FacilityActionModals,
  type FacilityRowActionMode,
  type FacilityRowActionState,
} from './facility-action-modals';
import { getB2bContractSummary } from './facility-quick-view-sheet';
import {
  FACILITY_DEFAULT_SORT_BY_STATUS,
  FACILITY_PAGE_SIZE,
  FACILITY_SEARCH_DEBOUNCE_MS,
  FACILITY_SEARCH_MAX_LENGTH,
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
  facilityTierId: '',
  representativeName: '',
  email: '',
  phone: '',
  provinceName: '',
  wardName: '',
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

/** `dd/MM/yyyy` theo Asia/Ho_Chi_Minh; rơi về "Chưa rõ" nếu giá trị không hợp lệ. */
function formatDateVN(value?: string | null): string {
  if (!value) return 'Chưa rõ';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa rõ';
  return VN_DATE_FORMATTER.format(date);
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
    label: 'Đang hoạt động chính thức',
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
  hasActiveStaffingContract,
}: {
  status: AdminFacilityItem['onboardingStatus'];
  hasActiveStaffingContract?: boolean;
}) {
  const config =
    status === 'ACTIVE' && !hasActiveStaffingContract
      ? {
          label: 'Đã duyệt pháp lý — Chờ hợp đồng',
          className: 'border-sky-200 bg-sky-50 text-sky-800',
          Icon: Clock,
        }
      : STATUS_BADGE_STYLES[status];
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

  if (facility.onboardingStatus === 'ACTIVE') {
    const b2b = getB2bContractSummary(facility);
    return (
      <div className="space-y-1 text-[11px]">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap',
            b2b.className,
          )}
        >
          <FileCheck2 className="h-3 w-3 shrink-0" aria-hidden="true" />
          {b2b.label}
        </span>
        <div className="text-slate-500 tabular-nums">
          Đăng ký {formatDateVN(facility.createdAt)}
        </div>
      </div>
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
  const [tierCatalog, setTierCatalog] = useState<FacilityTierCatalogItem[]>([]);
  const [isLoadingTiers, setIsLoadingTiers] = useState(false);
  const [tiersLoadError, setTiersLoadError] = useState<string | null>(null);
  const [failedEmailFacility, setFailedEmailFacility] =
    useState<AdminFacilityItem | null>(null);
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);
  const [rowActionState, setRowActionState] =
    useState<FacilityRowActionState | null>(null);
  const [isRowActionSubmitting, setIsRowActionSubmitting] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const defaultTierId = useMemo(
    () =>
      tierCatalog.find((t) => t.code === 'CLINIC_STANDARD')?.id ??
      tierCatalog[0]?.id ??
      '',
    [tierCatalog],
  );

  const isCreateFormDirty = useMemo(
    () =>
      createForm.facilityName !== '' ||
      createForm.representativeName !== '' ||
      createForm.email !== '' ||
      createForm.phone !== '' ||
      createForm.provinceName !== '' ||
      createForm.wardName !== '' ||
      createForm.address !== '' ||
      (defaultTierId !== '' &&
        createForm.facilityTierId !== '' &&
        createForm.facilityTierId !== defaultTierId),
    [createForm, defaultTierId],
  );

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
      sort: FACILITY_DEFAULT_SORT_BY_STATUS[value],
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
  const loadFacilityTiers = useCallback(async () => {
    setIsLoadingTiers(true);
    setTiersLoadError(null);
    try {
      const catalog = await facilitiesApi.getFacilityTiers();
      setTierCatalog(catalog);
      const fallbackId =
        catalog.find((t) => t.code === 'CLINIC_STANDARD')?.id ??
        catalog[0]?.id ??
        '';
      setCreateForm((prev) =>
        prev.facilityTierId ? prev : { ...prev, facilityTierId: fallbackId },
      );
    } catch (err) {
      setTiersLoadError(
        extractErrorMessage(err) || 'Không tải được danh mục Hạng Cơ sở Y tế.',
      );
    } finally {
      setIsLoadingTiers(false);
    }
  }, []);

  const openCreateModal = () => {
    // BR-CREATE-03: mỗi lần mở modal sinh Idempotency-Key mới.
    idempotencyKeyRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `facility-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setCreateForm({ ...EMPTY_FORM, facilityTierId: defaultTierId });
    setCreateErrors({});
    setCreateGlobalError(null);
    setFailedEmailFacility(null);
    setResendError(null);
    setShowCreateModal(true);
    if (tierCatalog.length === 0) {
      void loadFacilityTiers();
    }
  };

  const handleChangeField = (field: CreateFacilityField, value: string) => {
    const nextValue =
      field === 'phone'
        ? value.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '')
        : field === 'representativeName'
          ? value
              .replace(/[^\p{L}\p{M}\s'.-]/gu, '')
              .replace(/\s{2,}/g, ' ')
          : value;
    setCreateForm((prev) => ({ ...prev, [field]: nextValue }));
    // C3: chỉ validate lại ngay khi gõ nếu ô đó đã từng lỗi.
    if (createErrors[field]) {
      const message = validateCreateFacilityField(field, nextValue);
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
          facilityTierId: cleanFacilityField(
            'facilityTierId',
            createForm.facilityTierId,
          ),
          representativeName: cleanFacilityField(
            'representativeName',
            createForm.representativeName,
          ),
          email: cleanFacilityField('email', createForm.email),
          phone: cleanFacilityField('phone', createForm.phone),
          provinceName: cleanFacilityField('provinceName', createForm.provinceName),
          wardName: cleanFacilityField('wardName', createForm.wardName),
          address: cleanFacilityField('address', createForm.address),
        },
        { idempotencyKey: idempotencyKeyRef.current ?? undefined },
      );

      setCreateErrors({});
      setCreateGlobalError(null);

      if (created.emailDeliveryStatus === 'FAILED') {
        // DEC-02 / BR-RESEND-01: giữ modal chuyển sang màn cảnh báo & nút gửi lại email.
        setCreateForm({ ...EMPTY_FORM, facilityTierId: defaultTierId });
        setFailedEmailFacility(created);
        setResendError(null);
        toast.warning(
          `Đã tạo tài khoản Cơ sở Y tế "${created.facilityName}", nhưng chưa gửi được email mật khẩu tới ${created.email}.`,
        );
      } else {
        setShowCreateModal(false);
        setCreateForm({ ...EMPTY_FORM, facilityTierId: defaultTierId });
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

  const handleResendCredentials = async () => {
    if (!failedEmailFacility) return;
    setIsResendingEmail(true);
    setResendError(null);
    try {
      const res = await facilitiesApi.resendFacilityCredentials(
        failedEmailFacility.id,
      );
      if (res.emailDeliveryStatus === 'SENT') {
        toast.success(
          `Đã gửi lại thông tin đăng nhập tới email ${failedEmailFacility.email}.`,
        );
        setFailedEmailFacility(null);
        setShowCreateModal(false);
      } else {
        setResendError(
          'Vẫn chưa gửi được email. Vui lòng kiểm tra cấu hình SMTP và thử lại.',
        );
      }
    } catch (err) {
      setResendError(
        extractErrorMessage(err) ||
          'Không thể gửi lại email thông tin đăng nhập. Vui lòng thử lại.',
      );
    } finally {
      setIsResendingEmail(false);
    }
  };

  const handleConfirmRowAction = async ({
    mode,
    facility,
    reason,
  }: {
    mode: FacilityRowActionMode;
    facility: AdminFacilityItem;
    reason: string;
  }) => {
    setIsRowActionSubmitting(true);
    try {
      if (mode === 'REJECT') {
        await facilitiesApi.verifyLegal(facility.id, {
          approved: false,
          rejectionReason: reason,
        });
        toast.success(`Đã từ chối / yêu cầu bổ sung hồ sơ "${facility.facilityName}".`);
      } else if (mode === 'SUSPEND') {
        if (!facility.userId) {
          throw new Error('Không tìm thấy tài khoản người dùng của cơ sở y tế.');
        }
        await adminApi.changeUserStatus(facility.userId, 'SUSPENDED', reason);
        toast.success(`Đã tạm ngưng hoạt động "${facility.facilityName}".`);
      } else if (mode === 'RESTORE') {
        if (!facility.userId) {
          throw new Error('Không tìm thấy tài khoản người dùng của cơ sở y tế.');
        }
        await adminApi.changeUserStatus(
          facility.userId,
          'ACTIVE',
          'Quản trị viên mở lại hoạt động cơ sở y tế',
        );
        toast.success(`Đã mở lại hoạt động "${facility.facilityName}".`);
      } else if (mode === 'DELETE') {
        await facilitiesApi.deleteFacility(facility.id, reason);
        toast.success(`Đã hủy và xóa tài khoản "${facility.facilityName}".`);
      }
      setRowActionState(null);
      await fetchFacilities();
    } catch (err) {
      toast.error(
        extractErrorMessage(err) || 'Không thể thực hiện thao tác. Vui lòng thử lại.',
      );
    } finally {
      setIsRowActionSubmitting(false);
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

        {/* -------------------------------------------------- FILTER-SEARCH (Search + 1 Status Dropdown) */}
        <Card className="rounded-2xl border-slate-200/90 py-3 shadow-xs">
          <CardContent className="flex flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between">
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

            <Select
              value={onboardingStatus}
              onValueChange={(value) =>
                handleStatusChange(value as FacilityOnboardingStatus)
              }
            >
              <SelectTrigger
                aria-label="Lọc theo trạng thái cơ sở y tế"
                className="h-9 w-full shrink-0 cursor-pointer rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700 tabular-nums sm:w-64"
              >
                <SelectValue placeholder="Chọn trạng thái" />
              </SelectTrigger>
              <SelectContent align="end">
                {filterOptions.map((option) => (
                  <SelectItem
                    key={option.value}
                    value={option.value}
                    className="text-xs font-medium tabular-nums"
                  >
                    {option.label} ({option.count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
                    <TableHead className="h-auto whitespace-nowrap px-4 py-3.5 text-slate-600">Cơ sở Y tế</TableHead>
                    <TableHead className="h-auto whitespace-nowrap px-4 py-3.5 text-slate-600">Đại diện &amp; Liên hệ</TableHead>
                    <TableHead className="h-auto whitespace-nowrap px-4 py-3.5 text-slate-600">Trạng thái</TableHead>
                    <TableHead className="h-auto whitespace-nowrap px-4 py-3.5 text-slate-600">Tiến độ / Ghi chú</TableHead>
                    <TableHead className="h-auto w-[1%] whitespace-nowrap px-4 py-3.5 text-right text-slate-600">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100 text-slate-700">
                  {items.map((fac) => (
                    <TableRow key={fac.id} className="transition-colors hover:bg-slate-50/70">
                      <TableCell className="px-4 py-3.5 whitespace-normal">
                        <div className="flex max-w-[190px] items-start gap-2.5 2xl:max-w-[260px]">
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

                      <TableCell className="px-4 py-3.5 whitespace-normal">
                        <div className="max-w-[185px] 2xl:max-w-[240px]">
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
                        </div>
                      </TableCell>

                      <TableCell className="px-4 py-3.5 whitespace-nowrap">
                        <FacilityStatusBadge status={fac.onboardingStatus} hasActiveStaffingContract={fac.hasActiveStaffingContract} />
                      </TableCell>

                      <TableCell className="max-w-[260px] px-4 py-3.5 whitespace-normal">
                        <FacilityProgressNote facility={fac} />
                      </TableCell>

                      <TableCell className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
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

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Thao tác khác cho ${fac.facilityName}`}
                                className="h-8 w-8 cursor-pointer rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2"
                              >
                                <MoreVertical className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              {fac.onboardingStatus === 'LEGAL_SUBMITTED' && (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    setRowActionState({ mode: 'REJECT', facility: fac })
                                  }
                                  className="text-rose-600 focus:text-rose-700"
                                >
                                  <XCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                                  Từ chối / Yêu cầu bổ sung...
                                </DropdownMenuItem>
                              )}
                              {fac.onboardingStatus === 'ACTIVE' && (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    setRowActionState({ mode: 'SUSPEND', facility: fac })
                                  }
                                  className="text-amber-700 focus:text-amber-800"
                                >
                                  <PauseCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                                  Tạm ngưng hoạt động...
                                </DropdownMenuItem>
                              )}
                              {fac.onboardingStatus === 'SUSPENDED' && (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    setRowActionState({ mode: 'RESTORE', facility: fac })
                                  }
                                  className="text-emerald-700 focus:text-emerald-800"
                                >
                                  <PlayCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                                  Mở lại hoạt động...
                                </DropdownMenuItem>
                              )}
                              {(fac.onboardingStatus === 'PENDING_LEGAL' ||
                                fac.onboardingStatus === 'REJECTED') && (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    setRowActionState({ mode: 'DELETE', facility: fac })
                                  }
                                  className="text-rose-600 focus:text-rose-700"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                                  Hủy / Xóa cơ sở y tế...
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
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
                  <div className="min-w-0">
                    <h3 className="text-sm leading-snug font-bold text-slate-900">
                      {fac.facilityName}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                      {fac.address || 'Chưa cập nhật địa chỉ'}
                    </p>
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
                    <FacilityStatusBadge status={fac.onboardingStatus} hasActiveStaffingContract={fac.hasActiveStaffingContract} />
                    <div className="flex items-center gap-2">
                      {fac.onboardingStatus === 'LEGAL_SUBMITTED' ? (
                        <Button
                          asChild
                          size="sm"
                          className="min-h-11 flex-1 rounded-lg text-xs font-semibold"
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
                          className="min-h-11 flex-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Link href={`/admin/facilities/${fac.id}`}>Xem hồ sơ</Link>
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Thao tác khác cho ${fac.facilityName}`}
                            className="min-h-11 shrink-0 cursor-pointer rounded-lg border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
                          >
                            <MoreVertical className="mr-1 h-4 w-4" aria-hidden="true" />
                            Thao tác
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          {fac.onboardingStatus === 'LEGAL_SUBMITTED' && (
                            <DropdownMenuItem
                              onSelect={() =>
                                setRowActionState({ mode: 'REJECT', facility: fac })
                              }
                              className="text-rose-600 focus:text-rose-700"
                            >
                              Từ chối / Yêu cầu bổ sung...
                            </DropdownMenuItem>
                          )}
                          {fac.onboardingStatus === 'ACTIVE' && (
                            <DropdownMenuItem
                              onSelect={() =>
                                setRowActionState({ mode: 'SUSPEND', facility: fac })
                              }
                              className="text-amber-700 focus:text-amber-800"
                            >
                              Tạm ngưng hoạt động...
                            </DropdownMenuItem>
                          )}
                          {fac.onboardingStatus === 'SUSPENDED' && (
                            <DropdownMenuItem
                              onSelect={() =>
                                setRowActionState({ mode: 'RESTORE', facility: fac })
                              }
                              className="text-emerald-700 focus:text-emerald-800"
                            >
                              Mở lại hoạt động...
                            </DropdownMenuItem>
                          )}
                          {(fac.onboardingStatus === 'PENDING_LEGAL' ||
                            fac.onboardingStatus === 'REJECTED') && (
                            <DropdownMenuItem
                              onSelect={() =>
                                setRowActionState({ mode: 'DELETE', facility: fac })
                              }
                              className="text-rose-600 focus:text-rose-700"
                            >
                              Hủy / Xóa cơ sở y tế...
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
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
            if (!open && (isCreatingFacility || isResendingEmail)) return;
            setShowCreateModal(open);
            if (!open) {
              setCreateForm({ ...EMPTY_FORM, facilityTierId: defaultTierId });
              setCreateErrors({});
              setCreateGlobalError(null);
              setFailedEmailFacility(null);
              setResendError(null);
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
          tierCatalog={tierCatalog}
          isLoadingTiers={isLoadingTiers}
          tiersLoadError={tiersLoadError}
          onRetryLoadTiers={() => void loadFacilityTiers()}
          isDirty={isCreateFormDirty}
          failedEmailFacility={failedEmailFacility}
          isResendingEmail={isResendingEmail}
          resendError={resendError}
          onResendCredentials={() => void handleResendCredentials()}
          onCloseAfterFailedEmail={() => {
            setFailedEmailFacility(null);
            setResendError(null);
            setShowCreateModal(false);
          }}
        />

        <FacilityActionModals
          actionState={rowActionState}
          isSubmitting={isRowActionSubmitting}
          onClose={() => setRowActionState(null)}
          onConfirm={handleConfirmRowAction}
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
