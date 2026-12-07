'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  BLOOD_TYPE_OPTIONS,
  getTodayIsoInVietnam,
  STANDARD_RELATION_OPTIONS,
  validateBirthDateInput,
  validateFullNameInput,
  type DraftAllergyItem,
  type MemberProfile,
} from './family-members.utils';
import { MemberMedicalDetailsSection } from './member-form-blocks';

interface EditMemberModalProps {
  member: MemberProfile | null;
  isSubmitting: boolean;
  error: string | null;
  errorRef: React.RefObject<HTMLDivElement | null>;
  chronicInput: string;
  allergyRows: DraftAllergyItem[];
  onOpenChange: (open: boolean) => void;
  onMemberChange: (member: MemberProfile) => void;
  onChronicChange: (v: string) => void;
  onAddAllergyRow: () => void;
  onUpdateAllergyRow: (
    id: string,
    patch: Partial<Omit<DraftAllergyItem, 'id' | 'persistedId'>>,
  ) => void;
  onRemoveAllergyRow: (id: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function EditMemberModal({
  member,
  isSubmitting,
  error,
  errorRef,
  chronicInput,
  allergyRows,
  onOpenChange,
  onMemberChange,
  onChronicChange,
  onAddAllergyRow,
  onUpdateAllergyRow,
  onRemoveAllergyRow,
  onClose,
  onSubmit,
}: EditMemberModalProps) {
  return (
    <Dialog open={Boolean(member)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] flex flex-col rounded-2xl p-0 overflow-hidden border-slate-200/80 gap-0">
        {member && (
          <>
            <DialogHeader className="px-6 pr-12 py-3.5 bg-slate-50/80 border-b border-slate-200/80 text-left shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <span
                    className="material-symbols-outlined text-[19px]"
                    aria-hidden="true"
                  >
                    edit
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <DialogTitle className="font-bold text-base text-slate-900 truncate">
                    Cập nhật thông tin thành viên
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 truncate mt-0.5">
                    {member.name} · {member.relationship}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <form
              onSubmit={onSubmit}
              noValidate
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs">
                {error && (
                  <div
                    ref={errorRef}
                    role="alert"
                    aria-live="assertive"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium break-words"
                  >
                    {error}
                  </div>
                )}

                {member.verificationStatus === 'VERIFIED' && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                    Thông tin định danh (họ tên, ngày sinh, giới tính, quan hệ) đã được bác sĩ xác minh và khóa thay đổi. Bạn vẫn có thể cập nhật nhóm máu, bệnh nền và dị ứng.
                  </div>
                )}

                {member.verificationStatus === 'NEEDS_CORRECTION' &&
                  member.verificationNote && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
                      Yêu cầu chỉnh sửa từ bác sĩ: {member.verificationNote}
                    </div>
                  )}

                <div>
                  <Label
                    htmlFor="edit-member-name"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Họ và tên <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="edit-member-name"
                    type="text"
                    required
                    disabled={member.verificationStatus === 'VERIFIED'}
                    maxLength={100}
                    aria-invalid={Boolean(
                      error && Boolean(validateFullNameInput(member.name)),
                    )}
                    value={member.name}
                    onChange={(e) =>
                      onMemberChange({ ...member, name: e.target.value })
                    }
                    className="min-h-11 sm:h-10 rounded-xl bg-slate-50/50 focus:bg-white text-slate-900 font-semibold text-base sm:text-sm disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label
                      htmlFor="edit-member-dob"
                      className="block font-semibold text-slate-700 mb-1"
                    >
                      Ngày tháng năm sinh <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="edit-member-dob"
                      type="date"
                      required
                      disabled={member.verificationStatus === 'VERIFIED'}
                      max={getTodayIsoInVietnam()}
                      aria-invalid={Boolean(
                        error &&
                          Boolean(
                            validateBirthDateInput(
                              member.rawDateOfBirth,
                              true,
                            ),
                          ),
                      )}
                      value={member.rawDateOfBirth}
                      onChange={(e) =>
                        onMemberChange({
                          ...member,
                          rawDateOfBirth: e.target.value,
                        })
                      }
                      className="min-h-11 sm:h-10 rounded-xl bg-slate-50/50 focus:bg-white text-slate-900 font-semibold text-base sm:text-sm disabled:opacity-60"
                    />
                  </div>

                  <div>
                    {member.isHouseholdHead ? (
                      <div className="space-y-1">
                        <span className="block font-semibold text-slate-700">
                          Vai trò trong gia đình
                        </span>
                        <div className="min-h-11 sm:h-10 px-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary shrink-0">
                            Chủ hộ
                          </span>
                          <span className="text-[11px] text-slate-600">
                            Cố định theo tài khoản
                          </span>
                        </div>
                      </div>
                    ) : (
                      <>
                        <Label
                          htmlFor="edit-member-relation"
                          className="block font-semibold text-slate-700 mb-1"
                        >
                          Quan hệ với chủ hộ
                        </Label>
                        <select
                          id="edit-member-relation"
                          disabled={member.verificationStatus === 'VERIFIED'}
                          value={member.relationship}
                          onChange={(e) =>
                            onMemberChange({
                              ...member,
                              relationship: e.target.value,
                            })
                          }
                          className="w-full min-h-11 sm:h-10 px-3.5 rounded-xl border border-input bg-slate-50/50 focus:bg-white text-slate-900 font-semibold text-base sm:text-sm focus:border-primary outline-none disabled:opacity-60"
                        >
                          {!STANDARD_RELATION_OPTIONS.some(
                            (opt) => opt.value === member.relationship,
                          ) && (
                            <option value={member.relationship}>
                              {member.relationship}
                            </option>
                          )}
                          {STANDARD_RELATION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-8">
                    <Label className="block font-semibold text-slate-700 mb-1">
                      Giới tính <span className="text-rose-500">*</span>
                    </Label>
                    <div
                      role="radiogroup"
                      aria-label="Giới tính"
                      className="grid grid-cols-3 gap-2"
                    >
                      {(['Nam', 'Nữ', 'Khác'] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          disabled={member.verificationStatus === 'VERIFIED'}
                          aria-pressed={member.gender === g}
                          onClick={() =>
                            onMemberChange({ ...member, gender: g })
                          }
                          className={`min-h-11 sm:min-h-10 py-2 rounded-xl font-semibold border transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                            member.gender === g
                              ? 'bg-primary/10 border-primary text-primary'
                              : 'border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-4">
                    <Label
                      htmlFor="edit-member-blood-type"
                      className="block font-semibold text-slate-700 mb-1"
                    >
                      Nhóm máu
                    </Label>
                    <select
                      id="edit-member-blood-type"
                      value={member.bloodType}
                      onChange={(e) =>
                        onMemberChange({
                          ...member,
                          bloodType: e.target.value,
                        })
                      }
                      className="w-full min-h-11 sm:h-10 px-3 rounded-xl border border-input bg-slate-50/50 focus:bg-white text-slate-900 font-semibold text-base sm:text-sm focus:border-primary outline-none"
                    >
                      {BLOOD_TYPE_OPTIONS.map((bt) => (
                        <option key={bt} value={bt}>
                          {bt}
                        </option>
                      ))}
                      <option value="Chưa rõ">Chưa rõ</option>
                    </select>
                  </div>
                </div>

                <MemberMedicalDetailsSection
                  inputId="edit-member-chronic"
                  detailsKey={member.id}
                  defaultOpen={
                    Boolean(chronicInput.trim()) || allergyRows.length > 0
                  }
                  collapsedHint="Nhấn để chỉnh sửa"
                  chronicValue={chronicInput}
                  onChronicChange={onChronicChange}
                  allergyRows={allergyRows}
                  onAddAllergy={onAddAllergyRow}
                  onUpdateAllergy={onUpdateAllergyRow}
                  onRemoveAllergy={onRemoveAllergyRow}
                />
              </div>

              <div className="shrink-0 px-6 py-3.5 bg-slate-50/80 border-t border-slate-200/80 flex items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={onClose}
                  className="flex-1 min-h-11 sm:h-10 rounded-xl text-xs sm:text-sm font-semibold bg-white"
                >
                  Hủy bỏ
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 min-h-11 sm:h-10 rounded-xl text-xs sm:text-sm font-semibold gap-1.5"
                >
                  <span
                    className="material-symbols-outlined text-[18px]"
                    aria-hidden="true"
                  >
                    check
                  </span>
                  <span>{isSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                </Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
