'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAdminQuery } from '@/hooks/use-admin-query';
import {
  facilityOversightApi,
  type OversightEncounterDetail,
} from '@/lib/api/facility-oversight.api';
import {
  attendanceStatusLabel,
  complaintStatusText,
  doctorDisplayName,
  encounterStatusClass,
  encounterStatusLabel,
  encounterTypeLabel,
  formatDate,
  formatDateTime,
  recordStateMeta,
} from '../oversight-labels';
import { ClinicalRecordPanel } from './clinical-record-panel';

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[10rem_1fr] gap-2 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words font-medium text-slate-900">{children}</dd>
    </div>
  );
}

function formatDuration(seconds: number) {
  if (!seconds || seconds <= 0) return '0 phút';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs > 0 ? `${mins} phút ${secs} giây` : `${mins} phút`;
}

function TimelineBlock({ detail }: { detail: OversightEncounterDetail }) {
  const tl = detail.timeline;
  const steps = [
    { label: 'Xác nhận lịch', value: tl?.confirmedAt },
    { label: 'Bác sĩ di chuyển', value: tl?.onTheWayAt },
    { label: 'Bác sĩ đến nơi', value: tl?.arrivedAt },
    { label: 'Gia đình xác nhận đến', value: tl?.familyConfirmedArrivalAt },
    { label: 'Hoàn tất hồ sơ', value: tl?.doctorCompletedAt ?? detail.doctorCompletedAt },
  ].filter((step) => step.value);

  return (
    <section aria-label="Diễn biến buổi khám" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
      <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
        Diễn biến buổi khám (Khám như nào)
      </h2>

      {steps.length > 0 ? (
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step) => (
            <li key={step.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
              <p className="text-xs text-slate-500">{step.label}</p>
              <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900">
                {formatDateTime(step.value)}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-slate-500">Chưa ghi nhận mốc thời gian thực hiện.</p>
      )}

      {detail.patients.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Điểm danh thành viên tham gia
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {detail.patients.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2 text-sm"
              >
                <span className="font-medium text-slate-900">{p.fullName}</span>
                <span className="text-xs text-slate-600">
                  {p.attendanceStatus ? (attendanceStatusLabel[p.attendanceStatus] ?? p.attendanceStatus) : '—'}
                  {p.absenceReason && ` · ${p.absenceReason}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {detail.telehealthSession && (
        <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-indigo-800">
            Thông tin phiên Tư vấn Video
          </h3>
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-slate-500">Thời lượng cuộc gọi</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">
                {formatDuration(detail.telehealthSession.durationSeconds)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Bác sĩ vào phòng</dt>
              <dd className="font-medium text-slate-900 tabular-nums">
                {formatDateTime(detail.telehealthSession.doctorJoinedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Gia đình vào phòng</dt>
              <dd className="font-medium text-slate-900 tabular-nums">
                {formatDateTime(detail.telehealthSession.familyJoinedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Bắt đầu – Kết thúc</dt>
              <dd className="font-medium text-slate-900 tabular-nums">
                {formatDateTime(detail.telehealthSession.startedAt)} → {formatDateTime(detail.telehealthSession.endedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Chất lượng mạng</dt>
              <dd className="font-medium text-slate-900">
                {detail.telehealthSession.networkQualityScore ?? 'Không ghi nhận'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Chuyển sang chat dự phòng</dt>
              <dd className="font-medium text-slate-900">
                {detail.telehealthSession.isFallbackChat ? 'Có' : 'Không'}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {detail.homeEnvironment && (
        <div className="space-y-2 rounded-xl border border-emerald-100 bg-emerald-50/40 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
            Bối cảnh khám tại nhà
          </h3>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {detail.homeEnvironment.visitAddress && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Địa chỉ khám</dt>
                <dd className="font-medium text-slate-900">{detail.homeEnvironment.visitAddress}</dd>
              </div>
            )}
            {detail.homeEnvironment.primaryInformantName && (
              <div>
                <dt className="text-xs text-slate-500">Người cung cấp thông tin chính</dt>
                <dd className="font-medium text-slate-900">{detail.homeEnvironment.primaryInformantName}</dd>
              </div>
            )}
            {detail.homeEnvironment.fallRisk !== null && (
              <div>
                <dt className="text-xs text-slate-500">Nguy cơ té ngã</dt>
                <dd className="font-medium text-slate-900">
                  {detail.homeEnvironment.fallRisk ? 'Có nguy cơ' : 'Không'}
                </dd>
              </div>
            )}
            {detail.homeEnvironment.waterSource && (
              <div>
                <dt className="text-xs text-slate-500">Nguồn nước</dt>
                <dd className="font-medium text-slate-900">{detail.homeEnvironment.waterSource}</dd>
              </div>
            )}
            {detail.homeEnvironment.smokingInHouse !== null && (
              <div>
                <dt className="text-xs text-slate-500">Hút thuốc trong nhà</dt>
                <dd className="font-medium text-slate-900">
                  {detail.homeEnvironment.smokingInHouse ? 'Có' : 'Không'}
                </dd>
              </div>
            )}
            {detail.homeEnvironment.pets && (
              <div>
                <dt className="text-xs text-slate-500">Vật nuôi</dt>
                <dd className="font-medium text-slate-900">{detail.homeEnvironment.pets}</dd>
              </div>
            )}
            {detail.homeEnvironment.housingNotes && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Ghi chú nhà ở</dt>
                <dd className="font-medium text-slate-900">{detail.homeEnvironment.housingNotes}</dd>
              </div>
            )}
            {detail.homeEnvironment.notes && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Ghi chú thêm</dt>
                <dd className="font-medium text-slate-900">{detail.homeEnvironment.notes}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </section>
  );
}

export function FacilityEncounterDetailView({
  encounterId,
  backDoctorId,
}: {
  encounterId: string;
  backDoctorId?: string;
}) {
  const { data, error, loading, refresh } = useAdminQuery(
    useCallback(() => facilityOversightApi.encounter(encounterId), [encounterId]),
  );

  const backHref = backDoctorId
    ? `/facility/encounters?doctorId=${encodeURIComponent(backDoctorId)}`
    : '/facility/encounters';

  if (loading && !data) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <p role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải chi tiết ca khám…
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <span>{error ?? 'Không tải được chi tiết ca khám.'}</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={refresh} className="bg-white">
              Tải lại
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href={backHref}>Quay lại danh sách</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const recordMeta = data.recordState ? recordStateMeta[data.recordState] : null;
  const medicalRecords = data.medicalRecords ?? [];
  const consultNotes = data.consultNotes ?? [];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        breadcrumbs={[
          { label: 'Cơ sở y tế', href: '/facility' },
          { label: 'Lịch sử khám & Kê đơn', href: backHref },
          { label: `Ca ${formatDate(data.scheduledDate)}` },
        ]}
        title={`Chi tiết ca khám · ${formatDate(data.scheduledDate)} (${data.scheduledTime})`}
        description={`${encounterTypeLabel[data.encounterType]} · Bác sĩ ${doctorDisplayName(data.doctor)} · Gia đình ${data.familyRepresentative}`}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={backHref}>← Quay lại danh sách</Link>
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <Badge variant="outline">{encounterTypeLabel[data.encounterType]}</Badge>
        <Badge variant="outline" className={encounterStatusClass[data.encounterStatus]}>
          {encounterStatusLabel[data.encounterStatus]}
        </Badge>
        {recordMeta && (
          <Badge variant="outline" className={recordMeta.className}>
            {recordMeta.label}
          </Badge>
        )}
        {data.hasOpenComplaint && (
          <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">
            Có khiếu nại đang mở
          </Badge>
        )}
        {data.quickTags?.map((tag) => (
          <Badge key={tag} variant="outline" className="bg-slate-50 text-slate-700">
            {tag}
          </Badge>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Thông tin chung" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-slate-700">
            Thông tin chung & Vận hành
          </h2>
          <dl className="divide-y divide-slate-100">
            <InfoRow label="Thời gian hẹn">
              <span className="tabular-nums">
                {formatDate(data.scheduledDate)} · {data.scheduledTime}
                {data.slotWindow ? ` (${data.slotWindow})` : ''}
              </span>
            </InfoRow>
            <InfoRow label="Bác sĩ phụ trách">
              <Link href={`/facility/doctors/${data.doctor.id}`} className="text-primary hover:underline">
                {doctorDisplayName(data.doctor)}
              </Link>
            </InfoRow>
            <InfoRow label="Gia đình / Hợp đồng">
              {data.familyRepresentative}
              <span className="block text-xs font-normal text-slate-500">HĐ {data.contract.contractNumber}</span>
            </InfoRow>
            <InfoRow label="Số lần đổi lịch">{data.rescheduleCount ?? 0}</InfoRow>
            {data.lateCompletionReason && <InfoRow label="Lý do nộp trễ">{data.lateCompletionReason}</InfoRow>}
            {data.cancelReason && <InfoRow label="Lý do hủy">{data.cancelReason}</InfoRow>}
            <InfoRow label="Tổng hợp hồ sơ">
              <span className="tabular-nums">
                {data.medicalRecordCount} bệnh án · {data.prescriptionCount} đơn thuốc · {data.consultNoteCount} ghi chú tư vấn
              </span>
            </InfoRow>
          </dl>
        </section>

        <section aria-label="Đánh giá và Khiếu nại" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            Đánh giá của gia đình & Khiếu nại
          </h2>
          <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Đánh giá ca khám</p>
            {data.ratingStars ? (
              <div className="space-y-1">
                <p className="text-base text-amber-500" aria-label={`${data.ratingStars} trên 5 sao`}>
                  {'★'.repeat(data.ratingStars)}
                  <span className="text-slate-300">{'★'.repeat(5 - data.ratingStars)}</span>
                  <span className="ml-2 text-sm font-semibold text-slate-700">{data.ratingStars}/5</span>
                </p>
                {data.review?.reviewComment ? (
                  <p className="text-sm text-slate-800">“{data.review.reviewComment}”</p>
                ) : (
                  <p className="text-xs text-slate-500">Gia đình không để lại nhận xét chữ.</p>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Gia đình chưa đánh giá ca khám này.</p>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Khiếu nại liên quan</p>
            {data.complaints.length > 0 ? (
              <ul className="space-y-1.5 text-sm">
                {data.complaints.map((c) => (
                  <li key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2">
                    <Link href="/facility/complaints" className="font-semibold text-primary hover:underline">
                      {c.complaintCode}
                    </Link>
                    <span className="text-xs text-slate-600">{complaintStatusText[c.status] ?? c.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Không có khiếu nại nào.</p>
            )}
          </div>
        </section>
      </div>

      <TimelineBlock detail={data} />

      <section aria-label="Kết quả chuyên môn" className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
          Kết quả chuyên môn & Kê đơn (Khám ra sao)
        </h2>
        <ClinicalRecordPanel
          record={{
            basis: data.hasOpenComplaint ? 'OPEN_COMPLAINT' : 'AUTO_FACILITY_OVERSIGHT',
            medicalRecords,
            consultNotes,
          }}
        />
      </section>
    </div>
  );
}
