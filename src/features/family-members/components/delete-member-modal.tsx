'use client';

import { ConfirmDialog } from '@/components/shared';
import type { MemberProfile } from './family-members.utils';

interface DeleteMemberModalProps {
  member: MemberProfile | null;
  packageName: string;
  isSubmitting: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function DeleteMemberModal({
  member,
  packageName,
  isSubmitting,
  error,
  onOpenChange,
  onConfirm,
}: DeleteMemberModalProps) {
  return (
    <ConfirmDialog
      open={Boolean(member)}
      onOpenChange={onOpenChange}
      title="Gỡ thành viên khỏi danh sách?"
      description={
        member ? (
          <>
            <strong className="font-semibold text-slate-900">
              {member.name}
            </strong>{' '}
            ({member.relationship}) sẽ được gỡ khỏi danh sách thành viên của gói{' '}
            <strong className="font-semibold text-slate-900">
              {packageName}
            </strong>
            .
          </>
        ) : undefined
      }
      headerIcon={
        <span
          className="material-symbols-outlined text-[20px] text-rose-600"
          aria-hidden="true"
        >
          person_remove
        </span>
      }
      confirmLabel="Gỡ thành viên"
      cancelLabel="Hủy bỏ"
      variant="destructive"
      isLoading={isSubmitting}
      onConfirm={onConfirm}
    >
      <div className="space-y-3">
        <ul className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-xs text-slate-600 leading-relaxed">
          <li className="flex items-start gap-2">
            <span
              className="material-symbols-outlined text-[16px] text-emerald-600 shrink-0 mt-0.5"
              aria-hidden="true"
            >
              check_circle
            </span>
            <span>
              Hồ sơ sức khỏe và lịch sử khám trước đây vẫn được giữ nguyên.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span
              className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5"
              aria-hidden="true"
            >
              group_add
            </span>
            <span>
              Gia đình sẽ có lại 1 suất trống để thêm người thân khác khi cần.
            </span>
          </li>
        </ul>
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
          >
            {error}
          </div>
        )}
      </div>
    </ConfirmDialog>
  );
}
