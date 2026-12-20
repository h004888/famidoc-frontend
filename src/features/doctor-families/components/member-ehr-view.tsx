'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  ChevronLeft,
  Download,
  FileText,
  HeartPulse,
  ImageIcon,
  Paperclip,
  Pill,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  doctorsApi,
  type DoctorFamilyDetailDto,
  type DoctorFamilyMemberDto,
} from '@/lib/api/doctors.api';
import { patientsApi } from '@/lib/api/patients.api';
import { medicalBooksApi, type TimelineEvent } from '@/lib/api/medical-books.api';
import { prescriptionErrorMessage } from '@/lib/api/prescriptions.api';
import { cn } from '@/lib/utils';
import { downloadBookDocument } from '@/features/prescriptions/components/download-book-document';
import { SharedEhrDetailModal } from '@/features/prescriptions/components/shared-ehr-detail-modal';
import type { VisitViewerRole } from '@/features/prescriptions/components/medical-book-visit-detail';
import { ageFrom, formatDate, GENDER_LABEL } from '../lib/family-format';

const VN_TZ = 'Asia/Ho_Chi_Minh';

const EVENT_META: Record<
  TimelineEvent['type'],
  { icon: typeof Stethoscope; ring: string }
> = {
  VISIT: { icon: Stethoscope, ring: 'bg-sky-100 text-sky-700' },
  PRESCRIPTION: { icon: Pill, ring: 'bg-amber-100 text-amber-700' },
  REFERRAL: { icon: Building2, ring: 'bg-emerald-100 text-emerald-700' },
  DOCUMENT: { icon: FileText, ring: 'bg-slate-200 text-slate-700' },
};

function dayKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: VN_TZ }).format(date);
}

function formatDay(iso: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
}

