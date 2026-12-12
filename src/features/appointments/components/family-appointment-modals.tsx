'use client';

import { needsRescheduleLabel } from '@/lib/utils/reschedule-notice';
import React, { useEffect, useState } from 'react';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { encountersApi, type EncounterItem } from '@/lib/api/encounters.api';
import { formatVnDate } from '@/lib/calendar-dates';
import {
  canEnterTelehealthRoom,
  canFamilyConfirmAttendance,
  isTelehealthJoinWindowExpired,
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
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  useEffect(() => {
    setCancelOpen(false);
    setCancelReason('');
    setCancelSubmitting(false);
  }, [appointment?.id]);

  const canCancelFromModal =
    Boolean(appointment) &&
    appointment?.contractStatus !== 'PENDING_ACTIVATION' &&
    (appointment?.status === 'requested' || appointment?.status === 'confirmed');

  const handleConfirmCancel = async () => {
    if (!appointment) return;
    const trimmed = cancelReason.trim();
    if (trimmed.length < 3) {
      toast.error('Vui lòng nhập lý do hủy lịch (tối thiểu 3 ký tự).');
      return;
    }
    setCancelSubmitting(true);
    try {
      await encountersApi.cancelEncounter(appointment.id, trimmed);
      toast.success(
        appointment.status === 'requested'
          ? 'Đã hủy yêu cầu và hoàn lại lượt tạm giữ.'
          : 'Đã hủy lịch khám thành công.',
      );
      setCancelOpen(false);
      setCancelReason('');
      onClose();
      await onReload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy lịch khám.');
    } finally {
      setCancelSubmitting(false);
    }
  };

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
                  if (!canJoin) {
                    const expiredVideo =
                      rawEnc &&
                      String(rawEnc.encounterType || '').toUpperCase() ===
                        'TELEHEALTH' &&
                      isTelehealthJoinWindowExpired(rawEnc);
                    if (!expiredVideo) return null;
                    return (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={`/family/telemedicine?encounterId=${appointment.id}`}
                        >
                          Xem ca Tư vấn Video
                        </Link>
                      </Button>
                    );
                  }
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
                {canCancelFromModal && !cancelOpen && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCancelOpen(true)}
                    className="text-rose-700 border-rose-200 hover:bg-rose-50"
                  >
                    {appointment.status === 'requested' ? 'Hủy yêu cầu' : 'Hủy lịch'}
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
              {canCancelFromModal && cancelOpen && (
                <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor="family-modal-cancel-reason"
                      className="text-xs font-semibold text-rose-950"
                    >
                      Lý do hủy lịch *
                    </Label>
                    <Textarea
                      id="family-modal-cancel-reason"
                      rows={2}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Nhập lý do hủy lịch (tối thiểu 3 ký tự)..."
                      className="bg-white text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={cancelSubmitting}
                      onClick={() => {
                        setCancelOpen(false);
                        setCancelReason('');
                      }}
                    >
                      Quay lại
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={cancelSubmitting || cancelReason.trim().length < 3}
                      onClick={() => void handleConfirmCancel()}
                    >
                      {cancelSubmitting ? 'Đang hủy...' : 'Xác nhận hủy lịch'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
