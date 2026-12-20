'use client';

import React from 'react';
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

interface DeleteOrDeactivateDialogProps {
  open: boolean;
  itemName: string;
  isSubmitting?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function DeleteOrDeactivateDialog({
  open,
  itemName,
  isSubmitting,
  onOpenChange,
  onConfirm,
}: DeleteOrDeactivateDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Xóa hoặc ngừng áp dụng “{itemName}”?</AlertDialogTitle>
          <AlertDialogDescription>
            Nếu mục này chưa được sử dụng, hệ thống sẽ xóa khỏi danh mục. Nếu đã gắn với cơ sở y
            tế, bác sĩ, phiên ghép hoặc hợp đồng, hệ thống sẽ tự chuyển sang trạng thái{' '}
            <strong>Ngừng áp dụng</strong> để bảo toàn dữ liệu cũ.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Hủy</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            disabled={isSubmitting}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            {isSubmitting ? 'Đang xử lý…' : 'Xác nhận'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
