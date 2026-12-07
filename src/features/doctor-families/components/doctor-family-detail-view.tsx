'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ChevronLeft, FileHeart } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { doctorsApi, type DoctorFamilyDetailDto } from '@/lib/api/doctors.api';
import { cn } from '@/lib/utils';
import {
  ageFrom,
  formatDate,
  formatRelationshipToHead,
  GENDER_LABEL,
} from '../lib/family-format';
import { ContractStatus } from './contract-status';

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm text-slate-900">{children}</dd>
    </div>
  );
}

export function DoctorFamilyDetailView({
  contractId,
  familyId,
}: {
  contractId?: string;
  familyId?: string;
}) {
  const targetId = contractId ?? familyId ?? '';
  const [family, setFamily] = useState<DoctorFamilyDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    doctorsApi
      .getMyFamilyDetail(targetId)
      .then((data) => {
        if (!active) return;
        setFamily(data);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Không thể tải thông tin gia đình',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetId, reloadTick]);

  const contract = family?.contract ?? null;
  const repName = family?.representative?.fullName || family?.representativeName || '—';
  const repPhone = family?.representative?.phone || family?.representativePhone || '—';
  const visitAddress = family?.homeVisitAddress || family?.homeAddress || '—';
  const onSiteContact = family?.onSiteContact ?? null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <Link
          href="/doctor/families"
          className="inline-flex items-center gap-1 rounded-md text-sm text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E37A4]/40"
        >
          <ChevronLeft className="size-4" />
          Danh sách gia đình
        </Link>

        {loadError ? (
          <section className="flex flex-col items-center gap-4 rounded-xl border border-slate-900/10 bg-white px-6 py-12 text-center">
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
          </section>
        ) : isLoading || !family ? (
          <p className="rounded-xl border border-slate-900/10 bg-white px-6 py-12 text-center text-sm text-slate-500">
            Đang tải thông tin gia đình
          </p>
        ) : (
          <>
            <section className="rounded-xl border border-slate-900/10 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs text-slate-500">
                      {family.careGroupName ? 'Nhóm chăm sóc' : 'Hộ gia đình'}
                    </p>
                    {family.isProxyRegistration && (
                      <Badge
                        variant="outline"
                        className="rounded-full border-blue-200 bg-blue-50 px-2 py-0 text-[11px] font-semibold text-blue-800"
                      >
                        Đăng ký hộ
                      </Badge>
                    )}
                  </div>
                  <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                    {family.careGroupName || repName}
                  </h1>
                  {family.careGroupName && (
                    <p className="mt-0.5 text-sm text-slate-600">
                      Người đại diện hợp đồng: <span className="font-medium text-slate-800">{repName}</span>
                    </p>
                  )}
                </div>
                {contract && (
                  <div className="text-right">
                    <p className="tabular-nums text-xs text-slate-500">
                      {contract.contractNumber}
                    </p>
                    <div className="mt-1 text-sm">
                      <ContractStatus status={contract.status} />
                    </div>
                  </div>
                )}
              </div>

              <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 border-t border-slate-900/10 pt-6 sm:grid-cols-2 lg:grid-cols-4">
                <Fact label="Người đại diện (ký hợp đồng)">
                  <span className="font-medium">{repName}</span>
                  <span className="block tabular-nums text-xs text-slate-600">{repPhone}</span>
                </Fact>
                <Fact label="Đầu mối tại điểm khám">
                  {onSiteContact?.name || onSiteContact?.phone ? (
                    <>
                      <span className="font-medium">
                        {onSiteContact.name || 'Người đón tiếp'}
                        {onSiteContact.relation ? ` (${onSiteContact.relation})` : ''}
                      </span>
                      {onSiteContact.phone && (
                        <span className="block tabular-nums text-xs text-slate-600">
                          {onSiteContact.phone}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-600">
                      Chính người đại diện
                      {family.emergencyPhone ? ` · Khẩn cấp: ${family.emergencyPhone}` : ''}
                    </span>
                  )}
                </Fact>
                <Fact label="Gói chăm sóc">{contract?.packageName ?? '—'}</Fact>
                <Fact label="Thời hạn hợp đồng">
                  <span className="tabular-nums">
                    {contract
                      ? `${formatDate(contract.startDate)} – ${formatDate(contract.endDate)}`
                      : '—'}
                  </span>
                </Fact>
                <div className="sm:col-span-2 lg:col-span-4">
                  <Fact label="Địa chỉ khám tại nhà">{visitAddress}</Fact>
                </div>
              </dl>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-900/10 bg-white">
              <div className="flex items-baseline justify-between gap-4 px-4 py-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Thành viên thuộc hợp đồng
                </h2>
                <p className="text-sm tabular-nums text-slate-500">
                  {family.members.length}
                  {typeof family.memberCount === 'number' && family.memberCount > 0
                    ? ` / ${family.memberCount}`
                    : ''}{' '}
                  người
                </p>
              </div>

              {family.members.length === 0 ? (
                <p className="border-t border-slate-900/10 px-6 py-12 text-center text-sm text-slate-500">
                  Hộ gia đình chưa có thành viên
                </p>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-y border-slate-900/10 text-xs text-slate-500">
                        <th className="px-4 py-3 font-medium">Họ và tên</th>
                        <th className="px-4 py-3 font-medium">Quan hệ với chủ hộ</th>
                        <th className="px-4 py-3 font-medium">Giới tính</th>
                        <th className="px-4 py-3 font-medium">Ngày sinh</th>
                        <th className="px-4 py-3 text-right font-medium">Tuổi</th>
                        <th className="hidden px-4 py-3 font-medium md:table-cell">Nhóm máu</th>
                        <th className="hidden px-4 py-3 font-medium lg:table-cell">Bệnh mạn tính</th>
                        <th className="hidden px-4 py-3 font-medium lg:table-cell">Dị ứng</th>
                        <th className="px-4 py-3 font-medium">Trạng thái</th>
                        <th className="px-4 py-3">
                          <span className="sr-only">Hồ sơ sức khỏe</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/5">
                      {family.members.map((member) => {
                        const age = ageFrom(member.dateOfBirth);
                        const inactive = member.status === 'INACTIVE';
                        return (
                          <tr key={member.id} className={cn(inactive && 'text-slate-400')}>
                            <td
                              className={cn(
                                'px-4 py-3 font-medium',
                                inactive ? 'text-slate-500' : 'text-slate-900',
                              )}
                            >
                              {member.fullName}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {formatRelationshipToHead(member.relationshipToHead)}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {member.gender ? (GENDER_LABEL[member.gender] ?? '—') : 'Chưa cập nhật'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700">
                              {member.dateOfBirth ? formatDate(member.dateOfBirth) : 'Chưa cập nhật'}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-slate-900">
                              {age ?? '—'}
                            </td>
                            <td className="hidden px-4 py-3 text-slate-700 md:table-cell">
                              {member.bloodType || '—'}
                            </td>
                            <td className="hidden px-4 py-3 lg:table-cell">
                              {member.chronicConditions && member.chronicConditions.length > 0 ? (
                                <div className="flex max-w-64 flex-wrap gap-1">
                                  {member.chronicConditions.map((cond) => (
                                    <Badge
                                      key={cond.id}
                                      variant="outline"
                                      className="rounded-full border-slate-200 bg-slate-50 px-2 py-0 text-[11px] font-medium text-slate-700"
                                    >
                                      {cond.conditionName}
                                      {cond.icd10Code ? ` (${cond.icd10Code})` : ''}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span
                                  title={member.chronicDiseases ?? undefined}
                                  className="block max-w-64 truncate text-slate-600"
                                >
                                  {member.chronicDiseases || '—'}
                                </span>
                              )}
                            </td>
                            <td className="hidden px-4 py-3 lg:table-cell">
                              {member.allergies && member.allergies.length > 0 ? (
                                <div className="flex max-w-56 flex-wrap gap-1">
                                  {member.allergies.map((allergy) => {
                                    const isAnaphylaxis =
                                      allergy.severity === 'LIFE_THREATENING_ANAPHYLAXIS';
                                    return (
                                      <Badge
                                        key={allergy.id}
                                        variant="outline"
                                        className={cn(
                                          'rounded-full px-2 py-0 text-[11px] font-semibold',
                                          isAnaphylaxis
                                            ? 'border-rose-300 bg-rose-100 text-rose-900'
                                            : allergy.severity === 'MODERATE'
                                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                                              : 'border-slate-200 bg-slate-50 text-slate-700',
                                        )}
                                      >
                                        {isAnaphylaxis && (
                                          <AlertTriangle className="mr-1 size-3 shrink-0" />
                                        )}
                                        {allergy.allergenName}
                                      </Badge>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <span className="inline-flex items-center gap-2 text-slate-700">
                                <span
                                  aria-hidden
                                  className={cn(
                                    'size-2 rounded-full',
                                    inactive ? 'bg-slate-300' : 'bg-emerald-500',
                                  )}
                                />
                                {inactive ? 'Ngừng theo dõi' : 'Đang theo dõi'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-8 whitespace-nowrap rounded-lg px-3 text-sm font-medium"
                              >
                                <Link href={`/doctor/families/${encodeURIComponent(targetId)}/members/${member.id}`}>
                                  <FileHeart className="size-4 text-[#2E37A4]" aria-hidden />
                                  Hồ sơ EHR
                                </Link>
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
