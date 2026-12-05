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

export function AdminDoctorIncidentsPanel() {
  const [incidents, setIncidents] = useState<DoctorContinuityIncidentDto[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfileDto[]>([]);
  const [filter, setFilter] = useState<AdminIncidentFilter>('ALL');
  const [loading, setLoading] = useState(true);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportDoctorId, setReportDoctorId] = useState('');
  const [reportCategory, setReportCategory] =
    useState<DoctorIncidentReason>('SUSPENSION');
  const [reportDetail, setReportDetail] = useState('');
  const [reportEvidence, setReportEvidence] = useState('');
  const [reporting, setReporting] = useState(false);
  const [restoringDoctorId, setRestoringDoctorId] = useState<string | null>(
    null,
  );

  const loadIncidents = useCallback(async () => {
    setLoading(true);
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
    } catch {
      setIncidents([]);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useEffect(() => {
    doctorsApi
      .getAdminDoctors({ limit: 100 })
      .then((list) => setDoctors(Array.isArray(list) ? list : []))
      .catch(() => setDoctors([]));
  }, []);

  const handleEmergencyReport = async () => {
    if (!reportDoctorId) {
      toast.error('Vui lòng chọn bác sĩ gặp sự cố.');
      return;
    }
    if (reportDetail.trim().length < 10) {
      toast.error('Vui lòng nhập mô tả sự cố tối thiểu 10 ký tự.');
      return;
    }
    setReporting(true);
    try {
      const res = await doctorContinuityApi.reportIncident({
        doctorId: reportDoctorId,
        reasonCategory: reportCategory,
        reasonDetail: reportDetail.trim(),
        evidenceNote: reportEvidence.trim() || undefined,
      });
      toast.success(
        `Đã kích hoạt sự cố khẩn cấp cho ${res.createdCount} hợp đồng ACTIVE của bác sĩ ${res.doctorName}.`,
      );
      setReportOpen(false);
      setReportDetail('');
      setReportEvidence('');
      await loadIncidents();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể kích hoạt sự cố khẩn cấp.'),
      );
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
      await loadIncidents();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể khôi phục trạng thái bác sĩ.'),
      );
    } finally {
      setRestoringDoctorId(null);
    }
  };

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
            ['OPEN', 'Chờ CSYT (OPEN)'],
            ['PENDING_DOCTOR_ACCEPT', 'Chờ BS mới'],
            ['PENDING_FAMILY_CONSENT', 'Chờ Gia đình'],
            ['ESCALATED_NO_REPLACEMENT', 'Chưa có BS thay thế'],
            ['OVERDUE', 'Quá hạn SLA'],
          ] as Array<[AdminIncidentFilter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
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

      {loading ? (
        <p className="py-6 text-center text-xs text-slate-500">
          Đang tải danh sách sự cố gián đoạn bác sĩ...
        </p>
      ) : incidents.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">
          Không có hồ sơ sự cố nào khớp bộ lọc hiện tại.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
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
              {incidents.map((inc) => (
                <tr key={inc.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-3">
                    <div className="font-bold text-slate-900">
                      {inc.incidentCode}
                    </div>
                    <div className="text-slate-500">
                      #{inc.contract?.contractNumber ?? inc.contractId}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-900">
                      {inc.facility?.facilityName ?? '—'}
                    </div>
                    <div className="text-slate-600">
                      BS cũ: {inc.originalDoctor?.doctorName ?? '—'}
                      {inc.proposedDoctor
                        ? ` → Đề xuất: ${inc.proposedDoctor.doctorName}`
                        : inc.replacementDoctor
                          ? ` → Mới: ${inc.replacementDoctor.doctorName}`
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
                      className={`text-[10px] ${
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
                  <td className="py-3 pl-3 text-right">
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
        </div>
      )}

      {/* Dialog báo sự cố khẩn cấp thay bác sĩ */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Báo sự cố khẩn cấp thay bác sĩ (Admin)</DialogTitle>
            <DialogDescription>
              Tạm ngừng nhận hợp đồng mới của bác sĩ và khởi tạo hồ sơ điều phối thay thế cho các hợp đồng ACTIVE.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-report-doctor" className="text-xs font-semibold">
                Chọn bác sĩ
              </Label>
              <select
                id="admin-report-doctor"
                value={reportDoctorId}
                onChange={(e) => setReportDoctorId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Chọn bác sĩ --</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.doctorName} ·{' '}
                    {doc.facilityName || doc.facility?.facilityName || doc.specialty}
                  </option>
                ))}
              </select>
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
                Mô tả chi tiết (tối thiểu 10 ký tự)
              </Label>
              <Textarea
                id="admin-report-detail"
                rows={3}
                value={reportDetail}
                onChange={(e) => setReportDetail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-report-evidence" className="text-xs font-semibold">
                Ghi chú chứng từ / quyết định (không bắt buộc)
              </Label>
              <Textarea
                id="admin-report-evidence"
                rows={2}
                value={reportEvidence}
                onChange={(e) => setReportEvidence(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(false)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              disabled={reporting}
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
