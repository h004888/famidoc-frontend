'use client';

import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  AdminFacilityItem,
  FacilityTierCatalogItem,
} from '@/lib/api/facilities.api';
import { cn } from '@/lib/utils';
import {
  ADDRESS_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  FACILITY_NAME_MAX_LENGTH,
  REPRESENTATIVE_NAME_MAX_LENGTH,
  type CreateFacilityField,
} from '../constants/facility-validation';

export interface CreateFacilityFormState {
  facilityName: string;
  facilityTierId: string;
  representativeName: string;
  email: string;
  phone: string;
  address: string;
}

const TECHNICAL_LEVEL_GROUPS: ReadonlyArray<{
  level: FacilityTierCatalogItem['technicalLevel'];
  label: string;
  shortLabel: string;
}> = [
  {
    level: 'SPECIALIZED',
    label: 'Cấp Chuyên sâu (Luật KBCB 2023)',
    shortLabel: 'Cấp Chuyên sâu',
  },
  {
    level: 'BASIC',
    label: 'Cấp Cơ bản (Luật KBCB 2023)',
    shortLabel: 'Cấp Cơ bản',
  },
  {
    level: 'INITIAL',
    label: 'Cấp Ban đầu (Luật KBCB 2023)',
    shortLabel: 'Cấp Ban đầu',
  },
];

function technicalLevelShortLabel(level?: string | null): string {
  return (
    TECHNICAL_LEVEL_GROUPS.find((g) => g.level === level)?.shortLabel ??
    'Cấp Ban đầu'
  );
}

interface CreateFacilityDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: CreateFacilityFormState;
  setForm: React.Dispatch<React.SetStateAction<CreateFacilityFormState>>;
  errors: Record<string, string>;
  globalError?: string | null;
  isSubmitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
  /** C3: làm sạch + validate ngay khi rời ô. */
  onBlurField: (field: CreateFacilityField) => void;
  /** C3: sau lần lỗi đầu, validate lại ngay khi gõ. */
  onChangeField: (field: CreateFacilityField, value: string) => void;
  /** Danh mục hạng CSYT chuẩn Việt Nam từ GET /api/v1/admin/facility-tiers. */
  tierCatalog: FacilityTierCatalogItem[];
  isLoadingTiers: boolean;
  tiersLoadError: string | null;
  onRetryLoadTiers: () => void;
  /** DEC-04 / ST-CREATE-02: form đã có dữ liệu thay đổi so với mặc định. */
  isDirty: boolean;
  /** DEC-02 / BR-RESEND-01: CSYT vừa tạo thành công nhưng gửi email thất bại. */
  failedEmailFacility: AdminFacilityItem | null;
  isResendingEmail: boolean;
  resendError: string | null;
  onResendCredentials: () => void;
  onCloseAfterFailedEmail: () => void;
}

