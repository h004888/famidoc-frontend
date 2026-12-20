'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  ExternalLink,
  FileText,
  HeartPulse,
  Home,
  MessageSquare,
  Package,
  Pill,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Stethoscope,
  Users,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  BachMaiPrescriptionSheet,
  type BachMaiPrescriptionSheetProps,
} from '@/features/doctor-encounters/components/bach-mai-prescription-sheet';
import { exportBachMaiPrescriptionPng } from '@/features/prescriptions/components/export-bach-mai-prescription-png';
import { ReferralOrderCard } from '@/features/prescriptions/components/referral-order-card';
import type { ReferralOrderSummary } from '@/lib/api/medical-books.api';
import { encountersApi } from '@/lib/api/encounters.api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type {
  AdminEncounterClinicalEmrDto,
  AdminEncounterConsultNoteDto,
  AdminEncounterDetailDto,
  AdminEncounterPrescriptionDto,
  AdminEncounterVitalSignDto,
  EncounterStatus,
  TelehealthEncounterItem,
} from '@/lib/api/telehealth.api';
import { extractEncounterTimeHm, formatEncounterDateVi } from '@/lib/utils/encounter-format';
import type { SlotWindow } from '@/lib/slot-windows';

interface AdminEncounterDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  encounter: TelehealthEncounterItem | null;
  detail: AdminEncounterDetailDto | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onCopyMeetingLink: (url?: string | null) => void;
  renderStatusBadge: (status: EncounterStatus) => React.ReactNode;
  onRecovered?: () => void;
  viewerRole?: 'ADMIN' | 'HEALTHCARE_FACILITY';
}

const ENCOUNTER_TYPE_LABELS: Record<string, string> = {
  TELEHEALTH: 'Khám trực tuyến (Online)',
  TELEMEDICINE: 'Khám trực tuyến (Online)',
  HOME_VISIT: 'Khám tại nhà',
  FACILITY_VISIT: 'Khám tại CSYT',
};

const CONTRACT_STATUS_LABELS: Record<string, string> = {
  PENDING_APPROVAL: 'Chờ bác sĩ duyệt',
  PENDING_PAYMENT: 'Chờ thanh toán',
  PENDING_SIGNING: 'Chờ ký hợp đồng',
  ACTIVE: 'Đang hiệu lực',
  COMPLETED: 'Đã hoàn thành',
  EXPIRED: 'Đã hết hạn',
  CANCELLED: 'Đã hủy',
  TERMINATED: 'Đã chấm dứt',
  REJECTED: 'Đã từ chối',
};

