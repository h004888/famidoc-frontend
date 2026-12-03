'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { VitalRecord } from './chronic-care.data';

interface ChronicCareLogsProps {
  profileName: string;
  records: VitalRecord[];
  onOpenAddModal: () => void;
}

const STATUS_BADGE: Record<
  VitalRecord['status'],
  { label: string; className: string }
> = {
  normal: {
    label: 'Bình thường',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  },
  warning: {
    label: 'Hơi cao · Chú ý',
    className: 'bg-amber-50 text-amber-800 border-amber-200/80',
  },
  critical: {
    label: 'Cần gọi Bác sĩ',
    className: 'bg-rose-50 text-rose-700 border-rose-200/80',
  },
};

export function ChronicCareLogs({
  profileName,
  records,
  onOpenAddModal,
}: ChronicCareLogsProps) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
      <div className="p-5 sm:px-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]">
              fact_check
            </span>
          </div>
          <div>
            <h3 className="font-bold text-base text-slate-900">
              Nhật Ký Các Lần Đo: {profileName} ({records.length})
            </h3>
            <p className="text-xs text-slate-500">
              Lưu trữ tự động từ thiết bị Bluetooth và các lần gia đình tự ghi
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenAddModal}
          className="self-start sm:self-auto rounded-xl bg-primary/10 hover:bg-primary/15 text-primary border-primary/20 text-xs font-semibold gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          <span>Thêm lần đo</span>
        </Button>
      </div>

      {/* Giao diện Mobile (< md): Danh sách Thẻ Nhật Ký Đo */}
      <div className="md:hidden divide-y divide-slate-100">
        {records.map((rec) => {
          const badge = STATUS_BADGE[rec.status];
          return (
            <div key={rec.id} className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold tabular-nums text-slate-800 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-primary">
                    schedule
                  </span>
                  <span>{rec.timestamp}</span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${badge.className}`}
                >
                  {badge.label}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-500 font-medium">
                    Huyết áp
                  </span>
                  <span className="font-bold tabular-nums text-sm text-primary">
                    {rec.bpSystolic}/{rec.bpDiastolic}{' '}
                    <span className="text-[10px] font-normal text-slate-400">
                      mmHg
                    </span>
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-500 font-medium">
                    Đường huyết
                  </span>
                  <span className="font-bold tabular-nums text-sm text-slate-900">
                    {rec.glucose}{' '}
                    <span className="text-[10px] font-normal text-slate-400">
                      mmol/L
                    </span>
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-500 font-medium">
                    Nhịp tim
                  </span>
                  <span className="font-semibold tabular-nums text-xs text-slate-800">
                    {rec.heartRate} nhịp/phút
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-500 font-medium">
                    Oxy máu (SpO2)
                  </span>
                  <span className="font-semibold tabular-nums text-xs text-emerald-700">
                    {rec.spo2}%
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span>
                  Ghi chú:{' '}
                  <strong className="text-slate-700">
                    {rec.notes || '—'}
                  </strong>
                </span>
                <span className="text-slate-400">{rec.device}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Giao diện Desktop (>= md): Bảng chuẩn lâm sàng thoáng & đẹp */}
      <div className="hidden md:block overflow-x-auto">
        <Table className="text-xs">
          <TableHeader>
            <TableRow className="bg-slate-50/80 border-b border-slate-100 text-slate-500 font-semibold uppercase tracking-wider text-[11px] hover:bg-slate-50/80">
              <TableHead className="py-3.5 px-6 text-slate-500">
                Thời điểm &amp; Ghi chú
              </TableHead>
              <TableHead className="py-3.5 px-6 text-slate-500">
                Huyết áp (SYS/DIA)
              </TableHead>
              <TableHead className="py-3.5 px-6 text-slate-500">
                Đường huyết
              </TableHead>
              <TableHead className="py-3.5 px-6 text-slate-500">
                Nhịp tim &amp; SpO2
              </TableHead>
              <TableHead className="py-3.5 px-6 text-slate-500">
                Thiết bị ghi nhận
              </TableHead>
              <TableHead className="py-3.5 px-6 text-right text-slate-500">
                Đánh giá
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-slate-100 text-slate-800">
            {records.map((rec) => {
              const badge = STATUS_BADGE[rec.status];
              return (
                <TableRow
                  key={rec.id}
                  className="hover:bg-slate-50/60 transition-colors"
                >
                  <TableCell className="py-4 px-6">
                    <div className="font-semibold tabular-nums text-slate-900">
                      {rec.timestamp}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {rec.notes || '—'}
                    </div>
                  </TableCell>
                  <TableCell className="py-4 px-6 whitespace-nowrap">
                    <span
                      className={`font-bold tabular-nums text-sm ${
                        rec.status === 'warning' || rec.status === 'critical'
                          ? 'text-amber-800'
                          : 'text-primary'
                      }`}
                    >
                      {rec.bpSystolic}/{rec.bpDiastolic}
                    </span>{' '}
                    <span className="text-[11px] tabular-nums text-slate-400">
                      mmHg
                    </span>
                  </TableCell>
                  <TableCell className="py-4 px-6 whitespace-nowrap">
                    <span className="font-bold tabular-nums text-sm text-slate-900">
                      {rec.glucose}
                    </span>{' '}
                    <span className="text-[11px] tabular-nums text-slate-400">
                      mmol/L
                    </span>
                  </TableCell>
                  <TableCell className="py-4 px-6 whitespace-nowrap">
                    <span className="font-semibold tabular-nums text-slate-800">
                      {rec.heartRate} bpm
                    </span>
                    <span className="mx-2 text-slate-300">·</span>
                    <span className="font-semibold tabular-nums text-emerald-700">
                      {rec.spo2}%
                    </span>
                  </TableCell>
                  <TableCell className="py-4 px-6 text-slate-500 whitespace-nowrap">
                    {rec.device}
                  </TableCell>
                  <TableCell className="py-4 px-6 text-right whitespace-nowrap">
                    <Badge
                      variant="outline"
                      className={`whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badge.className}`}
                    >
                      {badge.label}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
