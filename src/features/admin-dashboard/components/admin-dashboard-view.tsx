'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { Eye } from 'lucide-react';
import { KpiStatCard } from '@/components/dashboard';
import { PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AdminQuotaProposalsPanel } from '@/features/admin-doctors/components/admin-quota-proposals-panel';
import { AdminMatchingQueuePanel } from '@/features/admin-doctors/components/admin-matching-queue-panel';
import { adminApi, complaintStatusLabel, type AdminComplaint } from '@/lib/api/admin.api';
import { useAdminQuery } from '@/hooks/use-admin-query';
import { AdminFinanceReportCard } from './admin-finance-report-card';

const number = new Intl.NumberFormat('vi-VN');
const vietnamYear = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const LONG_TEXT_THRESHOLD = 140;

function formatDateTimeVi(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminDashboardView() {
  const [environment, setEnvironment] = useState<'LIVE' | 'TEST'>('LIVE');
  const currentYear = Number(vietnamYear.format(new Date()));
  const [year, setYear] = useState(currentYear);
  const [selected, setSelected] = useState<AdminComplaint | null>(null);
  const load = useCallback(() => adminApi.overview('monthly', environment), [environment]);
  const { data, error, loading, refresh } = useAdminQuery(load);
  const loadFinanceReport = useCallback(() => adminApi.financeReport(year, environment), [year, environment]);
  const finance = useAdminQuery(loadFinanceReport);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Tổng quan nền tảng"
        actions={<>
          <select aria-label="Môi trường tổng quan" className="h-9 rounded-md border bg-white px-2 text-sm" value={environment}
            onChange={(event) => { setEnvironment(event.target.value as typeof environment); setSelected(null); }}>
            <option value="LIVE">LIVE · Dữ liệu thật</option>
            <option value="TEST">TEST · Dữ liệu thử</option>
          </select>
          <Button variant="outline" onClick={() => { refresh(); finance.refresh(); }} disabled={loading || finance.loading}>Làm mới</Button>
          <Button asChild><Link href="/admin/packages">Quản lý gói dịch vụ</Link></Button>
        </>}
      />
      {loading && <p role="status" className="text-sm text-muted-foreground">Đang tải thống kê…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <KpiStatCard title="Hợp đồng hiệu lực" value={number.format(data.activeContracts)} icon="family_restroom" />
          <KpiStatCard title="Bác sĩ / CSYT đang hoạt động" value={`${data.doctors} / ${data.facilities}`} icon="medical_services" />
          <KpiStatCard title="Khiếu nại đang mở" value={number.format(data.openComplaints)} icon="gavel" />
        </div>
      )}
      <AdminFinanceReportCard year={year} currentYear={currentYear} onYearChange={setYear} report={finance.data} loading={finance.loading} error={finance.error} />
      {data && (
        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2">
            <CardTitle>Khiếu nại đang mở gần đây</CardTitle>
            <Button asChild size="sm" variant="outline"><Link href="/admin/disputes">Xem danh sách</Link></Button>
          </CardHeader>
          <CardContent className="divide-y">
            {data.queue.length === 0 && <p className="text-sm text-muted-foreground">Không có khiếu nại đang mở.</p>}
            {data.queue.map((item) => {
              const desc = item.description?.trim() ?? '';
              const isLongDesc = desc.length > LONG_TEXT_THRESHOLD;
              return (
                <div key={item.id} className="flex flex-col gap-3 py-3.5 text-sm sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900 break-words">{item.complaintCode}</p>
                      <Badge variant="outline">{complaintStatusLabel[item.status]}</Badge>
                      {item.contract?.contractNumber && (
                        <span className="text-xs text-slate-500 tabular-nums">
                          HĐ: {item.contract.contractNumber}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      {item.contract?.facility?.facilityName && (
                        <span className="break-words">CSYT: <strong className="font-medium text-slate-700">{item.contract.facility.facilityName}</strong></span>
                      )}
                      {item.contract?.doctor?.doctorName && (
                        <span className="break-words">Bác sĩ: <strong className="font-medium text-slate-700">{item.contract.doctor.doctorName}</strong></span>
                      )}
                      {item.complainantUser?.fullName && (
                        <span className="break-words">Người gửi: <strong className="font-medium text-slate-700">{item.complainantUser.fullName}</strong></span>
                      )}
                    </div>
                    {desc && !isLongDesc && (
                      <p className="whitespace-pre-wrap break-words text-xs text-slate-700 leading-relaxed">
                        {desc}
                      </p>
                    )}
                    {isLongDesc && (
                      <p className="text-xs text-slate-500 italic">
                        Nội dung khiếu nại dài ({desc.length} ký tự) — bấm &ldquo;Xem chi tiết&rdquo; để đọc đầy đủ.
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelected(item)}
                      className="gap-1.5 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Xem chi tiết</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
      <AdminQuotaProposalsPanel />
      <AdminMatchingQueuePanel />
      <Dialog open={selected !== null} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Khiếu nại {selected?.complaintCode}</DialogTitle>
            <DialogDescription>
              {selected && complaintStatusLabel[selected.status]}
              {selected?.createdAt ? ` · Gửi lúc ${formatDateTimeVi(selected.createdAt)}` : ''}
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-2">
                {selected.complainantUser?.fullName && (
                  <div className="break-words">
                    <span className="block text-slate-500">Người gửi khiếu nại</span>
                    <span className="font-semibold text-slate-900">{selected.complainantUser.fullName}</span>
                  </div>
                )}
                {selected.contract?.contractNumber && (
                  <div className="break-words">
                    <span className="block text-slate-500">Mã hợp đồng</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {selected.contract.contractNumber}
                      {selected.contract.careGroupName ? ` (${selected.contract.careGroupName})` : ''}
                    </span>
                  </div>
                )}
                {selected.contract?.facility?.facilityName && (
                  <div className="break-words">
                    <span className="block text-slate-500">Cơ sở y tế</span>
                    <span className="font-semibold text-slate-900">{selected.contract.facility.facilityName}</span>
                  </div>
                )}
                {selected.contract?.doctor?.doctorName && (
                  <div className="break-words">
                    <span className="block text-slate-500">Bác sĩ phụ trách</span>
                    <span className="font-semibold text-slate-900">{selected.contract.doctor.doctorName}</span>
                  </div>
                )}
                {selected.contract?.familyUnit?.representativeUser?.fullName && (
                  <div className="break-words sm:col-span-2">
                    <span className="block text-slate-500">Đại diện hộ gia đình</span>
                    <span className="font-semibold text-slate-900">
                      {selected.contract.familyUnit.representativeUser.fullName}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <span className="block text-xs font-semibold text-slate-600">Nội dung khiếu nại đầy đủ</span>
                <p className="rounded-xl border border-slate-200 bg-white p-3 whitespace-pre-wrap break-words text-sm text-slate-800 leading-relaxed">
                  {selected.description}
                </p>
              </div>

              {selected.doctorResponse && (
                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-slate-600">Giải trình từ Bác sĩ</span>
                  <p className="rounded-xl border border-blue-100 bg-blue-50/40 p-3 whitespace-pre-wrap break-words text-xs text-slate-800 leading-relaxed">
                    {selected.doctorResponse}
                  </p>
                </div>
              )}

              {selected.familyResponse && (
                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-slate-600">Giải trình từ Gia đình</span>
                  <p className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3 whitespace-pre-wrap break-words text-xs text-slate-800 leading-relaxed">
                    {selected.familyResponse}
                  </p>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <Button asChild><Link href="/admin/disputes">Mở mục Xử lý khiếu nại</Link></Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
