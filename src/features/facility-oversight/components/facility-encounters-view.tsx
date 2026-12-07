'use client';

import { useCallback, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PageHeader, ResponsiveDataList } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAdminQuery } from '@/hooks/use-admin-query';
import {
  facilityOversightApi,
  type OversightEncounter,
  type OversightEncounterQuery,
  type OversightEncounterStatus,
  type OversightEncounterType,
} from '@/lib/api/facility-oversight.api';
import {
  doctorDisplayName,
  encounterStatusClass,
  encounterStatusLabel,
  encounterTypeLabel,
  formatDate,
  recordStateMeta,
} from '../oversight-labels';
import { EncounterOversightSheet } from './encounter-oversight-sheet';

const LIMIT = 20;
const selectClass =
  'h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-2xs outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20';

type Filters = Omit<OversightEncounterQuery, 'page' | 'limit'>;

function StatusBadges({ item }: { item: OversightEncounter }) {
  const record = item.recordState ? recordStateMeta[item.recordState] : null;
  return (
    <div className="flex flex-wrap gap-1">
      <Badge variant="outline" className={encounterStatusClass[item.encounterStatus]}>
        {encounterStatusLabel[item.encounterStatus]}
      </Badge>
      {record && (
        <Badge variant="outline" className={record.className}>
          {record.label}
        </Badge>
      )}
      {item.hasOpenComplaint && (
        <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">
          Khiếu nại
        </Badge>
      )}
    </div>
  );
}

function Stars({ value }: { value: number | null }) {
  if (!value) return <span className="text-slate-400">—</span>;
  return (
    <span className="whitespace-nowrap text-amber-500" aria-label={`${value} trên 5 sao`}>
      {'★'.repeat(value)}
      <span className="text-slate-300">{'★'.repeat(5 - value)}</span>
    </span>
  );
}

