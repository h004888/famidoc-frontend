'use client';

import React from 'react';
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
  representativeName: string;
  email: string;
  phone: string;
  address: string;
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
}

export function CreateFacilityDialog({
  open,
  onOpenChange,
  form,
  setForm,
  errors,
  globalError,
  isSubmitting,
  onSubmit,
  onBlurField,
  onChangeField,
}: CreateFacilityDialogProps) {
  const firstErrorField = (
    [
      'facilityName',
      'representativeName',
      'email',
      'phone',
      'address',
    ] as CreateFacilityField[]
  ).find((field) => errors[field]);

  const firstNameRef = React.useRef<HTMLInputElement>(null);
  const repNameRef = React.useRef<HTMLInputElement>(null);
  const emailRef = React.useRef<HTMLInputElement>(null);
  const phoneRef = React.useRef<HTMLInputElement>(null);
  const addressRef = React.useRef<HTMLInputElement>(null);

  const fieldRefs: Record<CreateFacilityField, React.RefObject<HTMLInputElement | null>> = {
    facilityName: firstNameRef,
    representativeName: repNameRef,
    email: emailRef,
    phone: phoneRef,
    address: addressRef,
  };

  // BR-CREATE-03: chỉ focus ô lỗi đầu tiên khi bấm submit (không giật focus lúc blur).
  const handleFormSubmit = (e: React.FormEvent) => {
    onSubmit(e);
    requestAnimationFrame(() => {
      const target = (
        [
          'facilityName',
          'representativeName',
          'email',
          'phone',
          'address',
        ] as CreateFacilityField[]
      ).find((field) => fieldRefs[field].current?.getAttribute('aria-invalid') === 'true');
      if (target) {
        fieldRefs[target].current?.focus();
      }
    });
  };

  const fieldErrorProps = (field: CreateFacilityField) => ({
    id: `create-facility-${field}`,
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': errors[field] ? `err-${field}` : undefined,
  });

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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="rounded-2xl border-slate-200 sm:max-w-lg"
        // ST-CREATE-01: đang gửi POST thì chặn đóng modal bằng Escape/click nền.
        onEscapeKeyDown={(event) => {
          if (isSubmitting) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (isSubmitting) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (isSubmitting) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900">
            Tạo tài khoản Cơ sở Y tế mới
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Hệ thống sẽ sinh mật khẩu ngẫu nhiên an toàn và tự động gửi thông tin đăng nhập qua email liên hệ của cơ sở y tế.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleFormSubmit} noValidate className="space-y-3">
          {globalError && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700"
            >
              {globalError}
            </p>
          )}
          <div className="space-y-1">
            <Label htmlFor="create-facility-facilityName" className="text-xs font-semibold">
              Tên Cơ sở Y tế <span className="text-rose-500">*</span>
            </Label>
            <Input
              ref={firstNameRef}
              type="text"
              required
              maxLength={FACILITY_NAME_MAX_LENGTH}
              value={form.facilityName}
              onChange={(e) => onChangeField('facilityName', e.target.value)}
              onBlur={() => onBlurField('facilityName')}
              placeholder="Bệnh viện Đa khoa Quốc tế FamiDoc"
              className={cn('rounded-xl text-xs', errors.facilityName && 'border-rose-400')}
              {...fieldErrorProps('facilityName')}
            />
            {renderError('facilityName')}
          </div>
          <div className="space-y-1">
            <Label htmlFor="create-facility-representativeName" className="text-xs font-semibold">
              Người đại diện <span className="text-rose-500">*</span>
            </Label>
            <Input
              ref={repNameRef}
              type="text"
              required
              maxLength={REPRESENTATIVE_NAME_MAX_LENGTH}
              value={form.representativeName}
              onChange={(e) => onChangeField('representativeName', e.target.value)}
              onBlur={() => onBlurField('representativeName')}
              placeholder="TS.BS Nguyễn Văn A"
              className={cn('rounded-xl text-xs', errors.representativeName && 'border-rose-400')}
              {...fieldErrorProps('representativeName')}
            />
            {renderError('representativeName')}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="create-facility-email" className="text-xs font-semibold">
                Email liên hệ <span className="text-rose-500">*</span>
              </Label>
              <Input
                ref={emailRef}
                type="email"
                inputMode="email"
                required
                maxLength={EMAIL_MAX_LENGTH}
                value={form.email}
                onChange={(e) => onChangeField('email', e.target.value)}
                onBlur={() => onBlurField('email')}
                placeholder="contact@hospital.vn"
                className={cn('rounded-xl text-xs', errors.email && 'border-rose-400')}
                {...fieldErrorProps('email')}
              />
              {renderError('email')}
            </div>
            <div className="space-y-1">
              <Label htmlFor="create-facility-phone" className="text-xs font-semibold">
                Số điện thoại <span className="text-rose-500">*</span>
              </Label>
              <Input
                ref={phoneRef}
                type="text"
                inputMode="numeric"
                required
                maxLength={15}
                value={form.phone}
                onChange={(e) => onChangeField('phone', e.target.value)}
                onBlur={() => onBlurField('phone')}
                placeholder="0912345678"
                className={cn('rounded-xl text-xs', errors.phone && 'border-rose-400')}
                {...fieldErrorProps('phone')}
              />
              {renderError('phone')}
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="create-facility-address" className="text-xs font-semibold">
              Địa chỉ trụ sở{' '}
              <span className="text-[11px] font-normal text-slate-500">(không bắt buộc)</span>
            </Label>
            <Input
              ref={addressRef}
              type="text"
              maxLength={ADDRESS_MAX_LENGTH}
              value={form.address}
              onChange={(e) => onChangeField('address', e.target.value)}
              onBlur={() => onBlurField('address')}
              placeholder="Số 10 Phố Huế, Hai Bà Trưng, Hà Nội"
              className={cn('rounded-xl text-xs', errors.address && 'border-rose-400')}
              {...fieldErrorProps('address')}
            />
            {renderError('address')}
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="cursor-pointer rounded-xl text-xs font-semibold"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="cursor-pointer rounded-xl text-xs font-bold"
            >
              {isSubmitting ? 'Đang khởi tạo...' : 'Khởi tạo & Gửi Email'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
