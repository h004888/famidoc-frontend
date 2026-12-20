'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Clock,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { AdminPageNavigation } from '@/components/shared/admin-page-navigation';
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
  type DoctorContinuityIncidentStatus,
  type DoctorIncidentReason,
  type DoctorProfileDto,
} from '@/lib/api';

type AdminIncidentFilter =
  | 'ALL'
  | 'AWAITING_FAMILY_CHOICE'
  | 'OPEN'
  | 'PENDING_DOCTOR_ACCEPT'
  | 'PENDING_FAMILY_CONSENT'
  | 'ESCALATED_NO_REPLACEMENT'
  | 'OVERDUE';

const REASON_OPTIONS: DoctorIncidentReason[] = [
  'ILLNESS',
  'ACCIDENT',
  'LONG_LEAVE',
  'SUSPENSION',
  'OTHER_FORCE_MAJEURE',
];

export interface AdminDoctorIncidentsPanelProps {
  onUpdated?: () => void;
}

const INCIDENTS_PAGE_SIZE = 10;

const OPEN_INCIDENT_STATUSES = new Set<DoctorContinuityIncidentStatus>([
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
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminDoctorIncidentsPanel({
  onUpdated,
}: AdminDoctorIncidentsPanelProps = {}) {
  const [incidents, setIncidents] = useState<DoctorContinuityIncidentDto[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfileDto[]>([]);
  const [pausedDoctors, setPausedDoctors] = useState<DoctorProfileDto[]>([]);
  const [filter, setFilter] = useState<AdminIncidentFilter>('ALL');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportDoctorId, setReportDoctorId] = useState('');
  const [reportCategory, setReportCategory] =
    useState<DoctorIncidentReason>('SUSPENSION');
  const [reportDetail, setReportDetail] = useState('');
  const [reportEvidence, setReportEvidence] = useState('');
  const [reportFormError, setReportFormError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [restoringDoctorId, setRestoringDoctorId] = useState<string | null>(
    null,
  );

  const [incidentAction, setIncidentAction] = useState<{
    type: 'TERMINATE' | 'CLOSE';
    incident: DoctorContinuityIncidentDto;
  } | null>(null);

  const resetReportModal = () => {
    setReportDoctorId('');
    setReportCategory('SUSPENSION');
    setReportDetail('');
    setReportEvidence('');
    setReportFormError(null);
  };

  const handleReportOpenChange = (open: boolean) => {
    setReportOpen(open);
    if (!open) {
      resetReportModal();
    }
  };

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params: {
        status?: DoctorContinuityIncidentStatus;
        overdueOnly?: boolean;
        limit: number;
      } = { limit: 50 };
      if (filter === 'OVERDUE') {
        params.overdueOnly = true;
      } else if (filter !== 'ALL') {
        params.status = filter;
      }
      const res = await doctorContinuityApi.listIncidents(params);
      setIncidents(res.items ?? []);
    } catch (err) {
      setIncidents([]);
      setLoadError(
        extractErrorMessage(err, 'Không thể tải danh sách sự cố gián đoạn bác sĩ.'),
      );
    } finally {
      setLoading(false);
    }
  }, [filter]);

  const loadPausedDoctors = useCallback(async () => {
    try {
      const list = await doctorsApi.getAdminDoctors({
        onboardingStatus: 'ACTIVE',
        acceptingNewContracts: false,
        limit: 50,
      });
      setPausedDoctors(
        Array.isArray(list)
          ? list.filter(
              (doc) =>
                doc.acceptingNewContracts === false &&
                (!doc.onboardingStatus || doc.onboardingStatus === 'ACTIVE'),
            )
          : [],
      );
    } catch {
      setPausedDoctors([]);
    }
  }, []);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useEffect(() => {
    loadPausedDoctors();
  }, [loadPausedDoctors]);

  useEffect(() => {
    doctorsApi
      .getAdminDoctors({ limit: 50 })
      .then((list) => setDoctors(Array.isArray(list) ? list : []))
      .catch(() => setDoctors([]));
  }, []);

  const handleEmergencyReport = async () => {
    const trimmedDetail = reportDetail.trim();
    const trimmedEvidence = reportEvidence.trim();

    if (!reportDoctorId) {
      const msg = 'Vui lòng chọn bác sĩ gặp sự cố.';
      setReportFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedDetail.length < 10) {
      const msg = 'Vui lòng nhập mô tả sự cố tối thiểu 10 ký tự.';
      setReportFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedDetail.length > 2000) {
      const msg = 'Mô tả sự cố không được vượt quá 2000 ký tự.';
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
        reasonCategory: reportCategory,
        reasonDetail: trimmedDetail,
        evidenceNote: trimmedEvidence || undefined,
      });
      toast.success(
        `Đã kích hoạt sự cố khẩn cấp cho ${res.createdCount} hợp đồng đang hiệu lực của bác sĩ ${res.doctorName}.`,
      );
      if (res.pendingContractCount && res.pendingContractCount > 0) {
        toast.warning?.(
          `Lưu ý: Bác sĩ còn ${res.pendingContractCount} hợp đồng đang chờ ký/thanh toán/kích hoạt cần xử lý thủ công.`,
        );
      }
      setReportOpen(false);
      resetReportModal();
      await Promise.all([loadIncidents(), loadPausedDoctors()]);
      onUpdated?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể kích hoạt sự cố khẩn cấp.');
      setReportFormError(msg);
      toast.error(msg);
    } finally {
      setReporting(false);
    }
  };

  const handleRestoreDoctor = async (doctorId: string) => {
    setRestoringDoctorId(doctorId);
    try {
      await doctorContinuityApi.updateDoctorAvailability(doctorId, {
        acceptingNewContracts: true,
        reason: 'Admin khôi phục trạng thái sẵn sàng nhận hợp đồng mới',
      });
      toast.success('Đã khôi phục quyền nhận hợp đồng mới cho bác sĩ.');
      await Promise.all([loadIncidents(), loadPausedDoctors()]);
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
    if (type === 'TERMINATE') {
      await doctorContinuityApi.terminateContract(incident.id, { reason: text });
      toast.success('Đã chấm dứt hợp đồng và đóng hồ sơ sự cố.');
    } else {
      await doctorContinuityApi.closeDoctorResumed(incident.id, { note: text });
      toast.success('Đã đóng hồ sơ, bác sĩ tiếp tục phụ trách hợp đồng.');
    }
    await Promise.all([loadIncidents(), loadPausedDoctors()]);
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
  const selectedReportDoctor = doctors.find((doc) => doc.id === reportDoctorId);
  const isDuplicateZeroContractPause = Boolean(
    selectedReportDoctor &&
      selectedReportDoctor.acceptingNewContracts === false &&
      (selectedReportDoctor.activePanelCount ?? 0) === 0,
  );
  const isZeroActiveSelection = Boolean(
    selectedReportDoctor &&
      selectedReportDoctor.acceptingNewContracts !== false &&
      (selectedReportDoctor.activePanelCount ?? 0) === 0,
  );
  const selectedPendingContractCount =
    selectedReportDoctor?.pendingContractCount ?? 0;

  return (
    <Card
      className="rounded-2xl border-slate-200 bg-white p-5 space-y-4 shadow-xs"
      data-testid="admin-doctor-incidents-panel"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="rounded-xl bg-rose-50 p-2 text-rose-700 border border-rose-200/70">
            <ShieldAlert className="size-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Giám sát Sự cố Bất khả kháng &amp; Thay thế Bác sĩ ({incidents.length})
            </h2>
            <p className="text-xs text-slate-500">
              Theo dõi SLA điều phối thay thế bác sĩ toàn hệ thống và các hồ sơ leo thang chưa có bác sĩ thay thế.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadIncidents}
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
            className="rounded-xl text-xs bg-rose-600 hover:bg-rose-700 text-white"
            data-testid="btn-admin-emergency-report"
          >
            <AlertTriangle className="mr-1.5 size-3.5" />
            Báo sự cố khẩn cấp thay BS
          </Button>
        </div>
      </div>

      {/* Bộ lọc trạng thái */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ['ALL', 'Tất cả'],
            ['OPEN', 'Chờ CSYT'],
            ['AWAITING_FAMILY_CHOICE', 'Chờ GĐ chọn'],
            ['PENDING_DOCTOR_ACCEPT', 'Chờ BS mới'],
            ['PENDING_FAMILY_CONSENT', 'Chờ Gia đình'],
            ['ESCALATED_NO_REPLACEMENT', 'Chưa có BS thay thế'],
            ['OVERDUE', 'Quá hạn SLA'],
          ] as Array<[AdminIncidentFilter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setFilter(key);
              setPage(1);
            }}
            data-testid={`admin-incident-filter-${key}`}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
              filter === key
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {pausedDoctorsWithoutOpenIncident.length > 0 && (
        <div
          className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2.5"
          data-testid="admin-paused-doctors-section"
        >
          <div>
            <h3 className="text-xs font-bold text-amber-950">
              Bác sĩ đang tạm ngưng nhận gia đình (chưa có sự cố hợp đồng đang mở) ({pausedDoctorsWithoutOpenIncident.length})
            </h3>
            <p className="text-[11px] text-amber-800">
              Bao gồm bác sĩ 0 hợp đồng hiệu lực hoặc đã xử lý xong sự cố cũ nhưng chưa mở lại quyền nhận hợp đồng (loại trừ bác sĩ bị đình chỉ).
            </p>
          </div>
          <div className="overflow-x-auto rounded-lg border border-amber-200/80 bg-white">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-amber-100 text-slate-500">
                  <th className="py-2 px-3 font-semibold">Bác sĩ / CSYT</th>
                  <th className="py-2 px-3 font-semibold">Lý do tạm ngưng</th>
                  <th className="py-2 px-3 font-semibold">Từ lúc</th>
                  <th className="py-2 px-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pausedDoctorsWithoutOpenIncident.map((doc) => (
                  <tr key={doc.id} data-testid={`admin-paused-doctor-row-${doc.id}`}>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{doc.doctorName}</div>
                      <div className="text-[11px] text-slate-500">
                        {doc.facilityName || doc.facility?.facilityName || doc.specialty}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      <div>{doc.unavailableReason || 'Tạm ngưng tiếp nhận'}</div>
                      {(doc.activePanelCount ?? 0) === 0 && (
                        <div className="text-[11px] text-slate-500">0 HĐ hiệu lực</div>
                      )}
                      {(doc.pendingContractCount ?? 0) > 0 && (
                        <div className="text-[11px] font-medium text-amber-800">
                          Có {doc.pendingContractCount} HĐ chờ ký/thanh toán/kích hoạt
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 tabular-nums">
                      {formatUnavailableSince(doc.unavailableSince)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={restoringDoctorId === doc.id}
                        onClick={() => handleRestoreDoctor(doc.id)}
                        className="h-7 rounded-lg text-[11px] border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                        data-testid={`btn-reopen-paused-doctor-${doc.id}`}
                      >
                        <UserCheck className="mr-1 size-3" />
                        Mở nhận HĐ
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {loading ? (
        <p className="py-6 text-center text-xs text-slate-500">
          Đang tải danh sách sự cố gián đoạn bác sĩ...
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
            onClick={loadIncidents}
            className="h-7 rounded-lg border-rose-300 bg-white text-xs text-rose-800 hover:bg-rose-100"
          >
            Thử lại
          </Button>
        </div>
      ) : incidents.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">
          Không có hồ sơ sự cố nào khớp bộ lọc hiện tại.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] table-fixed text-left text-xs">
            <colgroup>
              <col className="w-[23%]" />
              <col className="w-[22%]" />
              <col className="w-[16%]" />
              <col className="w-[18%]" />
              <col className="w-[21%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Mã sự cố / Hợp đồng</th>
                <th className="py-2 px-3 font-semibold">Cơ sở &amp; Bác sĩ</th>
                <th className="py-2 px-3 font-semibold">Lý do</th>
                <th className="py-2 px-3 font-semibold">Trạng thái &amp; SLA</th>
                <th className="py-2 pl-3 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {incidents
                .slice(
                  (Math.min(page, Math.max(1, Math.ceil(incidents.length / INCIDENTS_PAGE_SIZE))) - 1) *
                    INCIDENTS_PAGE_SIZE,
                  Math.min(page, Math.max(1, Math.ceil(incidents.length / INCIDENTS_PAGE_SIZE))) *
                    INCIDENTS_PAGE_SIZE,
                )
                .map((inc) => (
                <tr key={inc.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-3">
                    <div className="font-bold text-slate-900 break-words">
                      {inc.incidentCode}
                    </div>
                    <div className="text-slate-500 break-all">
                      #{inc.contract?.contractNumber ?? inc.contractId}
                      {inc.contract?.careGroupName ? ` · ${inc.contract.careGroupName}` : ''}
                    </div>
                    {(inc.contract?.homeVisitAddress || inc.contract?.onSiteContactPhone) && (
                      <div className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                        {[
                          inc.contract.homeVisitAddress,
                          inc.contract.onSiteContactPhone
                            ? `Người liên hệ: ${inc.contract.onSiteContactPhone}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-900">
                      {inc.facility?.facilityName ?? '—'}
                    </div>
                    <div className="text-slate-600">
                      BS cũ: {inc.originalDoctor?.doctorName ?? '—'}
                      {inc.replacementDoctor
                        ? ` → Mới: ${inc.replacementDoctor.doctorName}`
                        : inc.proposedDoctor &&
                            (inc.status === 'PENDING_DOCTOR_ACCEPT' ||
                              inc.status === 'PENDING_FAMILY_CONSENT')
                          ? ` → Đề xuất: ${inc.proposedDoctor.doctorName}`
                          : ''}
                    </div>
                  </td>
                  <td className="py-3 px-3 max-w-xs">
                    <div className="font-medium text-slate-800">
                      {DOCTOR_INCIDENT_REASON_LABELS[inc.reasonCategory]}
                    </div>
                    <div className="text-slate-500 line-clamp-2">
                      {inc.reasonDetail}
                    </div>
                  </td>
                  <td className="py-3 px-3 space-y-1">
                    <Badge
                      className={`h-auto max-w-full whitespace-normal text-[10px] ${
                        inc.status === 'RESOLVED_REPLACED'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : inc.status === 'ESCALATED_NO_REPLACEMENT'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-amber-50 text-amber-900 border-amber-200'
                      }`}
                    >
                      {DOCTOR_INCIDENT_STATUS_LABELS[inc.status]}
                    </Badge>
                    {inc.isOverdue && (
                      <div className="flex items-center gap-1 text-[11px] font-bold text-rose-700">
                        <Clock className="size-3" />
                        Quá hạn SLA
                      </div>
                    )}
                  </td>
                  <td className="py-3 pl-3 text-right space-x-1.5 space-y-1.5">
                    {inc.status === 'ESCALATED_NO_REPLACEMENT' && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setIncidentAction({ type: 'TERMINATE', incident: inc })}
                        className="h-7 rounded-lg text-[11px]"
                        data-testid={`btn-terminate-contract-${inc.id}`}
                      >
                        Chấm dứt hợp đồng
                      </Button>
                    )}
                    {['OPEN', 'PENDING_DOCTOR_ACCEPT', 'ESCALATED_NO_REPLACEMENT'].includes(
                      inc.status,
                    ) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIncidentAction({ type: 'CLOSE', incident: inc })}
                        className="h-7 rounded-lg text-[11px]"
                        data-testid={`btn-close-resumed-${inc.id}`}
                      >
                        Đóng hồ sơ (bác sĩ tiếp tục)
                      </Button>
                    )}
                    {inc.originalDoctor?.acceptingNewContracts === false && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={restoringDoctorId === inc.originalDoctorId}
                        onClick={() => handleRestoreDoctor(inc.originalDoctorId)}
                        className="h-7 rounded-lg text-[11px]"
                      >
                        <UserCheck className="mr-1 size-3" />
                        Mở nhận HĐ
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="border-t border-slate-100 mt-2">
            <AdminPageNavigation
              page={Math.min(page, Math.max(1, Math.ceil(incidents.length / INCIDENTS_PAGE_SIZE)))}
              total={incidents.length}
              limit={INCIDENTS_PAGE_SIZE}
              onPage={setPage}
            />
          </div>
        </div>
      )}

      {incidentAction && (
        <IncidentActionDialog
          title={
            incidentAction.type === 'TERMINATE'
              ? 'Chấm dứt hợp đồng'
              : 'Đóng hồ sơ do bác sĩ tiếp tục phụ trách'
          }
          description={
            incidentAction.type === 'TERMINATE'
              ? `Hợp đồng của hồ sơ ${incidentAction.incident.incidentCode} sẽ bị chấm dứt ngay, hủy toàn bộ lịch hẹn tương lai. Thao tác không thể hoàn tác.`
              : `Hồ sơ ${incidentAction.incident.incidentCode} sẽ được đóng và gỡ cờ cần dời lịch do sự cố.`
          }
          inputLabel={
            incidentAction.type === 'TERMINATE'
              ? 'Lý do chấm dứt (10–2000 ký tự)'
              : 'Ghi chú đóng hồ sơ (5–1000 ký tự)'
          }
          confirmLabel={
            incidentAction.type === 'TERMINATE' ? 'Xác nhận chấm dứt' : 'Đóng hồ sơ'
          }
          minLength={incidentAction.type === 'TERMINATE' ? 10 : 5}
          maxLength={incidentAction.type === 'TERMINATE' ? 2000 : 1000}
          destructive={incidentAction.type === 'TERMINATE'}
          onConfirm={handleIncidentAction}
          onClose={() => setIncidentAction(null)}
        />
      )}

      {/* Dialog báo sự cố khẩn cấp thay bác sĩ */}
      <Dialog open={reportOpen} onOpenChange={handleReportOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Báo sự cố khẩn cấp thay bác sĩ (Admin)</DialogTitle>
            <DialogDescription>
              Tạm ngừng nhận hợp đồng mới của bác sĩ và khởi tạo hồ sơ điều phối thay thế cho các hợp đồng đang hiệu lực.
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
              <Label htmlFor="admin-report-doctor" className="text-xs font-semibold">
                Chọn bác sĩ
              </Label>
              <select
                id="admin-report-doctor"
                value={reportDoctorId}
                onChange={(e) => {
                  setReportDoctorId(e.target.value);
                  setReportFormError(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Chọn bác sĩ --</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.doctorName} ·{' '}
                    {doc.facilityName || doc.facility?.facilityName || doc.specialty}
                    {doc.activePanelCount !== undefined ? ` (${doc.activePanelCount} HĐ hiệu lực)` : ''}
                    {doc.acceptingNewContracts === false ? ' [Đang tạm ngưng]' : ''}
                  </option>
                ))}
              </select>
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
                  data-testid="admin-report-pending-warning"
                  className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-[11px] font-medium text-orange-800"
                >
                  Cảnh báo: Bác sĩ đang có {selectedPendingContractCount} hợp đồng chờ ký/thanh toán/kích hoạt. Các hợp đồng này không tự chuyển bác sĩ, cần xử lý thủ công.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-report-category" className="text-xs font-semibold">
                Phân loại sự cố
              </Label>
              <select
                id="admin-report-category"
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
              <Label htmlFor="admin-report-detail" className="text-xs font-semibold">
                Mô tả chi tiết (10–2000 ký tự)
              </Label>
              <Textarea
                id="admin-report-detail"
                rows={3}
                maxLength={2000}
                value={reportDetail}
                onChange={(e) => {
                  setReportDetail(e.target.value);
                  setReportFormError(null);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-report-evidence" className="text-xs font-semibold">
                Ghi chú chứng từ / quyết định (không bắt buộc, tối đa 2000 ký tự)
              </Label>
              <Textarea
                id="admin-report-evidence"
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
            <Button variant="outline" onClick={() => handleReportOpenChange(false)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              disabled={reporting || isDuplicateZeroContractPause}
              onClick={handleEmergencyReport}
              data-testid="btn-admin-submit-emergency-report"
            >
              {reporting ? 'Đang xử lý...' : 'Xác nhận kích hoạt sự cố'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
