'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpDown,
  Building2,
  ClipboardList,
  Clock,
  Gavel,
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
  isFacilityView = false,
) {
  const isDoctorFiled = item.complainantUser?.role === 'DOCTOR';
  const isFacilityB2b = isFacilityB2bComplaint(item);
  if (item.status === 'RESOLVED' || item.status === 'CLOSED') {
    return {
      tone: 'done' as const,
      cardClass:
        'border-slate-200 border-l-4 border-l-slate-400 bg-slate-50/85 hover:border-slate-300',
      rowClass:
        'border-l-4 border-l-slate-400 bg-slate-50/80 hover:bg-slate-100/75',
      badgeClass: 'border-slate-300 bg-slate-200/80 text-slate-700',
      titleClass: 'text-slate-600',
      descClass: 'text-slate-500',
    };
  }
  if (isFacilityView && isDoctorFiled) {
    return {
      tone: 'fyi' as const,
      cardClass:
        'border-sky-200 border-l-4 border-l-sky-500 bg-sky-50/40 hover:border-sky-300',
      rowClass:
        'border-l-4 border-l-sky-500 bg-sky-50/35 hover:bg-sky-50/65',
      badgeClass: 'border-sky-300 bg-sky-100 text-sky-900',
      titleClass: 'text-slate-900',
      descClass: 'text-slate-800',
    };
  }
  if (
    item.status === 'INVESTIGATING' &&
    (Boolean(item.facilityReviewedAt) ||
      (!isFacilityView && (isDoctorFiled || isFacilityB2b)) ||
      (isFacilityView && isFacilityB2b))
  ) {
    return {
      tone: 'facility_done' as const,
      cardClass:
        'border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50/45 hover:border-emerald-300',
      rowClass:
        'border-l-4 border-l-emerald-500 bg-emerald-50/35 hover:bg-emerald-50/70',
      badgeClass: 'border-emerald-300 bg-emerald-100 text-emerald-800',
      titleClass: 'text-slate-900',
      descClass: 'text-slate-800',
    };
  }
  return {
    tone: 'pending' as const,
    cardClass:
      'border-rose-200 border-l-4 border-l-rose-500 bg-rose-50/45 hover:border-rose-300',
    rowClass:
      'border-l-4 border-l-rose-500 bg-rose-50/35 hover:bg-rose-50/70',
    badgeClass: 'border-rose-300 bg-rose-100 text-rose-800',
    titleClass: 'text-slate-900',
    descClass: 'text-slate-800',
  };
}

function ComplaintColorLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-slate-600">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-500" aria-hidden="true" />
        <span>Chưa hoàn thành / Cần xử lý</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
        <span>CSYT đã hoàn thành xác minh</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-400" aria-hidden="true" />
        <span>Đã xử lý xong (Gia đình &amp; Nền tảng)</span>
      </span>
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

