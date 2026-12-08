'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { doctorsApi, type DoctorFamilyItemDto } from '@/lib/api/doctors.api';
import { formatDate } from '../lib/family-format';
import { ContractStatus } from './contract-status';

export function DoctorFamiliesView() {
  const router = useRouter();
  const [families, setFamilies] = useState<DoctorFamilyItemDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    doctorsApi
      .getMyFamilies()
      .then((items) => {
        if (!active) return;
        setFamilies(items);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Không thể tải danh sách gia đình',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const detailHref = (contractId: string) =>
    `/doctor/families/${encodeURIComponent(contractId)}`;

  const resolveRowContractId = (family: DoctorFamilyItemDto) =>
    family.contractId || family.contract?.id || family.id;

  const resolveVisitAddress = (family: DoctorFamilyItemDto) =>
    family.homeVisitAddress || family.homeAddress;

  const resolveRepName = (family: DoctorFamilyItemDto) =>
    family.representative?.fullName || family.representativeName;

  const resolveRepPhone = (family: DoctorFamilyItemDto) =>
    family.representative?.phone || family.representativePhone;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex items-baseline justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Gia đình
          </h1>
          {!isLoading && !loadError && (
            <p className="text-sm tabular-nums text-slate-500">
              {families.length} nhóm chăm sóc đang phụ trách
            </p>
          )}
        </header>

        <section className="overflow-hidden rounded-xl border border-slate-900/10 bg-white">
          {loadError ? (
            <div className="flex flex-col items-center gap-4 px-6 py-12 text-center">
              <p className="text-sm text-slate-700">{loadError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReloadTick((t) => t + 1)}
                className="rounded-lg"
              >
                Thử lại
              </Button>
            </div>
          ) : isLoading ? (
            <p className="px-6 py-12 text-center text-sm text-slate-500">
              Đang tải danh sách gia đình
            </p>
          ) : families.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-800">
                Chưa có hộ gia đình nào
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Hộ gia đình sẽ xuất hiện ở đây khi có hợp đồng với bạn
              </p>
            </div>
          ) : (
            <>
              {/* Màn hình hẹp: danh sách thẻ, không cần cuộn ngang */}
              <ul className="divide-y divide-slate-900/5 xl:hidden">
                {families.map((family) => {
                  const contract = family.contract;
                  const rowId = resolveRowContractId(family);
                  const visitAddress = resolveVisitAddress(family);
                  const repName = resolveRepName(family);
                  const repPhone = resolveRepPhone(family);
                  return (
                    <li key={rowId}>
                      <Link
                        href={detailHref(rowId)}
                        className="flex items-start gap-3 px-4 py-4 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <p className="truncate font-medium text-slate-900">
                                {family.careGroupName || repName}
                              </p>
                              {family.isProxyRegistration && (
                                <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800 border border-blue-200/80">
                                  Đăng ký hộ
                                </span>
                              )}
                            </div>
                            <ContractStatus status={contract?.status} />
                          </div>
                          <p className="text-xs text-slate-600">
                            Đại diện: <span className="font-medium text-slate-800">{repName}</span>
                            {' · '}
                            <span className="tabular-nums">{repPhone}</span>
                            <span className="text-slate-400"> · </span>
                            {family.memberCount} thành viên
                          </p>
                          {(family.onSiteContact?.name || family.onSiteContact?.phone) && (
                            <p className="text-xs text-slate-600">
                              Người liên hệ điểm khám:{' '}
                              <span className="font-medium text-slate-800">
                                {[
                                  family.onSiteContact.name,
                                  family.onSiteContact.relation
                                    ? `(${family.onSiteContact.relation})`
                                    : null,
                                  family.onSiteContact.phone,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </p>
                          )}
                          <p className="truncate text-sm text-slate-500">
                            {visitAddress}
                          </p>
                          {contract && (
                            <p className="text-sm text-slate-600">
                              {contract.packageName}
                              <span className="tabular-nums text-slate-500">
                                {' '}
                                · {formatDate(contract.startDate)} – {formatDate(contract.endDate)}
                              </span>
                            </p>
                          )}
                        </div>
                        <ChevronRight className="mt-0.5 size-5 shrink-0 text-slate-400" />
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {/* Màn hình rộng: bảng 5 cột cố định, luôn vừa khung */}
              <table className="hidden w-full table-fixed border-collapse text-left text-sm xl:table">
                <colgroup>
                  <col />
                  <col className="w-28" />
                  <col className="w-56" />
                  <col className="w-64" />
                  <col className="w-44" />
                </colgroup>
                <thead>
                  <tr className="border-b border-slate-900/10 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3 font-medium">Nhóm chăm sóc &amp; Liên hệ</th>
                    <th className="px-4 py-3 text-center font-medium">Thành viên</th>
                    <th className="px-4 py-3 font-medium">Gói chăm sóc</th>
                    <th className="px-4 py-3 font-medium">Hợp đồng</th>
                    <th className="px-4 py-3">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/5">
                  {families.map((family) => {
                    const contract = family.contract;
                    const rowId = resolveRowContractId(family);
                    const visitAddress = resolveVisitAddress(family);
                    const repName = resolveRepName(family);
                    const repPhone = resolveRepPhone(family);
                    return (
                      <tr
                        key={rowId}
                        data-testid={`doctor-family-row-${rowId}`}
                        onClick={() => router.push(detailHref(rowId))}
                        className="cursor-pointer align-middle transition-colors hover:bg-slate-50"
                      >
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-semibold text-slate-900">
                              {family.careGroupName || repName}
                            </p>
                            {family.isProxyRegistration && (
                              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800 border border-blue-200/80">
                                Đăng ký hộ
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">
                            Đại diện: <span className="font-medium text-slate-800">{repName}</span>
                            {' · '}
                            <span className="tabular-nums">{repPhone}</span>
                          </p>
                          {(family.onSiteContact?.name || family.onSiteContact?.phone) && (
                            <p className="mt-0.5 text-xs text-slate-600">
                              Người liên hệ điểm khám:{' '}
                              <span className="font-medium text-slate-800">
                                {[
                                  family.onSiteContact.name,
                                  family.onSiteContact.relation
                                    ? `(${family.onSiteContact.relation})`
                                    : null,
                                  family.onSiteContact.phone,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </p>
                          )}
                          <p
                            title={visitAddress}
                            className="mt-0.5 line-clamp-2 break-words text-xs text-slate-500"
                          >
                            {visitAddress}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums text-slate-900">
                          {family.memberCount}
                        </td>
                        <td className="px-4 py-3">
                          {contract ? (
                            <>
                              <p className="truncate text-slate-800" title={contract.packageName}>
                                {contract.packageName}
                              </p>
                              <p className="mt-0.5 tabular-nums text-slate-500">
                                {formatDate(contract.startDate)} – {formatDate(contract.endDate)}
                              </p>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <ContractStatus status={contract?.status} />
                          {contract && (
                            <p className="mt-1 break-all tabular-nums text-xs text-slate-500">
                              {contract.contractNumber}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-lg px-3 text-sm font-medium"
                          >
                            <Link
                              href={detailHref(rowId)}
                              onClick={(e) => e.stopPropagation()}
                            >
                              Xem chi tiết
                              <ChevronRight className="size-4 text-slate-500" />
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
