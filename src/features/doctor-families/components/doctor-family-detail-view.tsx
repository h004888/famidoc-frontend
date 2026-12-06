'use client';

import { useMemo, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Droplets,
  FileHeart,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { doctorsApi, type DoctorFamilyDetailDto } from '@/lib/api/doctors.api';
import { cn } from '@/lib/utils';
import { ageFrom, formatDate, GENDER_LABEL } from '../lib/family-format';
import { ContractStatus } from './contract-status';

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'GD'
  );
}

function shortContractCode(code: string): string {
  if (code.length <= 18) return code;
  return `${code.slice(0, 10)}…${code.slice(-4)}`;
}

export function DoctorFamilyDetailView({ familyId }: { familyId: string }) {
  const [family, setFamily] = useState<DoctorFamilyDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    doctorsApi
      .getMyFamilyDetail(familyId)
      .then((data) => {
        if (!active) return;
        setFamily(data);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Không thể tải thông tin gia đình. Vui lòng thử lại.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [familyId, reloadTick]);

  const contract = family?.contract ?? null;
  const members = family?.members ?? [];

  const activeMembersCount = useMemo(
    () => members.filter((m) => m.status !== 'INACTIVE').length,
    [members],
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      [m.fullName, m.relationshipToHead, m.chronicDiseases ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [members, memberSearch]);

  const handleCopyCode = async () => {
    if (!contract?.contractNumber) return;
    try {
      await navigator.clipboard.writeText(contract.contractNumber);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/80 text-slate-900 antialiased">
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Breadcrumb định vị rõ ràng (Trunk Test) */}
        <nav
          aria-label="Điều hướng phân cấp"
          className="flex flex-wrap items-center gap-1.5 text-sm text-slate-500"
        >
          <Link
            href="/doctor/families"
            className="inline-flex items-center gap-1 rounded-md font-medium text-slate-600 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ChevronLeft className="size-4" aria-hidden />
            Danh sách gia đình
          </Link>
          {family && (
            <>
              <span className="text-slate-300" aria-hidden>
                /
              </span>
              <span className="font-semibold text-slate-900 truncate max-w-xs sm:max-w-md">
                {family.representativeName}
              </span>
            </>
          )}
        </nav>

        {loadError ? (
          <section
            role="alert"
            className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs"
          >
            <AlertCircle className="size-9 text-rose-500" aria-hidden />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">{loadError}</p>
              <p className="text-xs text-slate-500">
                Kiểm tra kết nối mạng hoặc bấm thử lại để tải hồ sơ hộ gia đình.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReloadTick((t) => t + 1)}
                className="rounded-xl"
              >
                Thử lại
              </Button>
              <Button asChild size="sm" variant="ghost" className="rounded-xl">
                <Link href="/doctor/families">Quay lại danh sách</Link>
              </Button>
            </div>
          </section>
        ) : isLoading || !family ? (
          <div className="space-y-6" role="status" aria-label="Đang tải thông tin gia đình">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5 animate-pulse">
              <div className="flex items-center gap-4">
                <div className="size-12 rounded-2xl bg-slate-200" />
                <div className="space-y-2 flex-1">
                  <div className="h-3 w-24 rounded bg-slate-200" />
                  <div className="h-6 w-56 rounded bg-slate-200" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-2 border-t border-slate-100">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-16 rounded-xl bg-slate-100" />
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-3 animate-pulse">
              <div className="h-5 w-40 rounded bg-slate-200" />
              <div className="h-12 rounded-xl bg-slate-100" />
              <div className="h-12 rounded-xl bg-slate-100" />
            </div>
          </div>
        ) : (
          <>
            {/* Khối 1: Tổng quan Hộ gia đình & Hợp đồng (P0/P1) */}
            <section
              aria-label="Thông tin hộ gia đình"
              className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="relative shrink-0">
                    <div className="flex size-12 sm:size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 via-indigo-50 to-blue-100 border border-blue-200/60 text-base sm:text-lg font-bold text-primary">
                      {getInitials(family.representativeName)}
                    </div>
                    {contract?.status === 'ACTIVE' && (
                      <span
                        title="Hợp đồng đang hiệu lực"
                        className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white"
                      >
                        <ShieldCheck className="size-3" aria-hidden />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">
                      Hộ gia đình đang phụ trách
                    </p>
                    <h1 className="mt-0.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
                      {family.representativeName}
                    </h1>
                  </div>
                </div>

                {contract && (
                  <div className="flex flex-col items-start sm:items-end gap-1.5">
                    <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold">
                      <ContractStatus status={contract.status} />
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      title={`Sao chép mã hợp đồng: ${contract.contractNumber}`}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs text-slate-500 tabular-nums transition-colors hover:bg-slate-100 hover:text-slate-800"
                    >
                      <span>Mã HĐ: {shortContractCode(contract.contractNumber)}</span>
                      {copiedCode ? (
                        <Check className="size-3.5 text-emerald-600" aria-hidden />
                      ) : (
                        <Copy className="size-3.5 text-slate-400" aria-hidden />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* 4 ô thông tin trọng yếu — gom nhóm theo Gestalt */}
              <dl className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Phone className="size-3.5 text-primary" aria-hidden />
                    Số điện thoại chủ hộ
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-slate-900 tabular-nums">
                    {family.representativePhone ? (
                      <a
                        href={`tel:${family.representativePhone}`}
                        className="hover:text-primary hover:underline underline-offset-2"
                      >
                        {family.representativePhone}
                      </a>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Phone className="size-3.5 text-rose-500" aria-hidden />
                    Số điện thoại khẩn cấp
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-slate-900 tabular-nums">
                    {family.emergencyPhone ? (
                      <a
                        href={`tel:${family.emergencyPhone}`}
                        className="hover:text-primary hover:underline underline-offset-2"
                      >
                        {family.emergencyPhone}
                      </a>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <CalendarDays className="size-3.5 text-primary" aria-hidden />
                    Gói chăm sóc &amp; thời hạn
                  </dt>
                  <dd className="mt-1.5 space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900">
                      {contract?.packageName ?? '—'}
                    </div>
                    {contract && (
                      <div className="text-xs text-slate-500 tabular-nums">
                        {formatDate(contract.startDate)} – {formatDate(contract.endDate)}
                      </div>
                    )}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <MapPin className="size-3.5 text-primary" aria-hidden />
                    Địa chỉ khám tại nhà
                  </dt>
                  <dd className="mt-1.5 text-sm font-medium text-slate-900 leading-snug">
                    {family.homeAddress || 'Chưa cập nhật địa chỉ'}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Khối 2: Bảng Thành viên gia đình (P0 — Primary Task: Mở Hồ sơ EHR) */}
            <section
              aria-label="Danh sách thành viên gia đình"
              className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Users className="size-4" aria-hidden />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Thành viên gia đình
                    </h2>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {activeMembersCount} đang theo dõi · Tổng {members.length} người
                    </p>
                  </div>
                </div>

                {members.length >= 4 && (
                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
                      aria-hidden
                    />
                    <input
                      type="search"
                      aria-label="Tìm thành viên trong gia đình"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Tìm tên, quan hệ, bệnh nền..."
                      className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-xs text-slate-900 outline-none transition-colors focus:border-primary/40 focus:bg-white"
                    />
                  </div>
                )}
              </div>

              {members.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-1.5">
                  <Users className="mx-auto size-8 text-slate-300" aria-hidden />
                  <p className="text-sm font-medium text-slate-700">
                    Hộ gia đình chưa có thành viên nào
                  </p>
                  <p className="text-xs text-slate-500">
                    Danh sách thành viên sẽ hiển thị tại đây sau khi gia đình bổ sung hồ sơ.
                  </p>
                </div>
              ) : filteredMembers.length === 0 ? (
                <div className="px-6 py-10 text-center space-y-2">
                  <p className="text-sm text-slate-600">
                    Không tìm thấy thành viên khớp với “{memberSearch}”.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMemberSearch('')}
                    className="rounded-xl text-xs"
                  >
                    Xóa từ khóa
                  </Button>
                </div>
              ) : (
                <>
                  {/* Mobile (< md): Danh sách thẻ gọn, không cần cuộn ngang */}
                  <ul className="divide-y divide-slate-100 md:hidden">
                    {filteredMembers.map((member) => {
                      const age = ageFrom(member.dateOfBirth);
                      const inactive = member.status === 'INACTIVE';
                      return (
                        <li
                          key={member.id}
                          className={cn('p-4 space-y-3', inactive && 'bg-slate-50/50 opacity-75')}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-primary border border-blue-100">
                                {getInitials(member.fullName)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">
                                  {member.fullName}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {member.relationshipToHead} ·{' '}
                                  {member.gender ? (GENDER_LABEL[member.gender] ?? '—') : 'Chưa rõ giới tính'}
                                  {age != null ? ` · ${age} tuổi` : ''}
                                </p>
                              </div>
                            </div>
                            <span
                              className={cn(
                                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                                inactive
                                  ? 'border-slate-200 bg-slate-100 text-slate-500'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700',
                              )}
                            >
                              <span
                                aria-hidden
                                className={cn(
                                  'size-1.5 rounded-full',
                                  inactive ? 'bg-slate-400' : 'bg-emerald-500',
                                )}
                              />
                              {inactive ? 'Ngừng theo dõi' : 'Đang theo dõi'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                            <span>
                              Ngày sinh:{' '}
                              {member.dateOfBirth ? formatDate(member.dateOfBirth) : 'Chưa cập nhật'}
                            </span>
                            {member.bloodType && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                                <Droplets className="size-3" aria-hidden />
                                {member.bloodType}
                              </span>
                            )}
                          </div>

                          {member.chronicDiseases && (
                            <p className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-900">
                              <span className="font-semibold">Bệnh mạn tính:</span>{' '}
                              {member.chronicDiseases}
                            </p>
                          )}

                          <Button
                            asChild
                            size="sm"
                            className="w-full rounded-xl text-xs font-semibold"
                          >
                            <Link href={`/doctor/families/${familyId}/members/${member.id}`}>
                              <FileHeart className="size-4" aria-hidden />
                              Mở hồ sơ EHR
                            </Link>
                          </Button>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Desktop (>= md): Bảng đầy đủ dễ quét & so sánh theo hàng/cột */}
                  <div className="hidden md:block w-full overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-600">
                          <th className="px-5 py-3">Thành viên</th>
                          <th className="px-4 py-3">Giới tính &amp; Ngày sinh</th>
                          <th className="px-4 py-3">Nhóm máu</th>
                          <th className="px-4 py-3">Bệnh mạn tính</th>
                          <th className="px-4 py-3">Trạng thái</th>
                          <th className="px-5 py-3 text-right">Hồ sơ sức khỏe</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredMembers.map((member) => {
                          const age = ageFrom(member.dateOfBirth);
                          const inactive = member.status === 'INACTIVE';
                          return (
                            <tr
                              key={member.id}
                              className={cn(
                                'transition-colors hover:bg-blue-50/30',
                                inactive && 'bg-slate-50/40 text-slate-400',
                              )}
                            >
                              <td className="px-5 py-3.5">
                                <div className="flex items-center gap-3">
                                  <div
                                    className={cn(
                                      'flex size-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold',
                                      inactive
                                        ? 'border-slate-200 bg-slate-100 text-slate-500'
                                        : 'border-blue-100 bg-blue-50 text-primary',
                                    )}
                                  >
                                    {getInitials(member.fullName)}
                                  </div>
                                  <div className="min-w-0">
                                    <div
                                      className={cn(
                                        'font-semibold',
                                        inactive ? 'text-slate-500' : 'text-slate-900',
                                      )}
                                    >
                                      {member.fullName}
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      {member.relationshipToHead}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <div className="text-slate-800">
                                  {member.gender ? (
                                    GENDER_LABEL[member.gender] ?? '—'
                                  ) : (
                                    <span className="text-xs italic text-slate-400">
                                      Chưa cập nhật giới tính
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                                  {member.dateOfBirth ? (
                                    <>
                                      {formatDate(member.dateOfBirth)}
                                      {age != null ? ` (${age} tuổi)` : ''}
                                    </>
                                  ) : (
                                    <span className="italic text-slate-400">
                                      Chưa cập nhật ngày sinh
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="px-4 py-3.5 whitespace-nowrap">
                                {member.bloodType ? (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-rose-200/80 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                                    <Droplets className="size-3" aria-hidden />
                                    {member.bloodType}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              <td className="px-4 py-3.5 max-w-xs">
                                {member.chronicDiseases ? (
                                  <span
                                    title={member.chronicDiseases}
                                    className="inline-block max-w-60 truncate rounded-lg border border-amber-200/80 bg-amber-50/80 px-2.5 py-1 text-xs font-medium text-amber-900"
                                  >
                                    {member.chronicDiseases}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                                    inactive
                                      ? 'border-slate-200 bg-slate-100 text-slate-500'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-700',
                                  )}
                                >
                                  <span
                                    aria-hidden
                                    className={cn(
                                      'size-1.5 rounded-full',
                                      inactive ? 'bg-slate-400' : 'bg-emerald-500',
                                    )}
                                  />
                                  {inactive ? 'Ngừng theo dõi' : 'Đang theo dõi'}
                                </span>
                              </td>

                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <Link
                                  href={`/doctor/families/${familyId}/members/${member.id}`}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                                >
                                  <FileHeart className="size-3.5" aria-hidden />
                                  Mở hồ sơ EHR
                                  <ChevronRight className="size-3.5" aria-hidden />
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
