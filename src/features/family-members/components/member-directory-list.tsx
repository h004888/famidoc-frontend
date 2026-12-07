'use client';

import Link from 'next/link';
import {
  getMemberDisplaySummary,
  type MemberProfile,
} from './family-members.utils';

export interface AttachableContractOption {
  id: string;
  label: string;
  remainingSlots: number;
}

interface MemberDirectoryListProps {
  sortedMembers: MemberProfile[];
  remainingSlots: number | null;
  memberLimit: number | null;
  hasSearchQuery: boolean;
  attachableContracts?: AttachableContractOption[];
  attachingMemberId?: string | null;
  onAttachToContract?: (member: MemberProfile, contractId: string) => void;
  onOpenAdd: () => void;
  onOpenEdit: (member: MemberProfile) => void;
  onOpenDelete: (member: MemberProfile) => void;
}

export function MemberDirectoryList({
  sortedMembers,
  remainingSlots,
  memberLimit,
  hasSearchQuery,
  attachableContracts = [],
  attachingMemberId = null,
  onAttachToContract,
  onOpenAdd,
  onOpenEdit,
  onOpenDelete,
}: MemberDirectoryListProps) {
  return (
    <>
      {/* DESKTOP: CLINICAL DIRECTORY TABLE */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200/80 bg-[#f2f3ff]/60 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-3.5 px-5">Thành viên</th>
              <th className="py-3.5 px-4">Nhóm máu</th>
              <th className="py-3.5 px-4">Bệnh nền</th>
              <th className="py-3.5 px-4">Dị ứng</th>
              <th className="py-3.5 px-5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 text-sm">
            {sortedMembers.map((m) => {
              const {
                initials,
                ageDisplay,
                hasChronic,
                hasAllergy,
                chronicText,
                allergySummary,
                hasKnownBloodType,
              } = getMemberDisplaySummary(m);

              return (
                <tr
                  key={m.id}
                  className={`transition-colors hover:bg-[#f2f3ff]/40 ${
                    m.isHouseholdHead ? 'bg-[#f2f3ff]/35' : ''
                  }`}
                >
                  <td className="py-4 px-5">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full font-bold text-sm flex items-center justify-center shrink-0 ${
                          m.isHouseholdHead
                            ? 'bg-primary text-primary-foreground ring-4 ring-primary/15'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/family/members/${m.id}`}
                            title={m.name}
                            className="font-bold text-slate-900 hover:text-primary transition-colors truncate max-w-[220px] lg:max-w-[280px] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                          >
                            {m.name}
                          </Link>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              m.isHouseholdHead
                                ? 'bg-primary/10 text-primary'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {m.relationship}
                          </span>
                          {m.membershipStatus === 'LOCKED_ACTIVE' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">lock</span>
                              <span>
                                {m.lockedContract?.careGroupName ||
                                  (m.lockedContract?.contractNumber
                                    ? `HĐ #${m.lockedContract.contractNumber}`
                                    : 'Đang thuộc gói')}
                              </span>
                            </span>
                          )}
                          {m.membershipStatus === 'LOCKED_PENDING' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/80">
                              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">hourglass_top</span>
                              <span>
                                {m.lockedContract?.careGroupName ||
                                  (m.lockedContract?.contractNumber
                                    ? `HĐ #${m.lockedContract.contractNumber}`
                                    : 'Gói đang chờ')}
                              </span>
                            </span>
                          )}
                          {m.verificationStatus === 'VERIFIED' ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Đã xác minh
                            </span>
                          ) : m.verificationStatus === 'NEEDS_CORRECTION' ? (
                            <span
                              title={m.verificationNote ?? undefined}
                              className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200"
                            >
                              Cần chỉnh sửa
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                              Chờ bác sĩ xác minh
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {m.gender} • {ageDisplay}
                        </div>
                        {m.verificationStatus === 'NEEDS_CORRECTION' &&
                          m.verificationNote && (
                            <div className="text-[11px] text-rose-600 mt-0.5">
                              Ghi chú bác sĩ: {m.verificationNote}
                            </div>
                          )}
                      </div>
                    </div>
                  </td>

                  <td className="py-4 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                        hasKnownBloodType
                          ? 'font-bold text-slate-800 bg-slate-100'
                          : 'text-slate-500 bg-slate-100'
                      }`}
                    >
                      {m.bloodType}
                    </span>
                  </td>

                  <td className="py-4 px-4 max-w-[220px]">
                    <span
                      title={chronicText}
                      className={`text-xs font-medium line-clamp-2 first-letter:uppercase ${
                        hasChronic ? 'text-amber-800' : 'text-emerald-700'
                      }`}
                    >
                      {chronicText}
                    </span>
                  </td>

                  <td className="py-4 px-4 max-w-[220px]">
                    <span
                      title={m.allergyNames.join(', ')}
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium max-w-full truncate ${
                        hasAllergy
                          ? 'bg-rose-50 text-rose-700 border border-rose-200/70'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {allergySummary}
                    </span>
                  </td>

                  <td className="py-4 px-5 whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/family/medical-book?patientId=${encodeURIComponent(m.id)}`}
                        className="h-9 inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-primary bg-white border border-slate-200/90 hover:bg-[#f2f3ff] hover:border-primary/30 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <span
                          className="material-symbols-outlined text-[16px]"
                          aria-hidden="true"
                        >
                          clinical_notes
                        </span>
                        <span>Sổ khám</span>
                      </Link>
                      <Link
                        href={`/family/members/${m.id}`}
                        className="h-9 px-3.5 rounded-xl bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground font-semibold text-xs transition-all inline-flex items-center gap-1 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <span>Xem hồ sơ</span>
                        <span
                          className="material-symbols-outlined text-[16px]"
                          aria-hidden="true"
                        >
                          arrow_forward
                        </span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => onOpenEdit(m)}
                        className="h-9 w-9 rounded-xl bg-white hover:bg-slate-100 text-slate-500 hover:text-primary border border-slate-200/90 flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40"
                        title="Sửa thông tin"
                        aria-label={`Sửa thông tin của ${m.name}`}
                      >
                        <span
                          className="material-symbols-outlined text-[18px]"
                          aria-hidden="true"
                        >
                          edit
                        </span>
                      </button>
                      {(!m.membershipStatus || m.membershipStatus === 'AVAILABLE') &&
                        attachableContracts.length > 0 &&
                        onAttachToContract && (
                          <select
                            aria-label={`Gắn ${m.name} vào gói chăm sóc`}
                            disabled={attachingMemberId === m.id}
                            defaultValue=""
                            onChange={(e) => {
                              const cid = e.target.value;
                              if (cid) {
                                onAttachToContract(m, cid);
                                e.target.value = '';
                              }
                            }}
                            className="h-9 rounded-xl border border-primary/30 bg-primary/5 px-2.5 text-xs font-semibold text-primary cursor-pointer disabled:opacity-50"
                          >
                            <option value="">
                              {attachingMemberId === m.id ? 'Đang gắn...' : '+ Gắn vào gói'}
                            </option>
                            {attachableContracts.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label} (còn {opt.remainingSlots} suất)
                              </option>
                            ))}
                          </select>
                        )}
                      {!m.isHouseholdHead ? (
                        (() => {
                          const isLockedInContract =
                            m.membershipStatus === 'LOCKED_ACTIVE' ||
                            m.membershipStatus === 'LOCKED_PENDING';
                          return (
                            <button
                              type="button"
                              disabled={isLockedInContract}
                              onClick={() => onOpenDelete(m)}
                              className="h-9 w-9 rounded-xl bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200/90 hover:border-rose-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-white disabled:hover:text-slate-400 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-400/50"
                              title={
                                isLockedInContract
                                  ? 'Thành viên đang thuộc gói chăm sóc đang mở, không thể gỡ'
                                  : 'Gỡ khỏi danh sách'
                              }
                              aria-label={`Gỡ ${m.name} khỏi danh sách`}
                            >
                              <span
                                className="material-symbols-outlined text-[18px]"
                                aria-hidden="true"
                              >
                                {isLockedInContract ? 'lock' : 'delete'}
                              </span>
                            </button>
                          );
                        })()
                      ) : (
                        <span className="h-9 w-9 shrink-0" aria-hidden="true" />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {remainingSlots !== null && remainingSlots > 0 && !hasSearchQuery && (
          <button
            type="button"
            onClick={onOpenAdd}
            className="w-full py-3.5 px-5 border-t border-dashed border-slate-200 hover:bg-primary/5 flex items-center justify-center gap-2 text-xs font-semibold text-primary transition-colors cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              person_add
            </span>
            <span>
              Thêm thành viên mới (Còn {remainingSlots}/{memberLimit} suất
              trống)
            </span>
          </button>
        )}
      </div>

      {/* MOBILE: COMPACT STACKED CARDS */}
      <div className="grid grid-cols-1 gap-4 md:hidden">
        {sortedMembers.map((m) => {
          const {
            initials,
            ageDisplay,
            hasChronic,
            hasAllergy,
            chronicText,
            allergySummary,
            hasKnownBloodType,
          } = getMemberDisplaySummary(m);
          const isLockedInContract =
            m.membershipStatus === 'LOCKED_ACTIVE' ||
            m.membershipStatus === 'LOCKED_PENDING';
          const canAttachToContract =
            !isLockedInContract &&
            attachableContracts.length > 0 &&
            typeof onAttachToContract === 'function';

          return (
            <div
              key={m.id}
              className={`rounded-2xl border p-4 shadow-xs space-y-3.5 ${
                m.isHouseholdHead
                  ? 'border-primary/25 bg-[#f2f3ff]/50'
                  : 'border-slate-200/80 bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={`w-11 h-11 rounded-full font-bold text-sm flex items-center justify-center shrink-0 ${
                      m.isHouseholdHead
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-primary/10 text-primary'
                    }`}
                  >
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/family/members/${m.id}`}
                      title={m.name}
                      className="font-bold text-slate-900 hover:text-primary truncate block text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                    >
                      {m.name}
                    </Link>
                    <div className="flex items-center gap-1.5 flex-wrap mt-1 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          m.isHouseholdHead
                            ? 'bg-primary/10 text-primary'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {m.relationship}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          hasKnownBloodType
                            ? 'font-bold text-slate-800 bg-slate-100'
                            : 'text-slate-500 bg-slate-100'
                        }`}
                      >
                        {m.bloodType}
                      </span>
                      <span className="text-slate-500">
                        {m.gender} • {ageDisplay}
                      </span>
                      {m.membershipStatus === 'LOCKED_ACTIVE' && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                          Đang tham gia gói
                        </span>
                      )}
                      {m.membershipStatus === 'LOCKED_PENDING' && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/70">
                          Chờ xử lý gói
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenEdit(m)}
                    className="h-11 w-11 rounded-xl bg-white text-slate-500 hover:text-primary border border-slate-200 flex items-center justify-center focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40"
                    title="Sửa thông tin"
                    aria-label={`Sửa thông tin của ${m.name}`}
                  >
                    <span
                      className="material-symbols-outlined text-[18px]"
                      aria-hidden="true"
                    >
                      edit
                    </span>
                  </button>
                  {!m.isHouseholdHead && (
                    <button
                      type="button"
                      disabled={isLockedInContract}
                      onClick={() => {
                        if (!isLockedInContract) onOpenDelete(m);
                      }}
                      className={`h-11 w-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-400/50 ${
                        isLockedInContract
                          ? 'text-slate-300 cursor-not-allowed opacity-60'
                          : 'text-slate-400 hover:text-rose-600'
                      }`}
                      title={
                        isLockedInContract
                          ? 'Không thể tách thành viên đang thuộc hợp đồng đang mở'
                          : 'Gỡ khỏi danh sách'
                      }
                      aria-label={`Gỡ ${m.name} khỏi danh sách`}
                    >
                      <span
                        className="material-symbols-outlined text-[18px]"
                        aria-hidden="true"
                      >
                        delete
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 divide-x divide-slate-200/70 rounded-xl bg-slate-50/90 py-2 text-xs">
                <div className="px-2.5 space-y-0.5 min-w-0">
                  <div className="text-[11px] font-semibold text-slate-500">
                    Bệnh nền
                  </div>
                  <div
                    className={`font-medium break-words first-letter:uppercase ${
                      hasChronic ? 'text-amber-800' : 'text-emerald-700'
                    }`}
                  >
                    {chronicText}
                  </div>
                </div>
                <div className="px-2.5 space-y-0.5 min-w-0">
                  <div className="text-[11px] font-semibold text-slate-500">
                    Dị ứng
                  </div>
                  <div
                    className={`font-medium break-words ${
                      hasAllergy ? 'text-rose-700' : 'text-slate-600'
                    }`}
                  >
                    {allergySummary}
                  </div>
                </div>
              </div>

              {canAttachToContract && (
                <div className="pt-1">
                  <select
                    aria-label={`Gắn ${m.name} vào gói chăm sóc`}
                    disabled={attachingMemberId === m.id}
                    defaultValue=""
                    onChange={(e) => {
                      const targetContractId = e.target.value;
                      if (targetContractId) {
                        void onAttachToContract(m, targetContractId);
                        e.target.value = '';
                      }
                    }}
                    className="w-full h-10 rounded-xl border border-primary/30 bg-primary/5 px-3 text-xs font-semibold text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <option value="">
                      {attachingMemberId === m.id
                        ? 'Đang gắn vào gói...'
                        : '+ Gắn vào gói còn suất'}
                    </option>
                    {attachableContracts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} (còn {c.remainingSlots} suất)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-slate-100">
                <Link
                  href={`/family/medical-book?patientId=${encodeURIComponent(m.id)}`}
                  className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-primary bg-white border border-slate-200/90 hover:bg-[#f2f3ff] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <span
                    className="material-symbols-outlined text-[16px]"
                    aria-hidden="true"
                  >
                    clinical_notes
                  </span>
                  <span>Sổ khám</span>
                </Link>
                <Link
                  href={`/family/members/${m.id}`}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-primary/10 text-primary font-semibold text-xs inline-flex items-center justify-center gap-1.5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <span>Xem hồ sơ</span>
                  <span
                    className="material-symbols-outlined text-[16px]"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </Link>
              </div>
            </div>
          );
        })}

        {remainingSlots !== null && remainingSlots > 0 && !hasSearchQuery && (
          <button
            type="button"
            onClick={onOpenAdd}
            className="min-h-14 rounded-2xl border-2 border-dashed border-slate-300 hover:border-primary hover:bg-primary/5 p-4 flex items-center justify-center gap-2 text-xs font-semibold text-primary transition-colors cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              person_add
            </span>
            <span>
              Thêm thành viên mới (Còn {remainingSlots}/{memberLimit} suất)
            </span>
          </button>
        )}
      </div>
    </>
  );
}
