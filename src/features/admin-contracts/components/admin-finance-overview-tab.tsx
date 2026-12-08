'use client';

import { useCallback, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  RefreshCw,
} from 'lucide-react';
import { AdminFinanceReportCard } from '@/features/admin-dashboard/components/admin-finance-report-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAdminQuery } from '@/hooks/use-admin-query';
import { adminApi } from '@/lib/api/admin.api';
import { paymentsApi } from '@/lib/api/payments.api';
import { cn, formatCurrencyVND } from '@/lib/utils';

const vietnamYear = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function AdminFinanceOverviewTab() {
  const [environment, setEnvironment] = useState<'LIVE' | 'TEST'>('LIVE');
  const currentYear = Number(vietnamYear.format(new Date()));
  const [year, setYear] = useState(currentYear);

  const loadFinanceReport = useCallback(
    () => adminApi.financeReport(year, environment),
    [year, environment],
  );
  const finance = useAdminQuery(loadFinanceReport);

  const loadBankSummary = useCallback(
    () => paymentsApi.listTransactions({ page: 1, limit: 1 }),
    [],
  );
  const bankTx = useAdminQuery(loadBankSummary);

  const bankSummary = bankTx.data?.summary;
  const isBusy = finance.loading || bankTx.loading;

  return (
    <div className="space-y-6">
      {/* Thanh chọn môi trường & làm mới */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
        <div className="space-y-0.5">
          <h2 className="text-sm font-bold text-slate-900">
            Tổng quan tài chính nền tảng (Đầu vào – Đầu ra)
          </h2>
          <p className="text-xs text-slate-500">
            Đối chiếu đồng thời tiền gia đình thanh toán vào nền tảng, khoản đã chi trả cho các CSYT và dòng tiền ngân hàng SePay.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Môi trường báo cáo tài chính"
            value={environment}
            onChange={(event) =>
              setEnvironment(event.target.value as 'LIVE' | 'TEST')
            }
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-medium text-slate-700"
          >
            <option value="LIVE">LIVE · Dữ liệu thật</option>
            <option value="TEST">TEST · Dữ liệu thử</option>
          </select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => {
              finance.refresh();
              bankTx.refresh();
            }}
            className="rounded-xl text-xs font-semibold cursor-pointer"
          >
            <RefreshCw
              className={cn('mr-1.5 size-3.5', isBusy && 'animate-spin')}
              aria-hidden="true"
            />
            Làm mới
          </Button>
        </div>
      </div>

      {/* Tổng quan dòng tiền vào / ra qua tài khoản ngân hàng SePay */}
      <Card className="gap-4 rounded-2xl border-slate-200/80 bg-white py-5 shadow-xs">
        <CardHeader className="px-4 sm:px-5">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Landmark className="size-4 text-primary" aria-hidden="true" />
            <span>Đối soát dòng tiền ngân hàng (SePay)</span>
          </CardTitle>
          <CardDescription>
            Tổng hợp giao dịch tiền vào từ khách hàng và tiền ra chi trả ghi nhận trên tài khoản ngân hàng của nền tảng.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-4 sm:px-5">
          {bankTx.loading && !bankSummary ? (
            <p role="status" className="text-xs text-slate-500">
              Đang tải dữ liệu dòng tiền ngân hàng…
            </p>
          ) : bankTx.error ? (
            <p role="alert" className="text-xs text-rose-700">
              Không tải được tổng hợp giao dịch ngân hàng.
            </p>
          ) : (
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="min-w-0 space-y-1 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5">
                <dt className="flex items-center gap-2 text-xs sm:text-sm font-medium text-emerald-800">
                  <ArrowDownLeft aria-hidden="true" className="size-4 shrink-0" />
                  Tiền vào ngân hàng (Đầu vào)
                </dt>
                <dd className="text-lg sm:text-xl font-bold tabular-nums text-emerald-950">
                  {formatCurrencyVND(bankSummary?.totalInVnd ?? 0)}
                </dd>
              </div>
              <div className="min-w-0 space-y-1 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5">
                <dt className="flex items-center gap-2 text-xs sm:text-sm font-medium text-amber-800">
                  <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                  Tiền ra ngân hàng (Đầu ra)
                </dt>
                <dd className="text-lg sm:text-xl font-bold tabular-nums text-amber-950">
                  {formatCurrencyVND(bankSummary?.totalOutVnd ?? 0)}
                </dd>
              </div>
              <div className="min-w-0 space-y-1 rounded-xl border border-rose-200/80 bg-rose-50/60 p-3.5">
                <dt className="flex items-center gap-2 text-xs sm:text-sm font-medium text-rose-800">
                  <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
                  Giao dịch cần soát xét
                </dt>
                <dd className="text-lg sm:text-xl font-bold tabular-nums text-rose-950">
                  {bankSummary?.reviewRequiredCount ?? 0} giao dịch
                </dd>
              </div>
            </dl>
          )}
        </CardContent>
      </Card>

      {/* Bảng & biểu đồ tổng quan thu - chi CSYT - còn lại theo tháng/năm */}
      <AdminFinanceReportCard
        year={year}
        currentYear={currentYear}
        onYearChange={setYear}
        report={finance.data}
        loading={finance.loading}
        error={finance.error}
      />
    </div>
  );
}