const ATTENDANCE_LABELS: Record<string, { label: string; className: string }> = {
  EXAMINED: { label: 'Đã khám', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  PRESENT: { label: 'Có mặt', className: 'border-blue-200 bg-blue-50 text-blue-800' },
  ABSENT: { label: 'Vắng mặt', className: 'border-rose-200 bg-rose-50 text-rose-800' },
  PLANNED: { label: 'Dự kiến', className: 'border-slate-200 bg-slate-100 text-slate-700' },
};

const PRESCRIPTION_STATUS_LABELS: Record<string, { label: string; className: string }> = {
  ISSUED: { label: 'Đã phát hành', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  DISPENSED: { label: 'Đã cấp phát', className: 'border-blue-200 bg-blue-50 text-blue-800' },
  DRAFT: { label: 'Bản nháp', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  CANCELLED: { label: 'Đã hủy', className: 'border-rose-200 bg-rose-50 text-rose-800' },
  SUPERSEDED: { label: 'Đã thay thế', className: 'border-slate-200 bg-slate-100 text-slate-700' },
};

const HOME_MED_ASSESSMENT_LABELS: Record<string, string> = {
  CONTINUE: 'Tiếp tục dùng',
  STOP: 'Ngưng sử dụng',
  ADJUST: 'Điều chỉnh liều',
  REVIEW_NEEDED: 'Cần theo dõi thêm',
};

const NETWORK_QUALITY_LABELS: Record<string, string> = {
  EXCELLENT: 'Rất tốt',
  GOOD: 'Ổn định',
  POOR: 'Yếu',
  LOST: 'Mất kết nối',
};

const PROGRESSION_LABELS: Record<string, string> = {
  IMPROVED: 'Cải thiện',
  STABLE: 'Ổn định',
  WORSENED: 'Diễn tiến nặng hơn',
  RESOLVED: 'Đã khỏi',
};

function formatDateVN(dateStr?: string | null): string {
  if (!dateStr) return '—';
  return formatEncounterDateVi(dateStr);
}

function formatDateTimeFullVN(isoStr?: string | null): string {
  if (!isoStr) return '—';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatScheduledDateTimeVN(dateStr?: string, timeStr?: string): string {
  const date = formatEncounterDateVi(dateStr);
  const time = extractEncounterTimeHm(timeStr);
  return time ? `${date} lúc ${time}` : date;
}

function formatDurationSeconds(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '0 phút';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs} giây`;
  return secs > 0 ? `${mins} phút ${secs} giây` : `${mins} phút`;
}

function getDisplayPatientNames(data: TelehealthEncounterItem): string {
  return (
    data.participants
      ?.map(({ patient }) => patient?.fullName)
      .filter(Boolean)
      .join(', ') ||
    data.patient?.fullName ||
    ''
  );
}

function VitalSignsGrid({ vital }: { vital: AdminEncounterVitalSignDto }) {
  const items: Array<{ label: string; value: string }> = [];
  if (vital.systolicBp != null || vital.diastolicBp != null) {
    items.push({
      label: 'Huyết áp',
      value: `${vital.systolicBp ?? '—'}/${vital.diastolicBp ?? '—'} mmHg`,
    });
  }
  if (vital.heartRate != null) {
    items.push({ label: 'Nhịp tim', value: `${vital.heartRate} lần/phút` });
  }
  if (vital.temperature != null) {
    items.push({ label: 'Nhiệt độ', value: `${vital.temperature} °C` });
  }
  if (vital.spo2 != null) {
    items.push({ label: 'SpO2', value: `${vital.spo2}%` });
  }
  if (vital.respiratoryRate != null) {
    items.push({ label: 'Nhịp thở', value: `${vital.respiratoryRate} lần/phút` });
  }
  if (vital.weightKg != null) {
    items.push({ label: 'Cân nặng', value: `${vital.weightKg} kg` });
  }
  if (vital.heightCm != null) {
    items.push({ label: 'Chiều cao', value: `${vital.heightCm} cm` });
  }
  if (vital.bloodGlucose != null) {
    items.push({ label: 'Đường huyết', value: `${vital.bloodGlucose} mmol/L` });
  }

  if (items.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <HeartPulse className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
          <span>Chỉ số sinh hiệu</span>
        </span>
        {vital.isAbnormalAlert && (
          <Badge variant="outline" className="border-rose-300 bg-rose-50 text-[10px] font-bold text-rose-700">
            Cảnh báo bất thường
          </Badge>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {items.map((item) => (
          <div key={item.label} className="rounded-lg border border-slate-200/80 bg-white p-2">
            <span className="block text-[10px] text-slate-500">{item.label}</span>
            <span className="font-bold tabular-nums text-slate-900">{item.value}</span>
          </div>
        ))}
      </div>
      {vital.notes && <p className="text-[11px] text-slate-600">Ghi chú sinh hiệu: {vital.notes}</p>}
    </div>
  );
}

function ClinicalEmrCard({ emr }: { emr: AdminEncounterClinicalEmrDto }) {
  const latestVital = emr.vitalSigns?.[0];
  const diagnoses = emr.diagnoses ?? [];
  const homeMedications = emr.homeMedications ?? [];

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
        <div>
          <div className="font-bold text-slate-900">
            {emr.patient?.fullName || 'Thành viên gia đình'}
            {emr.patient?.relationshipToHead ? (
              <span className="ml-1.5 text-xs font-normal text-slate-500">
                ({emr.patient.relationshipToHead})
              </span>
            ) : null}
          </div>
          {emr.finalizedAt && (
            <div className="text-[11px] text-slate-500">
              Chốt bệnh án lúc {formatDateTimeFullVN(emr.finalizedAt)}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className={
              emr.isFinalized
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }
          >
            {emr.isFinalized ? 'Đã chốt bệnh án' : 'Bản nháp'}
          </Badge>
          {emr.hasDoctorSignature && (
            <Badge variant="outline" className="gap-1 border-blue-200 bg-blue-50 text-blue-800">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Đã ký số
            </Badge>
          )}
        </div>
      </div>

      {/* Sinh hiệu */}
      {latestVital && <VitalSignsGrid vital={latestVital} />}

      {/* Các mục khám lâm sàng */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {emr.chiefComplaint && (
          <div className="rounded-xl border border-slate-200/70 bg-white p-2.5 sm:col-span-2">
            <span className="block text-[11px] font-semibold text-slate-500">Lý do khám / Triệu chứng chính</span>
            <p className="mt-0.5 text-slate-800 leading-relaxed">{emr.chiefComplaint}</p>
          </div>
        )}
        {emr.anamnesis && (
          <div className="rounded-xl border border-slate-200/70 bg-white p-2.5">
            <span className="block text-[11px] font-semibold text-slate-500">Bệnh sử</span>
            <p className="mt-0.5 text-slate-800 leading-relaxed">{emr.anamnesis}</p>
          </div>
        )}
        {emr.personalHistory && (
          <div className="rounded-xl border border-slate-200/70 bg-white p-2.5">
            <span className="block text-[11px] font-semibold text-slate-500">Tiền sử cá nhân</span>
            <p className="mt-0.5 text-slate-800 leading-relaxed">{emr.personalHistory}</p>
          </div>
        )}
        {emr.generalExam && (
          <div className="rounded-xl border border-slate-200/70 bg-white p-2.5">
            <span className="block text-[11px] font-semibold text-slate-500">Khám toàn thân</span>
            <p className="mt-0.5 text-slate-800 leading-relaxed">{emr.generalExam}</p>
          </div>
        )}
        {emr.clinicalFindings && (
          <div className="rounded-xl border border-slate-200/70 bg-white p-2.5">
            <span className="block text-[11px] font-semibold text-slate-500">Khám lâm sàng &amp; cơ quan</span>
            <p className="mt-0.5 text-slate-800 leading-relaxed">{emr.clinicalFindings}</p>
          </div>
        )}
      </div>

      {/* Chẩn đoán ICD-10 */}
      {(diagnoses.length > 0 || emr.icd10Code || emr.icd10Diagnosis) && (
        <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3 space-y-1.5">
          <span className="block text-[11px] font-semibold text-blue-900">Chẩn đoán (ICD-10)</span>
          {diagnoses.length > 0 ? (
            <ul className="space-y-1">
              {diagnoses.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-1.5 text-slate-800">
                  <Badge
                    variant="outline"
                    className={
                      d.isPrimary
                        ? 'border-blue-300 bg-blue-100 text-[10px] font-bold text-blue-900'
                        : 'border-slate-200 bg-white text-[10px] text-slate-600'
                    }
                  >
                    {d.isPrimary ? 'Chính' : 'Phụ'} · {d.icd10Code}
                  </Badge>
                  <span className="font-medium">{d.nameSnapshot}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 text-slate-800">
              {emr.icd10Code && (
                <Badge variant="outline" className="border-blue-300 bg-blue-100 text-[10px] font-bold text-blue-900">
                  {emr.icd10Code}
                </Badge>
              )}
              <span className="font-medium">{emr.icd10Diagnosis || '—'}</span>
            </div>
          )}
        </div>
      )}

      {/* Kế hoạch điều trị & Dặn dò */}
      {(emr.treatmentPlan || emr.selfCareNotes || emr.followUpDate || emr.progression) && (
        <div className="rounded-xl border border-slate-200/70 bg-white p-3 space-y-2">
          {emr.treatmentPlan && (
            <div>
              <span className="block text-[11px] font-semibold text-slate-500">Kế hoạch điều trị</span>
              <p className="mt-0.5 text-slate-800 leading-relaxed">{emr.treatmentPlan}</p>
            </div>
          )}
          {emr.selfCareNotes && (
            <div>
              <span className="block text-[11px] font-semibold text-slate-500">Hướng dẫn tự chăm sóc tại nhà</span>
              <p className="mt-0.5 text-slate-800 leading-relaxed">{emr.selfCareNotes}</p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            {emr.progression && (
              <span>
                <strong>Diễn tiến:</strong> {PROGRESSION_LABELS[emr.progression] || emr.progression}
              </span>
            )}
            {emr.followUpDate && (
              <span>
                <strong>Hẹn tái khám:</strong> {formatDateVN(emr.followUpDate)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Tủ thuốc tại nhà */}
      {homeMedications.length > 0 && (
        <div className="rounded-xl border border-slate-200/70 bg-white p-3 space-y-1.5">
          <span className="block text-[11px] font-semibold text-slate-600">
            Rà soát tủ thuốc tại nhà ({homeMedications.length} loại)
          </span>
          <div className="space-y-1.5">
            {homeMedications.map((med) => (
              <div
                key={med.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
              >
                <span className="font-medium text-slate-800">{med.medicationName}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="border-slate-200 bg-white text-[10px] text-slate-700">
                    {HOME_MED_ASSESSMENT_LABELS[med.assessment] || med.assessment}
                  </Badge>
                  {med.notes && <span className="text-slate-500">({med.notes})</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Giấy chuyển tuyến */}
      {emr.referralOrder && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-900">
              Giấy chuyển tuyến · {emr.referralOrder.referralCode}
            </span>
            <Badge variant="outline" className="border-amber-300 bg-white text-[10px] text-amber-800">
              {emr.referralOrder.status}
            </Badge>
          </div>
          <p className="text-xs text-amber-900">
            <strong>Nơi chuyển đến:</strong> {emr.referralOrder.targetFacilityName}
          </p>
          <p className="text-xs text-amber-800">
            <strong>Lý do:</strong> {emr.referralOrder.reasonForReferral}
          </p>
        </div>
      )}
    </div>
  );
}

function ConsultNoteCard({ note }: { note: AdminEncounterConsultNoteDto }) {
  const fields: Array<{ label: string; value?: string | null }> = [
    { label: 'Tình trạng ghi nhận', value: note.conditionSummary },
    { label: 'Tư vấn thuốc', value: note.medicationAdvice },
    { label: 'Chế độ ăn uống', value: note.dietAdvice },
    { label: 'Chế độ vận động', value: note.exerciseAdvice },
    { label: 'Dấu hiệu cảnh báo cần đi khám ngay', value: note.warningSigns },
    { label: 'Dặn dò tái khám', value: note.followUpAdvice },
  ].filter((f) => Boolean(f.value?.trim()));

  return (
    <div className="space-y-2.5 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-2">
        <div className="font-bold text-slate-900">
          {note.patient?.fullName || 'Thành viên gia đình'}
          {note.patient?.relationshipToHead ? (
            <span className="ml-1.5 text-xs font-normal text-slate-500">
              ({note.patient.relationshipToHead})
            </span>
          ) : null}
        </div>
        <Badge
          variant="outline"
          className={
            note.sharedAt
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-slate-200 bg-white text-slate-600'
          }
        >
          {note.sharedAt ? `Đã chia sẻ (${formatDateTimeFullVN(note.sharedAt)})` : 'Chưa chia sẻ'}
        </Badge>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.label} className="rounded-xl border border-indigo-100/80 bg-white p-2.5">
            <span className="block text-[11px] font-semibold text-indigo-900/80">{field.label}</span>
            <p className="mt-0.5 text-slate-800 leading-relaxed">{field.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function mapAdminRxToBachMaiProps({
  prescription,
  emr,
  patientName,
  data,
  facility,
  contract,
  hideInternalMeta,
}: {
  prescription: AdminEncounterPrescriptionDto;
  emr?: AdminEncounterClinicalEmrDto;
  patientName?: string;
  data: AdminEncounterDetailDto | TelehealthEncounterItem;
  facility?: { facilityName?: string; address?: string | null } | null;
  contract?: TelehealthEncounterItem['contract'];
  hideInternalMeta: boolean;
}): BachMaiPrescriptionSheetProps {
  return {
    facilityName: facility?.facilityName,
    facilityAddress: facility?.address ?? undefined,
    prescriptionCode: prescription.prescriptionCode,
    patientName: emr?.patient?.fullName || patientName || 'Thành viên',
    dateOfBirth: emr?.patient?.dateOfBirth ?? undefined,
    gender: emr?.patient?.gender ?? undefined,
    address: contract?.homeVisitAddress || contract?.familyUnit?.homeAddress || undefined,
    diagnosis: [emr?.icd10Code, emr?.icd10Diagnosis].filter(Boolean).join(' - ') || undefined,
    prescribedDate: prescription.prescribedDate,
    doctorName: data.doctor?.doctorName || data.doctor?.user?.fullName,
    instructions: prescription.instructions ?? undefined,
    followUpDate: emr?.followUpDate ?? undefined,
    drugs: (prescription.details || []).map((d) => ({
      medicationName: d.medicationName,
      activeIngredient: d.activeIngredient,
      strength: d.strength,
      administrationRoute: d.administrationRoute,
      dosage: d.dosage,
      frequency: d.frequency,
      durationDays: d.durationDays,
      quantity: d.quantity,
      unit: d.unit,
    })),
    hideInternalMeta,
  };
}

export function AdminEncounterDetailDialog({
  open,
  onOpenChange,
  encounter,
  detail,
  isLoading,
  error,
  onRetry,
  onCopyMeetingLink,
  renderStatusBadge,
  onRecovered,
  viewerRole = 'ADMIN',
}: AdminEncounterDetailDialogProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'clinical' | 'prescription' | 'referral'>(
    'overview',
  );
  const [exportingRxId, setExportingRxId] = useState<string | null>(null);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState<'REFUND_ONLY' | 'RESCHEDULE_MAKEUP'>(
    'RESCHEDULE_MAKEUP',
  );
  const [recoveryDate, setRecoveryDate] = useState('');
  const [recoveryWindow, setRecoveryWindow] = useState<SlotWindow>('MORNING');
  const [recoveryReason, setRecoveryReason] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const data: AdminEncounterDetailDto | TelehealthEncounterItem | null = detail ?? encounter;
  if (!data) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl" />
      </Dialog>
    );
  }

  const isOnline = data.encounterType === 'TELEHEALTH' || data.encounterType === 'TELEMEDICINE';
  const isHomeVisit = data.encounterType === 'HOME_VISIT';
  const meetingLink = isOnline ? data.telehealthRoomUrl : null;

  const contract = data.contract;
  const servicePackage = contract?.servicePackage;
  const facility = data.doctor?.facility ?? contract?.facility;
  const telehealthSession = detail?.telehealthSession ?? null;
  const clinicalEmrs = detail?.clinicalEmrs ?? [];
  const consultNotes = detail?.consultNotes ?? [];
  const participants = data.participants ?? [];

  const allPrescriptionsWithPatient: Array<{
    prescription: AdminEncounterPrescriptionDto;
    emr: AdminEncounterClinicalEmrDto;
    patientName?: string;
  }> = clinicalEmrs.flatMap((emr) =>
    (emr.prescriptions ?? []).map((rx) => ({
      prescription: rx,
      emr,
      patientName: emr.patient?.fullName,
    })),
  );

  const referralEntries = clinicalEmrs
    .filter((emr) => Boolean(emr.referralOrder))
    .map((emr) => ({
      emr,
      referral: emr.referralOrder!,
      patientName: emr.patient?.fullName,
    }));

  const hideInternalMeta = viewerRole !== 'ADMIN';

  const hasPrescription =
    detail?.adminSummary?.hasPrescription ?? allPrescriptionsWithPatient.length > 0;
  const prescriptionCount =
    detail?.adminSummary?.prescriptionCount ?? allPrescriptionsWithPatient.length;
  const examinedItems = detail?.adminSummary?.examinedItems ?? [];

  const packageName = servicePackage?.packageName || servicePackage?.name || 'Chưa xác định';
  const startDateLabel = formatDateVN(contract?.startDate);
  const endDateLabel = formatDateVN(contract?.endDate);
  const hasContractDates = Boolean(contract?.startDate || contract?.endDate);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] gap-0 overflow-hidden rounded-3xl border-slate-200 p-0 sm:max-w-3xl [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-white/15 [&>[data-slot=dialog-close]]:p-1.5 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:opacity-90 [&>[data-slot=dialog-close]]:hover:bg-white/25">
        <DialogHeader className="bg-gradient-to-r from-[#09253b] to-primary p-5 text-left text-white sm:p-6">
          <div className="flex flex-wrap items-center gap-2 pr-8 text-xs font-medium text-blue-100">
            <span>Hồ sơ ca khám</span>
            <span aria-hidden="true">•</span>
            <span className="rounded bg-white/15 px-1.5 py-0.5 tabular-nums text-[11px] text-white">
              {data.id}
            </span>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold text-white">
              {ENCOUNTER_TYPE_LABELS[data.encounterType] || data.encounterType}
            </span>
          </div>
          <DialogTitle className="mt-1 text-lg font-bold leading-snug text-white sm:text-xl">
            {getDisplayPatientNames(data) ||
              contract?.familyUnit?.representativeUser?.fullName ||
              'Chi tiết ca khám'}
          </DialogTitle>
          <DialogDescription className="text-xs text-blue-100/90">
            {formatScheduledDateTimeVN(data.scheduledDate, data.scheduledTime)} ·{' '}
            {data.encounterType === 'HOME_VISIT' ? 'Tại nhà' : isOnline ? 'Online' : data.encounterType}
            {' · '}
            {data.category === 'PERIODIC' || data.category === 'PERIODIC_ROUTINE'
              ? 'Khám định kỳ theo gói'
              : 'Khám đột xuất'}
            {data.durationMinutes ? ` (${data.durationMinutes} phút)` : ''}
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as typeof activeTab)}
          className="flex min-h-0 flex-1 flex-col gap-0"
        >
          <div className="border-b border-slate-200/80 bg-slate-50/80 px-4 py-2 sm:px-6">
            <TabsList className="grid w-full grid-cols-4 rounded-xl bg-slate-200/60 p-1">
              <TabsTrigger value="overview" className="rounded-lg text-xs font-semibold">
                Tổng quan
              </TabsTrigger>
              <TabsTrigger value="clinical" className="rounded-lg text-xs font-semibold">
                Lâm sàng
              </TabsTrigger>
              <TabsTrigger value="prescription" className="rounded-lg text-xs font-semibold">
                Đơn thuốc ({prescriptionCount})
              </TabsTrigger>
              <TabsTrigger value="referral" className="rounded-lg text-xs font-semibold">
                Phiếu chỉ định ({referralEntries.length})
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="max-h-[62vh] space-y-5 overflow-y-auto p-4 text-xs sm:p-6 sm:text-sm">
          <TabsContent value="overview" className="mt-0 space-y-5">
          {/* Trạng thái tổng quan & Tóm tắt đơn thuốc / mục khám */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-500">Trạng thái buổi khám &amp; Đơn thuốc</div>
              <div className="flex flex-wrap items-center gap-2">
                {renderStatusBadge(data.encounterStatus)}
                {!isLoading && !error && (
                  <Badge
                    variant="outline"
                    className={
                      hasPrescription
                        ? 'gap-1 rounded-full border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800'
                        : 'gap-1 rounded-full border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600'
                    }
                  >
                    <Pill className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {hasPrescription
                        ? `Có đơn thuốc (${prescriptionCount} đơn)`
                        : 'Không có đơn thuốc'}
                    </span>
                  </Badge>
                )}
              </div>
            </div>

            {meetingLink && (
              <div className="flex items-center gap-2">
                <a
                  href={meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-primary/90"
                >
                  <Video className="h-4 w-4" aria-hidden="true" />
                  <span>Tham gia phòng WebRTC</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onCopyMeetingLink(meetingLink)}
                  className="rounded-xl text-xs font-semibold"
                >
                  Sao chép link
                </Button>
              </div>
            )}
          </div>

          {error && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>Không tải được đầy đủ dữ liệu chi tiết ca khám: {error}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={onRetry}
                className="gap-1 rounded-lg border-rose-300 bg-white text-rose-800 hover:bg-rose-100"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Tải lại
              </Button>
            </div>
          )}

          {isLoading && (
            <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 py-6 text-slate-600">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
              <span className="text-xs font-medium">Đang tải hồ sơ gói dịch vụ, nội dung khám và đơn thuốc...</span>
            </div>
          )}

          {/* Cảnh báo dời lịch nếu có */}
          {data.encounterStatus === 'RESCHEDULE_REQUESTED' && (
            <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
              <div className="flex items-center gap-2 text-xs font-bold sm:text-sm">
                <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span>Đề xuất đổi lịch từ phía gia đình</span>
              </div>
              <p className="text-xs text-amber-800">
                <strong>Lý do:</strong> {data.rescheduleReason || 'Gia đình bận công việc đột xuất.'}
              </p>
              {data.rescheduledFromDate && (
                <p className="text-xs tabular-nums text-amber-800">
                  <strong>Lịch cũ:</strong>{' '}
                  {formatScheduledDateTimeVN(data.rescheduledFromDate, data.rescheduledFromTime || undefined)}
                </p>
              )}
            </div>
          )}

          {/* 1. Hộ gia đình & Gói dịch vụ đã mua (từ lúc nào đến lúc nào) */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 border-b border-slate-100 pb-2 font-bold text-slate-900">
              <Package className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Gia đình &amp; Gói dịch vụ đã mua</span>
            </h3>
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span className="block text-xs text-slate-500">Gói dịch vụ đã mua:</span>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <span className="font-bold text-primary">
                    {contract?.careGroupName ? `${contract.careGroupName} · ` : ''}
                    {packageName}
                  </span>
                  {contract?.contractStatus && (
                    <Badge variant="outline" className="border-blue-200 bg-white text-[11px] text-blue-800">
                      {CONTRACT_STATUS_LABELS[contract.contractStatus] || contract.contractStatus}
                    </Badge>
                  )}
                </div>
                <span className="mt-0.5 block text-xs tabular-nums text-slate-500">
                  Mã hợp đồng: {contract?.contractNumber || data.contractId}
                  {servicePackage?.packageCode ? ` · Mã gói: ${servicePackage.packageCode}` : ''}
                </span>
              </div>

              <div>
                <span className="block text-xs text-slate-500">Thời hạn gói dịch vụ:</span>
                <span className="mt-0.5 flex items-center gap-1.5 font-bold tabular-nums text-slate-900">
                  <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>
                    {hasContractDates
                      ? `Từ ${startDateLabel} đến ${endDateLabel}`
                      : 'Chưa có thông tin thời hạn'}
                  </span>
                </span>
                {servicePackage?.durationMonths ? (
                  <span className="block text-[11px] text-slate-500">
                    Chu kỳ gói: {servicePackage.durationMonths} tháng
                    {contract?.memberCount ? ` · ${contract.memberCount} thành viên` : ''}
                  </span>
                ) : null}
              </div>

              <div>
                <span className="block text-xs text-slate-500">Lượt khám còn lại của gói:</span>
                <span className="font-semibold tabular-nums text-slate-800">
                  {contract?.remainingHomeVisits != null || contract?.remainingTelehealth != null
                    ? `Tại nhà: ${contract?.remainingHomeVisits ?? '—'} lượt · Online: ${
                        servicePackage?.videoQuotaPolicy === 'UNLIMITED'
                          ? 'Không giới hạn'
                          : `${contract?.remainingTelehealth ?? '—'} lượt`
                      }`
                    : '—'}
                </span>
              </div>

              <div>
                <span className="block text-xs text-slate-500">Đại diện hộ gia đình:</span>
                <span className="font-semibold text-slate-900">
                  {contract?.familyUnit?.representativeUser?.fullName || '—'}
                </span>
              </div>

              <div>
                <span className="block text-xs text-slate-500">Số điện thoại liên hệ:</span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {contract?.onSiteContactPhone ||
                    contract?.familyUnit?.representativeUser?.phone ||
                    '—'}
                </span>
                {contract?.onSiteContactName && (
                  <span className="block text-[11px] text-slate-500">
                    Đầu mối tại nhà: {contract.onSiteContactName}
                    {contract.onSiteContactRelation ? ` (${contract.onSiteContactRelation})` : ''}
                  </span>
                )}
              </div>

              <div className="sm:col-span-2">
                <span className="block text-xs text-slate-500">Địa chỉ khám tại nhà / Hộ gia đình:</span>
                <span className="text-slate-800">
                  {contract?.homeVisitAddress || contract?.familyUnit?.homeAddress || 'Chưa cập nhật'}
                </span>
              </div>
            </div>
          </section>

          {/* 2. Bác sĩ phụ trách & Cơ sở Y tế */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 border-b border-slate-100 pb-2 font-bold text-slate-900">
              <Stethoscope className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Bác sĩ khám &amp; Cơ sở y tế trực thuộc</span>
            </h3>
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3.5 sm:grid-cols-2">
              <div>
                <span className="block text-xs text-slate-500">Họ và tên bác sĩ:</span>
                <span className="font-bold text-slate-900">
                  {data.doctor?.doctorName || data.doctor?.user?.fullName || 'Chưa phân công'}
                </span>
                {detail?.doctor?.user?.phone && (
                  <span className="block text-[11px] tabular-nums text-slate-500">
                    SĐT: {detail.doctor.user.phone}
                    {detail.doctor.user.email ? ` · ${detail.doctor.user.email}` : ''}
                  </span>
                )}
              </div>
              <div>
                <span className="block text-xs text-slate-500">Số CCHN &amp; Chuyên khoa:</span>
                <span className="font-semibold text-primary tabular-nums">
                  {data.doctor?.licenseNumber || '—'}
                </span>
                <span className="block text-xs text-slate-700">
                  {data.doctor?.specialty || 'Y học gia đình'}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="flex items-center gap-1 text-xs text-slate-500">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>Cơ sở y tế trực thuộc (CSYT):</span>
                </span>
                <span className="font-bold text-slate-900">
                  {facility?.facilityName || 'CSYT FamiDoc'}
                </span>
                {(facility?.address || facility?.hotline) && (
                  <span className="mt-0.5 block text-xs text-slate-600">
                    {[facility?.address, facility?.hotline ? `Hotline: ${facility.hotline}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* 3. Thành viên tham gia & Thông tin thực hiện theo hình thức khám */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 border-b border-slate-100 pb-2 font-bold text-slate-900">
              {isHomeVisit ? (
                <Home className="h-4 w-4 text-primary" aria-hidden="true" />
              ) : (
                <Video className="h-4 w-4 text-primary" aria-hidden="true" />
              )}
              <span>
                {isHomeVisit
                  ? 'Thông tin khám tại nhà & Thành viên tham gia'
                  : 'Thông tin phiên khám Online & Thành viên tham gia'}
              </span>
            </h3>

            {/* Thành viên tham gia */}
            {participants.length > 0 && (
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 space-y-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Danh sách thành viên tham gia ({participants.length})</span>
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {participants.map((p) => {
                    const att =
                      ATTENDANCE_LABELS[p.attendanceStatus || 'PLANNED'] || ATTENDANCE_LABELS.PLANNED;
                    const contractIdForEhr = contract?.id || data.contractId;
                    const patientIdForEhr = p.patientId || p.patient?.id;
                    const familyIdForEhr =
                      contract?.familyUnit?.id ||
                      (contract as { familyId?: string } | undefined)?.familyId ||
                      '';
                    const ehrHref =
                      viewerRole === 'ADMIN' && contractIdForEhr && patientIdForEhr
                        ? `/admin/families/${contractIdForEhr}/members/${patientIdForEhr}${familyIdForEhr ? `?familyId=${familyIdForEhr}` : ''}`
                        : null;
                    return (
                      <div
                        key={p.id || p.patientId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            {p.patient?.fullName || 'Thành viên'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {p.patient?.relationshipToHead || 'Thành viên hộ'}
                            {p.absenceReason ? ` · Vắng: ${p.absenceReason}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {ehrHref && (
                            <Link
                              href={ehrHref}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                            >
                              Hồ sơ EHR
                            </Link>
                          )}
                          <Badge variant="outline" className={`text-[10px] ${att.className}`}>
                            {att.label}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Khám tại nhà: Mốc thực hiện + Môi trường sống */}
            {isHomeVisit && (
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 space-y-3">
                {(detail?.onTheWayAt ||
                  detail?.arrivedAt ||
                  detail?.familyConfirmedArrivalAt ||
                  detail?.doctorCompletedAt) && (
                  <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-200/70 bg-white p-2">
                      <span className="block text-[10px] text-slate-500">Bắt đầu đi</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {formatDateTimeFullVN(detail?.onTheWayAt)}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200/70 bg-white p-2">
                      <span className="block text-[10px] text-slate-500">Bác sĩ đến nơi</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {formatDateTimeFullVN(detail?.arrivedAt)}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200/70 bg-white p-2">
                      <span className="block text-[10px] text-slate-500">GĐ xác nhận</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {formatDateTimeFullVN(detail?.familyConfirmedArrivalAt)}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200/70 bg-white p-2">
                      <span className="block text-[10px] text-slate-500">Hoàn tất khám</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {formatDateTimeFullVN(detail?.doctorCompletedAt)}
                      </span>
                    </div>
                  </div>
                )}

              </div>
            )}

            {/* Khám online: Thông tin phiên Telehealth */}
            {isOnline && (
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  Thông tin phiên tư vấn Video / Chat:
                </span>
                {telehealthSession ? (
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200/70 bg-white p-3 text-xs sm:grid-cols-3">
                    <div>
                      <span className="block text-[10px] text-slate-500">Giờ Bác sĩ vào phòng</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {telehealthSession.doctorJoinedAt
                          ? formatDateTimeFullVN(telehealthSession.doctorJoinedAt)
                          : 'Chưa vào phòng'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Giờ Gia đình vào phòng</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {telehealthSession.familyJoinedAt
                          ? formatDateTimeFullVN(telehealthSession.familyJoinedAt)
                          : 'Chưa vào phòng'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Bắt đầu phiên</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {formatDateTimeFullVN(telehealthSession.startedAt)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Kết thúc phiên</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {formatDateTimeFullVN(telehealthSession.endedAt)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Thời lượng cuộc gọi</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {formatDurationSeconds(telehealthSession.durationSeconds)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Chất lượng mạng</span>
                      <span className="font-semibold text-slate-800">
                        {telehealthSession.networkQualityScore
                          ? NETWORK_QUALITY_LABELS[telehealthSession.networkQualityScore] ||
                            telehealthSession.networkQualityScore
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Tin nhắn trong phiên</span>
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-slate-800">
                        <MessageSquare className="h-3 w-3 text-primary" aria-hidden="true" />
                        {telehealthSession.messageCount ?? 0} tin nhắn
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Hình thức kết nối</span>
                      <span className="font-semibold text-slate-800">
                        {telehealthSession.isFallbackChat ? 'Chat dự phòng' : 'Video trực tuyến'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-500">
                    Chưa phát sinh phiên kết nối Video/Chat cho lịch khám này.
                  </p>
                )}
              </div>
            )}

            {/* Admin hồi lượt / hồi buổi khám Video */}
            {isOnline && data.encounterStatus !== 'COMPLETED' && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-bold text-amber-950">
                      Bồi hoàn lượt / Hồi buổi Tư vấn Video (Admin)
                    </span>
                    <span className="text-[11px] text-amber-900/80">
                      Áp dụng khi có sự cố nền tảng hoặc cần hoàn lượt / xếp lại buổi Video mới cho gia đình.
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRecoveryOpen((v) => !v);
                      setRecoveryError(null);
                    }}
                    className="gap-1.5 border-amber-300 bg-white text-xs font-semibold text-amber-950 hover:bg-amber-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hồi lượt / Hồi buổi khám</span>
                  </Button>
                </div>

                {recoveryOpen && (
                  <div className="space-y-3 rounded-xl border border-amber-200 bg-white p-3 text-xs">
                    <div className="space-y-1">
                      <Label htmlFor="admin-recover-mode" className="text-xs font-semibold">
                        Hình thức bồi hoàn
                      </Label>
                      <select
                        id="admin-recover-mode"
                        value={recoveryMode}
                        onChange={(e) =>
                          setRecoveryMode(
                            e.target.value as 'REFUND_ONLY' | 'RESCHEDULE_MAKEUP',
                          )
                        }
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium"
                      >
                        <option value="RESCHEDULE_MAKEUP">
                          Hồi buổi khám mới (đóng ca cũ &amp; tạo lịch Video bù)
                        </option>
                        <option value="REFUND_ONLY">
                          Chỉ hoàn +1 lượt khám về hợp đồng (gia đình tự đặt lại)
                        </option>
                      </select>
                    </div>

                    {recoveryMode === 'RESCHEDULE_MAKEUP' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="admin-recover-date" className="text-xs font-semibold">
                            Ngày hẹn mới (bỏ trống = tự chọn sớm nhất)
                          </Label>
                          <Input
                            id="admin-recover-date"
                            type="date"
                            value={recoveryDate}
                            onChange={(e) => setRecoveryDate(e.target.value)}
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="admin-recover-window" className="text-xs font-semibold">
                            Khung buổi
                          </Label>
                          <select
                            id="admin-recover-window"
                            value={recoveryWindow}
                            onChange={(e) =>
                              setRecoveryWindow(e.target.value as SlotWindow)
                            }
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium"
                          >
                            <option value="MORNING">Khung Sáng (09:00)</option>
                            <option value="AFTERNOON">Khung Chiều (14:00)</option>
                            <option value="EVENING">Khung Tối (19:30)</option>
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <Label htmlFor="admin-recover-reason" className="text-xs font-semibold">
                        Lý do hồi lượt / hồi buổi khám *
                      </Label>
                      <Textarea
                        id="admin-recover-reason"
                        rows={2}
                        value={recoveryReason}
                        onChange={(e) => setRecoveryReason(e.target.value)}
                        placeholder="VD: Lỗi kết nối nền tảng LiveKit trong buổi gọi, bồi hoàn cho gia đình..."
                        className="text-xs"
                      />
                    </div>

                    {recoveryError && (
                      <p role="alert" className="text-xs font-medium text-rose-700">
                        {recoveryError}
                      </p>
                    )}

                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={recovering}
                        onClick={() => setRecoveryOpen(false)}
                      >
                        Hủy
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={recovering || recoveryReason.trim().length < 5}
                        onClick={async () => {
                          setRecovering(true);
                          setRecoveryError(null);
                          try {
                            await encountersApi.recoverVideoEncounter(data.id, {
                              mode: recoveryMode,
                              reason: recoveryReason.trim(),
                              ...(recoveryMode === 'RESCHEDULE_MAKEUP' && recoveryDate.trim()
                                ? {
                                    targetDate: recoveryDate.trim(),
                                    slotWindow: recoveryWindow,
                                    scheduledTime:
                                      recoveryWindow === 'MORNING'
                                        ? '09:00'
                                        : recoveryWindow === 'EVENING'
                                          ? '19:30'
                                          : '14:00',
                                  }
                                : {}),
                            });
                            toast.success(
                              recoveryMode === 'RESCHEDULE_MAKEUP'
                                ? 'Đã tạo buổi Tư vấn Video bù mới và gửi email thông báo cho gia đình & bác sĩ.'
                                : 'Đã hoàn +1 lượt Tư vấn Video và gửi email thông báo cho gia đình.',
                            );
                            setRecoveryOpen(false);
                            setRecoveryReason('');
                            onRecovered?.();
                          } catch (err) {
                            setRecoveryError(
                              err instanceof Error
                                ? err.message
                                : 'Không thể thực hiện hồi buổi khám.',
                            );
                          } finally {
                            setRecovering(false);
                          }
                        }}
                      >
                        {recovering ? 'Đang xử lý...' : 'Xác nhận hồi buổi khám'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
          </TabsContent>

          <TabsContent value="clinical" className="mt-0 space-y-5">
          {/* 4. Nội dung đã khám (Khám những mục gì - áp dụng cho cả tại nhà & online) */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 border-b border-slate-100 pb-2 font-bold text-slate-900">
              <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Nội dung đã khám &amp; Ghi nhận lâm sàng</span>
            </h3>

            {/* Tóm tắt nhanh các mục đã khám */}
            {examinedItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {examinedItems.map((item) => (
                  <Badge
                    key={item}
                    variant="outline"
                    className="gap-1 rounded-full border-blue-200 bg-blue-50/70 px-2.5 py-0.5 text-[11px] font-medium text-blue-900"
                  >
                    <CheckCircle2 className="h-3 w-3 text-blue-600" aria-hidden="true" />
                    <span>{item}</span>
                  </Badge>
                ))}
              </div>
            )}

            {/* Bệnh án lâm sàng (SOAP, sinh hiệu, chẩn đoán, điều trị, tủ thuốc) */}
            {clinicalEmrs.length > 0 && (
              <div className="space-y-3">
                {clinicalEmrs.map((emr) => (
                  <ClinicalEmrCard key={emr.id} emr={emr} />
                ))}
              </div>
            )}

            {/* Ghi chú tư vấn trực tuyến (Online) */}
            {consultNotes.length > 0 && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-indigo-900">
                  Phiếu ghi chú tư vấn trực tuyến ({consultNotes.length} thành viên)
                </div>
                {consultNotes.map((note) => (
                  <ConsultNoteCard key={note.id} note={note} />
                ))}
              </div>
            )}

            {/* Fallback triệu chứng ban đầu / ghi chú cơ bản khi chưa có bệnh án chi tiết */}
            {clinicalEmrs.length === 0 && consultNotes.length === 0 && (
              <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                <div>
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    Triệu chứng ban đầu / Ghi chú đặt lịch:
                  </span>
                  <p className="leading-relaxed text-slate-800">
                    {data.chiefComplaint ||
                      detail?.displayNotes ||
                      'Chưa có bệnh án lâm sàng hoặc ghi chú tư vấn được ghi nhận cho buổi khám này.'}
                  </p>
                </div>

                {data.clinicalNotes && (
                  <div className="border-t border-slate-200/70 pt-2">
                    <span className="mb-1 block text-xs font-semibold text-slate-600">
                      Kết luận &amp; Dặn dò của bác sĩ:
                    </span>
                    <p className="leading-relaxed text-slate-800">{data.clinicalNotes}</p>
                  </div>
                )}

                {data.vitalSigns && (
                  <div className="border-t border-slate-200/70 pt-2">
                    <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                      <HeartPulse className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                      <span>Chỉ số sinh tồn ghi nhận:</span>
                    </span>
                    <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div className="rounded-lg border border-slate-200/80 bg-white p-2">
                        <span className="block text-[10px] text-slate-500">Huyết áp:</span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {data.vitalSigns.bloodPressure || '—'}
                        </span>
                      </div>
                      <div className="rounded-lg border border-slate-200/80 bg-white p-2">
                        <span className="block text-[10px] text-slate-500">Nhịp tim:</span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {data.vitalSigns.heartRate ? `${data.vitalSigns.heartRate} bpm` : '—'}
                        </span>
                      </div>
                      <div className="rounded-lg border border-slate-200/80 bg-white p-2">
                        <span className="block text-[10px] text-slate-500">Nhiệt độ:</span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {data.vitalSigns.temperature ? `${data.vitalSigns.temperature} °C` : '—'}
                        </span>
                      </div>
                      <div className="rounded-lg border border-slate-200/80 bg-white p-2">
                        <span className="block text-[10px] text-slate-500">SpO2:</span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {data.vitalSigns.spO2 ? `${data.vitalSigns.spO2}%` : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
          </TabsContent>

          <TabsContent value="prescription" className="mt-0 space-y-5">
          {/* 5. Đơn thuốc (Có hay không & chi tiết thuốc cho cả tại nhà và online) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="flex items-center gap-2 font-bold text-slate-900">
                <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Đơn thuốc</span>
              </h3>
              <Badge
                variant="outline"
                className={
                  hasPrescription
                    ? 'border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800'
                    : 'border-slate-200 bg-slate-100 text-xs font-medium text-slate-600'
                }
              >
                {hasPrescription ? `Có đơn thuốc (${prescriptionCount} đơn)` : 'Không có đơn thuốc'}
              </Badge>
            </div>

            {allPrescriptionsWithPatient.length > 0 ? (
              <div className="space-y-4">
                {allPrescriptionsWithPatient.map(({ prescription, emr, patientName }) => {
                  const sheetProps = mapAdminRxToBachMaiProps({
                    prescription,
                    emr,
                    patientName,
                    data,
                    facility,
                    contract,
                    hideInternalMeta,
                  });
                  return (
                    <div key={prescription.id} className="space-y-2.5">
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          disabled={exportingRxId === prescription.id}
                          onClick={async () => {
                            setExportingRxId(prescription.id);
                            try {
                              await exportBachMaiPrescriptionPng(sheetProps);
                            } catch {
                              toast.error('Chưa xuất được ảnh đơn thuốc. Vui lòng thử lại.');
                            } finally {
                              setExportingRxId(null);
                            }
                          }}
                          className="gap-1.5 text-xs font-semibold"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          {exportingRxId === prescription.id ? 'Đang xuất ảnh…' : 'Tải ảnh đơn (PNG)'}
                        </Button>
                      </div>
                      <BachMaiPrescriptionSheet {...sheetProps} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-slate-600">
                <FileText className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-slate-800">Không có đơn thuốc</div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Buổi khám {isHomeVisit ? 'tại nhà' : isOnline ? 'trực tuyến' : ''} này không có đơn thuốc điện tử được kê (bác sĩ chỉ tư vấn/theo dõi hoặc chưa phát hành đơn).
                  </p>
                </div>
              </div>
            )}
          </section>
          </TabsContent>

          <TabsContent value="referral" className="mt-0 space-y-5">
            <section className="space-y-3">
              <h3 className="flex items-center gap-2 border-b border-slate-100 pb-2 font-bold text-slate-900">
                <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Phiếu chỉ định khám thêm / Chuyển tuyến</span>
              </h3>
              {referralEntries.length > 0 ? (
                <div className="space-y-4">
                  {referralEntries.map(({ emr, referral, patientName }) => (
                    <div key={referral.id} className="space-y-1.5">
                      {patientName && (
                        <div className="text-xs font-semibold text-slate-700">
                          Thành viên: {patientName}
                        </div>
                      )}
                      <ReferralOrderCard
                        referral={referral as unknown as ReferralOrderSummary}
                        familyId={
                          contract?.familyUnit?.id ||
                          (contract as { familyId?: string } | undefined)?.familyId ||
                          ''
                        }
                        patientId={emr.patientId}
                        onUpdated={onRetry}
                        readOnly={true}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-slate-600">
                  <FileText className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-slate-800">Không có phiếu chỉ định</div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Buổi khám này không có phiếu chỉ định khám thêm / chuyển tuyến.
                    </p>
                  </div>
                </div>
              )}
            </section>
          </TabsContent>
        </div>
        </Tabs>

        <DialogFooter className="flex-row items-center justify-between border-t border-slate-200/80 bg-slate-50 px-4 py-3.5 sm:px-6">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="rounded-xl bg-white text-xs font-semibold"
          >
            Đóng cửa sổ
          </Button>

          {meetingLink && (
            <a
              href={meetingLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-primary/90"
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              <span>Mở phòng WebRTC</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