function formatTime(iso: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/** Dòng trên: giờ nếu là hôm nay, ngược lại là ngày. Dòng dưới: "Hôm nay" hoặc giờ. */
function whenLabel(event: TimelineEvent) {
  const isToday = dayKey(new Date(event.occurredAt)) === dayKey(new Date());
  const showTime = event.type !== 'DOCUMENT';
  if (isToday) {
    return {
      primary: showTime ? formatTime(event.occurredAt) : formatDay(event.occurredAt),
      secondary: 'Hôm nay',
    };
  }
  return {
    primary: formatDay(event.occurredAt),
    secondary: showTime ? formatTime(event.occurredAt) : null,
  };
}

function TimelineRow({
  event,
  isLast,
  busyId,
  onSelect,
  onDownload,
  onDownloadAll,
  onViewImages,
}: {
  event: TimelineEvent;
  isLast: boolean;
  busyId: string;
  onSelect: (event: TimelineEvent) => void;
  onDownload: (id: string, name: string) => void;
  onDownloadAll: (event: TimelineEvent) => void;
  onViewImages: (event: TimelineEvent) => void;
}) {
  const meta = EVENT_META[event.type];
  const Icon = meta.icon;
  const when = whenLabel(event);
  const files = event.attachments.filter((a) => a.downloadAvailable);
  const hasImages = files.some((a) => a.isImage);

  return (
    <li className="grid grid-cols-[4.5rem_2.5rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5.5rem_2.75rem_minmax(0,1fr)] sm:gap-x-4">
      <div className="pt-2 text-right text-sm tabular-nums">
        <p className="font-semibold text-slate-900">{when.primary}</p>
        {when.secondary && <p className="text-slate-500">{when.secondary}</p>}
      </div>

      <div className="flex flex-col items-center">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full sm:size-11',
            meta.ring,
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        {!isLast && <span aria-hidden className="w-px flex-1 bg-slate-200" />}
      </div>

      <div className={cn('pb-6', isLast && 'pb-0')}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(event)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect(event);
            }
          }}
          className="relative cursor-pointer rounded-xl bg-slate-100 p-4 transition-colors hover:bg-slate-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E37A4] sm:p-5"
        >
          <span
            aria-hidden
            className="absolute -left-1.5 top-4 size-3 rotate-45 bg-slate-100"
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-base font-semibold text-slate-900">{event.title}</h3>
            {event.source === 'FAMILY_UPLOAD' && (
              <span className="text-xs text-slate-500">· Gia đình tự thêm</span>
            )}
          </div>
          {event.summary && (
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{event.summary}</p>
          )}
          {event.actorName && (
            <p className="mt-2 text-sm text-slate-700">
              Bác sĩ phụ trách: <span className="text-[#2E37A4]">{event.actorName}</span>
            </p>
          )}

          {files.length > 0 && (
            <>
              <div className="mt-4 flex flex-wrap gap-3">
                {files.map((file) => {
                  const FileIcon = file.isImage ? ImageIcon : FileText;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      title={`Tải ${file.name}`}
                      aria-label={`Tải ${file.name}`}
                      disabled={busyId === file.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDownload(file.id, file.name);
                      }}
                      className={cn(
                        'flex size-12 items-center justify-center rounded-lg border bg-white transition-colors disabled:opacity-50',
                        file.isImage
                          ? 'border-violet-200 text-violet-600 hover:bg-violet-50'
                          : 'border-rose-200 text-rose-500 hover:bg-rose-50',
                      )}
                    >
                      <FileIcon className="size-5" aria-hidden />
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                <Paperclip className="size-3.5" aria-hidden />
                <span className="tabular-nums">{files.length} tệp đính kèm —</span>
                <button
                  type="button"
                  disabled={busyId === `all-${event.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDownloadAll(event);
                  }}
                  className="text-[#2E37A4] hover:underline disabled:opacity-50"
                >
                  Tải tất cả tệp
                </button>
                {hasImages && (
                  <>
                    <span aria-hidden className="text-slate-300">|</span>
                    <button
                      type="button"
                      disabled={busyId === `img-${event.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewImages(event);
                      }}
                      className="text-[#2E37A4] hover:underline disabled:opacity-50"
                    >
                      Xem tất cả ảnh
                    </button>
                  </>
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

const ALLERGY_SEVERITY_LABEL: Record<
  string,
  { label: string; className: string }
> = {
  LIFE_THREATENING_ANAPHYLAXIS: {
    label: 'Nguy hiểm tính mạng / Sốc phản vệ',
    className: 'border-rose-300 bg-rose-100 text-rose-900',
  },
  MODERATE: {
    label: 'Mức độ trung bình',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  MILD: {
    label: 'Mức độ nhẹ',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  },
};

const CHRONIC_STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Đang theo dõi',
  CONTROLLED: 'Đã kiểm soát',
  REMISSION: 'Thuyên giảm',
};

const BASELINE_DOC_TYPE_LABEL: Record<string, string> = {
  LAB_RESULT: 'Kết quả xét nghiệm',
  IMAGING_XRAY_CT: 'Chẩn đoán hình ảnh',
  DISCHARGE_SUMMARY: 'Giấy ra viện',
  PRESCRIPTION: 'Đơn thuốc cũ',
  OTHER: 'Tài liệu khác',
};

function computeMemberBmi(
  heightCm?: number | null,
  weightKg?: number | null,
): string | null {
  if (!heightCm || !weightKg || heightCm <= 0 || weightKg <= 0) return null;
  const meters = heightCm / 100;
  const bmi = weightKg / (meters * meters);
  return Number.isFinite(bmi) ? bmi.toFixed(1) : null;
}

function isExternalHttpUrl(url?: string | null): boolean {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function InitialHealthBaselineCard({
  member,
  busyId,
  contractStatus,
  onOpenInitialDoc,
}: {
  member: DoctorFamilyMemberDto;
  busyId: string;
  contractStatus?: string | null;
  onOpenInitialDoc: (docId: string, docName: string, fileUrl?: string | null) => void;
}) {
  const age = ageFrom(member.dateOfBirth);
  const bmi = computeMemberBmi(member.heightCm, member.weightKg);
  const criticalAllergies = (member.allergies ?? []).filter(
    (a) => a.severity === 'LIFE_THREATENING_ANAPHYLAXIS',
  );
  const hasStructuredChronic = (member.chronicConditions?.length ?? 0) > 0;
  const hasAllergies = (member.allergies?.length ?? 0) > 0;
  const hasDocuments = (member.documents?.length ?? 0) > 0;
  const isDocumentDownloadDisabled =
    contractStatus === 'APPROVAL_REJECTED' ||
    contractStatus === 'APPROVAL_EXPIRED';

  return (
    <section
      data-testid="member-initial-health-baseline"
      aria-label="Tình trạng sức khỏe ban đầu và tiền sử nền"
      className="space-y-4 rounded-xl border border-slate-900/10 bg-white px-4 py-5 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <HeartPulse className="size-5 text-[#2E37A4]" aria-hidden />
          <h2 className="text-base font-semibold text-slate-900">
            Tình trạng sức khỏe ban đầu &amp; Tiền sử nền
          </h2>
        </div>
      </div>

      {criticalAllergies.length > 0 && (
        <div
          data-testid="member-anaphylaxis-alert"
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-rose-900"
        >
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-rose-600" aria-hidden />
          <div className="space-y-0.5 text-xs">
            <p className="font-bold uppercase tracking-wide">
              Cảnh báo dị ứng nghiêm trọng / Sốc phản vệ
            </p>
            <p className="font-medium">
              {criticalAllergies
                .map((a) =>
                  a.clinicalManifestation
                    ? `${a.allergenName} (${a.clinicalManifestation})`
                    : a.allergenName,
                )
                .join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* Nhân khẩu học & Chỉ số thể chất ban đầu */}
      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50/80 p-3.5 text-xs sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <dt className="text-slate-500">Giới tính</dt>
          <dd className="mt-0.5 font-semibold text-slate-900">
            {member.gender ? (GENDER_LABEL[member.gender] ?? '—') : 'Chưa cập nhật'}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Ngày sinh / Tuổi</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
            {member.dateOfBirth ? formatDate(member.dateOfBirth) : 'Chưa cập nhật'}
            {age != null ? ` (${age}t)` : ''}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Nhóm máu</dt>
          <dd className="mt-0.5 font-semibold text-slate-900">
            {member.bloodType || 'Chưa rõ'}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Chiều cao</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
            {member.heightCm ? `${member.heightCm} cm` : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Cân nặng</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
            {member.weightKg ? `${member.weightKg} kg` : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">BMI</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
            {bmi || '—'}
          </dd>
        </div>
      </dl>

      {/* 4 khối tiền sử lâm sàng nền */}
      <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
        <div className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
          <p className="font-semibold text-slate-700">Bệnh nền / Bệnh mạn tính</p>
          {hasStructuredChronic ? (
            <ul className="space-y-1">
              {member.chronicConditions!.map((cond) => (
                <li key={cond.id} className="flex flex-wrap items-center gap-1.5 text-slate-900">
                  <span className="font-medium">• {cond.conditionName}</span>
                  {cond.icd10Code && (
                    <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-700">
                      {cond.icd10Code}
                    </span>
                  )}
                  {cond.clinicalStatus && (
                    <span className="text-[11px] text-slate-500">
                      ({CHRONIC_STATUS_LABEL[cond.clinicalStatus] || cond.clinicalStatus})
                    </span>
                  )}
                  {cond.notes && <span className="text-slate-500">— {cond.notes}</span>}
                </li>
              ))}
            </ul>
          ) : member.chronicDiseases?.trim() ? (
            <p className="text-slate-900">{member.chronicDiseases}</p>
          ) : (
            <p className="text-slate-500">Không có bệnh nền được ghi nhận</p>
          )}
        </div>

        <div className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
          <p className="flex items-center gap-1.5 font-semibold text-slate-700">
            <AlertTriangle className="size-3.5 text-amber-600" aria-hidden />
            Tiền sử dị ứng
          </p>
          {hasAllergies ? (
            <ul className="space-y-1.5">
              {member.allergies!.map((allergy) => {
                const meta = ALLERGY_SEVERITY_LABEL[allergy.severity] ?? {
                  label: allergy.severity,
                  className: 'border-slate-200 bg-slate-100 text-slate-700',
                };
                return (
                  <li key={allergy.id} className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900">
                      {allergy.allergenName}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        'rounded-full px-2 py-0 text-[10px] font-semibold',
                        meta.className,
                      )}
                    >
                      {meta.label}
                    </Badge>
                    {allergy.clinicalManifestation && (
                      <span className="text-slate-600">— {allergy.clinicalManifestation}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-slate-500">Không ghi nhận dị ứng</p>
          )}
        </div>

        <div className="space-y-1 rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
          <p className="font-semibold text-slate-700">Thuốc đang sử dụng</p>
          <p className="whitespace-pre-line text-slate-900">
            {member.currentMedications?.trim() || 'Không có thuốc duy trì hàng ngày'}
          </p>
        </div>

        <div className="space-y-1 rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
          <p className="font-semibold text-slate-700">Tiền sử phẫu thuật / Nhập viện</p>
          <p className="whitespace-pre-line text-slate-900">
            {member.surgicalAndHospitalHistory?.trim() ||
              'Chưa ghi nhận tiền sử phẫu thuật hoặc nhập viện'}
          </p>
        </div>
      </div>

      {/* Tài liệu y tế ban đầu gia đình tải lên */}
      {hasDocuments && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-700">
            Tài liệu y tế ban đầu gia đình đính kèm ({member.documents!.length})
          </p>
          {isDocumentDownloadDisabled ? (
            <p className="text-xs text-slate-500">
              Tài liệu đính kèm không còn khả dụng do hợp đồng đã bị từ chối hoặc quá hạn thẩm định.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {member.documents!.map((doc) => (
                <Button
                  key={doc.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyId === `init-doc-${doc.id}`}
                  onClick={() => onOpenInitialDoc(doc.id, doc.documentName, doc.fileUrl)}
                  className="h-8 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 hover:border-[#2E37A4]/40 hover:text-[#2E37A4]"
                >
                  <Download className="mr-1.5 size-3.5" aria-hidden />
                  <span>{doc.documentName}</span>
                  <span className="ml-1 text-[10px] text-slate-400">
                    ({BASELINE_DOC_TYPE_LABEL[doc.documentType] || doc.documentType})
                  </span>
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function MemberEhrView({
  contractId,
  familyId,
  memberId,
  viewerRole = 'DOCTOR',
  backHref,
}: {
  contractId?: string;
  familyId?: string;
  memberId: string;
  viewerRole?: Extract<VisitViewerRole, 'DOCTOR' | 'HEALTHCARE_FACILITY' | 'ADMIN'>;
  backHref?: string;
}) {
  const targetId = contractId ?? familyId ?? '';
  const patientId = memberId;
  const [family, setFamily] = useState<DoctorFamilyDetailDto | null>(null);
  const [familyLoaded, setFamilyLoaded] = useState(false);
  const [familyError, setFamilyError] = useState<string>('');
  const [familyReloadTick, setFamilyReloadTick] = useState(0);
  const [items, setItems] = useState<TimelineEvent[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<TimelineEvent | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (viewerRole !== 'DOCTOR') {
      setFamilyLoaded(true);
      return;
    }
    let active = true;
    setFamilyError('');
    doctorsApi
      .getMyFamilyDetail(targetId)
      .then((data) => {
        if (!active) return;
        setFamily(data);
        setFamilyError('');
      })
      .catch((err: unknown) => {
        if (!active) return;
        setFamilyError(
          err instanceof Error
            ? err.message
            : 'Không thể tải thông tin tình trạng sức khỏe ban đầu của thành viên.',
        );
      })
      .finally(() => {
        if (active) setFamilyLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [targetId, familyReloadTick, viewerRole]);

  const resolvedFamilyUnitId = family?.familyId || family?.id || familyId || targetId;
  const member = family?.members.find((m) => m.id === memberId) ?? null;

  useEffect(() => {
    if (!familyLoaded) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setActionError('');
    setItems([]);
    setNextCursor(null);
    medicalBooksApi
      .timeline(resolvedFamilyUnitId, patientId, null, controller.signal, contractId)
      .then((page) => {
        if (controller.signal.aborted) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(prescriptionErrorMessage(err, 'Không tải được hồ sơ sức khỏe.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [familyLoaded, resolvedFamilyUnitId, patientId, reloadTick]);

  async function loadMore() {
    if (!patientId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const page = await medicalBooksApi.timeline(
        resolvedFamilyUnitId,
        patientId,
        nextCursor,
        new AbortController().signal,
      );
      setItems((prev) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(prescriptionErrorMessage(err, 'Không tải được hồ sơ sức khỏe.'));
    } finally {
      setLoadingMore(false);
    }
  }

  async function runAction(key: string, task: () => Promise<void>) {
    setBusyId(key);
    setActionError('');
    try {
      await task();
    } catch (err) {
      setActionError(prescriptionErrorMessage(err, 'Chưa tải được tệp. Vui lòng thử lại.'));
    } finally {
      setBusyId('');
    }
  }

  function download(id: string, name: string) {
    void runAction(id, () => downloadBookDocument(resolvedFamilyUnitId, patientId, id, name));
  }

  function downloadAll(event: TimelineEvent) {
    const files = event.attachments.filter((a) => a.downloadAvailable);
    void runAction(`all-${event.id}`, async () => {
      for (const file of files) {
        await downloadBookDocument(resolvedFamilyUnitId, patientId, file.id, file.name);
      }
    });
  }

  function viewImages(event: TimelineEvent) {
    const images = event.attachments.filter((a) => a.downloadAvailable && a.isImage);
    // Mở tab trước khi chờ mạng để trình duyệt không chặn popup.
    const tabs = images.map(() => window.open('', '_blank'));
    void runAction(`img-${event.id}`, async () => {
      try {
        await Promise.all(
          images.map(async (image, index) => {
            const blob = await medicalBooksApi.downloadDocument(resolvedFamilyUnitId, patientId, image.id);
            const url = URL.createObjectURL(blob);
            const tab = tabs[index];
            if (tab) tab.location.href = url;
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
          }),
        );
      } catch (err) {
        tabs.forEach((tab) => tab?.close());
        throw err;
      }
    });
  }

  const isInitialDocDownloadDisabled =
    family?.contract?.status === 'APPROVAL_REJECTED' ||
    family?.contract?.status === 'APPROVAL_EXPIRED';

  function openInitialDoc(docId: string, docName: string, fileUrl?: string | null) {
    if (isInitialDocDownloadDisabled) return;
    if (isExternalHttpUrl(fileUrl)) {
      window.open(fileUrl!.trim(), '_blank', 'noopener,noreferrer');
      return;
    }
    void runAction(`init-doc-${docId}`, async () => {
      const blob = await patientsApi.downloadDocumentFile(patientId, docId);
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        const link = document.createElement('a');
        link.href = url;
        link.download = docName || 'tai-lieu-y-te';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <Link
          href={backHref ?? `/doctor/families/${encodeURIComponent(targetId)}`}
          className="inline-flex items-center gap-1 text-sm text-slate-600 transition-colors hover:text-slate-900"
        >
          <ChevronLeft className="size-4" aria-hidden />
          {viewerRole === 'HEALTHCARE_FACILITY' ? 'Quay lại danh sách ca khám' : 'Quay lại thông tin gia đình'}
        </Link>

        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Hồ sơ sức khỏe điện tử
          </h1>
          <p className="text-sm text-slate-500">
            {member ? `${member.fullName} · ` : ''}Lịch sử khám, đơn thuốc và tài liệu y tế liên tục
          </p>
        </header>

        {member ? (
          <InitialHealthBaselineCard
            member={member}
            busyId={busyId}
            contractStatus={family?.contract?.status}
            onOpenInitialDoc={openInitialDoc}
          />
        ) : familyError ? (
          <section
            role="alert"
            data-testid="member-initial-health-error"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800"
          >
            <span>{familyError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFamilyReloadTick((t) => t + 1)}
              className="h-8 rounded-lg border-rose-300 bg-white text-xs font-semibold text-rose-900 hover:bg-rose-100"
            >
              Thử lại
            </Button>
          </section>
        ) : null}

        <section className="rounded-xl border border-slate-900/10 bg-white px-4 py-6 sm:px-6">
          <h2 className="mb-5 text-base font-semibold text-slate-900">Hồ sơ</h2>

          {actionError && (
            <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {actionError}
            </p>
          )}

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Đang tải hồ sơ sức khỏe</p>
          ) : error && items.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-slate-700">{error}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-lg"
                onClick={() => setReloadTick((t) => t + 1)}
              >
                Thử lại
              </Button>
            </div>
          ) : items.length === 0 ? (
            <ol className="space-y-0">
              <li className="grid grid-cols-[4.5rem_2.5rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5.5rem_2.75rem_minmax(0,1fr)] sm:gap-x-4">
                <div className="pt-2 text-right text-sm">
                  <p className="font-semibold tabular-nums text-slate-900">
                    {formatDay(new Date().toISOString())}
                  </p>
                  <p className="font-semibold text-slate-900">Hiện tại</p>
                </div>
                <span className="flex size-10 items-center justify-center rounded-full bg-slate-200 text-slate-600 sm:size-11">
                  <Stethoscope className="size-5" aria-hidden />
                </span>
                <div className="relative rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-500">
                  <span aria-hidden className="absolute -left-1.5 top-4 size-3 rotate-45 bg-slate-100" />
                  Chưa có hoạt động
                </div>
              </li>
            </ol>
          ) : (
            <>
              <ol aria-label="Dòng thời gian hồ sơ sức khỏe">
                {items.map((event, index) => (
                  <TimelineRow
                    key={`${event.type}-${event.id}`}
                    event={event}
                    isLast={index === items.length - 1}
                    busyId={busyId}
                    onSelect={setSelectedEvent}
                    onDownload={download}
                    onDownloadAll={downloadAll}
                    onViewImages={viewImages}
                  />
                ))}
              </ol>
              {error && <p className="mt-4 text-center text-sm text-rose-700">{error}</p>}
              {nextCursor && (
                <div className="mt-6 flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-lg"
                    disabled={loadingMore}
                    onClick={loadMore}
                  >
                    {loadingMore ? 'Đang tải' : 'Xem thêm'}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </main>
      <SharedEhrDetailModal
        event={selectedEvent}
        patientId={patientId}
        viewerRole={viewerRole}
        hidePrescriptionCodes={viewerRole !== 'ADMIN'}
        busyId={busyId}
        onClose={() => setSelectedEvent(null)}
        onDownload={download}
        onDownloadAll={downloadAll}
        onViewImages={viewImages}
      />
    </div>
  );
}