/**
 * Mở thẳng hồ sơ khiếu nại khi vào từ thông báo: /admin/disputes?complaintId=... hoặc /facility/complaints?complaintId=...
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

  if (!complaintId) return null;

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
        <span>Không mở được hồ sơ khiếu nại từ thông báo: {error}</span>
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
]);

function DisputesTabsFromQuery({
  listVersion,
  activeTab,
  onTabChange,
  onInspectDispute,
}: {
  listVersion: number;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onInspectDispute: (encounter: EncounterItem) => void;
}) {
  const searchParams = useSearchParams();
  const tabParam = searchParams?.get('tab')?.trim() || '';
  const supportCaseId = searchParams?.get('supportCaseId')?.trim() || null;

  useEffect(() => {
    if (VALID_DISPUTE_TABS.has(tabParam)) {
      onTabChange(tabParam);
    } else if (supportCaseId) {
      onTabChange('SUPPORT_CASES');
    }
  }, [tabParam, supportCaseId, onTabChange]);

  return (
    <Tabs key={listVersion} value={activeTab} onValueChange={onTabChange} className="min-w-0 gap-5">
      <TabsList
        aria-label="Người gửi khiếu nại"
        className="grid w-full max-w-5xl grid-cols-1 items-stretch gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 group-data-[orientation=horizontal]/tabs:h-auto shadow-xs sm:grid-cols-5"
      >
        {senderTabs.map(({ role, label, icon: Icon }) => (
          <TabsTrigger
            key={role}
            value={role}
            className="h-auto min-h-11 justify-center gap-2 rounded-xl border border-transparent bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-xs cursor-pointer"
          >
            <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </TabsTrigger>
        ))}
        <TabsTrigger
          value="SUPPORT_CASES"
          className="h-auto min-h-11 justify-center gap-2 rounded-xl border border-transparent bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-xs cursor-pointer"
        >
          <MessageSquareMore aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>Xem xét lại &amp; Câu hỏi</span>
        </TabsTrigger>
        <TabsTrigger
          value="DUAL_LANE"
          className="h-auto min-h-11 justify-center gap-2 rounded-xl border border-transparent bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-xs cursor-pointer"
        >
          <Scale aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>Đối soát ca khám</span>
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
      <TabsContent value="DUAL_LANE">
        <DualLaneReconciliationTable onInspectDispute={onInspectDispute} />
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
        title="Khiếu nại của cơ sở"
        description="Gửi khiếu nại / thương lượng hợp đồng 2 bên với nền tảng FamiDoc hoặc xác minh chuyên môn các phản ánh dịch vụ."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setFacilityTab('B2B');
              setShowB2bModal(true);
            }}
            className="cursor-pointer rounded-xl text-xs font-bold shadow-xs"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            <span>Gửi khiếu nại / Thương lượng HĐ 2 bên</span>
          </Button>
        }
      />

      {/* Quy trình Khiếu nại & Thương lượng Hợp đồng 2 bên (chỉ gồm CSYT và Nền tảng) */}
      <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-white p-4.5 sm:p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <Scale className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-primary">
            Quy trình Khiếu nại &amp; Thương lượng giữa CSYT và Nền tảng (4 Bước)
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">
              1
            </span>
            <div className="text-xs">
              <div className="font-bold text-slate-900">CSYT gửi khiếu nại</div>
              <p className="mt-0.5 text-slate-500">
                Chọn Hợp đồng 2 bên, nội dung cần thương lượng (hạng CSYT, mức giá, điều khoản) và đính kèm chứng từ.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-primary">
              2
            </span>
            <div className="text-xs">
              <div className="font-bold text-slate-900">Nền tảng xác nhận tiếp nhận</div>
              <p className="mt-0.5 text-slate-500">
                Nền tảng FamiDoc xác nhận hồ sơ và mở kênh trao đổi 2 chiều với Cơ sở y tế.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
              3
            </span>
            <div className="text-xs">
              <div className="font-bold text-slate-900">CSYT &amp; Nền tảng trao đổi</div>
              <p className="mt-0.5 text-slate-500">
                Hai bên phản hồi trực tiếp trong hồ sơ để rà soát phân hạng và thống nhất mức giá chung.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
              4
            </span>
            <div className="text-xs">
              <div className="font-bold text-slate-900">Giải quyết &amp; Đóng hồ sơ</div>
              <p className="mt-0.5 text-slate-500">
                Nền tảng gửi kết quả thống nhất chính thức; CSYT xác nhận Đồng ý &amp; Đóng hồ sơ.
              </p>
            </div>
          </div>
        </div>
      </div>

      <ComplaintDeepLink facility onChange={() => setB2bListVersion((v) => v + 1)} />

      <Tabs
        value={facilityTab}
        onValueChange={(v) => setFacilityTab(v as 'B2B' | 'SERVICE')}
        className="min-w-0 gap-5"
      >
        <TabsList
          aria-label="Phân loại khiếu nại cơ sở y tế"
          className="grid w-full max-w-2xl grid-cols-1 items-stretch gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 group-data-[orientation=horizontal]/tabs:h-auto shadow-xs sm:grid-cols-2"
        >
          <TabsTrigger
            value="B2B"
            className="h-auto min-h-11 justify-center gap-2 rounded-xl border border-transparent bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-xs cursor-pointer"
          >
            <Building2 aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Thương lượng HĐ 2 bên với Nền tảng</span>
          </TabsTrigger>
          <TabsTrigger
            value="SERVICE"
            className="h-auto min-h-11 justify-center gap-2 rounded-xl border border-transparent bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 data-[state=active]:border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-xs cursor-pointer"
          >
            <ClipboardList aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Xác minh phản ánh từ Gia đình &amp; Bác sĩ</span>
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
      toast.error('Chưa tìm thấy hồ sơ khiếu nại khớp ca khám ở trang đầu; đã chuyển sang danh sách khiếu nại Gia đình.');
    } catch (error: unknown) {
      setActiveTab('FAMILY_REP');
      toast.error(
        extractErrorMessage(error, 'Không tải được hồ sơ khiếu nại của ca khám này.'),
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
              { label: 'Xử lý khiếu nại' },
            ]}
            title="Xử lý khiếu nại"
          />

          {/* Workflow Stepper Banner - Quy trình xử lý 4 bước */}
          <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-white p-4.5 sm:p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Scale className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-primary">
                Quy trình Xác nhận &amp; Giải quyết Khiếu nại (4 Bước)
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">
                  1
                </span>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">Tiếp nhận khiếu nại</div>
                  <p className="mt-0.5 text-slate-500">Gia đình, Bác sĩ hoặc Cơ sở y tế (HĐ 2 bên) gửi phản ánh.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-primary">
                  2
                </span>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">Admin xác nhận khiếu nại</div>
                  <p className="mt-0.5 text-slate-500">Chuyển CSYT &amp; Bác sĩ (lỗi dịch vụ) hoặc xử lý trực tiếp (lỗi hệ thống).</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                  3
                </span>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">CSYT &amp; Bác sĩ xác minh</div>
                  <p className="mt-0.5 text-slate-500">Giải trình và nộp biên bản (áp dụng cho sự cố khám chữa/dịch vụ).</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
                  4
                </span>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">Admin giải quyết &amp; Đóng</div>
                  <p className="mt-0.5 text-slate-500">Gửi kết quả giải quyết và hoàn tất đóng hồ sơ.</p>
                </div>
              </div>
            </div>
          </div>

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
            />
          </Suspense>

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
  const [selected, setSelected] = useState<AdminComplaint | null>(null);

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
          aria-label="Tìm theo mã khiếu nại hoặc tên gia đình"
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
        aria-label="Trạng thái khiếu nại"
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
          aria-label="Sắp xếp khiếu nại"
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
              {status ? 'Không có khiếu nại ở trạng thái đã chọn.' : 'Chưa có khiếu nại.'}
            </p>
            <p className="text-xs text-slate-500">
              {status
                ? 'Thử chọn trạng thái khác hoặc nhấn Làm mới để kiểm tra lại.'
                : facility && facilityMode === 'B2B'
                  ? 'Các khiếu nại / thương lượng hợp đồng 2 bên (hạng CSYT, mức giá, điều khoản) gửi tới Nền tảng sẽ hiển thị tại đây.'
                  : 'Các phản ánh cần cơ sở y tế xác minh chuyên môn sẽ hiển thị tại đây.'}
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
          <Card className="rounded-2xl border-slate-200/80 py-4 shadow-xs">
            <CardContent className="space-y-3 px-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-0.5">
                  <h2 className="text-sm font-bold text-slate-900">
                    {facilityMode === 'B2B'
                      ? 'Khiếu nại & Thương lượng Hợp đồng 2 bên với Nền tảng'
                      : 'Danh sách khiếu nại cần CSYT xác minh'}
                  </h2>
                  {data && (
                    <p className="text-xs text-slate-500 tabular-nums">
                      Tổng số: <strong>{facilityMode === 'B2B' ? data.total : visibleItems.length}</strong> hồ sơ phản ánh
                    </p>
                  )}
                </div>
                {controls}
              </div>
              <div className="border-t border-slate-100 pt-2.5">
                <ComplaintColorLegend />
              </div>
            </CardContent>
          </Card>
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
          <div className="space-y-3 border-b border-slate-200 bg-slate-50/60 p-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Khiếu nại từ {senderLabel?.toLowerCase()}
                </h2>
                {data && (
                  <p className="text-xs text-slate-500 font-medium tabular-nums">
                    Tổng số: <strong>{data.total}</strong> hồ sơ phản ánh
                  </p>
                )}
              </div>
              {controls}
            </div>
            <div className="border-t border-slate-200/70 pt-2.5">
              <ComplaintColorLegend />
            </div>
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
                        {item.b2bContract?.contractCode && (
                          <span className="tabular-nums text-indigo-700 font-medium">
                            HĐ 2 bên: #{item.b2bContract.contractCode}
                          </span>
                        )}
                        {item.contract?.contractNumber && (
                          <span className="tabular-nums text-slate-400">
                            HĐ: {item.contract.contractNumber}
                            {item.contract.careGroupName ? ` (${item.contract.careGroupName})` : ''}
                          </span>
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

      {selected && (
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
