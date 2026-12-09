'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BanknoteArrowUp, BarChart3, Bell, Landmark, MessageSquareWarning, QrCode } from 'lucide-react';
import { AdminFinanceOverviewTab } from '@/features/admin-contracts/components/admin-finance-overview-tab';
import { AdminPaymentIssuesView } from '@/features/admin-contracts/components/admin-payment-issues-view';
import { AdminPaymentRequestView } from '@/features/admin-contracts/components/admin-payment-request-view';
import { AdminWebhookEventsView } from '@/features/admin-contracts/components/admin-webhook-events-view';
import { AdminReconciliationView, AdminSettlementsView } from '@/features/admin-contracts';
import { PageHeader } from '@/components/shared/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const reconciliationTabs = [
  { value: 'overview', label: 'Tổng quan tài chính', icon: BarChart3, View: AdminFinanceOverviewTab },
  { value: 'settlements', label: 'Chi trả cơ sở y tế', icon: BanknoteArrowUp, View: AdminSettlementsView },
  { value: 'sepay', label: 'Giao dịch ngân hàng', icon: Landmark, View: AdminReconciliationView },
  { value: 'payment-issues', label: 'Báo lỗi chuyển khoản', icon: MessageSquareWarning, View: AdminPaymentIssuesView },
  { value: 'request', label: 'Tạo mã thu tiền', icon: QrCode, View: AdminPaymentRequestView },
  { value: 'webhook', label: 'Thông báo SePay', icon: Bell, View: AdminWebhookEventsView },
];

const VALID_TABS = new Set(reconciliationTabs.map((t) => t.value));

function ReconciliationTabsFromQuery() {
  const searchParams = useSearchParams();
  const tabParam = searchParams?.get('tab')?.trim() || '';
  const supportCaseId = searchParams?.get('supportCaseId')?.trim() || null;

  const resolvedTab = VALID_TABS.has(tabParam)
    ? tabParam
    : supportCaseId
      ? 'payment-issues'
      : 'overview';
  const [activeTab, setActiveTab] = useState(resolvedTab);

  useEffect(() => {
    if (VALID_TABS.has(tabParam)) {
      setActiveTab(tabParam);
    } else if (supportCaseId) {
      setActiveTab('payment-issues');
    }
  }, [tabParam, supportCaseId]);

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="min-w-0 gap-6">
      <TabsList
        aria-label="Công việc đối soát doanh thu"
        className="grid w-full auto-rows-fr grid-cols-2 items-stretch gap-2 rounded-2xl border border-slate-200 bg-white p-2 group-data-[orientation=horizontal]/tabs:h-auto md:grid-cols-3 lg:grid-cols-6"
      >
        {reconciliationTabs.map(({ value, label, icon: Icon }) => (
          <TabsTrigger
            key={value}
            value={value}
            className="group h-auto min-h-14 min-w-0 justify-start gap-2 rounded-xl border-slate-200 bg-slate-50 px-2 py-2.5 text-left text-xs leading-snug whitespace-normal text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-primary focus-visible:ring-primary/35 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:font-semibold data-[state=active]:text-primary-foreground sm:gap-3 sm:px-3 sm:text-sm"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-primary ring-1 ring-slate-200 group-data-[state=active]:bg-white/15 group-data-[state=active]:text-primary-foreground group-data-[state=active]:ring-white/20">
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <span>{label}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      {reconciliationTabs.map(({ value, View }) => (
        <TabsContent key={value} value={value}>
          {value === 'payment-issues' ? (
            <AdminPaymentIssuesView initialSupportCaseId={supportCaseId} />
          ) : (
            <View />
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}

export default function AdminReconciliationPage() {
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Đối soát doanh thu & Tổng quan tài chính"
        description="Theo dõi tổng quan đầu vào – đầu ra của nền tảng, đối soát giao dịch ngân hàng và quyết toán chi trả hàng tháng kèm STK & mã VietQR cho các cơ sở y tế."
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      />
      <Suspense fallback={null}>
        <ReconciliationTabsFromQuery />
      </Suspense>
    </main>
  );
}
