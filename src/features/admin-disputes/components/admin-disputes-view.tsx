'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpDown,
  Building2,
  ClipboardList,
  Clock,
  Gavel,
  LifeBuoy,
  MessageSquare,
  MessageSquareMore,
  Paperclip,
  PlayCircle,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Stethoscope,
  UsersRound,
} from 'lucide-react';
import { PageHeader } from '@/components/shared';
import { AdminPageNavigation } from '@/components/shared/admin-page-navigation';
import { DualLaneReconciliationTable } from './dual-lane-reconciliation-table';
import { ComplaintDialog } from './complaint-dialog';
import { ComplaintSupportCaseList } from './complaint-support-case-list';
import { TechnicalIssuesPanel } from './technical-issues-panel';
import { AdminEncounterDetailDialog } from '@/features/admin-telehealth/components/admin-encounter-detail-dialog';
import {
  telehealthApi,
  type AdminEncounterDetailDto,
  type EncounterStatus,
  type TelehealthEncounterItem,
} from '@/lib/api/telehealth.api';
import { FacilityB2bComplaintModal } from './facility-b2b-complaint-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  adminApi,
  complaintSortLabel,
  complaintStatusLabel,
  type AdminComplaint,
  type ComplaintSenderRole,
  type ComplaintSortOption,
  type ComplaintStatus,
} from '@/lib/api/admin.api';
import {
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_OUTCOME_DESCRIPTIONS,
  getComplaintStatusVisual,
  isFacilityB2bComplaint,
} from '@/lib/complaint-labels';
import { useAdminQuery } from '@/hooks/use-admin-query';
import type { EncounterItem } from '@/lib/api/encounters.api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export const outcomeDescriptions = COMPLAINT_OUTCOME_DESCRIPTIONS;
const categoryLabels = COMPLAINT_CATEGORY_LABELS;

const senderTabs = [
  { role: 'FAMILY_REP', label: 'Gia đình', icon: UsersRound },
  { role: 'DOCTOR', label: 'Bác sĩ', icon: Stethoscope },
  { role: 'HEALTHCARE_FACILITY', label: 'Cơ sở y tế', icon: Building2 },
] as const;

