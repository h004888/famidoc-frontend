'use client';

import { needsRescheduleLabel } from '@/lib/utils/reschedule-notice';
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
import { encountersApi, type EncounterItem } from '@/lib/api/encounters.api';
import { formatVnDate } from '@/lib/calendar-dates';
import {
  canEnterTelehealthRoom,
  canFamilyConfirmAttendance,
} from '@/lib/encounter-dual-lane';
import {
  canRequestRescheduleByDeadline,
  FAMILY_RESCHEDULE_LIMIT,
  type Appointment,
} from './family-appointments.utils';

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
              {appointment.needsReschedule &&
                appointment.status !== 'completed' &&
                appointment.status !== 'cancelled' &&
                !appointment.pendingReschedule && (
                <div
                  data-testid="appointment-detail-needs-reschedule"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950 space-y-1"
                >
                  <p className="font-bold">{needsRescheduleLabel(appointment.rescheduleNotice)}</p>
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
                {appointment.type === 'home' && appointment.address && (
                  <div>
                    <span className="text-slate-500">Địa chỉ khám: </span>
                    <strong className="text-slate-900">{appointment.address}</strong>
                  </div>
                )}
                <div>
                  <span className="text-slate-500">Nội dung: </span>
                  <span className="text-slate-800">
                    {appointment.chiefComplaint}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {(() => {
                  const rawEnc = rawEncounters.find(
                    (e) => e.id === appointment.id,
                  );
                  const canJoin = rawEnc
                    ? canEnterTelehealthRoom(rawEnc)
                    : appointment.type === 'telehealth' &&
                      (appointment.status === 'confirmed' ||
                        appointment.status === 'in_progress');
                  if (!canJoin) return null;
                  return (
                    <Button asChild size="sm">
                      <Link
                        href={`/family/telemedicine?encounterId=${appointment.id}`}
                      >
                        Vào phòng khám Video
                      </Link>
                    </Button>
                  );
                })()}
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
                {appointment.status === 'requested' &&
                  appointment.contractStatus !== 'PENDING_ACTIVATION' && (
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
                  !appointment.pendingReschedule &&
                  (() => {
                    if (
                      appointment.contractStatus === 'PENDING_ACTIVATION' &&
                      !appointment.needsReschedule
                    ) {
                      const unlockDateLabel = appointment.contractStartDate
                        ? formatVnDate(String(appointment.contractStartDate).slice(0, 10))
                        : 'ngày có hiệu lực';
                      return (
                        <span
                          data-testid="modal-pending-activation-lock-notice"
                          className="text-[11px] font-medium text-amber-800"
                        >
                          Lịch kỳ gia hạn đã giữ chỗ · Mở khóa đổi/hủy từ {unlockDateLabel}.
                        </span>
                      );
                    }
                    const usage = appointment.rescheduleUsage;
                    const familyUsed = usage?.familyUsed ?? 0;
                    const familyLimit = usage?.familyLimit ?? FAMILY_RESCHEDULE_LIMIT;
                    const isLimitReached =
                      !appointment.needsReschedule && familyUsed >= familyLimit;
                    if (isLimitReached) {
                      return (
                        <span className="text-[11px] font-medium text-slate-500">
                          Đã hết lượt đổi lịch ({familyUsed}/{familyLimit}).
                        </span>
                      );
                    }
                    return Boolean(appointment.needsReschedule) ||
                      canRequestRescheduleByDeadline(appointment.date) ? (
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={`/family/appointments/${appointment.id}/reschedule`}
                          onClick={onClose}
                        >
                          Đề xuất đổi lịch
                        </Link>
                      </Button>
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        Đã quá hạn đổi lịch (trước 20:00 tối hôm trước).
                      </span>
                    );
                  })()}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
