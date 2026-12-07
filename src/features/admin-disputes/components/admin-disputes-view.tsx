'use client';

import { Suspense, useCallback, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ClipboardList,
  Clock,
  Gavel,
  MessageSquareMore,
  PlayCircle,
  RefreshCw,
  Scale,
  Stethoscope,
  UsersRound,
} from 'lucide-react';
import { PageHeader } from '@/components/shared';
import { AdminPageNavigation } from '@/components/shared/admin-page-navigation';
import { DualLaneReconciliationTable } from './dual-lane-reconciliation-table';
import { ComplaintDialog } from './complaint-dialog';
import { ComplaintSupportCaseList } from './complaint-support-case-list';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  adminApi,
  complaintStatusLabel,
  type AdminComplaint,
  type ComplaintSenderRole,
  type ComplaintStatus,
} from '@/lib/api/admin.api';
import {
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_OUTCOME_DESCRIPTIONS,
} from '@/lib/complaint-labels';
import { useAdminQuery } from '@/hooks/use-admin-query';
import { cn } from '@/lib/utils';

export const outcomeDescriptions = COMPLAINT_OUTCOME_DESCRIPTIONS;
const categoryLabels = COMPLAINT_CATEGORY_LABELS;

const senderTabs = [
  { role: 'FAMILY_REP', label: 'Gia đình', icon: UsersRound },
  { role: 'DOCTOR', label: 'Bác sĩ', icon: Stethoscope },
] as const;

const statusStyles: Record<ComplaintStatus, string> = {
  SUBMITTED: 'border-amber-300 bg-amber-50 text-amber-900',
  INVESTIGATING: 'border-blue-300 bg-blue-50 text-blue-900',
  RESOLVED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  CLOSED: 'border-slate-300 bg-slate-100 text-slate-700',
};

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

/**
 * Mở thẳng hồ sơ khiếu nại khi vào từ thông báo: /admin/disputes?complaintId=...
 */
function ComplaintDeepLink({ onChange }: { onChange: () => void }) {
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
    <ComplaintDialog key={data.id} item={data} facility={false} close={close} onChange={onChange} />
  );
}