function getComplaintVisualTone(
  item: Pick<AdminComplaint, 'status' | 'facilityReviewedAt' | 'complainantUser' | 'b2bContractId'>,
  _isFacilityView = false,
) {
  return getComplaintStatusVisual(item.status);
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

/**
 * Mở thẳng hồ sơ phản ánh khi vào từ thông báo: /admin/disputes?complaintId=... hoặc /facility/complaints?complaintId=...
 */
function ComplaintDeepLink({
  facility = false,
  onChange,
}: {
  facility?: boolean;
  onChange: () => void;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const complaintId = searchParams?.get('complaintId')?.trim() || '';

  const { data, error } = useAdminQuery(
    useCallback(
      () => (complaintId ? adminApi.complaint(complaintId) : Promise.resolve(null)),
      [complaintId]
    )
  );

  // CSYT: link cũ /facility/complaints?complaintId=... chuyển sang trang chi tiết riêng.
  useEffect(() => {
    if (facility && complaintId) {
      router.replace(`/facility/complaints/${encodeURIComponent(complaintId)}`);
    }
  }, [facility, complaintId, router]);

  if (!complaintId || facility) return null;

  const close = () => {
    const next = new URLSearchParams(searchParams?.toString());
    next.delete('complaintId');
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
      >
        <span>Không mở được hồ sơ phản ánh từ thông báo: {error}</span>
        <Button type="button" variant="outline" size="sm" onClick={close} className="bg-white">
          Đóng
        </Button>
      </div>
    );
  }
  if (!data) return null;

  return (
    <ComplaintDialog
      key={data.id}
      item={data}
      facility={facility}
      close={close}
      onChange={onChange}
    />
  );
}

const VALID_DISPUTE_TABS = new Set([
  'FAMILY_REP',
  'DOCTOR',
  'HEALTHCARE_FACILITY',
  'SUPPORT_CASES',
  'DUAL_LANE',
  'TECHNICAL_ISSUES',
]);

const ENCOUNTER_STATUS_BADGE_MAP: Record<string, { label: string; className: string }> = {
  REQUESTED: { label: 'Chờ xác nhận', className: 'border-purple-200 bg-purple-50 text-purple-800' },
  PROPOSED: { label: 'Đang đề xuất', className: 'border-purple-200 bg-purple-50 text-purple-800' },
  CONFIRMED: { label: 'Đã xác nhận', className: 'border-blue-200 bg-blue-50 text-blue-800' },
  ON_THE_WAY: { label: 'Bác sĩ đang đến', className: 'border-sky-200 bg-sky-50 text-sky-800' },
  ARRIVED: { label: 'Bác sĩ đã đến', className: 'border-sky-200 bg-sky-50 text-sky-800' },
  IN_PROGRESS: { label: 'Đang khám', className: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  WRAP_UP: { label: 'Hoàn thiện hồ sơ', className: 'border-indigo-200 bg-indigo-50 text-indigo-800' },
  COMPLETED: { label: 'Đã hoàn thành', className: 'border-slate-200 bg-slate-100 text-slate-700' },
  RESCHEDULE_REQUESTED: { label: 'Yêu cầu dời lịch', className: 'border-amber-300 bg-amber-50 text-amber-800' },
  CANCELLED: { label: 'Đã hủy', className: 'border-rose-200 bg-rose-50 text-rose-800' },
  NO_SHOW: { label: 'Vắng mặt', className: 'border-rose-200 bg-rose-50 text-rose-800' },
};

function renderEncounterStatusBadge(status: EncounterStatus) {
  const meta = ENCOUNTER_STATUS_BADGE_MAP[status] ?? {
    label: status,
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  };
  return (
    <Badge variant="outline" className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', meta.className)}>
      {meta.label}
    </Badge>
  );
}

function DisputesTabsFromQuery({
  listVersion,
  activeTab,
  onTabChange,
  onInspectDispute,
  onViewDetail,
}: {
  listVersion: number;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onInspectDispute: (encounter: EncounterItem) => void;
  onViewDetail: (encounter: EncounterItem) => void;
}) {
  const searchParams = useSearchParams();
  const tabParam = searchParams?.get('tab')?.trim() || '';
  const supportCaseId = searchParams?.get('supportCaseId')?.trim() || null;
  const issueId = searchParams?.get('issueId')?.trim() || null;

  useEffect(() => {
    if (VALID_DISPUTE_TABS.has(tabParam)) {
      onTabChange(tabParam);
    } else if (supportCaseId) {
      onTabChange('SUPPORT_CASES');
    } else if (issueId) {
      onTabChange('TECHNICAL_ISSUES');
    }
  }, [tabParam, supportCaseId, issueId, onTabChange]);

  return (
    <Tabs key={listVersion} value={activeTab} onValueChange={onTabChange} className="min-w-0 gap-5">
      <TabsList
        aria-label="Người gửi phản ánh"
        className="grid w-full max-w-6xl grid-cols-2 items-stretch gap-2 rounded-2xl border border-slate-200 bg-white p-2 group-data-[orientation=horizontal]/tabs:h-auto shadow-xs sm:grid-cols-3 2xl:grid-cols-6"
      >
        {senderTabs.map(({ role, label, icon: Icon }) => (
          <TabsTrigger
            key={role}
            value={role}
            className="h-auto min-h-11 justify-center gap-2 whitespace-normal rounded-xl border border-transparent bg-slate-50 px-3 py-2 text-center text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-xs cursor-pointer"
          >
            <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </TabsTrigger>
        ))}
        <TabsTrigger
          value="SUPPORT_CASES"
          className="h-auto min-h-11 justify-center gap-2 whitespace-normal rounded-xl border border-transparent bg-slate-50 px-3 py-2 text-center text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-xs cursor-pointer"
        >
          <MessageSquareMore aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>Xem xét lại &amp; Câu hỏi</span>
        </TabsTrigger>
        <TabsTrigger
          value="DUAL_LANE"
          className="h-auto min-h-11 justify-center gap-2 whitespace-normal rounded-xl border border-transparent bg-slate-50 px-3 py-2 text-center text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-xs cursor-pointer"
        >
          <Scale aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>Đối soát ca khám</span>
        </TabsTrigger>
        <TabsTrigger
          value="TECHNICAL_ISSUES"
          className="h-auto min-h-11 justify-center gap-2 whitespace-normal rounded-xl border border-transparent bg-slate-50 px-3 py-2 text-center text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-xs cursor-pointer"
        >
          <LifeBuoy aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>Lỗi kỹ thuật</span>
        </TabsTrigger>
      </TabsList>
      {senderTabs.map(({ role, label }) => (
        <TabsContent key={role} value={role}>
          <ComplaintList sender={role} senderLabel={label} />
        </TabsContent>
      ))}
      <TabsContent value="SUPPORT_CASES">
        <ComplaintSupportCaseList initialSupportCaseId={supportCaseId} />
      </TabsContent>
      <TabsContent value="TECHNICAL_ISSUES">
        <TechnicalIssuesPanel initialIssueId={issueId} />
      </TabsContent>
      <TabsContent value="DUAL_LANE">
        <DualLaneReconciliationTable
          onInspectDispute={onInspectDispute}
          onViewDetail={onViewDetail}
        />
      </TabsContent>
    </Tabs>
  );
}

function FacilityComplaintsWorkspace() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams?.get('tab')?.trim().toUpperCase() || '';
  const initialB2bContractId = searchParams?.get('b2bContractId')?.trim() || '';
  const [facilityTab, setFacilityTab] = useState<'B2B' | 'SERVICE'>(
    initialTabParam === 'B2B' || Boolean(initialB2bContractId) ? 'B2B' : 'SERVICE',
  );
  const [showB2bModal, setShowB2bModal] = useState(Boolean(initialB2bContractId));
  const [b2bListVersion, setB2bListVersion] = useState(0);

  return (
    <>
      <PageHeader
        title="Phản ánh của Cơ Sở Y Tế"
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setFacilityTab('B2B');
              setShowB2bModal(true);
            }}
            className="cursor-pointer rounded-xl text-xs font-semibold shadow-xs"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            <span>Gửi phản ánh</span>
          </Button>
        }
      />

      <ComplaintDeepLink facility onChange={() => setB2bListVersion((v) => v + 1)} />

      <Tabs
        value={facilityTab}
        onValueChange={(v) => setFacilityTab(v as 'B2B' | 'SERVICE')}
        className="min-w-0 gap-4"
      >
        <TabsList
          aria-label="Phân loại phản ánh cơ sở y tế"
          className="inline-flex w-fit items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 group-data-[orientation=horizontal]/tabs:h-auto"
        >
          <TabsTrigger
            value="SERVICE"
            className="h-9 cursor-pointer gap-2 rounded-lg px-4 text-sm font-medium text-slate-600 data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-xs"
          >
            <ClipboardList aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Phản ánh của gia đình về bác sĩ</span>
          </TabsTrigger>
          <TabsTrigger
            value="B2B"
            className="h-9 cursor-pointer gap-2 rounded-lg px-4 text-sm font-medium text-slate-600 data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-xs"
          >
            <Building2 aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Phản ánh với nền tảng</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="B2B">
          <ComplaintList
            key={`b2b-${b2bListVersion}`}
            facility
            facilityMode="B2B"
            sender="HEALTHCARE_FACILITY"
          />
        </TabsContent>
        <TabsContent value="SERVICE">
          <ComplaintList key={`service-${b2bListVersion}`} facility facilityMode="SERVICE" />
        </TabsContent>
      </Tabs>

      <FacilityB2bComplaintModal
        open={showB2bModal}
        onOpenChange={setShowB2bModal}
        defaultB2bContractId={initialB2bContractId || undefined}
        onSubmitted={() => {
          setFacilityTab('B2B');
          setB2bListVersion((v) => v + 1);
        }}
      />
    </>
  );
}

