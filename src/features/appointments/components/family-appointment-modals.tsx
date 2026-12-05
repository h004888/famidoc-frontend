'use client';

import React from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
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
import { Textarea } from '@/components/ui/textarea';
import { encountersApi, type EncounterItem } from '@/lib/api/encounters.api';
import type { PatientDto } from '@/lib/api/patients.api';
import { canFamilyConfirmAttendance } from '@/lib/encounter-dual-lane';
import type { Appointment } from './family-appointments.utils';

interface AppointmentDetailDialogProps {
  appointment: Appointment | null;
  rawEncounters: EncounterItem[];
  onClose: () => void;
  onConfirmArrival: (encounter: EncounterItem) => void;
  onReload: () => Promise<void>;
}

export function AppointmentDetailDialog({
  appointment,
  rawEncounters,
  onClose,
  onConfirmArrival,
  onReload,
}: AppointmentDetailDialogProps) {
  return (
    <Dialog open={Boolean(appointment)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md rounded-2xl">
        {appointment && (
          <>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-900">
                {appointment.type === 'home'
                  ? 'Khám Bác sĩ Tại Nhà'
                  : 'Tư vấn Video (Telehealth)'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 tabular-nums">
                {appointment.time} · {appointment.displayDate}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-xs">
              {appointment.needsReschedule && (
                <div
                  data-testid="appointment-detail-needs-reschedule"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950 space-y-1"
                >
                  <p className="font-bold">Cần dời lịch (trùng lịch BS thay thế)</p>
                  <p className="text-amber-900">
                    {appointment.rescheduleNotice ||
                      'Lịch hẹn bị trùng khung giờ với bác sĩ thay thế, vui lòng chọn lại khung giờ phù hợp.'}
                  </p>
                </div>
              )}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                <div>
                  <span className="text-slate-500">Đối tượng: </span>
                  <strong className="text-slate-900">
                    {appointment.patientName}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Bác sĩ: </span>
                  <strong className="text-slate-900">
                    {appointment.doctorName} ({appointment.hospital})
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Nội dung: </span>
                  <span className="text-slate-800">
                    {appointment.chiefComplaint}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {appointment.type === 'telehealth' &&
                  (appointment.status === 'confirmed' ||
                    appointment.status === 'in_progress') && (
                    <Button asChild size="sm">
                      <Link
                        href={`/family/telemedicine?encounterId=${appointment.id}`}
                      >
                        Vào phòng khám Video
                      </Link>
                    </Button>
                  )}
                {(() => {
                  const rawEnc = rawEncounters.find(
                    (e) => e.id === appointment.id,
                  );
                  if (!rawEnc || !canFamilyConfirmAttendance(rawEnc))
                    return null;
                  return (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        onClose();
                        onConfirmArrival(rawEnc);
                      }}
                      className="bg-emerald-700 hover:bg-emerald-800 text-white"
                    >
                      Xác nhận bác sĩ đến thăm khám
                    </Button>
                  );
                })()}
                {appointment.status === 'requested' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const id = appointment.id;
                      onClose();
                      void encountersApi
                        .cancelEncounter(
                          id,
                          'Gia đình hủy yêu cầu chờ duyệt',
                        )
                        .then(() => {
                          toast.success(
                            'Đã hủy yêu cầu và hoàn lại lượt tạm giữ.',
                          );
                          return onReload();
                        })
                        .catch((err) =>
                          toast.error(
                            err instanceof Error
                              ? err.message
                              : 'Không thể hủy yêu cầu.',
                          ),
                        );
                    }}
                    className="text-rose-700 border-rose-200 hover:bg-rose-50"
                  >
                    Hủy yêu cầu
                  </Button>
                )}
                {(appointment.status === 'confirmed' ||
                  (appointment.status === 'requested' &&
                    appointment.needsReschedule)) &&
                  !appointment.pendingReschedule && (
                    <Button asChild variant="outline" size="sm">
                      <Link
                        href={`/family/appointments/${appointment.id}/reschedule`}
                        onClick={onClose}
                      >
                        Đề xuất đổi lịch
                      </Link>
                    </Button>
                  )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface TelehealthBookingDialogProps {
  open: boolean;
  todayIso: string;
  familyMembers: PatientDto[];
  patientId: string;
  date: string;
  time: string;
  reason: string;
  error: string;
  submitting: boolean;
  onOpenChange: (open: boolean) => void;
  onPatientChange: (id: string) => void;
  onDateChange: (date: string) => void;
  onTimeChange: (time: string) => void;
  onReasonChange: (reason: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function TelehealthBookingDialog({
  open,
  todayIso,
  familyMembers,
  patientId,
  date,
  time,
  reason,
  error,
  submitting,
  onOpenChange,
  onPatientChange,
  onDateChange,
  onTimeChange,
  onReasonChange,
  onSubmit,
}: TelehealthBookingDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
            <span className="material-symbols-outlined text-sky-600 text-[20px]">
              video_call
            </span>
            <span>Đặt lịch Tư vấn Video</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Chọn khung giờ và mô tả vấn đề sức khỏe. Bác sĩ phụ trách sẽ duyệt
            lịch trực tuyến cho gia đình (chỉ cần 2 bên Gia đình &amp; Bác sĩ).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-1">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          {familyMembers.length > 0 && (
            <div className="space-y-1.5">
              <Label
                htmlFor="telehealth-member"
                className="text-xs font-semibold text-slate-700"
              >
                Thành viên cần tư vấn
              </Label>
              <select
                id="telehealth-member"
                value={patientId}
                onChange={(e) => onPatientChange(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary/20"
              >
                {familyMembers.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label
                htmlFor="telehealth-date"
                className="text-xs font-semibold text-slate-700"
              >
                Ngày tư vấn
              </Label>
              <Input
                id="telehealth-date"
                type="date"
                min={todayIso}
                value={date}
                onChange={(e) => onDateChange(e.target.value)}
                required
                className="h-10 rounded-xl text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="telehealth-time"
                className="text-xs font-semibold text-slate-700"
              >
                Khung giờ
              </Label>
              <select
                id="telehealth-time"
                value={time}
                onChange={(e) => onTimeChange(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 tabular-nums focus:outline-hidden focus:ring-2 focus:ring-primary/20"
              >
                <option value="09:00">Ca Sáng</option>
                <option value="14:00">Ca Chiều</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="telehealth-reason"
              className="text-xs font-semibold text-slate-700"
            >
              Triệu chứng / Vấn đề cần hỏi Bác sĩ
            </Label>
            <Textarea
              id="telehealth-reason"
              rows={3}
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder="Ví dụ: Đo huyết áp sáng nay hơi cao, muốn hỏi chỉnh liều thuốc..."
              required
              className="rounded-xl text-xs resize-none"
            />
          </div>

          <div className="flex gap-2.5 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="flex-1 rounded-xl font-semibold"
            >
              Hủy bỏ
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-xl font-semibold"
            >
              {submitting ? 'Đang gửi...' : 'Gửi yêu cầu Tư vấn'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
