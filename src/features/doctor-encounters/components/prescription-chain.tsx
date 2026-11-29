'use client';

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import type {
  FamilyPrescriptionDetail,
  PrescriptionChangeType,
} from '@/lib/api/prescriptions.api';

export type PrescriptionChainItem = Pick<
  FamilyPrescriptionDetail,
  | 'id'
  | 'prescriptionCode'
  | 'status'
  | 'instructions'
  | 'details'
  | 'prescribedDate'
  | 'replaces'
  | 'replacedBy'
  | 'replacementReason'
  | 'discontinuedMedications'
>;

export interface PrescriptionChainProps {
  prescriptions: PrescriptionChainItem[];
  currentPrescriptionId?: string;
}

const CHANGE_TYPE_LABELS: Record<
  PrescriptionChangeType,
  { label: string; className: string }
> = {
  NEW: {
    label: 'Mới',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  KEEP: {
    label: 'Giữ nguyên',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  DOSE_CHANGED: {
    label: 'Đổi liều',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
};

function formatDateVn(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}

function buildChainNewestFirst(
  prescriptions: PrescriptionChainItem[],
  currentPrescriptionId?: string,
): PrescriptionChainItem[] {
  if (prescriptions.length === 0) return [];

  const byId = new Map(prescriptions.map((p) => [p.id, p]));
  const replacedIds = new Set(
    prescriptions.map((p) => p.replaces?.id).filter((id): id is string => Boolean(id)),
  );

  let cursor: PrescriptionChainItem | undefined =
    (currentPrescriptionId ? byId.get(currentPrescriptionId) : undefined) ??
    prescriptions.find((p) => !replacedIds.has(p.id)) ??
    prescriptions[0];

  const chain: PrescriptionChainItem[] = [];
  const visited = new Set<string>();

  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    chain.push(cursor);
    cursor = cursor.replaces?.id ? byId.get(cursor.replaces.id) : undefined;
  }

  for (const item of prescriptions) {
    if (!visited.has(item.id)) {
      visited.add(item.id);
      chain.push(item);
    }
  }

  return chain;
}

export function PrescriptionChain({
  prescriptions,
  currentPrescriptionId,
}: PrescriptionChainProps) {
  const chain = buildChainNewestFirst(prescriptions, currentPrescriptionId);

  if (chain.length === 0) {
    return (
      <Card className="p-5 border border-slate-200 bg-white text-xs text-slate-500">
        Chưa có lịch sử đơn thuốc.
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {chain.map((rx, index) => {
        const maxDays = rx.details.reduce(
          (max, d) => (d.durationDays > max ? d.durationDays : max),
          0,
        );
        const discontinued = rx.discontinuedMedications ?? [];

        return (
          <Card
            key={rx.id}
            data-testid="prescription-chain-item"
            className="p-4 border border-slate-200 bg-white space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900">{rx.prescriptionCode}</span>
                {index === 0 && (
                  <Badge className="bg-teal-600 text-white text-[10px]">Hiện tại</Badge>
                )}
              </div>
              <div className="flex items-center gap-3 text-slate-600 tabular-nums">
                <span>Ngày kê: {formatDateVn(rx.prescribedDate)}</span>
                {maxDays > 0 && <span>{maxDays} ngày</span>}
              </div>
            </div>

            <ul className="space-y-1.5">
              {rx.details.map((d) => {
                const changeMeta = d.changeType ? CHANGE_TYPE_LABELS[d.changeType] : null;
                return (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <span className="text-slate-800">
                      <strong>
                        {d.medicationName}
                        {d.strength ? ` ${d.strength}` : ''}
                      </strong>{' '}
                      — {d.dosage}, {d.frequency} ({d.durationDays} ngày)
                    </span>
                    {changeMeta && (
                      <Badge variant="outline" className={`text-[10px] ${changeMeta.className}`}>
                        {changeMeta.label}
                      </Badge>
                    )}
                  </li>
                );
              })}
            </ul>

            {discontinued.length > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2 space-y-1">
                {discontinued.map((item, idx) => (
                  <div key={`${item.medicationName}-${idx}`} className="text-rose-900">
                    Đã ngừng: {item.medicationName} – {item.reason}
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
