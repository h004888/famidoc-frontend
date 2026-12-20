'use client';

import React, { useEffect, useState } from 'react';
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
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

export type TierFieldOption = { value: string; label: string };

export interface TierFormFieldConfig {
  key: string;
  label: string;
  type: 'text' | 'number' | 'textarea' | 'select' | 'switch';
  required?: boolean;
  disabledOnEdit?: boolean;
  placeholder?: string;
  options?: TierFieldOption[];
}

interface TierFormDialogProps {
  open: boolean;
  title: string;
  description?: string;
  isEdit: boolean;
  fields: TierFormFieldConfig[];
  initialValues: Record<string, string | number | boolean>;
  isSubmitting?: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: Record<string, string | number | boolean>) => Promise<void> | void;
}

const CODE_REGEX = /^[A-Z][A-Z0-9_]{1,39}$/;

export function TierFormDialog({
  open,
  title,
  description,
  isEdit,
  fields,
  initialValues,
  isSubmitting,
  onOpenChange,
  onSubmit,
}: TierFormDialogProps) {
  const [values, setValues] = useState<Record<string, string | number | boolean>>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const prevOpenRef = React.useRef(false);
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setValues(initialValues);
      setErrors({});
    }
    prevOpenRef.current = open;
  }, [open, initialValues]);

  const validate = () => {
    const nextErrors: Record<string, string> = {};
    for (const f of fields) {
      const val = values[f.key];
      if (f.required && (val === undefined || val === null || String(val).trim() === '')) {
        nextErrors[f.key] = `Vui lòng nhập ${f.label.toLowerCase()}.`;
        continue;
      }
      if (f.key === 'code' && !isEdit && typeof val === 'string' && !CODE_REGEX.test(val.trim())) {
        nextErrors[f.key] = 'Mã chỉ gồm chữ IN HOA, số, dấu "_" (2-40 ký tự, bắt đầu bằng chữ).';
      }
      if (f.type === 'number' && val !== '' && val !== undefined) {
        const n = Number(val);
        const min = f.key === 'rankOrder' ? 1 : 0;
        if (!Number.isInteger(n) || n < min) {
          nextErrors[f.key] = `${f.label} phải là số nguyên >= ${min}.`;
        }
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    await onSubmit(values);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {fields.map((f) => {
            const disabled = isSubmitting || (isEdit && f.disabledOnEdit);
            const err = errors[f.key];
            if (f.type === 'switch') {
              return (
                <div
                  key={f.key}
                  className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2"
                >
                  <Label htmlFor={`field-${f.key}`} className="text-sm font-medium">
                    {f.label}
                  </Label>
                  <Switch
                    id={`field-${f.key}`}
                    checked={Boolean(values[f.key])}
                    disabled={disabled}
                    onCheckedChange={(checked) =>
                      setValues((prev) => ({ ...prev, [f.key]: checked }))
                    }
                  />
                </div>
              );
            }
            return (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={`field-${f.key}`}>
                  {f.label}
                  {f.required && <span className="ml-1 text-red-500">*</span>}
                </Label>
                {f.type === 'textarea' ? (
                  <Textarea
                    id={`field-${f.key}`}
                    rows={3}
                    disabled={disabled}
                    placeholder={f.placeholder}
                    value={String(values[f.key] ?? '')}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                  />
                ) : f.type === 'select' ? (
                  <Select
                    value={String(values[f.key] ?? '')}
                    disabled={disabled}
                    onValueChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
                  >
                    <SelectTrigger id={`field-${f.key}`}>
                      <SelectValue placeholder={f.placeholder ?? 'Chọn…'} />
                    </SelectTrigger>
                    <SelectContent>
                      {(f.options ?? []).map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id={`field-${f.key}`}
                    type={f.type}
                    disabled={disabled}
                    placeholder={f.placeholder}
                    value={String(values[f.key] ?? '')}
                    onChange={(e) => {
                      const next =
                        f.key === 'code' ? e.target.value.toUpperCase() : e.target.value;
                      setValues((prev) => ({ ...prev, [f.key]: next }));
                    }}
                  />
                )}
                {err && <p className="text-xs text-red-600">{err}</p>}
              </div>
            );
          })}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Đang lưu…' : isEdit ? 'Lưu thay đổi' : 'Tạo mới'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
