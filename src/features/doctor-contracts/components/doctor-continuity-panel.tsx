'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  ShieldAlert,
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
import {
  contractsApi,
  doctorContinuityApi,
  doctorsApi,
  DOCTOR_INCIDENT_REASON_LABELS,
  DOCTOR_INCIDENT_STATUS_LABELS,
  extractErrorMessage,
  type CareNeedsSummaryDto,
  type DoctorContinuityIncidentDto,
  type DoctorIncidentReason,
} from '@/lib/api';
import { useAuth } from '@/features/auth/context/auth-context';

export interface ActiveContractSummary {
  id: string;
  contractNumber: string;
  familyRepresentativeName?: string | null;
  packageName?: string | null;
}

interface DoctorContinuityPanelProps {
  currentDoctorId?: string | null;
  activeContracts?: ActiveContractSummary[];
  onUpdated?: () => void;
}

const OPEN_INCIDENT_STATUSES = new Set([
  'OPEN',
  'PENDING_DOCTOR_ACCEPT',
  'PENDING_FAMILY_CONSENT',
  'ESCALATED_NO_REPLACEMENT',
]);

const REASON_OPTIONS: DoctorIncidentReason[] = [
  'ILLNESS',
  'ACCIDENT',
  'LONG_LEAVE',
  'OTHER_FORCE_MAJEURE',
];

