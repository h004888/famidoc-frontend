'use client';

import React from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

/**
 * Ảnh đại diện trong portal: chưa có ảnh hoặc ảnh tải lỗi thì hiện chữ viết tắt,
 * không bao giờ hiện biểu tượng ảnh vỡ.
 */
export function ProfileAvatar({
  src,
  name,
  className,
}: {
  src?: string | null;
  name?: string | null;
  className?: string;
}) {
  const initials =
    (name || '')
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'FD';
  return (
    <Avatar className={cn('size-14 border border-slate-200', className)}>
      {src && (
        <AvatarImage src={src} alt={`Ảnh đại diện ${name ?? ''}`.trim()} className="object-cover" />
      )}
      <AvatarFallback className="text-base font-bold">{initials}</AvatarFallback>
    </Avatar>
  );
}
