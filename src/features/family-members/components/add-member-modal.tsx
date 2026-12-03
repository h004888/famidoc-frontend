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
  type DraftAllergyItem,
} from './family-members.utils';
import { MemberMedicalDetailsSection } from './member-form-blocks';

interface AddMemberModalProps {
  open: boolean;
  isSubmitting: boolean;
  error: string | null;
  errorRef: React.RefObject<HTMLDivElement | null>;
  packageName: string;
  doctorName?: string;
  remainingSlots: number | null;
  memberLimit: number | null;
  name: string;
  birthDate: string;
  relation: string;
  gender: 'Nam' | 'Nữ' | 'Khác';
  bloodType: string;
  heightCm: string;
  weightKg: string;
  chronic: string;
  allergyRows: DraftAllergyItem[];
  onOpenChange: (open: boolean) => void;
  onNameChange: (v: string) => void;
  onBirthDateChange: (v: string) => void;
  onRelationChange: (v: string) => void;
  onGenderChange: (v: 'Nam' | 'Nữ' | 'Khác') => void;
  onBloodTypeChange: (v: string) => void;
  onHeightChange: (v: string) => void;
  onWeightChange: (v: string) => void;
  onChronicChange: (v: string) => void;
  onAddAllergyRow: () => void;
  onUpdateAllergyRow: (
    id: string,
    patch: Partial<Omit<DraftAllergyItem, 'id' | 'persistedId'>>,
  ) => void;
  onRemoveAllergyRow: (id: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function AddMemberModal({
  open,
  isSubmitting,
  error,
  errorRef,
  packageName,
  doctorName,
  remainingSlots,
  memberLimit,
  name,
  birthDate,
  relation,
  gender,
  bloodType,
  heightCm,
  weightKg,
  chronic,
  allergyRows,
  onOpenChange,
  onNameChange,
  onBirthDateChange,
  onRelationChange,
  onGenderChange,
  onBloodTypeChange,
  onHeightChange,
  onWeightChange,
  onChronicChange,
  onAddAllergyRow,
  onUpdateAllergyRow,
  onRemoveAllergyRow,
  onSubmit,
}: AddMemberModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] flex flex-col rounded-2xl p-0 overflow-hidden border-slate-200/80 gap-0">
        <DialogHeader className="px-6 pr-12 py-3.5 bg-slate-50/80 border-b border-slate-200/80 text-left shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <span
                className="material-symbols-outlined text-[19px]"
                aria-hidden="true"
              >
                person_add
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="font-bold text-base text-slate-900 truncate">
                Thêm thành viên gia đình
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 truncate mt-0.5">
                {packageName} · {doctorName || 'Bác sĩ Gia đình FamiDoc'}
                {remainingSlots !== null && memberLimit !== null
                  ? ` · Còn ${remainingSlots}/${memberLimit} suất trống`
                  : ''}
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

            <div>
              <Label
                htmlFor="add-member-name"
                className="block font-semibold text-slate-700 mb-1"
              >
                Họ và tên người thân <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="add-member-name"
                type="text"
                required
                maxLength={120}
                aria-invalid={Boolean(error && !name.trim())}
                value={name}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="Ví dụ: Nguyễn Thị Lan"
                className="min-h-11 sm:h-10 rounded-xl bg-slate-50/50 focus:bg-white text-slate-900 font-semibold text-base sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label
                  htmlFor="add-member-dob"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Ngày tháng năm sinh <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="add-member-dob"
                  type="date"
                  required
                  aria-invalid={Boolean(
                    error && Boolean(validateBirthDateInput(birthDate, true)),
                  )}
                  max={getTodayIsoInVietnam()}
                  value={birthDate}
                  onChange={(e) => onBirthDateChange(e.target.value)}
                  className="min-h-11 sm:h-10 rounded-xl bg-slate-50/50 focus:bg-white text-slate-900 font-semibold text-base sm:text-sm"
                />
              </div>

              <div>
                <Label
                  htmlFor="add-member-relation"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Quan hệ với chủ hộ
                </Label>
                <select
                  id="add-member-relation"
                  value={relation}
                  onChange={(e) => onRelationChange(e.target.value)}
                  className="w-full min-h-11 sm:h-10 px-3.5 rounded-xl border border-input bg-slate-50/50 focus:bg-white text-slate-900 font-semibold text-base sm:text-sm focus:border-primary outline-none"
                >
                  {STANDARD_RELATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <Label className="block font-semibold text-slate-700 mb-1">
                  Giới tính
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
                      aria-pressed={gender === g}
                      onClick={() => onGenderChange(g)}
                      className={`min-h-11 sm:min-h-10 py-2 rounded-xl font-semibold border transition-all cursor-pointer ${
                        gender === g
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
                  htmlFor="add-member-blood-type"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Nhóm máu
                </Label>
                <select
                  id="add-member-blood-type"
                  value={bloodType}
                  onChange={(e) => onBloodTypeChange(e.target.value)}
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label
                  htmlFor="add-member-height"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Chiều cao (cm){' '}
                  <span className="font-normal text-slate-500">(tùy chọn)</span>
                </Label>
                <Input
                  id="add-member-height"
                  type="number"
                  min={30}
                  max={250}
                  step="0.1"
                  value={heightCm}
                  onChange={(e) => onHeightChange(e.target.value)}
                  placeholder="VD: 168"
                  className="min-h-11 sm:h-10 rounded-xl bg-slate-50/50 focus:bg-white text-slate-900 text-base sm:text-sm"
                />
              </div>
              <div>
                <Label
                  htmlFor="add-member-weight"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Cân nặng (kg){' '}
                  <span className="font-normal text-slate-500">(tùy chọn)</span>
                </Label>
                <Input
                  id="add-member-weight"
                  type="number"
                  min={1}
                  max={300}
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => onWeightChange(e.target.value)}
                  placeholder="VD: 62"
                  className="min-h-11 sm:h-10 rounded-xl bg-slate-50/50 focus:bg-white text-slate-900 text-base sm:text-sm"
                />
              </div>
            </div>

            <MemberMedicalDetailsSection
              inputId="add-member-chronic"
              collapsedHint="Nhấn để bổ sung"
              chronicValue={chronic}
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
              onClick={() => onOpenChange(false)}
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
                check_circle
              </span>
              <span>{isSubmitting ? 'Đang lưu...' : 'Lưu thành viên'}</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