export function DoctorContinuityPanel({
  currentDoctorId,
  activeContracts,
  onUpdated,
}: DoctorContinuityPanelProps) {
  const { user } = useAuth();
  const currentUserId = user?.id ?? null;
  const [incidents, setIncidents] = useState<DoctorContinuityIncidentDto[]>([]);
  const [doctorAvailability, setDoctorAvailability] = useState<{
    acceptingNewContracts?: boolean;
    unavailableReason?: string | null;
    unavailableSince?: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modal báo sự cố bất khả kháng
  const [reportOpen, setReportOpen] = useState(false);
  const [reasonCategory, setReasonCategory] =
    useState<DoctorIncidentReason>('ILLNESS');
  const [reasonDetail, setReasonDetail] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [reportFormError, setReportFormError] = useState<string | null>(null);
  const [submittingReport, setSubmittingReport] = useState(false);

  // Modal xem tóm tắt hồ sơ sức khỏe gia đình
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [careSummary, setCareSummary] = useState<CareNeedsSummaryDto | null>(null);

  // Modal từ chối tiếp nhận bàn giao
  const [rejectTarget, setRejectTarget] =
    useState<DoctorContinuityIncidentDto | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [rejectFormError, setRejectFormError] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const resetReportModal = () => {
    setReasonCategory('ILLNESS');
    setReasonDetail('');
    setEvidenceNote('');
    setReportFormError(null);
  };

  const resetRejectModal = () => {
    setRejectTarget(null);
    setRejectNote('');
    setRejectFormError(null);
  };

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await doctorContinuityApi.listIncidents({ limit: 50 });
      setIncidents(res.items ?? []);
    } catch (err) {
      setLoadError(
        extractErrorMessage(err, 'Không thể tải danh sách hồ sơ sự cố & bàn giao.'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDoctorAvailability = useCallback(async () => {
    if (typeof doctorsApi?.getDoctorMe !== 'function') return;
    try {
      const me = await doctorsApi.getDoctorMe();
      if (me) {
        setDoctorAvailability({
          acceptingNewContracts: me.acceptingNewContracts,
          unavailableReason: me.unavailableReason ?? null,
          unavailableSince: me.unavailableSince ?? null,
        });
      }
    } catch {
      // Bỏ qua nếu không tải được trạng thái availability
    }
  }, []);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useEffect(() => {
    loadDoctorAvailability();
  }, [loadDoctorAvailability]);

  const hasIdentity = Boolean(currentDoctorId || currentUserId);
  const isProposedToMe = (item: DoctorContinuityIncidentDto) =>
    Boolean(
      (currentDoctorId && item.proposedDoctorId === currentDoctorId) ||
        (currentUserId && item.proposedDoctor?.userId === currentUserId),
    );
  const isReplacementOfMine = (item: DoctorContinuityIncidentDto) =>
    Boolean(
      (currentDoctorId && item.replacementDoctorId === currentDoctorId) ||
        (currentUserId && item.replacementDoctor?.userId === currentUserId),
    );
  const isOriginalOfMine = (item: DoctorContinuityIncidentDto) =>
    Boolean(
      (currentDoctorId && item.originalDoctorId === currentDoctorId) ||
        (currentUserId && item.originalDoctor?.userId === currentUserId),
    );

  const incomingHandovers = incidents.filter(
    (item) =>
      item.status === 'PENDING_DOCTOR_ACCEPT' &&
      hasIdentity &&
      isProposedToMe(item),
  );

  const acceptedHandovers = incidents.filter(
    (item) =>
      hasIdentity &&
      !isOriginalOfMine(item) &&
      (isProposedToMe(item) || isReplacementOfMine(item)) &&
      (item.status === 'PENDING_FAMILY_CONSENT' ||
        item.status === 'RESOLVED_REPLACED'),
  );

  const ownIncidents = incidents.filter(
    (item) =>
      !incomingHandovers.some((handover) => handover.id === item.id) &&
      !acceptedHandovers.some((handover) => handover.id === item.id) &&
      (!hasIdentity || isOriginalOfMine(item)),
  );

  const openIncidentContractIds = new Set(
    ownIncidents
      .filter((item) => OPEN_INCIDENT_STATUSES.has(item.status))
      .map((item) => item.contractId),
  );

  const eligibleActiveContracts = (activeContracts ?? []).filter(
    (contract) => !openIncidentContractIds.has(contract.id),
  );
  const alreadyOpenActiveCount =
    (activeContracts?.length ?? 0) - eligibleActiveContracts.length;

  const handleReportIncident = async () => {
    const trimmedDetail = reasonDetail.trim();
    const trimmedEvidence = evidenceNote.trim();

    if (trimmedDetail.length < 10) {
      const msg = 'Vui lòng mô tả chi tiết sự cố tối thiểu 10 ký tự.';
      setReportFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedDetail.length > 2000) {
      const msg = 'Mô tả chi tiết sự cố không được vượt quá 2000 ký tự.';
      setReportFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedEvidence.length > 2000) {
      const msg = 'Ghi chú chứng từ không được vượt quá 2000 ký tự.';
      setReportFormError(msg);
      toast.error(msg);
      return;
    }

    setReportFormError(null);
    setSubmittingReport(true);
    try {
      const result = await doctorContinuityApi.reportIncident({
        reasonCategory,
        reasonDetail: trimmedDetail,
        evidenceNote: trimmedEvidence || undefined,
      });
      if (result.createdCount > 0) {
        toast.success(
          `Đã ghi nhận sự cố và tạo ${result.createdCount} hồ sơ điều phối cho ${result.createdCount} hợp đồng đang hiệu lực, đồng thời tạm ngừng nhận hợp đồng mới.`,
        );
      } else if (result.skippedContractIds.length > 0) {
        toast.success(
          `Đã cập nhật trạng thái tạm ngừng nhận hợp đồng mới. ${result.skippedContractIds.length} hợp đồng đang hiệu lực hiện tại đã có hồ sơ sự cố đang mở.`,
        );
      } else {
        toast.success(
          'Đã cập nhật trạng thái tạm ngừng nhận hợp đồng mới (hiện không có hợp đồng đang hiệu lực nào bị ảnh hưởng).',
        );
      }
      if (result.ongoingEncounterWarnings.length > 0) {
        toast.warning(
          `Lưu ý: hiện có ${result.ongoingEncounterWarnings.length} lượt khám đang diễn ra đã được cảnh báo ưu tiên tới CSYT.`,
        );
      }
      setReportOpen(false);
      resetReportModal();
      await Promise.all([loadIncidents(), loadDoctorAvailability()]);
      onUpdated?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể gửi báo cáo sự cố bất khả kháng.');
      setReportFormError(msg);
      toast.error(msg);
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleInspectCareSummary = async (contractId: string) => {
    setSummaryOpen(true);
    setSummaryLoading(true);
    setCareSummary(null);
    try {
      const summary = await contractsApi.getCareSummary(contractId);
      setCareSummary(summary);
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể tải tóm tắt hồ sơ sức khỏe gia đình.'),
      );
      setSummaryOpen(false);
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleAcceptHandover = async (incident: DoctorContinuityIncidentDto) => {
    setDecidingId(incident.id);
    try {
      await doctorContinuityApi.decideDoctorHandover(incident.id, {
        decision: 'ACCEPT',
        note: 'Đã xem hồ sơ sức khỏe gia đình và đồng ý tiếp nhận bàn giao.',
      });
      const familyName =
        incident.contract?.familyUnit?.representativeUser?.fullName;
      toast.success(
        familyName
          ? `Đã xác nhận tiếp nhận bàn giao hộ gia đình ${familyName}. Hệ thống đã gửi sang Gia đình đồng thuận.`
          : 'Đã xác nhận tiếp nhận bàn giao hợp đồng. Hệ thống đã gửi sang Gia đình đồng thuận.',
      );
      await loadIncidents();
      onUpdated?.();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể xác nhận tiếp nhận bàn giao.'),
      );
    } finally {
      setDecidingId(null);
    }
  };

  const handleConfirmRejectHandover = async () => {
    if (!rejectTarget) return;
    const trimmedNote = rejectNote.trim();
    if (trimmedNote.length < 5) {
      const msg = 'Vui lòng nhập lý do từ chối tối thiểu 5 ký tự.';
      setRejectFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedNote.length > 1000) {
      const msg = 'Lý do từ chối không được vượt quá 1000 ký tự.';
      setRejectFormError(msg);
      toast.error(msg);
      return;
    }
    setRejectFormError(null);
    setDecidingId(rejectTarget.id);
    try {
      await doctorContinuityApi.decideDoctorHandover(rejectTarget.id, {
        decision: 'REJECT',
        note: trimmedNote,
      });
      toast.success('Đã gửi phản hồi từ chối bàn giao về Cơ sở y tế.');
      resetRejectModal();
      await loadIncidents();
      onUpdated?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể gửi từ chối bàn giao.');
      setRejectFormError(msg);
      toast.error(msg);
    } finally {
      setDecidingId(null);
    }
  };

  const isPaused = doctorAvailability?.acceptingNewContracts === false;
  const isZeroActiveAndPaused =
    isPaused && (!activeContracts || activeContracts.length === 0);

  return (
    <section
      className="space-y-4"
      data-testid="doctor-continuity-panel"
    >
      {isPaused && (
        <div
          role="status"
          data-testid="doctor-paused-banner"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1"
        >
          <p className="font-bold">
            Tài khoản đang tạm ngưng nhận gia đình mới
          </p>
          <p>
            Lý do: {doctorAvailability?.unavailableReason || 'Tạm ngưng tiếp nhận'}
            {doctorAvailability?.unavailableSince
              ? ` · Từ lúc: ${new Date(doctorAvailability.unavailableSince).toLocaleString('vi-VN')}`
              : ''}
          </p>
          <p className="text-amber-800">
            Bạn vẫn phụ trách các hợp đồng hiện có (nếu có). Vui lòng liên hệ Cơ sở y tế chủ quản hoặc Admin để mở lại quyền nhận gia đình mới.
          </p>
        </div>
      )}
      {/* Thanh hành động báo sự cố bất khả kháng */}
      <Card className="rounded-2xl border-amber-200/80 bg-amber-50/50 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl bg-amber-100 p-2 text-amber-800">
            <ShieldAlert className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Bất khả kháng &amp; Bàn giao hợp đồng gia đình
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Khi gặp sự cố sức khỏe, tai nạn hoặc nghỉ dài hạn không thể tiếp tục phụ trách, hãy báo ngay để CSYT điều phối bác sĩ thay thế và bảo vệ quyền lợi gia đình.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isZeroActiveAndPaused}
          title={
            isZeroActiveAndPaused
              ? 'Đã ở trạng thái tạm ngưng nhận hợp đồng mới'
              : undefined
          }
          onClick={() => setReportOpen(true)}
          className="rounded-xl border-amber-300 bg-white text-amber-900 hover:bg-amber-100 text-xs font-semibold shrink-0 disabled:opacity-50"
          data-testid="btn-open-report-incident"
        >
          <AlertTriangle className="mr-1.5 size-3.5" />
          Báo sự cố bất khả kháng
        </Button>
      </Card>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <span>{loadError}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadIncidents}
            className="h-7 rounded-lg border-rose-300 bg-white text-xs text-rose-800 hover:bg-rose-100"
          >
            Thử lại
          </Button>
        </div>
      )}

      {/* Yêu cầu tiếp nhận bàn giao (dành cho bác sĩ thay thế) */}
      {incomingHandovers.length > 0 && (
        <Card
          className="rounded-2xl border-sky-200 bg-sky-50/40 p-4 space-y-3"
          data-testid="doctor-incoming-handovers"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="size-4 text-sky-700" />
              Yêu cầu nhận bàn giao hợp đồng ({incomingHandovers.length})
            </h3>
            <Badge className="bg-sky-100 text-sky-900 border-sky-200 text-[11px]">
              Cần phản hồi
            </Badge>
          </div>

          <div className="space-y-3">
            {incomingHandovers.map((incident) => (
              <div
                key={incident.id}
                className="rounded-xl border border-sky-200/80 bg-white p-4 space-y-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        Hộ gia đình{' '}
                        {incident.contract?.familyUnit?.representativeUser
                          ?.fullName ?? 'chưa cập nhật'}
                      </span>
                      {incident.contract?.servicePackage?.packageName && (
                        <span className="text-xs text-slate-500">
                          · {incident.contract.servicePackage.packageName}
                        </span>
                      )}
                      {incident.isOverdue && (
                        <Badge className="bg-rose-100 text-rose-800 border-rose-200 text-[11px]">
                          Quá hạn SLA
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">
                      Bác sĩ phụ trách cũ:{' '}
                      <strong>{incident.originalDoctor?.doctorName ?? '—'}</strong>
                    </p>
                    <p className="text-xs text-slate-600">
                      Lý do bàn giao:{' '}
                      {DOCTOR_INCIDENT_REASON_LABELS[incident.reasonCategory]} —{' '}
                      {incident.reasonDetail}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleInspectCareSummary(incident.contractId)}
                      className="rounded-lg text-xs"
                    >
                      Xem hồ sơ gia đình
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={decidingId !== null}
                      onClick={() => handleAcceptHandover(incident)}
                      className="rounded-lg text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                      data-testid={`btn-accept-handover-${incident.id}`}
                    >
                      <CheckCircle2 className="mr-1 size-3.5" />
                      Chấp nhận tiếp nhận
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={decidingId !== null}
                      onClick={() => {
                        setRejectTarget(incident);
                        setRejectNote('');
                        setRejectFormError(null);
                      }}
                      className="rounded-lg text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
                      data-testid={`btn-reject-handover-${incident.id}`}
                    >
                      <XCircle className="mr-1 size-3.5" />
                      Từ chối
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Theo dõi các bàn giao bạn đã đồng ý tiếp nhận (Chờ Gia đình đồng thuận / Đã hoàn tất) */}
      {!loading && acceptedHandovers.length > 0 && (
        <Card
          className="rounded-2xl border-emerald-200 bg-emerald-50/30 p-4 space-y-2.5"
          data-testid="doctor-accepted-handovers"
        >
          <div className="space-y-0.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-900">
              Bàn giao bạn đã xác nhận tiếp nhận ({acceptedHandovers.length} hợp đồng)
            </h3>
            <p className="text-[11px] text-emerald-800/80">
              Theo dõi tiến độ đồng thuận của Gia đình và thời điểm hoàn tất bàn giao hợp đồng cho bạn.
            </p>
          </div>
          <div className="divide-y divide-emerald-100">
            {acceptedHandovers.map((inc) => {
              const familyName =
                inc.contract?.familyUnit?.representativeUser?.fullName;
              const packageName = inc.contract?.servicePackage?.packageName;
              return (
                <div
                  key={inc.id}
                  className="py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-900">
                        Hộ gia đình {familyName || 'chưa cập nhật'}
                      </span>
                      {packageName && (
                        <span className="text-[11px] text-slate-500">
                          · {packageName}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600">
                      Bàn giao từ BS:{' '}
                      <strong className="text-slate-800">
                        {inc.originalDoctor?.doctorName ?? '—'}
                      </strong>
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={`text-[11px] w-fit ${
                      inc.status === 'RESOLVED_REPLACED'
                        ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                        : 'border-sky-300 bg-sky-50 text-sky-900'
                    }`}
                  >
                    {DOCTOR_INCIDENT_STATUS_LABELS[inc.status]}
                  </Badge>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Danh sách sự cố đã ghi nhận của bản thân bác sĩ (tách theo từng hợp đồng đang hiệu lực) */}
      {!loading && ownIncidents.length > 0 && (
        <Card
          className="rounded-2xl border-slate-200 bg-white p-4 space-y-2.5"
          data-testid="doctor-own-incidents"
        >
          <div className="space-y-0.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Hồ sơ điều phối thay thế của bạn ({ownIncidents.length} hợp đồng)
            </h3>
            <p className="text-[11px] text-slate-500">
              Mỗi hợp đồng đang hiệu lực bị ảnh hưởng được tạo 1 hồ sơ điều phối riêng để CSYT bố trí bác sĩ thay thế và xin đồng thuận từng hộ gia đình.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {ownIncidents.map((inc) => {
              const familyName =
                inc.contract?.familyUnit?.representativeUser?.fullName;
              const packageName = inc.contract?.servicePackage?.packageName;
              return (
                <div
                  key={inc.id}
                  className="py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-900">
                        Hộ gia đình {familyName || 'đang phụ trách'}
                      </span>
                      {packageName && (
                        <span className="text-[11px] text-slate-500">
                          · {packageName}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-600">
                      <span className="font-medium text-slate-700">
                        {DOCTOR_INCIDENT_REASON_LABELS[inc.reasonCategory]}
                      </span>{' '}
                      — {inc.reasonDetail}
                      {inc.replacementDoctor?.doctorName ? (
                        <span className="text-emerald-700 font-medium">
                          {' '}
                          → BS thay thế: {inc.replacementDoctor.doctorName}
                        </span>
                      ) : inc.proposedDoctor?.doctorName &&
                        (inc.status === 'PENDING_DOCTOR_ACCEPT' ||
                          inc.status === 'PENDING_FAMILY_CONSENT') ? (
                        <span className="text-sky-700 font-medium">
                          {' '}
                          → Đề xuất: {inc.proposedDoctor.doctorName}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {inc.isOverdue && (
                      <Badge className="bg-rose-100 text-rose-800 border-rose-200 text-[11px]">
                        Quá hạn SLA
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[11px] w-fit">
                      {DOCTOR_INCIDENT_STATUS_LABELS[inc.status]}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Dialog báo sự cố bất khả kháng */}
      <Dialog
        open={reportOpen}
        onOpenChange={(open) => {
          setReportOpen(open);
          if (!open) resetReportModal();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Báo sự cố bất khả kháng</DialogTitle>
            <DialogDescription>
              Hệ thống sẽ tạm dừng nhận hợp đồng mới của bạn và tạo 1 hồ sơ điều phối thay thế riêng cho từng hợp đồng đang hiệu lực hiện tại.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {reportFormError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {reportFormError}
              </p>
            )}
            {activeContracts !== undefined && (
              <div
                className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs space-y-1.5"
                data-testid="report-incident-affected-contracts"
              >
                {eligibleActiveContracts.length > 0 ? (
                  <>
                    <p className="font-semibold text-amber-950">
                      Sẽ tạo {eligibleActiveContracts.length} hồ sơ điều phối cho{' '}
                      {eligibleActiveContracts.length} hợp đồng đang hiệu lực bị ảnh hưởng:
                    </p>
                    <ul className="space-y-1 text-[11px] text-amber-900 list-disc pl-4 max-h-28 overflow-y-auto">
                      {eligibleActiveContracts.map((contract) => (
                        <li key={contract.id}>
                          <span className="font-semibold">
                            Hộ {contract.familyRepresentativeName || 'Gia đình'}
                          </span>
                          {contract.packageName ? ` (${contract.packageName})` : ''}
                        </li>
                      ))}
                    </ul>
                    {alreadyOpenActiveCount > 0 && (
                      <p className="text-[11px] text-amber-800">
                        ({alreadyOpenActiveCount} hợp đồng đang hiệu lực khác đã có hồ sơ sự cố đang mở nên sẽ không tạo trùng.)
                      </p>
                    )}
                  </>
                ) : activeContracts.length > 0 ? (
                  <p className="text-amber-900">
                    Tất cả {activeContracts.length} hợp đồng đang hiệu lực hiện tại của bạn đều đã có hồ sơ điều phối đang mở. Xác nhận sẽ giữ trạng thái tạm ngừng nhận hợp đồng mới và không tạo thêm hồ sơ trùng.
                  </p>
                ) : (
                  <p className="text-amber-900">
                    Hiện bạn chưa có hợp đồng đang hiệu lực nào. Xác nhận sẽ tạm ngừng tiếp nhận hợp đồng mới.
                  </p>
                )}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="doctor-incident-category" className="text-xs font-semibold">
                Phân loại sự cố
              </Label>
              <select
                id="doctor-incident-category"
                value={reasonCategory}
                onChange={(e) =>
                  setReasonCategory(e.target.value as DoctorIncidentReason)
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {REASON_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {DOCTOR_INCIDENT_REASON_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doctor-incident-detail" className="text-xs font-semibold">
                Mô tả chi tiết tình trạng (10–2000 ký tự)
              </Label>
              <Textarea
                id="doctor-incident-detail"
                rows={3}
                maxLength={2000}
                value={reasonDetail}
                onChange={(e) => {
                  setReasonDetail(e.target.value);
                  setReportFormError(null);
                }}
                placeholder="Ví dụ: Phải nhập viện điều trị nội trú dự kiến 3 tuần, không thể tiếp tục thăm khám..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doctor-incident-evidence" className="text-xs font-semibold">
                Ghi chú chứng từ / giấy xác nhận (không bắt buộc, tối đa 2000 ký tự)
              </Label>
              <Textarea
                id="doctor-incident-evidence"
                rows={2}
                maxLength={2000}
                value={evidenceNote}
                onChange={(e) => {
                  setEvidenceNote(e.target.value);
                  setReportFormError(null);
                }}
                placeholder="Số giấy nhập viện, cơ sở điều trị..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setReportOpen(false);
                resetReportModal();
              }}
              disabled={submittingReport}
            >
              Đóng
            </Button>
            <Button
              type="button"
              onClick={handleReportIncident}
              disabled={submittingReport}
              data-testid="btn-submit-report-incident"
            >
              {submittingReport ? 'Đang gửi...' : 'Xác nhận báo sự cố'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog xem tóm tắt hồ sơ sức khỏe gia đình */}
      <Dialog open={summaryOpen} onOpenChange={setSummaryOpen}>
        <DialogContent className="sm:max-w-xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tóm tắt hồ sơ sức khỏe hộ gia đình</DialogTitle>
            <DialogDescription>
              Thông tin sức khỏe dọc phục vụ thẩm định trước khi nhận bàn giao hợp đồng.
            </DialogDescription>
          </DialogHeader>
          {summaryLoading ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Đang tải hồ sơ sức khỏe...
            </p>
          ) : careSummary ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                <p>
                  <strong>Gói dịch vụ:</strong> {careSummary.packageName}
                </p>
                {careSummary.familyAddress && (
                  <p>
                    <strong>Địa chỉ:</strong> {careSummary.familyAddress}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                {(careSummary.members ?? []).map((member) => (
                  <div
                    key={member.patientId}
                    className="rounded-xl border border-slate-200 p-3 space-y-1"
                  >
                    <p className="font-semibold text-slate-900">
                      {member.fullName} ({member.relationshipToHead})
                    </p>
                    {member.chronicConditions &&
                    member.chronicConditions.length > 0 ? (
                      <p className="text-slate-600">
                        Bệnh mạn tính:{' '}
                        {member.chronicConditions
                          .map((c) =>
                            c.icd10Code
                              ? `${c.conditionName} (${c.icd10Code})`
                              : c.conditionName,
                          )
                          .join(', ')}
                      </p>
                    ) : member.chronicDiseases ? (
                      <p className="text-slate-600">
                        Bệnh mạn tính: {member.chronicDiseases}
                      </p>
                    ) : null}
                    {member.currentMedications && (
                      <p className="text-slate-600">
                        Thuốc đang dùng: {member.currentMedications}
                      </p>
                    )}
                    {member.allergies?.length > 0 && (
                      <p className="text-rose-700">
                        Dị ứng:{' '}
                        {member.allergies
                          .map((a) => a.allergenName || a.allergen)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Dialog từ chối bàn giao */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => !open && resetRejectModal()}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Từ chối tiếp nhận bàn giao</DialogTitle>
            <DialogDescription>
              Hồ sơ sẽ được trả về Cơ sở y tế để đề xuất bác sĩ thay thế khác.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {rejectFormError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {rejectFormError}
              </p>
            )}
            <Label htmlFor="doctor-reject-note" className="text-xs font-semibold">
              Lý do từ chối (5–1000 ký tự)
            </Label>
            <Textarea
              id="doctor-reject-note"
              rows={3}
              maxLength={1000}
              value={rejectNote}
              onChange={(e) => {
                setRejectNote(e.target.value);
                setRejectFormError(null);
              }}
              placeholder="Nêu rõ lý do chuyên môn hoặc lịch công tác..."
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={resetRejectModal}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={Boolean(decidingId)}
              onClick={handleConfirmRejectHandover}
              data-testid="btn-confirm-reject-handover"
            >
              Xác nhận từ chối
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
