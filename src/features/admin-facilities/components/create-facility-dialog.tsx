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
  isSubmitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function CreateFacilityDialog({
  open,
  onOpenChange,
  form,
  setForm,
  errors,
  isSubmitting,
  onSubmit,
}: CreateFacilityDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900">
            Tạo tài khoản Cơ sở Y tế mới
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Hệ thống sẽ sinh mật khẩu ngẫu nhiên an toàn và tự động gửi thông tin đăng nhập qua email liên hệ của cơ sở y tế.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="create-facility-name" className="text-xs font-semibold">
              Tên Cơ sở Y tế <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="create-facility-name"
              required
              value={form.facilityName}
              onChange={(e) => setForm((p) => ({ ...p, facilityName: e.target.value }))}
              placeholder="Bệnh viện Đa khoa Quốc tế FamiDoc"
              className="rounded-xl text-xs"
            />
            {errors.facilityName && (
              <p className="text-[11px] font-medium text-rose-600">{errors.facilityName}</p>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="create-facility-rep" className="text-xs font-semibold">
              Người đại diện <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="create-facility-rep"
              required
              value={form.representativeName}
              onChange={(e) => setForm((p) => ({ ...p, representativeName: e.target.value }))}
              placeholder="TS.BS Nguyễn Văn A"
              className="rounded-xl text-xs"
            />
            {errors.representativeName && (
              <p className="text-[11px] font-medium text-rose-600">{errors.representativeName}</p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="create-facility-email" className="text-xs font-semibold">
                Email liên hệ <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="create-facility-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="contact@hospital.vn"
                className="rounded-xl text-xs"
              />
              {errors.email && (
                <p className="text-[11px] font-medium text-rose-600">{errors.email}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="create-facility-phone" className="text-xs font-semibold">
                Số điện thoại <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="create-facility-phone"
                required
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="0912345678"
                className="rounded-xl text-xs"
              />
              {errors.phone && (
                <p className="text-[11px] font-medium text-rose-600">{errors.phone}</p>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="create-facility-address" className="text-xs font-semibold">
              Địa chỉ trụ sở
            </Label>
            <Input
              id="create-facility-address"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              placeholder="Số 10 Phố Huế, Hai Bà Trưng, Hà Nội"
              className="rounded-xl text-xs"
            />
            {errors.address && (
              <p className="text-[11px] font-medium text-rose-600">{errors.address}</p>
            )}
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs font-semibold"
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
