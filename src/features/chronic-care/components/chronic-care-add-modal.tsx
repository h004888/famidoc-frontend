'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ChronicCareAddModalProps {
  open: boolean;
  profileName: string;
  profileAge: number;
  bpSys: string;
  bpDia: string;
  glucose: string;
  heartRate: string;
  spo2: string;
  notes: string;
  onOpenChange: (open: boolean) => void;
  onBpSysChange: (v: string) => void;
  onBpDiaChange: (v: string) => void;
  onGlucoseChange: (v: string) => void;
  onHeartRateChange: (v: string) => void;
  onSpo2Change: (v: string) => void;
  onNotesChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ChronicCareAddModal({
  open,
  profileName,
  profileAge,
  bpSys,
  bpDia,
  glucose,
  heartRate,
  spo2,
  notes,
  onOpenChange,
  onBpSysChange,
  onBpDiaChange,
  onGlucoseChange,
  onHeartRateChange,
  onSpo2Change,
  onNotesChange,
  onSubmit,
}: ChronicCareAddModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl p-0 overflow-hidden border-slate-200/80 gap-0">
        <DialogHeader className="px-6 py-5 bg-primary text-primary-foreground text-left">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">
                add_chart
              </span>
            </div>
            <div className="min-w-0">
              <DialogTitle className="font-bold text-base text-white truncate">
                Ghi Nhận Số Đo Sức Khỏe Mới
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100 truncate mt-0.5">
                Người thân: {profileName} ({profileAge} tuổi)
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={onSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <Label className="block font-semibold text-slate-700 mb-1.5">
              Chỉ số Huyết áp (mmHg) <span className="text-rose-500">*</span>
            </Label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">
                  Tâm thu (SYS)
                </span>
                <Input
                  type="number"
                  required
                  min={60}
                  max={250}
                  value={bpSys}
                  onChange={(e) => onBpSysChange(e.target.value)}
                  placeholder="120"
                  className="h-10 rounded-xl bg-slate-50/50 focus:bg-white font-bold tabular-nums text-sm text-slate-900"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">
                  Tâm trương (DIA)
                </span>
                <Input
                  type="number"
                  required
                  min={40}
                  max={160}
                  value={bpDia}
                  onChange={(e) => onBpDiaChange(e.target.value)}
                  placeholder="80"
                  className="h-10 rounded-xl bg-slate-50/50 focus:bg-white font-bold tabular-nums text-sm text-slate-900"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <Label className="block font-semibold text-slate-700 mb-1">
                Đường huyết
              </Label>
              <Input
                type="number"
                step="0.1"
                value={glucose}
                onChange={(e) => onGlucoseChange(e.target.value)}
                placeholder="5.6"
                className="h-10 rounded-xl bg-slate-50/50 focus:bg-white font-bold tabular-nums text-xs sm:text-sm text-slate-900"
              />
              <span className="text-[10px] tabular-nums text-slate-400 mt-0.5 block">
                mmol/L
              </span>
            </div>
            <div>
              <Label className="block font-semibold text-slate-700 mb-1">
                Nhịp tim
              </Label>
              <Input
                type="number"
                value={heartRate}
                onChange={(e) => onHeartRateChange(e.target.value)}
                placeholder="75"
                className="h-10 rounded-xl bg-slate-50/50 focus:bg-white font-bold tabular-nums text-xs sm:text-sm text-slate-900"
              />
              <span className="text-[10px] tabular-nums text-slate-400 mt-0.5 block">
                nhịp/phút
              </span>
            </div>
            <div>
              <Label className="block font-semibold text-slate-700 mb-1">
                Oxy SpO2
              </Label>
              <Input
                type="number"
                value={spo2}
                onChange={(e) => onSpo2Change(e.target.value)}
                placeholder="98"
                className="h-10 rounded-xl bg-slate-50/50 focus:bg-white font-bold tabular-nums text-xs sm:text-sm text-slate-900"
              />
              <span className="text-[10px] tabular-nums text-slate-400 mt-0.5 block">
                %
              </span>
            </div>
          </div>

          <div>
            <Label className="block font-semibold text-slate-700 mb-1.5">
              Thời điểm / Ghi chú lúc đo
            </Label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {[
                'Đo trước ăn sáng',
                'Sau ăn tối 2 tiếng',
                'Trước khi đi ngủ',
                'Khi thấy hơi mệt',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onNotesChange(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    notes === preset
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <Input
              type="text"
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder="Hoặc tự nhập ghi chú..."
              className="h-10 rounded-xl bg-slate-50/50 focus:bg-white text-slate-900 text-xs sm:text-sm"
            />
          </div>

          <div className="flex gap-2.5 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="flex-1 h-10 rounded-xl text-xs sm:text-sm font-semibold"
            >
              Hủy bỏ
            </Button>
            <Button
              type="submit"
              className="flex-1 h-10 rounded-xl text-xs sm:text-sm font-semibold gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">
                check_circle
              </span>
              <span>Lưu số đo</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
