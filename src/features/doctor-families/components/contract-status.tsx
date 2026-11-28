import type { DoctorFamilyContractStatus } from '@/lib/api/doctors.api';
import { cn } from '@/lib/utils';
import { CONTRACT_STATUS_META } from '../lib/family-format';

export function ContractStatus({
  status,
}: {
  status?: DoctorFamilyContractStatus | null;
}) {
  if (!status) return <span className="text-slate-400">—</span>;
  const meta = CONTRACT_STATUS_META[status];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-slate-700">
      <span aria-hidden className={cn('size-2 rounded-full', meta.dot)} />
      {meta.label}
    </span>
  );
}
