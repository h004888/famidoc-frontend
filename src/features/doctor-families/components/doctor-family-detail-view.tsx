'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  FileHeart,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  doctorsApi,
  type DoctorFamilyDetailDto,
  type DoctorFamilyMemberDto,
} from '@/lib/api/doctors.api';
import { cn } from '@/lib/utils';
import { ageFrom, formatDate, GENDER_LABEL } from '../lib/family-format';
import { ContractStatus } from './contract-status';

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm text-slate-900">{children}</dd>
    </div>
  );
}

function VerificationBadge({ member }: { member: DoctorFamilyMemberDto }) {
  const status = member.verificationStatus ?? 'UNVERIFIED';
  if (status === 'VERIFIED') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="size-3.5" aria-hidden />
        Đã xác minh
      </span>
    );
  }
  if (status === 'NEEDS_CORRECTION') {
    return (
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 border border-rose-200">
          <XCircle className="size-3.5" aria-hidden />
          Cần chỉnh sửa
        </span>
        {member.verificationNote && (
          <p
            title={member.verificationNote}
            className="max-w-48 truncate text-xs text-rose-600"
          >
            {member.verificationNote}
          </p>
        )}
      </div>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
      <Clock className="size-3.5" aria-hidden />
      Chưa xác minh
    </span>
  );
}

