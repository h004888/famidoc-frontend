'use client';

import { CLINICAL_TIER_LABELS } from '@/lib/api/catalogs.api';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Clock,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserPlus,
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
import { IncidentActionDialog } from '@/components/shared/incident-action-dialog';
import {
  doctorContinuityApi,
  doctorsApi,
  DOCTOR_INCIDENT_REASON_LABELS,
  DOCTOR_INCIDENT_STATUS_LABELS,
  extractErrorMessage,
  type DoctorContinuityIncidentDto,
  type DoctorIncidentReason,
  type DoctorProfileDto,
  type ReplacementCandidateDoctorDto,
} from '@/lib/api';

interface FacilityDoctorIncidentsPanelProps {
  contractId?: string;
  assignedDoctorId?: string | null;
  onUpdated?: () => void;
}

const REASON_OPTIONS: DoctorIncidentReason[] = [
  'ILLNESS',
  'ACCIDENT',
  'LONG_LEAVE',
  'SUSPENSION',
  'OTHER_FORCE_MAJEURE',
];

const OPEN_INCIDENT_STATUSES = new Set([
  'AWAITING_FAMILY_CHOICE',
  'OPEN',
  'PENDING_DOCTOR_ACCEPT',
  'PENDING_FAMILY_CONSENT',
  'ESCALATED_NO_REPLACEMENT',
]);