export function CreateFacilityDialog({
  open,
  onOpenChange,
  form,
  errors,
  globalError,
  isSubmitting,
  onSubmit,
  onBlurField,
  onChangeField,
  tierCatalog,
  isLoadingTiers,
  tiersLoadError,
  onRetryLoadTiers,
  isDirty,
  failedEmailFacility,
  isResendingEmail,
  resendError,
  onResendCredentials,
  onCloseAfterFailedEmail,
}: CreateFacilityDialogProps) {
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const firstNameRef = useRef<HTMLInputElement>(null);
  const tierTriggerRef = useRef<HTMLButtonElement>(null);
  const repNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);

  const groupedTiers = useMemo(
    () =>
      TECHNICAL_LEVEL_GROUPS.map((group) => ({
        ...group,
        items: tierCatalog.filter((t) => t.technicalLevel === group.level),
      })).filter((group) => group.items.length > 0),
    [tierCatalog],
  );

  // ST-CREATE-02 / DEC-04: kiểm tra dirty trước khi đóng modal.
  const requestCloseDialog = () => {
    if (isSubmitting || isResendingEmail) return;
    if (failedEmailFacility) {
      onCloseAfterFailedEmail();
      return;
    }
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onOpenChange(false);
  };

  // BR-CREATE-03: chỉ focus ô lỗi đầu tiên khi bấm submit (không giật focus lúc blur).
  const handleFormSubmit = (e: React.FormEvent) => {
    onSubmit(e);
    requestAnimationFrame(() => {
      const orderedTargets: Array<{
        field: CreateFacilityField;
        el: HTMLElement | null;
      }> = [
        { field: 'facilityName', el: firstNameRef.current },
        { field: 'facilityTierId', el: tierTriggerRef.current },
        { field: 'address', el: addressRef.current },
        { field: 'representativeName', el: repNameRef.current },
        { field: 'email', el: emailRef.current },
        { field: 'phone', el: phoneRef.current },
      ];
      const firstInvalid = orderedTargets.find(
        (item) => item.el?.getAttribute('aria-invalid') === 'true',
      );
      firstInvalid?.el?.focus();
    });
  };

  const fieldErrorProps = (field: CreateFacilityField, hasHint = false) => {
    const describedBy = [
      hasHint ? `hint-${field}` : null,
      errors[field] ? `err-${field}` : null,
    ]
      .filter(Boolean)
      .join(' ');
    return {
      id: `create-facility-${field}`,
      'aria-invalid': Boolean(errors[field]),
      'aria-describedby': describedBy || undefined,
    };
  };

  const renderError = (field: CreateFacilityField) =>
    errors[field] ? (
      <p
        id={`err-${field}`}
        role="alert"
        className="text-[11px] font-medium text-rose-600"
      >
        {errors[field]}
      </p>
    ) : null;

  const isBusy = isSubmitting || isResendingEmail;
  const submitDisabled =
    isSubmitting || isLoadingTiers || Boolean(tiersLoadError) || tierCatalog.length === 0;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            onOpenChange(true);
          } else {
            requestCloseDialog();
          }
        }}
      >
        <DialogContent
          className="max-h-[90vh] overflow-y-auto rounded-2xl border-slate-200 sm:max-w-lg"
          onEscapeKeyDown={(event) => {
            if (isBusy) {
              event.preventDefault();
              return;
            }
            if (!failedEmailFacility && isDirty) {
              event.preventDefault();
              setShowDiscardConfirm(true);
            }
          }}
          onPointerDownOutside={(event) => {
            if (isBusy) {
              event.preventDefault();
              return;
            }
            if (!failedEmailFacility && isDirty) {
              event.preventDefault();
              setShowDiscardConfirm(true);
            }
          }}
          onInteractOutside={(event) => {
            if (isBusy) {
              event.preventDefault();
              return;
            }
            if (!failedEmailFacility && isDirty) {
              event.preventDefault();
              setShowDiscardConfirm(true);
            }
          }}
        >
          {failedEmailFacility ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base font-bold text-amber-900">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  Đã tạo tài khoản nhưng chưa gửi được email đăng nhập
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-600">
                  Tài khoản đã được khởi tạo thành công ở trạng thái Chờ nộp hồ sơ pháp lý.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs text-slate-700">
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-1.5">
                  <p className="font-semibold text-slate-900">
                    {failedEmailFacility.facilityName}
                    {failedEmailFacility.facilityTierCatalog ? (
                      <span className="ml-1 font-normal text-slate-600">
                        ({failedEmailFacility.facilityTierCatalog.nameVi} —{' '}
                        {technicalLevelShortLabel(
                          failedEmailFacility.facilityTierCatalog.technicalLevel,
                        )}
                        )
                      </span>
                    ) : null}
                  </p>
                  <p>
                    Hệ thống chưa gửi được email chứa mật khẩu tạm tới địa chỉ:{' '}
                    <span className="font-semibold text-slate-900">
                      {failedEmailFacility.email}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Bạn có thể bấm gửi lại ngay hoặc thao tác lại trong trang chi tiết cơ sở.
                  </p>
                </div>
                {resendError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700"
                  >
                    {resendError}
                  </p>
                )}
              </div>
              <DialogFooter className="gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isResendingEmail}
                  onClick={onCloseAfterFailedEmail}
                  className="cursor-pointer rounded-xl text-xs font-semibold"
                >
                  Đóng
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isResendingEmail}
                  onClick={onResendCredentials}
                  className="cursor-pointer rounded-xl text-xs font-bold"
                >
                  {isResendingEmail
                    ? 'Đang gửi lại...'
                    : 'Gửi lại email đăng nhập'}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-slate-900">
                  Tạo tài khoản Cơ sở Y tế mới
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Hệ thống sẽ sinh mật khẩu ngẫu nhiên an toàn và tự động gửi thông tin đăng nhập qua email liên hệ của cơ sở y tế.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
                {globalError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700"
                  >
                    {globalError}
                  </p>
                )}

                {/* Cụm 1: Thông tin định danh cơ sở (IA-02) */}
                <div className="space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Thông tin định danh cơ sở
                  </p>
                  <div className="space-y-1">
                    <Label
                      htmlFor="create-facility-facilityName"
                      className="text-xs font-semibold"
                    >
                      Tên Cơ sở Y tế <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      ref={firstNameRef}
                      type="text"
                      autoComplete="organization"
                      required
                      maxLength={FACILITY_NAME_MAX_LENGTH}
                      value={form.facilityName}
                      onChange={(e) =>
                        onChangeField('facilityName', e.target.value)
                      }
                      onBlur={() => onBlurField('facilityName')}
                      placeholder="Bệnh viện Đa khoa Quốc tế FamiDoc"
                      className={cn(
                        'rounded-xl text-xs',
                        errors.facilityName && 'border-rose-400',
                      )}
                      {...fieldErrorProps('facilityName')}
                    />
                    {renderError('facilityName')}
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="create-facility-facilityTierId"
                      className="text-xs font-semibold"
                    >
                      Hạng Cơ sở Y tế <span className="text-rose-500">*</span>
                    </Label>
                    {tiersLoadError ? (
                      <div
                        role="alert"
                        className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700"
                      >
                        <span>
                          Không tải được danh mục Hạng Cơ sở Y tế.
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={onRetryLoadTiers}
                          className="h-7 rounded-lg px-2 text-[11px]"
                        >
                          <RefreshCw className="mr-1 h-3 w-3" aria-hidden="true" />
                          Thử tải lại
                        </Button>
                      </div>
                    ) : (
                      <Select
                        value={form.facilityTierId}
                        onValueChange={(value) =>
                          onChangeField('facilityTierId', value)
                        }
                        disabled={isLoadingTiers || isSubmitting}
                      >
                        <SelectTrigger
                          ref={tierTriggerRef}
                          className={cn(
                            'h-9 w-full rounded-xl text-xs',
                            errors.facilityTierId && 'border-rose-400',
                          )}
                          {...fieldErrorProps('facilityTierId', true)}
                        >
                          <SelectValue
                            placeholder={
                              isLoadingTiers
                                ? 'Đang tải danh mục hạng cơ sở y tế...'
                                : 'Chọn hạng cơ sở y tế'
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {groupedTiers.map((group) => (
                            <SelectGroup key={group.level}>
                              <SelectLabel className="text-[11px] font-bold text-slate-500">
                                {group.label}
                              </SelectLabel>
                              {group.items.map((tier) => (
                                <SelectItem
                                  key={tier.id}
                                  value={tier.id}
                                  className="text-xs"
                                >
                                  {tier.nameVi} ({group.shortLabel})
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    <p id="hint-facilityTierId" className="text-[11px] text-slate-500">
                      Phân loại theo Luật KBCB 2023 &amp; xếp hạng BV; dùng tính phụ thu gói.
                    </p>
                    {renderError('facilityTierId')}
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="create-facility-address"
                      className="text-xs font-semibold"
                    >
                      Địa chỉ trụ sở <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      ref={addressRef}
                      type="text"
                      autoComplete="street-address"
                      required
                      maxLength={ADDRESS_MAX_LENGTH}
                      value={form.address}
                      onChange={(e) => onChangeField('address', e.target.value)}
                      onBlur={() => onBlurField('address')}
                      placeholder="Số 10 Phố Huế, Hai Bà Trưng, Hà Nội"
                      className={cn(
                        'rounded-xl text-xs',
                        errors.address && 'border-rose-400',
                      )}
                      {...fieldErrorProps('address', true)}
                    />
                    <p id="hint-address" className="text-[11px] text-slate-500">
                      Địa chỉ cơ sở chính — dùng phân biệt nếu cùng hệ thống có nhiều chi nhánh.
                    </p>
                    {renderError('address')}
                  </div>
                </div>

                {/* Cụm 2: Người đại diện & Tài khoản đăng nhập (IA-03) */}
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Người đại diện &amp; Tài khoản đăng nhập
                  </p>
                  <div className="space-y-1">
                    <Label
                      htmlFor="create-facility-representativeName"
                      className="text-xs font-semibold"
                    >
                      Người đại diện <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      ref={repNameRef}
                      type="text"
                      autoComplete="name"
                      required
                      maxLength={REPRESENTATIVE_NAME_MAX_LENGTH}
                      value={form.representativeName}
                      onChange={(e) =>
                        onChangeField('representativeName', e.target.value)
                      }
                      onBlur={() => onBlurField('representativeName')}
                      placeholder="TS.BS Nguyễn Văn A"
                      className={cn(
                        'rounded-xl text-xs',
                        errors.representativeName && 'border-rose-400',
                      )}
                      {...fieldErrorProps('representativeName')}
                    />
                    {renderError('representativeName')}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label
                        htmlFor="create-facility-email"
                        className="text-xs font-semibold"
                      >
                        Email liên hệ <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        ref={emailRef}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        required
                        maxLength={EMAIL_MAX_LENGTH}
                        value={form.email}
                        onChange={(e) => onChangeField('email', e.target.value)}
                        onBlur={() => onBlurField('email')}
                        placeholder="contact@hospital.vn"
                        className={cn(
                          'rounded-xl text-xs',
                          errors.email && 'border-rose-400',
                        )}
                        {...fieldErrorProps('email', true)}
                      />
                      <p id="hint-email" className="text-[11px] text-slate-500">
                        Dùng đăng nhập &amp; nhận mật khẩu.
                      </p>
                      {renderError('email')}
                    </div>
                    <div className="space-y-1">
                      <Label
                        htmlFor="create-facility-phone"
                        className="text-xs font-semibold"
                      >
                        Số di động người đại diện{' '}
                        <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        ref={phoneRef}
                        type="text"
                        inputMode="numeric"
                        autoComplete="tel"
                        required
                        maxLength={15}
                        value={form.phone}
                        onChange={(e) => onChangeField('phone', e.target.value)}
                        onBlur={() => onBlurField('phone')}
                        placeholder="0912345678"
                        className={cn(
                          'rounded-xl text-xs',
                          errors.phone && 'border-rose-400',
                        )}
                        {...fieldErrorProps('phone', true)}
                      />
                      <p id="hint-phone" className="text-[11px] text-slate-500">
                        SĐT cá nhân (03/05/07/08/09); hotline cơ sở bổ sung sau.
                      </p>
                      {renderError('phone')}
                    </div>
                  </div>
                </div>

                <DialogFooter className="gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={requestCloseDialog}
                    className="cursor-pointer rounded-xl text-xs font-semibold"
                  >
                    Hủy
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={submitDisabled}
                    className="cursor-pointer rounded-xl text-xs font-bold"
                  >
                    {isSubmitting ? 'Đang khởi tạo...' : 'Khởi tạo & Gửi Email'}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={showDiscardConfirm}
        onOpenChange={setShowDiscardConfirm}
      >
        <AlertDialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm font-bold text-slate-900">
              Xác nhận hủy biểu mẫu
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-600">
              Bạn có dữ liệu chưa lưu. Bạn có chắc chắn muốn hủy và đóng biểu mẫu?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs font-semibold">
              Tiếp tục nhập
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowDiscardConfirm(false);
                onOpenChange(false);
              }}
              className="rounded-xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-700"
            >
              Xác nhận hủy
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