export function DoctorFamilyDetailView({ familyId }: { familyId: string }) {
  const [family, setFamily] = useState<DoctorFamilyDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [correctionTarget, setCorrectionTarget] = useState<DoctorFamilyMemberDto | null>(null);
  const [correctionNote, setCorrectionNote] = useState('');
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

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
          err instanceof Error ? err.message : 'Không thể tải thông tin gia đình',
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
  const canVerifyContract = Boolean(
    contract &&
      [
        'ACTIVE',
        'PENDING_ACTIVATION',
        'PAID_PENDING_APPROVAL',
        'PENDING_APPROVAL',
      ].includes(contract.status),
  );

  const handleVerify = async (member: DoctorFamilyMemberDto) => {
    setActionMessage(null);
    setVerifyingId(member.id);
    try {
      const updated = await doctorsApi.verifyFamilyMember(familyId, member.id, {
        verificationStatus: 'VERIFIED',
      });
      setFamily((prev) =>
        prev
          ? {
              ...prev,
              members: prev.members.map((m) =>
                m.id === updated.id ? { ...m, ...updated } : m,
              ),
            }
          : prev,
      );
      setActionMessage({
        type: 'success',
        text: `Đã xác minh thông tin thành viên "${member.fullName}".`,
      });
    } catch (err: unknown) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể xác minh thông tin thành viên.',
      });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleRequestCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionTarget) return;
    const note = correctionNote.trim();
    if (!note) {
      setActionMessage({
        type: 'error',
        text: 'Vui lòng nhập nội dung cần gia đình chỉnh sửa.',
      });
      return;
    }

    setActionMessage(null);
    setVerifyingId(correctionTarget.id);
    try {
      const updated = await doctorsApi.verifyFamilyMember(
        familyId,
        correctionTarget.id,
        {
          verificationStatus: 'NEEDS_CORRECTION',
          verificationNote: note,
        },
      );
      setFamily((prev) =>
        prev
          ? {
              ...prev,
              members: prev.members.map((m) =>
                m.id === updated.id ? { ...m, ...updated } : m,
              ),
            }
          : prev,
      );
      setActionMessage({
        type: 'success',
        text: `Đã gửi yêu cầu chỉnh sửa thông tin cho thành viên "${correctionTarget.fullName}".`,
      });
      setCorrectionTarget(null);
      setCorrectionNote('');
    } catch (err: unknown) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể gửi yêu cầu chỉnh sửa thông tin.',
      });
    } finally {
      setVerifyingId(null);
    }
  };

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

        {actionMessage && (
          <div
            role="status"
            className={cn(
              'rounded-xl border px-4 py-3 text-sm font-medium',
              actionMessage.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800',
            )}
          >
            {actionMessage.text}
          </div>
        )}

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
                  <p className="text-xs text-slate-500">Hộ gia đình</p>
                  <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                    {family.representativeName}
                  </h1>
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
                <Fact label="Số điện thoại chủ hộ">
                  <span className="tabular-nums">{family.representativePhone}</span>
                </Fact>
                <Fact label="Số điện thoại khẩn cấp">
                  <span className="tabular-nums">{family.emergencyPhone || '—'}</span>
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
                  <Fact label="Địa chỉ">{family.homeAddress}</Fact>
                </div>
              </dl>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-900/10 bg-white">
              <div className="flex flex-wrap items-baseline justify-between gap-4 px-4 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Thành viên trong hợp đồng chăm sóc
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Kiểm tra và xác minh thông tin cơ bản (họ tên, ngày sinh, giới tính, quan hệ) của từng thành viên được chăm sóc.
                  </p>
                </div>
                <p className="text-sm tabular-nums text-slate-500">
                  {family.members.filter((m) => m.status === 'ACTIVE').length} đang theo dõi
                </p>
              </div>

              {correctionTarget && (
                <form
                  onSubmit={handleRequestCorrection}
                  className="mx-4 mb-4 rounded-xl border border-rose-200 bg-rose-50/70 p-4 space-y-3"
                >
                  <p className="text-xs font-semibold text-rose-900">
                    Yêu cầu gia đình chỉnh sửa hồ sơ cho: {correctionTarget.fullName}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                      type="text"
                      maxLength={500}
                      value={correctionNote}
                      onChange={(e) => setCorrectionNote(e.target.value)}
                      placeholder="VD: Vui lòng bổ sung ngày sinh chính xác và kiểm tra lại giới tính..."
                      className="bg-white text-sm flex-1"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={verifyingId === correctionTarget.id}
                        className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
                      >
                        {verifyingId === correctionTarget.id ? 'Đang gửi...' : 'Gửi yêu cầu'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setCorrectionTarget(null);
                          setCorrectionNote('');
                        }}
                        className="rounded-lg bg-white"
                      >
                        Hủy
                      </Button>
                    </div>
                  </div>
                </form>
              )}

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
                        <th className="px-4 py-3 font-medium">Quan hệ</th>
                        <th className="px-4 py-3 font-medium">Giới tính</th>
                        <th className="px-4 py-3 font-medium">Ngày sinh</th>
                        <th className="px-4 py-3 text-right font-medium">Tuổi</th>
                        <th className="hidden px-4 py-3 font-medium md:table-cell">Nhóm máu</th>
                        <th className="px-4 py-3 font-medium">Xác minh</th>
                        <th className="px-4 py-3 font-medium">Phạm vi</th>
                        <th className="px-4 py-3 text-right font-medium">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/5">
                      {family.members.map((member) => {
                        const age = ageFrom(member.dateOfBirth);
                        const inactive = member.status === 'INACTIVE';
                        const isCovered = member.isCoveredByContract !== false && !inactive;
                        const isComplete =
                          member.profileCompleteness?.isComplete ??
                          Boolean(member.dateOfBirth && member.gender);
                        const isVerified = member.verificationStatus === 'VERIFIED';

                        return (
                          <tr key={member.id} className={cn(inactive && 'text-slate-400')}>
                            <td
                              className={cn(
                                'px-4 py-3 font-medium',
                                inactive ? 'text-slate-500' : 'text-slate-900',
                              )}
                            >
                              <div>{member.fullName}</div>
                              {!inactive && !isComplete && (
                                <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-normal text-amber-700">
                                  <AlertTriangle className="size-3" aria-hidden />
                                  Thiếu ngày sinh / giới tính
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {member.relationshipToHead}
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
                            <td className="px-4 py-3">
                              <VerificationBadge member={member} />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <span className="inline-flex items-center gap-2 text-xs text-slate-700">
                                <span
                                  aria-hidden
                                  className={cn(
                                    'size-2 rounded-full',
                                    isCovered ? 'bg-emerald-500' : 'bg-slate-300',
                                  )}
                                />
                                {inactive
                                  ? 'Ngừng theo dõi'
                                  : isCovered
                                    ? 'Trong hợp đồng'
                                    : 'Ngoài hợp đồng'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {canVerifyContract && isCovered && !isVerified && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="default"
                                    disabled={!isComplete || verifyingId === member.id}
                                    title={
                                      !isComplete
                                        ? 'Cần đầy đủ ngày sinh và giới tính trước khi xác minh'
                                        : 'Xác minh thông tin thành viên'
                                    }
                                    onClick={() => handleVerify(member)}
                                    className="h-8 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-700"
                                  >
                                    <ShieldCheck className="size-3.5 mr-1" aria-hidden />
                                    {verifyingId === member.id ? 'Đang lưu...' : 'Xác minh'}
                                  </Button>
                                )}
                                {canVerifyContract && isCovered && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={verifyingId === member.id}
                                    onClick={() => {
                                      setCorrectionTarget(member);
                                      setCorrectionNote(member.verificationNote ?? '');
                                      setActionMessage(null);
                                    }}
                                    className="h-8 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium"
                                  >
                                    Yêu cầu sửa
                                  </Button>
                                )}
                                <Button
                                  asChild
                                  variant="outline"
                                  size="sm"
                                  className="h-8 whitespace-nowrap rounded-lg px-3 text-xs font-medium"
                                >
                                  <Link href={`/doctor/families/${familyId}/members/${member.id}`}>
                                    <FileHeart className="size-3.5 text-[#2E37A4] mr-1" aria-hidden />
                                    Hồ sơ EHR
                                  </Link>
                                </Button>
                              </div>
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
