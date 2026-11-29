import React from 'react';
import { Label } from '@/components/ui/label';

export function RequiredLabel({
  htmlFor,
  children,
  className,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Label htmlFor={htmlFor} className={className}>
      {children} <span className="text-red-600">*</span>
    </Label>
  );
}

export function FieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p className="text-xs font-medium text-red-600">{message}</p>;
}