export function AdminDisputesView({ facility = false }: { facility?: boolean } = {}) {
  // Đổi khóa để tải lại danh sách sau khi xử lý hồ sơ mở từ thông báo.
  const [listVersion, setListVersion] = useState(0);
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 font-sans antialiased text-slate-900">
      {facility ? (
        <>
          <PageHeader
            title="Khiếu nại của cơ sở"
            description="Gửi kết quả xác minh chuyên môn cho Admin để hoàn tất phán quyết."
          />
          <ComplaintList facility />
        </>
      ) : (
        <>
          {/* Header */}
          <PageHeader
            breadcrumbs={[
              { label: 'Quản trị hệ thống', href: '/admin' },
              { label: 'Xử lý khiếu nại' },
            ]}
            title="Xử lý khiếu nại"
            description="Trung tâm thụ lý tranh chấp, đối soát giải trình CSYT và ban hành phán quyết cuối cùng."
          />

          {/* Workflow Stepper Banner - Quy trình xử lý 4 bước */}
          <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-white p-4.5 sm:p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Scale className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-primary">
                Quy trình Thụ lý &amp; Phán quyết Khiếu nại Y tế (4 Bước)
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">
                  1
                </span>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">Tiếp nhận phản ánh</div>
                  <p className="mt-0.5 text-slate-500">Gia đình hoặc Bác sĩ gửi đơn sự cố.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-primary">
                  2
                </span>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">Admin Thụ lý hồ sơ</div>
                  <p className="mt-0.5 text-slate-500">Kích hoạt lệnh yêu cầu CSYT giải trình.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                  3
                </span>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">CSYT Xác minh y khoa</div>
                  <p className="mt-0.5 text-slate-500">Kiểm tra bệnh án và nộp báo cáo.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
                  4
                </span>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">Admin Ra Phán Quyết</div>
                  <p className="mt-0.5 text-slate-500">Ghi kết luận &amp; Đóng hồ sơ vụ việc.</p>
                </div>
              </div>
            </div>
          </div>

          <Suspense fallback={null}>
            <ComplaintDeepLink onChange={() => setListVersion((v) => v + 1)} />
          </Suspense>

          {/* Tabs Gia đình / Bác sĩ / Xem xét lại & Câu hỏi / Đối soát ca khám 2 làn */}
          <Tabs key={listVersion} defaultValue="FAMILY_REP" className="min-w-0 gap-5">
            <TabsList
              aria-label="Người gửi khiếu nại"
              className="grid w-full max-w-4xl grid-cols-1 items-stretch gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 group-data-[orientation=horizontal]/tabs:h-auto shadow-xs sm:grid-cols-4"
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
              <ComplaintSupportCaseList />
            </TabsContent>
            <TabsContent value="DUAL_LANE">
              <DualLaneReconciliationTable />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}

function ComplaintList({
  facility = false,
  sender,
  senderLabel,
}: {
  facility?: boolean;
  sender?: ComplaintSenderRole;
  senderLabel?: string;
}) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ComplaintStatus | ''>('');
  const [selected, setSelected] = useState<AdminComplaint | null>(null);

  const { data, error, loading, refresh } = useAdminQuery(
    useCallback(() => {
      const filters = { page, status: status || undefined };
      return facility
        ? adminApi.facilityComplaints(filters)
        : adminApi.complaints({ ...filters, complainantRole: sender });
    }, [facility, page, sender, status])
  );

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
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
      {data?.items.length === 0 && (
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
            <CardContent className="flex flex-col justify-between gap-3 px-5 sm:flex-row sm:items-center">
              <div className="space-y-0.5">
                <h2 className="text-sm font-bold text-slate-900">Danh sách khiếu nại cần CSYT xác minh</h2>
                {data && (
                  <p className="text-xs text-slate-500 tabular-nums">
                    Tổng số: <strong>{data.total}</strong> hồ sơ phản ánh
                  </p>
                )}
              </div>
              {controls}
            </CardContent>
          </Card>
          {messages}
          {data?.items.map((item) => (
            <Card key={item.id} className="rounded-2xl border-slate-200/80 shadow-xs hover:border-slate-300 transition-all">
              <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-start sm:p-5">
                <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-slate-900 tabular-nums">{item.complaintCode}</h2>
                    <Badge variant="outline" className={cn('text-xs font-semibold', statusStyles[item.status])}>
                      {complaintStatusLabel[item.status]}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    Người gửi: {item.complainantUser?.fullName || '—'}
                    {item.createdAt ? ` • ${dateFormat.format(new Date(item.createdAt))}` : ''}
                  </p>
                  <p className="line-clamp-2 text-xs sm:text-sm text-slate-800 leading-relaxed">{item.description}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelected(item)}
                  className="shrink-0 self-start rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Mở hồ sơ
                </Button>
              </CardContent>
            </Card>
          ))}
          {data && <AdminPageNavigation page={page} total={data.total} limit={data.limit} onPage={setPage} />}
        </div>
      ) : (
        <Card className="overflow-hidden rounded-2xl border-slate-200/90 py-0 gap-0 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/60 p-4 sm:px-5">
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
          {messages}
          {!!data?.items.length && (
            <ul className="divide-y divide-slate-100">
              {data.items.map((item) => {
                const isAwaitingInvestigate = item.status === 'SUBMITTED';
                const isAwaitingFacility = item.status === 'INVESTIGATING' && !item.facilityReviewedAt;
                const isReadyToResolve = item.status === 'INVESTIGATING' && Boolean(item.facilityReviewedAt);
                const isResolved = item.status === 'RESOLVED';

                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-start justify-between gap-3 p-4 transition-colors hover:bg-slate-50/80 sm:items-center sm:px-5"
                  >
                    <div className="min-w-0 flex-1 basis-64 space-y-1.5 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-900 tabular-nums text-xs sm:text-sm">
                          {item.complaintCode}
                        </h3>

                        {/* Status Badge */}
                        <Badge variant="outline" className={cn('text-[11px] font-semibold', statusStyles[item.status])}>
                          {complaintStatusLabel[item.status]}
                        </Badge>

                        {/* Action hint badge cho Admin */}
                        {isAwaitingInvestigate && (
                          <Badge className="bg-amber-500 hover:bg-amber-600 text-white border-0 text-[10px] font-bold gap-1 rounded-full px-2 py-0">
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                            Cần Admin Thụ lý
                          </Badge>
                        )}
                        {isAwaitingFacility && (
                          <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-800 text-[10px] font-semibold gap-1 rounded-full px-2 py-0">
                            <Clock className="h-2.5 w-2.5 text-blue-600" aria-hidden="true" />
                            Chờ CSYT giải trình
                          </Badge>
                        )}
                        {isReadyToResolve && (
                          <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white border-0 text-[10px] font-bold gap-1 rounded-full px-2 py-0 animate-pulse">
                            <Gavel className="h-2.5 w-2.5" aria-hidden="true" />
                            Sẵn sàng ra Phán quyết
                          </Badge>
                        )}
                        {isResolved && (
                          <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px] font-semibold rounded-full px-2 py-0">
                            Chờ đóng hồ sơ
                          </Badge>
                        )}

                        {item.complaintCategory && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                            {categoryLabels[item.complaintCategory] || item.complaintCategory}
                          </span>
                        )}
                      </div>

                      <p className="line-clamp-2 text-xs sm:text-sm text-slate-800 leading-relaxed">
                        {item.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {item.complainantUser?.fullName && (
                          <span className="font-semibold text-slate-700">
                            Người gửi: {item.complainantUser.fullName}
                          </span>
                        )}
                        {item.contract?.facility?.facilityName && (
                          <span>CSYT: {item.contract.facility.facilityName}</span>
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
                          isAwaitingInvestigate && 'bg-primary text-white hover:bg-primary/90'
                        )}
                      >
                        {isAwaitingInvestigate ? (
                          <>
                            <PlayCircle className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                            <span>Thụ lý ngay</span>
                          </>
                        ) : isReadyToResolve ? (
                          <>
                            <Gavel className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                            <span>Ra phán quyết</span>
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
