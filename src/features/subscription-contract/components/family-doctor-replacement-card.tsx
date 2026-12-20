'use client';

import { CLINICAL_TIER_LABELS } from '@/lib/api/catalogs.api';
import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatSlotWindowShortLabel } from '@/lib/slot-windows';
import {
  doctorContinuityApi,
  DOCTOR_INCIDENT_REASON_LABELS,
  DOCTOR_INCIDENT_STATUS_LABELS,
  extractErrorMessage,
  type DoctorContinuityIncidentDto,
} from '@/lib/api';

interface FamilyDoctorReplacementCardProps {
  contractId: string;
  showResolvedCard?: boolean;
  onReplaced?: () => void;
}

function formatVnDateDdMmYyyy(raw?: string | null): string {
  if (!raw) return '—';
  const iso = raw.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return raw;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(ts));
}

function isTelehealthEncounterType(encounterType?: string | null): boolean {
  const normalized = String(encounterType || '').toUpperCase();
  return normalized === 'TELEHEALTH' || normalized === 'TELEMEDICINE';
}

export function FamilyDoctorReplacementCard({
  contractId,
  showResolvedCard = true,
  onReplaced,
}: FamilyDoctorReplacementCardProps) {
  const [incident, setIncident] = useState<DoctorContinuityIncidentDto | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectAction, setRejectAction] = useState<'WAIT_ANOTHER' | 'TERMINATE'>(
    'WAIT_ANOTHER',
  );
  const [terminateAck, setTerminateAck] = useState(false);
  const [rejectFormError, setRejectFormError] = useState<string | null>(null);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelAck, setCancelAck] = useState(false);
  const [cancelFormError, setCancelFormError] = useState<string | null>(null);

  const resetCancelModal = () => {
    setCancelModalOpen(false);
    setCancelReason('');
    setCancelAck(false);
    setCancelFormError(null);
  };

  const resetRejectModal = () => {
    setRejectOpen(false);
    setRejectReason('');
    setRejectAction('WAIT_ANOTHER');
    setTerminateAck(false);
    setRejectFormError(null);
  };

  const loadIncident = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await doctorContinuityApi.listIncidents({
        contractId,
        limit: 5,
      });
      const latest = list.items?.[0];
      if (!latest) {
        setIncident(null);
        return;
      }
      const detail = await doctorContinuityApi.getIncidentDetail(latest.id);
      setIncident(detail);
    } catch (err) {
      setIncident(null);
      setLoadError(
        extractErrorMessage(
          err,
          'Không thể tải thông tin sự cố thay thế bác sĩ.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    loadIncident();
  }, [loadIncident]);

  if (loading) {
    return null;
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
      >
        <span>{loadError}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={loadIncident}
          className="h-7 rounded-lg border-rose-300 bg-white text-xs text-rose-800 hover:bg-rose-100"
        >
          Thử lại
        </Button>
      </div>
    );
  }

  if (!incident) {
    return null;
  }

  const isOpenIncident = [
    'AWAITING_FAMILY_CHOICE',
    'OPEN',
    'PENDING_DOCTOR_ACCEPT',
    'PENDING_FAMILY_CONSENT',
    'ESCALATED_NO_REPLACEMENT',
  ].includes(incident.status);

  const canCancelWhileWaiting = [
    'AWAITING_FAMILY_CHOICE',
    'OPEN',
    'PENDING_DOCTOR_ACCEPT',
  ].includes(incident.status);

  const formatChoiceCountdown = (deadlineIso?: string | null): string => {
    if (!deadlineIso) return '24 giờ';
    const ms = Date.parse(deadlineIso) - Date.now();
    if (!Number.isFinite(ms)) return '—';
    if (ms <= 0) return 'Sắp tự chuyển sang chờ CSYT xử lý';
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    return `Còn ${h}h ${m}p`;
  };

  const handleChooseWaitFacility = async () => {
    setSubmitting(true);
    try {
      await doctorContinuityApi.submitFamilyChoice(incident.id, {
        choice: 'WAIT_FACILITY',
      });
      toast.success(
        'Đã gửi yêu cầu sang Cơ sở y tế để đề xuất bác sĩ thay thế.',
      );
      await loadIncident();
      onReplaced?.();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể gửi lựa chọn đợi CSYT xử lý.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancelContract = async () => {
    const trimmed = cancelReason.trim();
    if (trimmed.length < 10) {
      setCancelFormError('Vui lòng nhập lý do hủy hợp đồng tối thiểu 10 ký tự.');
      return;
    }
    if (!cancelAck) {
      setCancelFormError(
        'Vui lòng xác nhận đã hiểu hệ quả của việc hủy hợp đồng.',
      );
      return;
    }
    setCancelFormError(null);
    setSubmitting(true);
    try {
      await doctorContinuityApi.submitFamilyChoice(incident.id, {
        choice: 'TERMINATE',
        reason: trimmed,
      });
      toast.success('Đã hủy hợp đồng thành công.');
      resetCancelModal();
      await loadIncident();
      onReplaced?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể hủy hợp đồng.');
      setCancelFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const shouldShowResolvedCard =
    showResolvedCard &&
    incident.status === 'RESOLVED_REPLACED' &&
    Boolean(incident.addendum);

  if (!isOpenIncident && !shouldShowResolvedCard) {
    return null;
  }

  const handleApprove = async () => {
    if (!incident.familyTermsHash) {
      toast.error('Thiếu mã xác thực điều khoản bàn giao, vui lòng tải lại trang.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await doctorContinuityApi.decideFamilyReplacement(
        incident.id,
        {
          decision: 'APPROVE',
          termsHash: incident.familyTermsHash,
        },
      );
      toast.success(
        `Đã hoàn tất đồng thuận thay thế sang bác sĩ ${updated.replacementDoctor?.doctorName ?? ''}!`,
      );
      await loadIncident();
      onReplaced?.();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể xác nhận đồng thuận thay thế bác sĩ.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    const trimmedReason = rejectReason.trim();
    const isTerminate = rejectAction === 'TERMINATE';
    const invalidMessage =
      isTerminate && trimmedReason.length < 10
        ? 'Vui lòng nhập lý do chấm dứt hợp đồng tối thiểu 10 ký tự.'
        : isTerminate && !terminateAck
          ? 'Vui lòng xác nhận đã hiểu hệ quả của việc chấm dứt hợp đồng.'
          : null;
    if (invalidMessage) {
      setRejectFormError(invalidMessage);
      toast.error(invalidMessage);
      return;
    }
    setRejectFormError(null);
    setSubmitting(true);
    try {
      await doctorContinuityApi.decideFamilyReplacement(incident.id, {
        decision: 'REJECT',
        rejectAction,
        ...(trimmedReason ? { reason: trimmedReason } : {}),
      });
      toast.success(
        isTerminate
          ? 'Đã chấm dứt hợp đồng.'
          : 'Đã gửi yêu cầu Cơ sở y tế đề xuất bác sĩ thay thế khác.',
      );
      resetRejectModal();
      await loadIncident();
      onReplaced?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể gửi phản hồi từ chối.');
      setRejectFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const unresolvedConflictCount = Array.isArray(incident.upcomingEncounters)
    ? incident.upcomingEncounters.filter((e) => Boolean(e.needsReschedule)).length
    : (incident.scheduleSyncSummary?.conflictCount ?? 0);

  return (
    <section
      className="space-y-4"
      data-testid="family-doctor-replacement-section"
    >
      {/* Banner cảnh báo khi đang có sự cố mở */}
      {isOpenIncident && (
        <Card
          className="rounded-2xl border-amber-300 bg-amber-50/70 p-4 sm:p-5 space-y-2"
          data-testid="family-incident-warning-banner"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="size-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-amber-950">
                  Thông báo sự cố bất khả kháng từ phía Bác sĩ phụ trách
                </h2>
                <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[11px]">
                  {DOCTOR_INCIDENT_STATUS_LABELS[incident.status]}
                </Badge>
              </div>
              <p className="text-xs text-amber-900/90 leading-relaxed">
                Bác sĩ <strong>{incident.originalDoctor?.doctorName}</strong> không thể tiếp tục phụ trách hợp đồng do{' '}
                <strong>
                  {DOCTOR_INCIDENT_REASON_LABELS[incident.reasonCategory]}
                </strong>{' '}
                ({incident.reasonDetail}).{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-900">
                  <ShieldCheck className="size-3.5 inline" />
                  Toàn bộ hồ sơ bệnh án dọc, sinh hiệu và đơn thuốc của gia đình vẫn được bảo toàn tuyệt đối.
                </span>
              </p>
              {canCancelWhileWaiting && incident.status !== 'AWAITING_FAMILY_CHOICE' && (
                <div className="pt-2 flex flex-wrap items-center justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={() => setCancelModalOpen(true)}
                    className="rounded-lg text-xs border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                    data-testid="btn-family-cancel-while-waiting"
                  >
                    <XCircle className="mr-1.5 size-3.5" />
                    Hủy hợp đồng
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Bước gia đình chọn hướng xử lý sau báo sự cố (đếm ngược 24h) */}
      {incident.status === 'AWAITING_FAMILY_CHOICE' && (
        <Card
          className="rounded-2xl border-sky-300 bg-white p-5 space-y-4 shadow-xs"
          data-testid="family-choice-card"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Chọn hướng xử lý cho hợp đồng
              </h3>
              <Badge
                className="bg-amber-100 text-amber-900 border-amber-300 text-[11px]"
                data-testid="family-choice-countdown"
              >
                {formatChoiceCountdown(incident.familyChoiceDeadlineAt)}
              </Badge>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Vui lòng chọn trong vòng 24 giờ: đợi Cơ sở y tế{' '}
              <strong>{incident.facility?.facilityName}</strong> đề xuất bác sĩ thay thế phù hợp, hoặc hủy hợp đồng ngay. Nếu quá 24 giờ gia đình chưa chọn, hệ thống sẽ tự động chuyển yêu cầu sang Cơ sở y tế để tìm bác sĩ thay thế.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setCancelModalOpen(true)}
              className="rounded-xl text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
              data-testid="btn-family-choice-terminate"
            >
              <XCircle className="mr-1.5 size-4" />
              Hủy hợp đồng
            </Button>
            <Button
              type="button"
              disabled={submitting}
              onClick={handleChooseWaitFacility}
              className="rounded-xl text-xs bg-sky-600 hover:bg-sky-700 text-white"
              data-testid="btn-family-choice-wait"
            >
              <CheckCircle2 className="mr-1.5 size-4" />
              {submitting ? 'Đang gửi...' : 'Đợi CSYT đề xuất bác sĩ khác'}
            </Button>
          </div>
        </Card>
      )}

      {/* Card xem hồ sơ bác sĩ thay thế & đồng thuận của Gia đình */}
      {incident.status === 'PENDING_FAMILY_CONSENT' &&
        incident.proposedDoctor && (
          <Card
            className="rounded-2xl border-sky-300 bg-white p-5 space-y-4 shadow-xs"
            data-testid="family-replacement-consent-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-sky-50 p-2.5 text-sky-700 border border-sky-200">
                  <Stethoscope className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Đề xuất Bác sĩ thay thế
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Cơ sở y tế <strong>{incident.facility?.facilityName}</strong> đề xuất và bác sĩ thay thế đã xem hồ sơ, xác nhận sẵn sàng tiếp nhận hộ gia đình.
                  </p>
                </div>
              </div>
            </div>

            {/* Hồ sơ bác sĩ thay thế */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900">
                  {incident.proposedDoctor.academicTitle
                    ? `${incident.proposedDoctor.academicTitle} `
                    : ''}
                  {incident.proposedDoctor.doctorName}
                </span>
                <Badge variant="outline" className="text-[10px]">
                  Hạng:{' '}

                  {CLINICAL_TIER_LABELS[incident.proposedDoctor.clinicalTier as keyof typeof CLINICAL_TIER_LABELS] ??

                    incident.proposedDoctor.clinicalTier}
                </Badge>
                {typeof incident.proposedDoctor.ratingAvg === 'number' &&
                  Number.isFinite(incident.proposedDoctor.ratingAvg) && (
                    <Badge className="bg-amber-50 text-amber-800 border-amber-200 text-[10px]">
                      Đánh giá: {incident.proposedDoctor.ratingAvg.toFixed(1)}/5
                    </Badge>
                  )}
              </div>
              <p className="text-slate-700">
                Chuyên khoa: <strong>{incident.proposedDoctor.specialty}</strong> · Kinh nghiệm:{' '}
                <strong>{incident.proposedDoctor.experienceYears} năm</strong>
              </p>
              {incident.proposedDoctor.bio && (
                <p className="text-slate-600">{incident.proposedDoctor.bio}</p>
              )}
              {incident.doctorAcceptNote && (
                <p className="text-sky-800 italic">
                  Lời nhắn từ bác sĩ mới: &quot;{incident.doctorAcceptNote}&quot;
                </p>
              )}
            </div>

            {/* Tác động lên lịch hẹn sắp tới */}
            {(incident.upcomingEncounters?.length ?? 0) > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CalendarClock className="size-4 text-slate-600" />
                  Ảnh hưởng tới các lịch hẹn sắp tới ({incident.upcomingEncounters!.length})
                </h4>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {incident.upcomingEncounters!.map((enc) => (
                    <div
                      key={enc.id}
                      className="px-3.5 py-2.5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-xs"
                    >
                      <span className="font-medium text-slate-800">
                        {formatVnDateDdMmYyyy(enc.scheduledDate)} ·{' '}
                        Buổi {formatSlotWindowShortLabel(enc.slotWindow).toLowerCase()}{' '}
                        ({isTelehealthEncounterType(enc.encounterType) ? 'Khám từ xa' : 'Khám tại nhà'})
                      </span>
                      {enc.willConflictWithProposedDoctor ? (
                        <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[10px] w-fit">
                          Trùng lịch BS mới — sẽ được ưu tiên dời lịch
                        </Badge>
                      ) : (
                        <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200 text-[10px] w-fit">
                          Giữ nguyên ngày giờ (tự chuyển sang BS mới)
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setRejectOpen(true)}
                className="rounded-xl text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
                data-testid="btn-family-reject-replacement"
              >
                <XCircle className="mr-1.5 size-4" />
                Từ chối bác sĩ này
              </Button>
              <Button
                type="button"
                disabled={submitting}
                onClick={handleApprove}
                className="rounded-xl text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                data-testid="btn-family-approve-replacement"
              >
                <CheckCircle2 className="mr-1.5 size-4" />
                {submitting ? 'Đang xác nhận...' : 'Đồng ý thay thế bác sĩ'}
              </Button>
            </div>
          </Card>
        )}

      {/* Card xác nhận đã thay đổi bác sĩ phụ trách sau khi hoàn tất */}
      {shouldShowResolvedCard && (
        <Card
          className="rounded-2xl border-emerald-200 bg-emerald-50/50 p-4 sm:p-5 space-y-2"
          data-testid="family-replacement-addendum-card"
        >
          <div className="flex items-start gap-3">
            <FileCheck2 className="size-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-emerald-950">
                  Đã thay đổi bác sĩ phụ trách
                </h3>
                <Badge className="bg-emerald-100 text-emerald-900 border-emerald-200 text-[10px]">
                  Không phát sinh chi phí
                </Badge>
              </div>
              <p className="text-emerald-900">
                Hợp đồng đã được chuyển phụ trách từ{' '}
                <strong>{incident.originalDoctor?.doctorName}</strong> sang{' '}
                <strong>{incident.replacementDoctor?.doctorName}</strong> theo sự đồng thuận của Gia đình.
              </p>
              {unresolvedConflictCount > 0 && (
                <p className="text-amber-900 font-semibold">
                  Lưu ý: có {unresolvedConflictCount} lịch hẹn sắp tới bị trùng lịch bác sĩ mới và đã được đánh dấu cần chọn lại khung giờ.
                </p>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Dialog từ chối bác sĩ thay thế */}
      <Dialog
        open={rejectOpen}
        onOpenChange={(open) => {
          if (!open) {
            resetRejectModal();
          } else {
            setRejectOpen(true);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Từ chối bác sĩ thay thế được đề xuất</DialogTitle>
            <DialogDescription>
              Bạn có thể chờ Cơ sở y tế đề xuất bác sĩ khác phù hợp hơn hoặc chấm dứt hợp đồng ngay.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {rejectFormError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {rejectFormError}
              </p>
            )}
            <fieldset className="space-y-2 text-xs text-slate-700">
              <legend className="sr-only">Hướng xử lý tiếp theo</legend>
              {(
                [
                  ['WAIT_ANOTHER', 'Chờ CSYT đề xuất bác sĩ khác'],
                  ['TERMINATE', 'Chấm dứt hợp đồng'],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="family-reject-action"
                    value={value}
                    checked={rejectAction === value}
                    onChange={() => {
                      setRejectAction(value);
                      setRejectFormError(null);
                    }}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
            <div className="space-y-1.5">
              <Label htmlFor="family-reject-reason" className="text-xs font-semibold">
                {rejectAction === 'TERMINATE'
                  ? 'Lý do chấm dứt (bắt buộc, 10–2000 ký tự)'
                  : 'Lý do từ chối (không bắt buộc)'}
              </Label>
              <Textarea
                id="family-reject-reason"
                rows={3}
                maxLength={2000}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  setRejectFormError(null);
                }}
                placeholder="Ví dụ: Gia đình mong muốn bác sĩ có chuyên sâu hơn về nội tim mạch..."
              />
            </div>
            {rejectAction === 'TERMINATE' && (
              <label className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={terminateAck}
                  onChange={(e) => {
                    setTerminateAck(e.target.checked);
                    setRejectFormError(null);
                  }}
                />
                <span>
                  Tôi hiểu rằng việc chấm dứt hợp đồng sẽ làm mất toàn bộ quyền lợi còn lại và hủy các lịch hẹn tương lai.
                </span>
              </label>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetRejectModal}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              disabled={submitting}
              onClick={handleReject}
              data-testid="btn-family-confirm-reject"
            >
              {rejectAction === 'TERMINATE'
                ? 'Xác nhận chấm dứt hợp đồng'
                : 'Gửi phản hồi từ chối'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog hủy hợp đồng ở bước chờ lựa chọn / chờ CSYT / chờ BS đề xuất */}
      <Dialog
        open={cancelModalOpen}
        onOpenChange={(open) => {
          if (!open) resetCancelModal();
          else setCancelModalOpen(true);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xác nhận hủy hợp đồng</DialogTitle>
            <DialogDescription>
              Hợp đồng sẽ được chấm dứt và các lịch hẹn sắp tới sẽ bị hủy. Nếu đang có bác sĩ được đề xuất chờ phản hồi, hệ thống sẽ tự động rút đề xuất.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {cancelFormError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {cancelFormError}
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="family-cancel-reason" className="text-xs font-semibold">
                Lý do hủy hợp đồng (bắt buộc, 10–2000 ký tự)
              </Label>
              <Textarea
                id="family-cancel-reason"
                rows={3}
                maxLength={2000}
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  setCancelFormError(null);
                }}
                placeholder="Nêu lý do gia đình muốn hủy hợp đồng..."
              />
            </div>
            <label className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={cancelAck}
                onChange={(e) => {
                  setCancelAck(e.target.checked);
                  setCancelFormError(null);
                }}
              />
              <span>
                Tôi hiểu rằng việc hủy hợp đồng sẽ làm mất quyền lợi còn lại và hủy các lịch hẹn tương lai.
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetCancelModal}>
              Đóng
            </Button>
            <Button
              variant="destructive"
              disabled={submitting}
              onClick={handleConfirmCancelContract}
              data-testid="btn-family-confirm-cancel"
            >
              Xác nhận hủy hợp đồng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