export function AdminDisputesView({ facility = false }: { facility?: boolean } = {}) {
  // Đổi khóa để tải lại danh sách sau khi xử lý hồ sơ mở từ thông báo hoặc bảng đối soát.
  const [listVersion, setListVersion] = useState(0);
  const [activeTab, setActiveTab] = useState('FAMILY_REP');
  const [inspectedComplaint, setInspectedComplaint] = useState<AdminComplaint | null>(null);
  const [selectedEncounter, setSelectedEncounter] = useState<TelehealthEncounterItem | null>(null);
  const [isEncounterDetailOpen, setIsEncounterDetailOpen] = useState(false);
  const [encounterDetailData, setEncounterDetailData] = useState<AdminEncounterDetailDto | null>(null);
  const [isEncounterDetailLoading, setIsEncounterDetailLoading] = useState(false);
  const [encounterDetailError, setEncounterDetailError] = useState<string | null>(null);

  const loadEncounterDetail = useCallback(async (encounterId: string) => {
    setIsEncounterDetailLoading(true);
    setEncounterDetailError(null);
    try {
      const detail = await telehealthApi.getAdminEncounterDetail(encounterId);
      setEncounterDetailData(detail);
    } catch (error: unknown) {
      setEncounterDetailError(
        extractErrorMessage(error, 'Không thể tải thông tin chi tiết ca khám.'),
      );
    } finally {
      setIsEncounterDetailLoading(false);
    }
  }, []);

  const handleViewEncounterDetail = useCallback(
    (encounter: EncounterItem) => {
      setSelectedEncounter(encounter as unknown as TelehealthEncounterItem);
      setEncounterDetailData(null);
      setEncounterDetailError(null);
      setIsEncounterDetailOpen(true);
      void loadEncounterDetail(encounter.id);
    },
    [loadEncounterDetail],
  );

  const handleCopyMeetingLink = useCallback((url?: string | null) => {
    if (!url) {
      toast.error('Chưa có liên kết phòng khám');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url).then(
        () => toast.success('Đã sao chép liên kết phòng khám'),
        () => toast.error('Không thể sao chép liên kết'),
      );
    } else {
      toast.info(`Liên kết phòng: ${url}`);
    }
  }, []);

  const handleInspectDispute = useCallback(async (encounter: EncounterItem) => {
    try {
      const page1 = await adminApi.complaints({
        page: 1,
        complainantRole: 'FAMILY_REP',
      });
      const matched = page1.items.find((c) => c.encounterId === encounter.id);
      if (matched) {
        setInspectedComplaint(matched);
        return;
      }
      setActiveTab('FAMILY_REP');
      toast.error('Chưa tìm thấy hồ sơ phản ánh khớp ca khám ở trang đầu; đã chuyển sang danh sách phản ánh Gia đình.');
    } catch (error: unknown) {
      setActiveTab('FAMILY_REP');
      toast.error(
        extractErrorMessage(error, 'Không tải được hồ sơ phản ánh của ca khám này.'),
      );
    }
  }, []);
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 font-sans antialiased text-slate-900">
      {facility ? (
        <Suspense fallback={null}>
          <FacilityComplaintsWorkspace />
        </Suspense>
      ) : (
        <>
          {/* Header */}
          <PageHeader
            breadcrumbs={[
              { label: 'Quản trị hệ thống', href: '/admin' },
              { label: 'Xử lý phản ánh' },
            ]}
            title="Xử lý phản ánh"
          />

          <Suspense fallback={null}>
            <ComplaintDeepLink onChange={() => setListVersion((v) => v + 1)} />
          </Suspense>

          {/* Tabs Gia đình / Bác sĩ / Xem xét lại & Câu hỏi / Đối soát ca khám 2 làn */}
          <Suspense fallback={null}>
            <DisputesTabsFromQuery
              listVersion={listVersion}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onInspectDispute={handleInspectDispute}
              onViewDetail={handleViewEncounterDetail}
            />
          </Suspense>

          <AdminEncounterDetailDialog
            open={isEncounterDetailOpen}
            onOpenChange={setIsEncounterDetailOpen}
            encounter={selectedEncounter}
            detail={encounterDetailData}
            isLoading={isEncounterDetailLoading}
            error={encounterDetailError}
            onRetry={() => {
              if (selectedEncounter) {
                void loadEncounterDetail(selectedEncounter.id);
              }
            }}
            onCopyMeetingLink={handleCopyMeetingLink}
            renderStatusBadge={renderEncounterStatusBadge}
            viewerRole={facility ? 'HEALTHCARE_FACILITY' : 'ADMIN'}
            onRecovered={() => {
              if (selectedEncounter) {
                void loadEncounterDetail(selectedEncounter.id);
              }
              setListVersion((v) => v + 1);
            }}
          />

          {inspectedComplaint && (
            <ComplaintDialog
              key={inspectedComplaint.id}
              item={inspectedComplaint}
              facility={false}
              close={() => setInspectedComplaint(null)}
              onChange={() => {
                setInspectedComplaint(null);
                setListVersion((v) => v + 1);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

function ComplaintList({
  facility = false,
  facilityMode = 'SERVICE',
  sender,
  senderLabel,
}: {
  facility?: boolean;
  facilityMode?: 'B2B' | 'SERVICE';
  sender?: ComplaintSenderRole;
  senderLabel?: string;
}) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ComplaintStatus | ''>('');
  const [sort, setSort] = useState<ComplaintSortOption>('newest');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const router = useRouter();
  const [selected, setSelected] = useState<AdminComplaint | null>(null);

  // CSYT xem / viết biên bản xác minh ở trang riêng thay vì popup.
  useEffect(() => {
    if (facility && selected) {
      router.push(`/facility/complaints/${encodeURIComponent(selected.id)}`);
      setSelected(null);
    }
  }, [facility, selected, router]);

  const { data, error, loading, refresh } = useAdminQuery(
    useCallback(() => {
      const filters = {
        page,
        limit: 10,
        status: status || undefined,
        ...(sort !== 'newest' ? { sort } : {}),
        ...(appliedSearch ? { q: appliedSearch } : {}),
      };
      return facility
        ? adminApi.facilityComplaints({
            ...filters,
            ...(sender ? { complainantRole: sender } : {}),
          })
        : adminApi.complaints({ ...filters, complainantRole: sender });
    }, [appliedSearch, facility, page, sender, sort, status])
  );

  const visibleItems = (data?.items ?? []).filter((item) => {
    if (!facility) return true;
    const b2b = isFacilityB2bComplaint(item);
    return facilityMode === 'B2B' ? b2b : !b2b;
  });

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setAppliedSearch(searchInput.trim());
          setPage(1);
        }}
        className="relative flex items-center"
      >
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400"
        />
        <input
          type="search"
          aria-label="Tìm theo mã phản ánh hoặc tên gia đình"
          placeholder="Tìm mã CP-... / gia đình"
          value={searchInput}
          onChange={(event) => {
            const val = event.target.value;
            setSearchInput(val);
            if (!val.trim() && appliedSearch) {
              setAppliedSearch('');
              setPage(1);
            }
          }}
          className="h-9 w-48 sm:w-56 rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs sm:text-sm font-medium text-slate-700 outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 shadow-2xs"
        />
      </form>
      <select
        aria-label="Trạng thái phản ánh"
        value={status}
        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-medium text-slate-700 outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-2xs"
        onChange={(event) => {
          setStatus(event.target.value as typeof status);
          setPage(1);
        }}
      >
        <option value="">Tất cả trạng thái</option>
        {Object.entries(complaintStatusLabel).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <div className="relative flex items-center">
        <ArrowUpDown
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500"
        />
        <select
          aria-label="Sắp xếp phản ánh"
          value={sort}
          className="h-9 rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs sm:text-sm font-medium text-slate-700 outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-2xs"
          onChange={(event) => {
            setSort(event.target.value as ComplaintSortOption);
            setPage(1);
          }}
        >
          {Object.entries(complaintSortLabel).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={refresh}
        disabled={loading}
        className="rounded-xl bg-white text-xs font-semibold shadow-2xs cursor-pointer"
      >
        <RefreshCw className={cn('h-3.5 w-3.5 text-slate-500', loading && 'animate-spin')} aria-hidden="true" />
        <span>Làm mới</span>
      </Button>
    </div>
  );

  const messages = (
    <>
      {loading && (
        <div className="flex items-center justify-center gap-2 py-10 text-slate-500 text-sm">
          <RefreshCw className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          <span>Đang tải hồ sơ…</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-4 text-xs sm:text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-xl m-4">
          {error}
        </div>
      )}
      {data && visibleItems.length === 0 && (
        <div
          className={cn(
            'flex flex-col items-center justify-center gap-3 px-4 py-14 text-center text-sm text-slate-600',
            facility && 'rounded-2xl border border-dashed border-slate-200 bg-white shadow-2xs'
          )}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-50 text-slate-400">
            <ClipboardList aria-hidden="true" className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-slate-700">
              {status ? 'Không có phản ánh ở trạng thái đã chọn.' : 'Chưa có phản ánh.'}
            </p>
          </div>
        </div>
      )}
    </>
  );

  return (
    <>
      {facility ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
            <span className="text-sm font-medium text-slate-600 tabular-nums">
              {data ? `${facilityMode === 'B2B' ? data.total : visibleItems.length} hồ sơ` : 'Đang tải...'}
            </span>
            {controls}
          </div>
          {messages}
          {visibleItems.map((item) => {
            const isDoctorFiled = item.complainantUser?.role === 'DOCTOR';
            const isFacilityB2b = isFacilityB2bComplaint(item);
            const visual = getComplaintVisualTone(item, true);
            const isFacilityPending =
              !isDoctorFiled &&
              !isFacilityB2b &&
              (item.status === 'SUBMITTED' ||
                (item.status === 'INVESTIGATING' && !item.facilityReviewedAt));
            const isFacilityDone =
              !isDoctorFiled &&
              !isFacilityB2b &&
              item.status === 'INVESTIGATING' &&
              Boolean(item.facilityReviewedAt);
            const messageCount = item._count?.messages ?? 0;

            return (
              <Card
                key={item.id}
                className={cn(
                  'rounded-2xl shadow-xs transition-all',
                  visual.cardClass,
                )}
              >
                <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-start sm:p-5">
                  <div className="min-w-0 flex-1 space-y-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={cn('font-bold', visual.titleClass)}>
                        {categoryLabels[item.complaintCategory] || item.complaintCategory}
                      </h2>
                      <Badge variant="outline" className={cn('text-xs font-semibold', visual.badgeClass)}>
                        {complaintStatusLabel[item.status]}
                      </Badge>
                      {isFacilityB2b && item.b2bContract?.contractCode && (
                        <Badge variant="outline" className="border-indigo-300 bg-white/90 text-indigo-900 text-[11px] font-semibold">
                          HĐ 2 bên #{item.b2bContract.contractCode}
                        </Badge>
                      )}
                      {isFacilityB2b && messageCount > 0 && (
                        <Badge variant="outline" className="border-blue-200 bg-white/90 text-blue-800 text-[11px] font-semibold gap-1">
                          <MessageSquare className="h-3 w-3" aria-hidden="true" />
                          <span>{messageCount} trao đổi</span>
                        </Badge>
                      )}
                      {isDoctorFiled && (
                        <Badge variant="outline" className="border-sky-300 bg-white/90 text-sky-900 text-[11px] font-semibold">
                          Bác sĩ phản ánh gia đình · Chỉ theo dõi
                        </Badge>
                      )}
                      {isFacilityPending && (
                        <Badge className="bg-rose-600 hover:bg-rose-700 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          Cần CSYT xác minh
                        </Badge>
                      )}
                      {isFacilityDone && (
                        <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          CSYT đã hoàn thành
                        </Badge>
                      )}
                      {!isDoctorFiled && !isFacilityB2b && item.doctorRespondedAt && (
                        <Badge variant="outline" className="border-indigo-200 bg-white/90 text-indigo-800 text-[11px] font-semibold">
                          Bác sĩ đã giải trình
                        </Badge>
                      )}
                      {isDoctorFiled && item.familyRespondedAt && (
                        <Badge variant="outline" className="border-indigo-200 bg-white/90 text-indigo-800 text-[11px] font-semibold">
                          Gia đình đã giải trình
                        </Badge>
                      )}
                      {Array.isArray(item.evidenceAttachments) && item.evidenceAttachments.length > 0 && (
                        <Badge variant="outline" className="border-blue-200 bg-white/90 text-blue-800 text-[11px] font-semibold gap-1">
                          <Paperclip className="h-3 w-3" aria-hidden="true" />
                          <span>{item.evidenceAttachments.length} bằng chứng</span>
                        </Badge>
                      )}
                    </div>
                    <p className={cn('line-clamp-2 text-xs sm:text-sm leading-relaxed', visual.descClass)}>
                      {item.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        Người gửi: {item.complainantUser?.fullName || (isFacilityB2b ? 'Cơ sở y tế' : 'Gia đình')}
                      </span>
                      {item.contract?.doctor?.doctorName && (
                        <span>Bác sĩ: {item.contract.doctor.doctorName}</span>
                      )}
                      {item.createdAt && (
                        <span>Gửi lúc: {dateFormat.format(new Date(item.createdAt))}</span>
                      )}
                      <span className="text-[11px] text-slate-400">
                        Mã: {item.complaintCode}
                      </span>
                    </div>
                  </div>
                  <Button
                    variant={isFacilityPending ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelected(item)}
                    className={cn(
                      'shrink-0 self-start rounded-xl text-xs font-semibold cursor-pointer',
                      isFacilityPending
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-white',
                    )}
                  >
                    {isFacilityPending
                      ? 'Xác minh ngay'
                      : isFacilityB2b
                        ? 'Trao đổi & Xem hồ sơ'
                        : 'Mở hồ sơ'}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
          {data && <AdminPageNavigation page={page} total={data.total} limit={data.limit} onPage={setPage} />}
        </div>
      ) : (
        <Card className="overflow-hidden rounded-2xl border-slate-200/90 py-0 gap-0 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3 sm:px-5">
            <span className="text-sm font-medium text-slate-700 tabular-nums">
              {senderLabel ? `${senderLabel}` : 'Phản ánh'}
              {data ? ` (${data.total})` : ''}
            </span>
            {controls}
          </div>
          {messages}
          {!!data?.items.length && (
            <ul className="divide-y divide-slate-200/80">
              {data.items.map((item) => {
                const isDoctorFiled =
                  sender === 'DOCTOR' || item.complainantUser?.role === 'DOCTOR';
                const isFacilityB2b =
                  sender === 'HEALTHCARE_FACILITY' || isFacilityB2bComplaint(item);
                const visual = getComplaintVisualTone(
                  isDoctorFiled
                    ? {
                        ...item,
                        complainantUser: {
                          fullName: item.complainantUser?.fullName || 'Bác sĩ',
                          role: 'DOCTOR',
                        },
                      }
                    : item,
                  false,
                );
                const isPlatformComplaint =
                  item.complaintCategory === 'PLATFORM_SYSTEM_ERROR';
                const isAwaitingInvestigate = item.status === 'SUBMITTED';
                const isAwaitingFacility =
                  !isDoctorFiled &&
                  !isFacilityB2b &&
                  !isPlatformComplaint &&
                  item.status === 'INVESTIGATING' &&
                  !item.facilityReviewedAt;
                const isReadyToResolve =
                  item.status === 'INVESTIGATING' &&
                  (isDoctorFiled ||
                    isFacilityB2b ||
                    isPlatformComplaint ||
                    Boolean(item.facilityReviewedAt));
                const isResolved = item.status === 'RESOLVED';
                const messageCount = item._count?.messages ?? 0;

                return (
                  <li
                    key={item.id}
                    className={cn(
                      'flex flex-wrap items-start justify-between gap-3 p-4 transition-colors sm:items-center sm:px-5',
                      visual.rowClass,
                    )}
                  >
                    <div className="min-w-0 flex-1 basis-64 space-y-1.5 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className={cn('font-bold tabular-nums text-xs sm:text-sm', visual.titleClass)}>
                          {item.complaintCode}
                        </h3>

                        {/* Status Badge */}
                        <Badge variant="outline" className={cn('text-[11px] font-semibold', visual.badgeClass)}>
                          {complaintStatusLabel[item.status]}
                        </Badge>

                        {/* Action hint badge cho Admin */}
                        {isAwaitingInvestigate && (
                          <Badge className="bg-rose-600 hover:bg-rose-700 text-white border-0 text-[10px] font-bold gap-1 rounded-full px-2 py-0">
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                            Cần Admin xác nhận
                          </Badge>
                        )}
                        {isAwaitingFacility && (
                          <Badge variant="outline" className="border-rose-300 bg-rose-50 text-rose-800 text-[10px] font-semibold gap-1 rounded-full px-2 py-0">
                            <Clock className="h-2.5 w-2.5 text-rose-600" aria-hidden="true" />
                            Chờ CSYT giải trình
                          </Badge>
                        )}
                        {isReadyToResolve && (
                          <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white border-0 text-[10px] font-bold gap-1 rounded-full px-2 py-0">
                            <Gavel className="h-2.5 w-2.5" aria-hidden="true" />
                            {isFacilityB2b
                              ? 'Đang thương lượng · Sẵn sàng giải quyết'
                              : isPlatformComplaint
                                ? 'Lỗi hệ thống · Sẵn sàng giải quyết trực tiếp'
                                : isDoctorFiled
                                  ? 'Xử lý trực tiếp · Sẵn sàng giải quyết'
                                  : 'CSYT đã xong · Sẵn sàng giải quyết'}
                          </Badge>
                        )}
                        {isResolved && (
                          <Badge variant="outline" className="border-slate-300 bg-slate-100 text-slate-700 text-[10px] font-semibold rounded-full px-2 py-0">
                            Đã xử lý · Chờ đóng hồ sơ
                          </Badge>
                        )}

                        {item.complaintCategory && (
                          <span className="rounded-md bg-white/80 border border-slate-200/80 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                            {categoryLabels[item.complaintCategory] || item.complaintCategory}
                          </span>
                        )}

                        {Array.isArray(item.evidenceAttachments) && item.evidenceAttachments.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-blue-800">
                            <Paperclip className="h-3 w-3" aria-hidden="true" />
                            <span>{item.evidenceAttachments.length} bằng chứng</span>
                          </span>
                        )}

                        {isFacilityB2b && messageCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                            <MessageSquare className="h-3 w-3" aria-hidden="true" />
                            <span>{messageCount} trao đổi</span>
                          </span>
                        )}

                        {!isDoctorFiled && !isFacilityB2b && item.doctorRespondedAt && (
                          <span className="inline-flex items-center rounded-md border border-indigo-200 bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                            Bác sĩ đã giải trình
                          </span>
                        )}

                        {isDoctorFiled && item.familyRespondedAt && (
                          <span className="inline-flex items-center rounded-md border border-indigo-200 bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                            Gia đình đã giải trình
                          </span>
                        )}
                      </div>

                      <p className={cn('line-clamp-2 text-xs sm:text-sm leading-relaxed', visual.descClass)}>
                        {item.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {item.complainantUser?.fullName && (
                          <span className="font-semibold text-slate-700">
                            Người gửi: {item.complainantUser.fullName}
                          </span>
                        )}
                        {item.contract?.doctor?.doctorName && (
                          <span>Bác sĩ: {item.contract.doctor.doctorName}</span>
                        )}
                        {item.contract?.facility?.facilityName && (
                          <span>CSYT: {item.contract.facility.facilityName}</span>
                        )}
                        {item.b2bContract?.facility?.facilityName && (
                          <span>CSYT: {item.b2bContract.facility.facilityName}</span>
                        )}
                        {!facility && item.b2bContract?.contractCode && (
                          <span className="tabular-nums text-indigo-700 font-medium">
                            HĐ 2 bên: #{item.b2bContract.contractCode}
                          </span>
                        )}
                        {!facility && item.contract?.contractNumber ? (
                          <span className="tabular-nums text-slate-400">
                            HĐ: {item.contract.contractNumber}
                            {item.contract.careGroupName ? ` (${item.contract.careGroupName})` : ''}
                          </span>
                        ) : (
                          item.contract?.careGroupName && (
                            <span className="text-slate-400">
                              {item.contract.careGroupName}
                            </span>
                          )
                        )}
                        <time dateTime={item.createdAt} className="tabular-nums text-slate-400">
                          {dateFormat.format(new Date(item.createdAt))}
                        </time>
                      </div>
                    </div>

                    <div className="shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant={isReadyToResolve || isAwaitingInvestigate ? 'default' : 'outline'}
                        aria-label={`Xem chi tiết ${item.complaintCode}`}
                        onClick={() => setSelected(item)}
                        className={cn(
                          'rounded-xl text-xs font-semibold cursor-pointer shadow-2xs',
                          isReadyToResolve && 'bg-emerald-600 hover:bg-emerald-700 text-white',
                          isAwaitingInvestigate && 'bg-rose-600 text-white hover:bg-rose-700',
                          !isReadyToResolve && !isAwaitingInvestigate && 'bg-white'
                        )}
                      >
                        {isAwaitingInvestigate ? (
                          <>
                            <PlayCircle className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                            <span>Admin xác nhận</span>
                          </>
                        ) : isReadyToResolve ? (
                          <>
                            <Gavel className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                            <span>Giải quyết</span>
                          </>
                        ) : (
                          <span>Xem chi tiết</span>
                        )}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {data && (data.total > data.limit || page > 1) && (
            <div className="border-t border-slate-200 px-4 py-3">
              <AdminPageNavigation page={page} total={data.total} limit={data.limit} onPage={setPage} />
            </div>
          )}
        </Card>
      )}

      {selected && !facility && (
        <ComplaintDialog
          key={selected.id}
          item={selected}
          facility={facility}
          close={() => setSelected(null)}
          onChange={refresh}
        />
      )}
    </>
  );
}