export function FacilityEncountersView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => ({
    doctorId: searchParams?.get('doctorId') || undefined,
  }));
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams?.get('encounterId') || null);

  const doctors = useAdminQuery(useCallback(() => facilityOversightApi.filters(), []));
  const list = useAdminQuery(
    useCallback(() => facilityOversightApi.encounters({ ...filters, page, limit: LIMIT }), [filters, page]),
  );

  const update = (patch: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const closeSheet = () => {
    setSelectedId(null);
    if (searchParams?.get('encounterId')) {
      const next = new URLSearchParams(searchParams.toString());
      next.delete('encounterId');
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }
  };

  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        breadcrumbs={[{ label: 'Cơ sở y tế', href: '/facility' }, { label: 'Lịch sử khám & Kê đơn' }]}
        title="Lịch sử khám & Kê đơn"
        description="Theo dõi các ca khám tại nhà và Tư vấn Video do bác sĩ của cơ sở thực hiện: tiến độ hồ sơ, đơn thuốc, đánh giá và khiếu nại."
      />

      <div
        role="note"
        className="flex items-start gap-2 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs text-slate-700 sm:text-sm"
      >
        <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">
          verified_user
        </span>
        <p>
          Danh sách chỉ gồm thông tin vận hành. Chẩn đoán và nội dung đơn thuốc là dữ liệu nhạy cảm: chỉ mở trong
          chi tiết ca khi đang xác minh khiếu nại hoặc có lý do kiểm tra chất lượng, và mỗi lần mở đều được ghi
          nhật ký.
        </p>
      </div>

      <section
        aria-label="Bộ lọc lịch sử khám"
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-2 lg:grid-cols-5"
      >
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          Bác sĩ
          <select
            aria-label="Lọc theo bác sĩ"
            className={selectClass}
            value={filters.doctorId ?? ''}
            onChange={(event) => update({ doctorId: event.target.value || undefined })}
          >
            <option value="">Tất cả bác sĩ</option>
            {doctors.data?.doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {doctorDisplayName(doctor)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          Loại ca
          <select
            aria-label="Lọc theo loại ca"
            className={selectClass}
            value={filters.type ?? ''}
            onChange={(event) => update({ type: (event.target.value || undefined) as OversightEncounterType })}
          >
            <option value="">Tất cả</option>
            {Object.entries(encounterTypeLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          Trạng thái
          <select
            aria-label="Lọc theo trạng thái"
            className={selectClass}
            value={filters.status ?? ''}
            onChange={(event) =>
              update({ status: (event.target.value || undefined) as OversightEncounterStatus })
            }
          >
            <option value="">Tất cả</option>
            {Object.entries(encounterStatusLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          Từ ngày
          <input
            type="date"
            aria-label="Từ ngày"
            className={selectClass}
            value={filters.from ?? ''}
            max={filters.to}
            onChange={(event) => update({ from: event.target.value || undefined })}
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          Đến ngày
          <input
            type="date"
            aria-label="Đến ngày"
            className={selectClass}
            value={filters.to ?? ''}
            min={filters.from}
            onChange={(event) => update({ to: event.target.value || undefined })}
          />
        </label>
        {hasFilters && (
          <div className="sm:col-span-2 lg:col-span-5">
            <Button type="button" variant="ghost" size="sm" onClick={() => update({ doctorId: undefined, type: undefined, status: undefined, from: undefined, to: undefined })}>
              Xóa bộ lọc
            </Button>
          </div>
        )}
      </section>

      {list.error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <span>{list.error}</span>
          <Button type="button" variant="outline" size="sm" onClick={list.refresh} className="bg-white">
            Tải lại
          </Button>
        </div>
      ) : (
        <ResponsiveDataList
          items={items}
          isLoading={list.loading}
          loadingText="Đang tải lịch sử khám…"
          emptyIcon="clinical_notes"
          emptyTitle="Chưa có ca khám phù hợp"
          emptyDescription={hasFilters ? 'Thử nới bộ lọc hoặc chọn khoảng ngày khác.' : 'Các ca khám của bác sĩ thuộc cơ sở sẽ hiển thị tại đây.'}
          keyExtractor={(item) => item.id}
          renderDesktopTable={() => (
            <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">Ca khám · Bác sĩ</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Gia đình</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">Kê đơn · Đánh giá</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="align-top hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-semibold tabular-nums text-slate-900">{formatDate(item.scheduledDate)}</p>
                      <p className="text-xs tabular-nums text-slate-500">
                        {item.scheduledTime} · {encounterTypeLabel[item.encounterType]}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-slate-700">{doctorDisplayName(item.doctor)}</p>
                    </td>
                    <td className="min-w-[10rem] px-4 py-3">
                      <p className="text-slate-800">{item.familyRepresentative}</p>
                      <p
                        className="text-xs text-slate-500"
                        title={item.patients.map((p) => p.fullName).join(', ')}
                      >
                        {item.patients.length > 0
                          ? `${item.patients.length} thành viên · HĐ ${item.contract.contractNumber}`
                          : `HĐ ${item.contract.contractNumber}`}
                      </p>
                    </td>
                    <td className="min-w-[9rem] px-4 py-3"><StatusBadges item={item} /></td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="tabular-nums text-slate-800">{item.prescriptionCount} đơn thuốc</p>
                      <Stars value={item.ratingStars} />
                    </td>
                    <td className="w-px whitespace-nowrap px-4 py-3 text-right">
                      <Button type="button" size="sm" variant="outline" onClick={() => setSelectedId(item.id)}>
                        Xem chi tiết
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
          renderMobileCard={(item) => (
            <button
              type="button"
              onClick={() => setSelectedId(item.id)}
              className="w-full space-y-2 p-4 text-left hover:bg-slate-50"
              aria-label={`Xem chi tiết ca ngày ${formatDate(item.scheduledDate)} của ${item.doctor.doctorName}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold tabular-nums text-slate-900">
                    {formatDate(item.scheduledDate)} · {item.scheduledTime}
                  </p>
                  <p className="text-xs text-slate-500">
                    {encounterTypeLabel[item.encounterType]} · {doctorDisplayName(item.doctor)}
                  </p>
                </div>
                <Stars value={item.ratingStars} />
              </div>
              <p className="text-sm text-slate-700">
                {item.familyRepresentative}
                {item.patients.length > 0 && (
                  <span className="text-slate-500"> · {item.patients.map((p) => p.fullName).join(', ')}</span>
                )}
              </p>
              <StatusBadges item={item} />
              <p className="text-xs text-slate-500 tabular-nums">{item.prescriptionCount} đơn thuốc</p>
            </button>
          )}
        />
      )}

      {total > LIMIT && (
        <nav aria-label="Phân trang lịch sử khám" className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Trang trước
          </Button>
          <span className="text-sm text-slate-600 tabular-nums">
            Trang {page}/{Math.ceil(total / LIMIT)} · {total} ca
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page * LIMIT >= total}
            onClick={() => setPage(page + 1)}
          >
            Trang sau
          </Button>
        </nav>
      )}

      <EncounterOversightSheet encounterId={selectedId} onClose={closeSheet} />
    </div>
  );
}
