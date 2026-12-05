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
  const [loading, setLoading] = useState(true);

  // Modal báo sự cố bất khả kháng
  const [reportOpen, setReportOpen] = useState(false);
  const [reasonCategory, setReasonCategory] =
    useState<DoctorIncidentReason>('ILLNESS');
  const [reasonDetail, setReasonDetail] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Modal xem tóm tắt hồ sơ sức khỏe gia đình
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [careSummary, setCareSummary] = useState<CareNeedsSummaryDto | null>(null);

  // Modal từ chối tiếp nhận bàn giao
  const [rejectTarget, setRejectTarget] =
    useState<DoctorContinuityIncidentDto | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await doctorContinuityApi.listIncidents({ limit: 50 });
      setIncidents(res.items ?? []);
    } catch {
      // Không chặn màn hình chính nếu danh sách sự cố chưa tải được
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const hasIdentity = Boolean(currentDoctorId || currentUserId);
  const isProposedToMe = (item: DoctorContinuityIncidentDto) =>
    Boolean(
      (currentDoctorId && item.proposedDoctorId === currentDoctorId) ||
        (currentUserId && item.proposedDoctor?.userId === currentUserId),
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

  const ownIncidents = incidents.filter(
    (item) =>
      !incomingHandovers.some((handover) => handover.id === item.id) &&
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
    if (reasonDetail.trim().length < 10) {
      toast.error('Vui lòng mô tả chi tiết sự cố tối thiểu 10 ký tự.');
      return;
    }
    setSubmittingReport(true);
    try {
      const result = await doctorContinuityApi.reportIncident({
        reasonCategory,
        reasonDetail: reasonDetail.trim(),
        evidenceNote: evidenceNote.trim() || undefined,
      });
      if (result.createdCount > 0) {
        toast.success(
          `Đã ghi nhận sự cố và tạo ${result.createdCount} hồ sơ điều phối cho ${result.createdCount} hợp đồng ACTIVE, đồng thời tạm ngừng nhận hợp đồng mới.`,
        );
      } else if (result.skippedContractIds.length > 0) {
        toast.success(
          `Đã cập nhật trạng thái tạm ngừng nhận hợp đồng mới. ${result.skippedContractIds.length} hợp đồng ACTIVE hiện tại đã có hồ sơ sự cố đang mở.`,
        );
      } else {
        toast.success(
          'Đã cập nhật trạng thái tạm ngừng nhận hợp đồng mới (hiện không có hợp đồng ACTIVE nào bị ảnh hưởng).',
        );
      }
      if (result.ongoingEncounterWarnings.length > 0) {
        toast.warning(
          `Lưu ý: hiện có ${result.ongoingEncounterWarnings.length} lượt khám đang diễn ra đã được cảnh báo ưu tiên tới CSYT.`,
        );
      }
      setReportOpen(false);
      setReasonDetail('');
      setEvidenceNote('');
      await loadIncidents();
      onUpdated?.();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể gửi báo cáo sự cố bất khả kháng.'),
      );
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
    if (rejectNote.trim().length < 5) {
      toast.error('Vui lòng nhập lý do từ chối tối thiểu 5 ký tự.');
      return;
    }
    setDecidingId(rejectTarget.id);
    try {
      await doctorContinuityApi.decideDoctorHandover(rejectTarget.id, {
        decision: 'REJECT',
        note: rejectNote.trim(),
      });
      toast.success('Đã gửi phản hồi từ chối bàn giao về Cơ sở y tế.');
      setRejectTarget(null);
      setRejectNote('');
      await loadIncidents();
      onUpdated?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể gửi từ chối bàn giao.'));
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <section
      className="space-y-4"
      data-testid="doctor-continuity-panel"
    >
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
          onClick={() => setReportOpen(true)}
          className="rounded-xl border-amber-300 bg-white text-amber-900 hover:bg-amber-100 text-xs font-semibold shrink-0"
          data-testid="btn-open-report-incident"
        >
          <AlertTriangle className="mr-1.5 size-3.5" />
          Báo sự cố bất khả kháng
        </Button>
      </Card>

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
                      disabled={decidingId === incident.id}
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
                      disabled={decidingId === incident.id}
                      onClick={() => {
                        setRejectTarget(incident);
                        setRejectNote('');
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

      {/* Danh sách sự cố đã ghi nhận của bản thân bác sĩ (tách theo từng hợp đồng ACTIVE) */}
      {!loading && ownIncidents.length > 0 && (
        <Card
          className="rounded-2xl border-slate-200 bg-white p-4 space-y-2.5"
          data-testid="doctor-own-incidents"
        >
          <div className="space-y-0.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Hồ sơ điều phối thay thế đang theo dõi ({ownIncidents.length} hợp đồng)
            </h3>
            <p className="text-[11px] text-slate-500">
              Mỗi hợp đồng ACTIVE bị ảnh hưởng được tạo 1 hồ sơ điều phối riêng để CSYT bố trí bác sĩ thay thế và xin đồng thuận từng hộ gia đình.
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
                      ) : inc.proposedDoctor?.doctorName ? (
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
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Báo sự cố bất khả kháng</DialogTitle>
            <DialogDescription>
              Hệ thống sẽ tạm dừng nhận hợp đồng mới của bạn và tạo 1 hồ sơ điều phối thay thế riêng cho từng hợp đồng ACTIVE hiện tại.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {activeContracts !== undefined && (
              <div
                className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs space-y-1.5"
                data-testid="report-incident-affected-contracts"
              >
                {eligibleActiveContracts.length > 0 ? (
                  <>
                    <p className="font-semibold text-amber-950">
                      Sẽ tạo {eligibleActiveContracts.length} hồ sơ điều phối cho{' '}
                      {eligibleActiveContracts.length} hợp đồng ACTIVE bị ảnh hưởng:
                    </p>
                    <ul className="space-y-1 text-[11px] text-amber-900 list-disc pl-4 max-h-28 overflow-y-auto">
                      {eligibleActiveContracts.map((contract) => (
                        <li key={contract.id}>
                          <span className="font-semibold">
                            Hộ {contract.familyRepresentativeName || 'Gia đình'}
                          </span>{' '}
                          — #{contract.contractNumber}
                          {contract.packageName ? ` (${contract.packageName})` : ''}
                        </li>
                      ))}
                    </ul>
                    {alreadyOpenActiveCount > 0 && (
                      <p className="text-[11px] text-amber-800">
                        ({alreadyOpenActiveCount} hợp đồng ACTIVE khác đã có hồ sơ sự cố đang mở nên sẽ không tạo trùng.)
                      </p>
                    )}
                  </>
                ) : activeContracts.length > 0 ? (
                  <p className="text-amber-900">
                    Tất cả {activeContracts.length} hợp đồng ACTIVE hiện tại của bạn đều đã có hồ sơ điều phối đang mở. Xác nhận sẽ giữ trạng thái tạm ngừng nhận hợp đồng mới và không tạo thêm hồ sơ trùng.
                  </p>
                ) : (
                  <p className="text-amber-900">
                    Hiện bạn chưa có hợp đồng ACTIVE nào. Xác nhận sẽ tạm ngừng tiếp nhận hợp đồng mới.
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
                Mô tả chi tiết tình trạng (tối thiểu 10 ký tự)
              </Label>
              <Textarea
                id="doctor-incident-detail"
                rows={3}
                value={reasonDetail}
                onChange={(e) => setReasonDetail(e.target.value)}
                placeholder="Ví dụ: Phải nhập viện điều trị nội trú dự kiến 3 tuần, không thể tiếp tục thăm khám..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doctor-incident-evidence" className="text-xs font-semibold">
                Ghi chú chứng từ / giấy xác nhận (không bắt buộc)
              </Label>
              <Textarea
                id="doctor-incident-evidence"
                rows={2}
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder="Số giấy nhập viện, cơ sở điều trị..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReportOpen(false)}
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
                  <strong>Hợp đồng:</strong> {careSummary.contractNumber} ·{' '}
                  {careSummary.packageName}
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
        onOpenChange={(open) => !open && setRejectTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Từ chối tiếp nhận bàn giao</DialogTitle>
            <DialogDescription>
              Hồ sơ sẽ được trả về Cơ sở y tế để đề xuất bác sĩ thay thế khác.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="doctor-reject-note" className="text-xs font-semibold">
              Lý do từ chối (tối thiểu 5 ký tự)
            </Label>
            <Textarea
              id="doctor-reject-note"
              rows={3}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Nêu rõ lý do chuyên môn hoặc lịch công tác..."
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectTarget(null)}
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