function formatUnavailableSince(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSlaCountdown(iso: string | null | undefined, isOverdue: boolean): string {
  if (isOverdue) return 'Đã quá hạn SLA';
  if (!iso) return '—';
  const deadlineMs = Date.parse(iso);
  if (!Number.isFinite(deadlineMs)) return '—';
  const diffMs = deadlineMs - Date.now();
  // Nhãn quá hạn chỉ theo isOverdue từ backend.
  if (diffMs <= 0) return '—';
  const hours = Math.floor(diffMs / 3_600_000);
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  return `Còn ${hours}h ${mins}p`;
}

export function FacilityDoctorIncidentsPanel({
  contractId,
  assignedDoctorId,
  onUpdated,
}: FacilityDoctorIncidentsPanelProps) {
  const [incidents, setIncidents] = useState<DoctorContinuityIncidentDto[]>([]);
  const [facilityDoctors, setFacilityDoctors] = useState<DoctorProfileDto[]>([]);
  const [pausedDoctors, setPausedDoctors] = useState<DoctorProfileDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modal báo sự cố thay bác sĩ
  const [reportOpen, setReportOpen] = useState(false);
  const [reportDoctorId, setReportDoctorId] = useState(assignedDoctorId ?? '');
  const [reportCategory, setReportCategory] =
    useState<DoctorIncidentReason>('ILLNESS');
  const [reportDetail, setReportDetail] = useState('');
  const [reportEvidence, setReportEvidence] = useState('');
  const [reportFormError, setReportFormError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);

  // Modal đề xuất bác sĩ thay thế
  const [proposeTarget, setProposeTarget] =
    useState<DoctorContinuityIncidentDto | null>(null);
  const [candidates, setCandidates] = useState<ReplacementCandidateDoctorDto[]>(
    [],
  );
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [proposeNote, setProposeNote] = useState('');
  const [proposeFormError, setProposeFormError] = useState<string | null>(null);
  const [proposing, setProposing] = useState(false);
  const proposeSeqRef = useRef(0);

  // Modal xác nhận không có bác sĩ thay thế
  const [escalateTarget, setEscalateTarget] =
    useState<DoctorContinuityIncidentDto | null>(null);
  const [escalateReason, setEscalateReason] = useState('');
  const [escalateFormError, setEscalateFormError] = useState<string | null>(null);
  const [escalating, setEscalating] = useState(false);

  const [restoringDoctorId, setRestoringDoctorId] = useState<string | null>(
    null,
  );

  const [incidentAction, setIncidentAction] = useState<{
    type: 'WITHDRAW' | 'CLOSE';
    incident: DoctorContinuityIncidentDto;
  } | null>(null);

  const resetReportModal = () => {
    setReportDoctorId(assignedDoctorId ?? '');
    setReportCategory('ILLNESS');
    setReportDetail('');
    setReportEvidence('');
    setReportFormError(null);
  };

  const resetProposeModal = () => {
    proposeSeqRef.current += 1;
    setProposeTarget(null);
    setCandidates([]);
    setSelectedCandidateId('');
    setProposeNote('');
    setProposeFormError(null);
    setCandidatesLoading(false);
  };

  const resetEscalateModal = () => {
    setEscalateTarget(null);
    setEscalateReason('');
    setEscalateFormError(null);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [incRes, docs, pausedDocs] = await Promise.all([
        doctorContinuityApi.listIncidents({ contractId, limit: 50 }),
        doctorsApi.getFacilityDoctors(undefined, { limit: 50 }).catch(() => []),
        contractId
          ? Promise.resolve([])
          : doctorsApi
              .getFacilityDoctors(undefined, {
                onboardingStatus: 'ACTIVE',
                acceptingNewContracts: false,
                limit: 50,
              })
              .catch(() => []),
      ]);
      setIncidents(incRes.items ?? []);
      setFacilityDoctors(Array.isArray(docs) ? docs : []);
      setPausedDoctors(
        Array.isArray(pausedDocs)
          ? pausedDocs.filter(
              (doc) =>
                doc.acceptingNewContracts === false &&
                (!doc.onboardingStatus || doc.onboardingStatus === 'ACTIVE'),
            )
          : [],
      );
    } catch (err) {
      setLoadError(
        extractErrorMessage(err, 'Không thể tải danh sách hồ sơ sự cố bác sĩ.'),
      );
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (assignedDoctorId) {
      setReportDoctorId(assignedDoctorId);
    }
  }, [assignedDoctorId]);

  const handleOpenProposeModal = async (
    incident: DoctorContinuityIncidentDto,
  ) => {
    const seq = ++proposeSeqRef.current;
    setProposeTarget(incident);
    setCandidates([]);
    setSelectedCandidateId('');
    setProposeNote('');
    setProposeFormError(null);
    setCandidatesLoading(true);
    try {
      const res = await doctorContinuityApi.listCandidates(incident.id);
      if (seq !== proposeSeqRef.current) return;
      setCandidates(res.candidates ?? []);
      if (res.candidates?.length) {
        setSelectedCandidateId(res.candidates[0].id);
      }
    } catch (err) {
      if (seq !== proposeSeqRef.current) return;
      const msg = extractErrorMessage(err, 'Không thể tải danh sách bác sĩ thay thế.');
      setProposeFormError(msg);
      toast.error(msg);
    } finally {
      if (seq === proposeSeqRef.current) {
        setCandidatesLoading(false);
      }
    }
  };

  const handleSubmitPropose = async () => {
    const trimmedNote = proposeNote.trim();
    if (!proposeTarget || !selectedCandidateId) {
      const msg = 'Vui lòng chọn bác sĩ thay thế.';
      setProposeFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedNote.length > 1000) {
      const msg = 'Ghi chú đề xuất không được vượt quá 1000 ký tự.';
      setProposeFormError(msg);
      toast.error(msg);
      return;
    }
    setProposeFormError(null);
    setProposing(true);
    try {
      await doctorContinuityApi.proposeReplacement(proposeTarget.id, {
        doctorId: selectedCandidateId,
        note: trimmedNote || undefined,
      });
      toast.success(
        'Đã gửi đề xuất thay thế tới bác sĩ ứng viên để xác nhận tiếp nhận.',
      );
      resetProposeModal();
      await loadData();
      onUpdated?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể gửi đề xuất bác sĩ thay thế.');
      setProposeFormError(msg);
      toast.error(msg);
    } finally {
      setProposing(false);
    }
  };

  const handleSubmitReport = async () => {
    const trimmedDetail = reportDetail.trim();
    const trimmedEvidence = reportEvidence.trim();

    if (!reportDoctorId) {
      const msg = 'Vui lòng chọn bác sĩ gặp sự cố.';
      setReportFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedDetail.length < 10) {
      const msg = 'Vui lòng mô tả lý do tối thiểu 10 ký tự.';
      setReportFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedDetail.length > 2000) {
      const msg = 'Mô tả chi tiết không được vượt quá 2000 ký tự.';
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
    setReporting(true);
    try {
      const res = await doctorContinuityApi.reportIncident({
        doctorId: reportDoctorId,
        ...(contractId ? { contractIds: [contractId] } : {}),
        reasonCategory: reportCategory,
        reasonDetail: trimmedDetail,
        evidenceNote: trimmedEvidence || undefined,
      });
      toast.success(
        `Đã ghi nhận sự cố thay bác sĩ cho ${res.createdCount} hợp đồng đang hiệu lực.`,
      );
      if (res.pendingContractCount && res.pendingContractCount > 0) {
        toast.warning?.(
          `Lưu ý: Bác sĩ còn ${res.pendingContractCount} hợp đồng đang chờ ký/thanh toán/kích hoạt cần CSYT xử lý thủ công.`,
        );
      }
      setReportOpen(false);
      resetReportModal();
      await loadData();
      onUpdated?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể ghi nhận sự cố.');
      setReportFormError(msg);
      toast.error(msg);
    } finally {
      setReporting(false);
    }
  };

  const handleSubmitEscalate = async () => {
    if (!escalateTarget) return;
    const trimmedReason = escalateReason.trim();
    if (trimmedReason.length < 10) {
      const msg = 'Vui lòng nhập lý do tối thiểu 10 ký tự.';
      setEscalateFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedReason.length > 2000) {
      const msg = 'Lý do chuyển xử lý không được vượt quá 2000 ký tự.';
      setEscalateFormError(msg);
      toast.error(msg);
      return;
    }
    setEscalateFormError(null);
    setEscalating(true);
    try {
      await doctorContinuityApi.escalateNoReplacement(escalateTarget.id, {
        reason: trimmedReason,
      });
      toast.success(
        'Đã chuyển hồ sơ sang trạng thái chưa có bác sĩ thay thế và báo Admin.',
      );
      resetEscalateModal();
      await loadData();
      onUpdated?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể chuyển trạng thái hồ sơ.');
      setEscalateFormError(msg);
      toast.error(msg);
    } finally {
      setEscalating(false);
    }
  };

  const handleRestoreDoctor = async (doctorId: string) => {
    setRestoringDoctorId(doctorId);
    try {
      await doctorContinuityApi.updateDoctorAvailability(doctorId, {
        acceptingNewContracts: true,
        reason: 'Cơ sở y tế xác nhận bác sĩ đã sẵn sàng nhận hợp đồng mới',
      });
      toast.success('Đã khôi phục quyền nhận hợp đồng mới cho bác sĩ.');
      await loadData();
      onUpdated?.();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể khôi phục trạng thái bác sĩ.'),
      );
    } finally {
      setRestoringDoctorId(null);
    }
  };

  const handleIncidentAction = async (text: string) => {
    if (!incidentAction) return;
    const { type, incident } = incidentAction;
    if (type === 'WITHDRAW') {
      await doctorContinuityApi.withdrawProposal(
        incident.id,
        text ? { note: text } : {},
      );
      toast.success('Đã rút đề xuất bác sĩ thay thế.');
    } else {
      await doctorContinuityApi.closeDoctorResumed(incident.id, { note: text });
      toast.success('Đã đóng hồ sơ, bác sĩ tiếp tục phụ trách hợp đồng.');
    }
    await loadData();
    onUpdated?.();
  };

  const openIncidentDoctorIds = new Set(
    incidents
      .filter((inc) => OPEN_INCIDENT_STATUSES.has(inc.status))
      .map((inc) => inc.originalDoctorId),
  );
  const pausedDoctorsWithoutOpenIncident = pausedDoctors.filter(
    (doc) => !openIncidentDoctorIds.has(doc.id),
  );
  const selectedReportDoctor = facilityDoctors.find(
    (doc) => doc.id === reportDoctorId,
  );
  const isDuplicateZeroContractPause = Boolean(
    !assignedDoctorId &&
      selectedReportDoctor &&
      selectedReportDoctor.acceptingNewContracts === false &&
      (selectedReportDoctor.activePanelCount ?? 0) === 0,
  );
  const isZeroActiveSelection = Boolean(
    !assignedDoctorId &&
      selectedReportDoctor &&
      selectedReportDoctor.acceptingNewContracts !== false &&
      (selectedReportDoctor.activePanelCount ?? 0) === 0,
  );
  const selectedPendingContractCount =
    selectedReportDoctor?.pendingContractCount ?? 0;

  return (
    <Card
      className="rounded-2xl border-slate-200 bg-white p-5 space-y-4 shadow-xs"
      data-testid="facility-doctor-incidents-panel"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="rounded-xl bg-amber-50 p-2 text-amber-700 border border-amber-200/70">
            <ShieldAlert className="size-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Điều phối sự cố bất khả kháng &amp; Thay thế Bác sĩ ({incidents.length})
            </h2>
            <p className="text-xs text-slate-500">
              Đề xuất bác sĩ thay thế tương đương cùng cơ sở (cần bác sĩ mới xác nhận &amp; Gia đình đồng thuận theo Điều 5.2.a).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
            className="rounded-xl text-xs"
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setReportOpen(true)}
            className="rounded-xl text-xs bg-amber-600 hover:bg-amber-700 text-white"
            data-testid="btn-facility-report-incident"
          >
            <AlertTriangle className="mr-1.5 size-3.5" />
            Báo sự cố thay bác sĩ
          </Button>
        </div>
      </div>

      {!contractId && pausedDoctorsWithoutOpenIncident.length > 0 && (
        <div
          className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2.5"
          data-testid="facility-paused-doctors-section"
        >
          <div>
            <h3 className="text-xs font-bold text-amber-950">
              Bác sĩ thuộc cơ sở đang tạm ngưng nhận gia đình (chưa có sự cố hợp đồng mở) ({pausedDoctorsWithoutOpenIncident.length})
            </h3>
          </div>
          <div className="space-y-2">
            {pausedDoctorsWithoutOpenIncident.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-amber-200/80 bg-white p-3"
                data-testid={`facility-paused-doctor-card-${doc.id}`}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {doc.doctorName} · {doc.specialty}
                    </span>
                    <Badge className="bg-amber-50 text-amber-900 border-amber-200 text-[10px]">
                      Tạm ngưng nhận HĐ
                    </Badge>
                  </div>
                  <p className="text-slate-600">
                    Lý do: {doc.unavailableReason || 'Tạm ngưng tiếp nhận'} (Từ lúc{' '}
                    {formatUnavailableSince(doc.unavailableSince)})
                  </p>
                  {(doc.pendingContractCount ?? 0) > 0 && (
                    <p className="text-[11px] font-medium text-amber-800">
                      Cảnh báo: Đang có {doc.pendingContractCount} hợp đồng chờ ký/thanh toán/kích hoạt cần CSYT kiểm tra.
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={restoringDoctorId === doc.id}
                  onClick={() => handleRestoreDoctor(doc.id)}
                  className="rounded-lg text-xs border-emerald-200 text-emerald-800 hover:bg-emerald-50 shrink-0"
                  data-testid={`btn-restore-paused-doctor-${doc.id}`}
                >
                  <UserCheck className="mr-1.5 size-3.5" />
                  Khôi phục nhận HĐ
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-500 py-4 text-center">
          Đang tải hồ sơ sự cố gián đoạn bác sĩ...
        </p>
      ) : loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <span>{loadError}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadData}
            className="h-7 rounded-lg border-rose-300 bg-white text-xs text-rose-800 hover:bg-rose-100"
          >
            Thử lại
          </Button>
        </div>
      ) : incidents.length === 0 ? (
        <p className="text-xs text-slate-500 py-4 text-center bg-slate-50 rounded-xl">
          Hiện chưa có hồ sơ sự cố bất khả kháng nào cần điều phối thay thế bác sĩ.
        </p>
      ) : (
        <div className="space-y-3">
          {incidents.map((incident) => {
            const canPropose =
              incident.status === 'OPEN' ||
              incident.status === 'ESCALATED_NO_REPLACEMENT';
            const canEscalate = [
              'OPEN',
              'PENDING_DOCTOR_ACCEPT',
              'PENDING_FAMILY_CONSENT',
            ].includes(incident.status);
            const originalPaused =
              incident.originalDoctor?.acceptingNewContracts === false;

            return (
              <div
                key={incident.id}
                className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/40"
                data-testid={`facility-incident-card-${incident.id}`}
              >
                <div className="flex flex-col gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {incident.contract?.careGroupName
                          ? `${incident.contract.careGroupName} · `
                          : ''}
                        Hộ gia đình{' '}
                        {incident.contract?.familyUnit?.representativeUser
                          ?.fullName ?? 'chưa cập nhật'}
                      </span>
                      {incident.contract?.servicePackage?.packageName && (
                        <span className="text-xs text-slate-500">
                          · {incident.contract.servicePackage.packageName}
                        </span>
                      )}
                      <Badge
                        className={`text-[11px] ${
                          incident.status === 'RESOLVED_REPLACED'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : incident.status === 'ESCALATED_NO_REPLACEMENT'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}
                      >
                        {DOCTOR_INCIDENT_STATUS_LABELS[incident.status]}
                      </Badge>
                      {(incident.status === 'OPEN' ||
                        incident.status === 'PENDING_DOCTOR_ACCEPT') && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                            incident.isOverdue ? 'text-rose-700' : 'text-slate-600'
                          }`}
                        >
                          <Clock className="size-3" />
                          {formatSlaCountdown(
                            incident.slaDeadlineAt,
                            incident.isOverdue,
                          )}
                        </span>
                      )}
                      {incident.status === 'AWAITING_FAMILY_CHOICE' && (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800"
                          data-testid="facility-awaiting-family-choice-note"
                        >
                          <Clock className="size-3" />
                          Chờ gia đình chọn hướng xử lý (CSYT chưa thể đề xuất)
                        </span>
                      )}
                    </div>
                    {(incident.contract?.homeVisitAddress ||
                      incident.contract?.onSiteContactPhone) && (
                      <p className="text-xs text-slate-600">
                        {incident.contract.homeVisitAddress
                          ? `Điểm khám: ${incident.contract.homeVisitAddress}`
                          : ''}
                        {incident.contract.homeVisitAddress &&
                        incident.contract.onSiteContactPhone
                          ? ' · '
                          : ''}
                        {incident.contract.onSiteContactPhone
                          ? `Người liên hệ: ${
                              incident.contract.onSiteContactName
                                ? `${incident.contract.onSiteContactName} - `
                                : ''
                            }${incident.contract.onSiteContactPhone}`
                          : ''}
                      </p>
                    )}
                    <p className="text-xs text-slate-700">
                      Bác sĩ gặp sự cố:{' '}
                      <strong>{incident.originalDoctor?.doctorName ?? '—'}</strong>
                    </p>
                    <p className="text-xs text-slate-600">
                      {DOCTOR_INCIDENT_REASON_LABELS[incident.reasonCategory]}:{' '}
                      {incident.reasonDetail}
                    </p>
                    {incident.proposedDoctor &&
                      (incident.status === 'PENDING_DOCTOR_ACCEPT' ||
                        incident.status === 'PENDING_FAMILY_CONSENT') && (
                      <p className="text-xs text-sky-800">
                        Bác sĩ đang đề xuất:{' '}
                        <strong>{incident.proposedDoctor.doctorName}</strong> (
                        {incident.proposedDoctor.specialty})
                      </p>
                    )}
                    {incident.replacementDoctor && (
                      <p className="text-xs text-emerald-800">
                        Đã bàn giao cho:{' '}
                        <strong>{incident.replacementDoctor.doctorName}</strong>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 empty:hidden">
                    {canPropose && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleOpenProposeModal(incident)}
                        className="rounded-lg text-xs"
                        data-testid={`btn-open-propose-${incident.id}`}
                      >
                        <UserPlus className="mr-1.5 size-3.5" />
                        Đề xuất BS thay thế
                      </Button>
                    )}
                    {canEscalate && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEscalateTarget(incident);
                          setEscalateReason('');
                        }}
                        className="rounded-lg text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
                        data-testid={`btn-open-escalate-${incident.id}`}
                      >
                        Không có BS thay thế
                      </Button>
                    )}
                    {incident.status === 'PENDING_DOCTOR_ACCEPT' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIncidentAction({ type: 'WITHDRAW', incident })}
                        className="rounded-lg text-xs"
                        data-testid={`btn-withdraw-proposal-${incident.id}`}
                      >
                        Rút đề xuất
                      </Button>
                    )}
                    {['OPEN', 'PENDING_DOCTOR_ACCEPT', 'ESCALATED_NO_REPLACEMENT'].includes(
                      incident.status,
                    ) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIncidentAction({ type: 'CLOSE', incident })}
                        className="rounded-lg text-xs"
                        data-testid={`btn-close-resumed-${incident.id}`}
                      >
                        Đóng hồ sơ (bác sĩ tiếp tục)
                      </Button>
                    )}
                    {originalPaused && incident.originalDoctorId && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={restoringDoctorId === incident.originalDoctorId}
                        onClick={() =>
                          handleRestoreDoctor(incident.originalDoctorId)
                        }
                        className="rounded-lg text-xs border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                        data-testid={`btn-restore-doctor-${incident.originalDoctorId}`}
                      >
                        <UserCheck className="mr-1.5 size-3.5" />
                        Khôi phục nhận HĐ
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {incidentAction && (
        <IncidentActionDialog
          title={
            incidentAction.type === 'WITHDRAW'
              ? 'Rút đề xuất bác sĩ thay thế'
              : 'Đóng hồ sơ do bác sĩ tiếp tục phụ trách'
          }
          description={
            incidentAction.type === 'WITHDRAW'
              ? 'Bác sĩ được đề xuất sẽ không còn xem được hồ sơ sức khỏe của hộ gia đình và hồ sơ quay lại bước chờ đề xuất.'
              : 'Bác sĩ vẫn phụ trách hợp đồng; cờ cần dời lịch do sự cố sẽ được gỡ.'
          }
          inputLabel={
            incidentAction.type === 'WITHDRAW'
              ? 'Ghi chú (không bắt buộc)'
              : 'Ghi chú đóng hồ sơ (5–1000 ký tự)'
          }
          confirmLabel={
            incidentAction.type === 'WITHDRAW' ? 'Xác nhận rút đề xuất' : 'Đóng hồ sơ'
          }
          minLength={incidentAction.type === 'WITHDRAW' ? 0 : 5}
          maxLength={1000}
          onConfirm={handleIncidentAction}
          onClose={() => setIncidentAction(null)}
        />
      )}

      {/* Dialog báo sự cố thay bác sĩ */}
      <Dialog
        open={reportOpen}
        onOpenChange={(open) => {
          setReportOpen(open);
          if (!open) resetReportModal();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Báo sự cố bất khả kháng thay cho bác sĩ</DialogTitle>
            <DialogDescription>
              Sử dụng khi bác sĩ nằm viện, gặp tai nạn hoặc không thể tự đăng nhập hệ thống.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {reportFormError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {reportFormError}
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="facility-report-doctor" className="text-xs font-semibold">
                Chọn bác sĩ gặp sự cố
              </Label>
              <select
                id="facility-report-doctor"
                value={reportDoctorId}
                disabled={Boolean(assignedDoctorId)}
                onChange={(e) => {
                  setReportDoctorId(e.target.value);
                  setReportFormError(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-600"
              >
                <option value="">-- Chọn bác sĩ thuộc cơ sở --</option>
                {facilityDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.doctorName} · {doc.specialty}
                    {doc.activePanelCount !== undefined ? ` (${doc.activePanelCount} HĐ hiệu lực)` : ''}
                    {doc.acceptingNewContracts === false ? ' [Đang tạm ngưng]' : ''}
                  </option>
                ))}
              </select>
              {assignedDoctorId && (
                <p className="text-[11px] text-slate-500">
                  Đã tự động chọn đúng bác sĩ phụ trách của hợp đồng này để tránh tạm ngừng nhầm bác sĩ khác.
                </p>
              )}
              {isDuplicateZeroContractPause && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700"
                >
                  Bác sĩ này đã ở trạng thái tạm ngưng nhận hợp đồng mới (0 HĐ hiệu lực). Không thể báo sự cố trùng lặp.
                </p>
              )}
              {isZeroActiveSelection && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  Bác sĩ chưa có hợp đồng hiệu lực nào. Hệ thống sẽ chỉ khóa quyền nhận gia đình mới (không tạo hồ sơ sự cố hợp đồng).
                </p>
              )}
              {selectedPendingContractCount > 0 && !isDuplicateZeroContractPause && (
                <p
                  data-testid="facility-report-pending-warning"
                  className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-[11px] font-medium text-orange-800"
                >
                  Cảnh báo: Bác sĩ đang có {selectedPendingContractCount} hợp đồng chờ ký/thanh toán/kích hoạt. Các hợp đồng này không tự chuyển bác sĩ, cần xử lý thủ công.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="facility-report-reason" className="text-xs font-semibold">
                Phân loại sự cố
              </Label>
              <select
                id="facility-report-reason"
                value={reportCategory}
                onChange={(e) =>
                  setReportCategory(e.target.value as DoctorIncidentReason)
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
              <Label htmlFor="facility-report-detail" className="text-xs font-semibold">
                Mô tả chi tiết (10–2000 ký tự)
              </Label>
              <Textarea
                id="facility-report-detail"
                rows={3}
                maxLength={2000}
                value={reportDetail}
                onChange={(e) => {
                  setReportDetail(e.target.value);
                  setReportFormError(null);
                }}
                placeholder="Ghi rõ tình trạng sức khỏe / lý do bất khả kháng..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="facility-report-evidence" className="text-xs font-semibold">
                Ghi chú chứng từ (không bắt buộc, tối đa 2000 ký tự)
              </Label>
              <Textarea
                id="facility-report-evidence"
                rows={2}
                maxLength={2000}
                value={reportEvidence}
                onChange={(e) => {
                  setReportEvidence(e.target.value);
                  setReportFormError(null);
                }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setReportOpen(false);
                resetReportModal();
              }}
            >
              Hủy
            </Button>
            <Button
              onClick={handleSubmitReport}
              disabled={reporting || isDuplicateZeroContractPause}
              data-testid="btn-submit-facility-report"
            >
              {reporting ? 'Đang gửi...' : 'Ghi nhận sự cố'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog đề xuất bác sĩ thay thế */}
      <Dialog
        open={Boolean(proposeTarget)}
        onOpenChange={(open) => !open && resetProposeModal()}
      >
        <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Đề xuất bác sĩ thay thế tương đương cùng CSYT</DialogTitle>
            <DialogDescription>
              Chỉ hiển thị bác sĩ thuộc cùng cơ sở y tế, đang hoạt động, đang mở nhận hợp đồng mới và còn hạn mức hộ gia đình.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {proposeFormError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {proposeFormError}
              </p>
            )}
            {candidatesLoading ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Đang tải danh sách bác sĩ ứng viên và kiểm tra lịch hẹn...
              </p>
            ) : candidates.length === 0 ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                Hiện không có bác sĩ thay thế nào đủ điều kiện trong cơ sở y tế. Bạn có thể chọn &quot;Không có BS thay thế&quot; để chuyển Admin xử lý tiếp.
              </div>
            ) : (
              <div className="space-y-2">
                {candidates.map((cand) => (
                  <label
                    key={cand.id}
                    className={`block rounded-xl border p-3 cursor-pointer transition ${
                      selectedCandidateId === cand.id
                        ? 'border-primary bg-primary/5'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="replacement-candidate"
                        value={cand.id}
                        checked={selectedCandidateId === cand.id}
                        onChange={() => {
                          setSelectedCandidateId(cand.id);
                          setProposeFormError(null);
                        }}
                        className="mt-1"
                      />
                      <div className="flex-1 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {cand.academicTitle ? `${cand.academicTitle} ` : ''}
                            {cand.doctorName}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            Hạng: {CLINICAL_TIER_LABELS[cand.clinicalTier as keyof typeof CLINICAL_TIER_LABELS] ?? cand.clinicalTier}
                          </Badge>
                          {cand.isTierEquivalentOrHigher && (
                            <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200 text-[10px]">
                              Tương đương/cao hơn
                            </Badge>
                          )}
                        </div>
                        <p className="text-slate-600">
                          {cand.specialty} · {cand.experienceYears} năm KN · Panel:{' '}
                          <strong>
                            {cand.activePanelCount}/{cand.maxPanelCapacity}
                          </strong>{' '}
                          (còn {cand.remainingSlots} suất)
                        </p>
                        {cand.conflictCount > 0 ? (
                          <p className="text-amber-800 font-medium">
                            Cảnh báo: dự kiến trùng {cand.conflictCount} lịch hẹn (
                            {cand.conflictDates.join(', ')}) — sẽ cần dời lịch sau khi Gia đình đồng ý.
                          </p>
                        ) : (
                          <p className="text-emerald-700">
                            Không trùng lịch hẹn tương lai nào của hợp đồng.
                          </p>
                        )}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="propose-note" className="text-xs font-semibold">
                Ghi chú đề xuất (không bắt buộc, tối đa 1000 ký tự)
              </Label>
              <Textarea
                id="propose-note"
                rows={2}
                maxLength={1000}
                value={proposeNote}
                onChange={(e) => {
                  setProposeNote(e.target.value);
                  setProposeFormError(null);
                }}
                placeholder="Ghi chú chuyên môn hoặc lý do chọn bác sĩ này..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetProposeModal}>
              Hủy
            </Button>
            <Button
              onClick={handleSubmitPropose}
              disabled={proposing || !selectedCandidateId}
              data-testid="btn-submit-propose-doctor"
            >
              {proposing ? 'Đang gửi...' : 'Gửi đề xuất cho bác sĩ mới'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog xác nhận không có bác sĩ thay thế */}
      <Dialog
        open={Boolean(escalateTarget)}
        onOpenChange={(open) => !open && resetEscalateModal()}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xác nhận chưa có bác sĩ thay thế</DialogTitle>
            <DialogDescription>
              Hồ sơ sẽ chuyển trạng thái chưa có bác sĩ thay thế và gửi thông báo khẩn tới Admin cùng Gia đình để xử lý phương án tiếp theo.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {escalateFormError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {escalateFormError}
              </p>
            )}
            <Label htmlFor="escalate-reason" className="text-xs font-semibold">
              Lý do không bố trí được bác sĩ thay thế (10–2000 ký tự)
            </Label>
            <Textarea
              id="escalate-reason"
              rows={3}
              maxLength={2000}
              value={escalateReason}
              onChange={(e) => {
                setEscalateReason(e.target.value);
                setEscalateFormError(null);
              }}
              placeholder="Ví dụ: Tất cả bác sĩ chuyên khoa Y học gia đình tại cơ sở đều đã kín hạn mức..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetEscalateModal}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              onClick={handleSubmitEscalate}
              disabled={escalating}
              data-testid="btn-confirm-escalate"
            >
              {escalating ? 'Đang xử lý...' : 'Xác nhận chuyển Admin'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
