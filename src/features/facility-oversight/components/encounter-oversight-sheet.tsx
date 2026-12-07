'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useAdminQuery } from '@/hooks/use-admin-query';
import {
  facilityOversightApi,
  type ClinicalRecord,
  type OversightEncounterDetail,
} from '@/lib/api/facility-oversight.api';
import {
  accessBasisLabel,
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
    <div className="grid grid-cols-[8.5rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words font-medium text-slate-900">{children}</dd>
    </div>
  );
}

type AccessEntry = OversightEncounterDetail['clinicalAccess']['history'][number];

function ClinicalAccess({
  detail,
  onOpened,
}: {
  detail: OversightEncounterDetail;
  onOpened: (entry: AccessEntry) => void;
}) {
  const [record, setRecord] = useState<ClinicalRecord | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { requiresReason, minReasonLength } = detail.clinicalAccess;
  const reasonOk = !requiresReason || reason.trim().length >= minReasonLength;

  async function open(event?: FormEvent) {
    event?.preventDefault();
    if (!reasonOk) return;
    setBusy(true);
    setError('');
    try {
      const sentReason = requiresReason ? reason.trim() : undefined;
      const opened = await facilityOversightApi.openClinicalRecord(detail.id, sentReason);
      setRecord(opened);
      onOpened({ accessedAt: new Date().toISOString(), basis: opened.basis, reason: sentReason ?? null });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không mở được hồ sơ chuyên môn.');
    } finally {
      setBusy(false);
    }
  }

  if (record) return <ClinicalRecordPanel record={record} />;

  return (
    <section aria-label="Hồ sơ chuyên môn" className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex items-start gap-2">
        <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">
          lock
        </span>
        <div className="space-y-1 text-sm">
          <h3 className="font-bold text-slate-900">Hồ sơ chuyên môn (chẩn đoán, đơn thuốc)</h3>
          <p className="text-slate-600">
            {requiresReason
              ? `Đây là dữ liệu sức khỏe nhạy cảm. Chỉ mở để kiểm tra chất lượng, cần nêu lý do (tối thiểu ${minReasonLength} ký tự). Mỗi lần mở được ghi nhật ký.`
              : 'Ca này đang có khiếu nại cần xác minh nên có thể mở ngay. Lần mở vẫn được ghi nhật ký.'}
          </p>
        </div>
      </div>

      {requiresReason && showForm ? (
        <form onSubmit={open} className="space-y-2">
          <label htmlFor="clinical-reason" className="text-xs font-semibold text-slate-700">
            Lý do kiểm tra chất lượng
          </label>
          <Textarea
            id="clinical-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="VD: Hậu kiểm chất lượng kê đơn tăng huyết áp quý 4/2026"
            className="bg-white"
            aria-describedby="clinical-reason-hint"
            autoFocus
          />
          <p id="clinical-reason-hint" className="text-xs text-slate-500 tabular-nums">
            {reason.trim().length}/{minReasonLength} ký tự tối thiểu
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={!reasonOk || busy}>
              {busy ? 'Đang mở…' : 'Xác nhận và mở hồ sơ'}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setShowForm(false)} disabled={busy}>
              Hủy
            </Button>
          </div>
        </form>
      ) : (
        <Button
          type="button"
          size="sm"
          onClick={() => (requiresReason ? setShowForm(true) : void open())}
          disabled={busy}
        >
          {busy ? 'Đang mở…' : 'Xem hồ sơ chuyên môn'}
        </Button>
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}

function SheetBody({ encounterId }: { encounterId: string }) {
  const { data, error, loading } = useAdminQuery(
    useCallback(() => facilityOversightApi.encounter(encounterId), [encounterId]),
  );
  // Lần mở trong phiên này được thêm ngay vào nhật ký, không tải lại cả ngăn (giữ hồ sơ đang xem).
  const [sessionHistory, setSessionHistory] = useState<AccessEntry[]>([]);

  if (loading && !data) {
    return (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang tải ca khám…
      </p>
    );
  }
  if (error || !data) {
    return (
      <p role="alert" className="p-6 text-sm text-rose-700">
        {error ?? 'Không tải được ca khám.'}
      </p>
    );
  }

  const record = data.recordState ? recordStateMeta[data.recordState] : null;
  const history = [...sessionHistory, ...data.clinicalAccess.history];

  return (
    <div className="space-y-5 overflow-y-auto px-4 pb-6 sm:px-6">
      <div className="flex flex-wrap gap-2">
        <Badge variant="outline">{encounterTypeLabel[data.encounterType]}</Badge>
        <Badge variant="outline" className={encounterStatusClass[data.encounterStatus]}>
          {encounterStatusLabel[data.encounterStatus]}
        </Badge>
        {record && (
          <Badge variant="outline" className={record.className}>
            {record.label}
          </Badge>
        )}
        {data.hasOpenComplaint && (
          <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">
            Có khiếu nại đang mở
          </Badge>
        )}
      </div>

      <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-4">
        <InfoRow label="Thời gian">
          <span className="tabular-nums">
            {formatDate(data.scheduledDate)} · {data.scheduledTime}
          </span>
        </InfoRow>
        <InfoRow label="Bác sĩ">{doctorDisplayName(data.doctor)}</InfoRow>
        <InfoRow label="Gia đình">
          {data.familyRepresentative}
          <span className="block text-xs font-normal text-slate-500">HĐ {data.contract.contractNumber}</span>
        </InfoRow>
        <InfoRow label="Thành viên khám">
          {data.patients.length ? data.patients.map((p) => p.fullName).join(', ') : '—'}
        </InfoRow>
        <InfoRow label="Hoàn tất lúc">
          <span className="tabular-nums">{formatDateTime(data.doctorCompletedAt)}</span>
        </InfoRow>
        {data.lateCompletionReason && <InfoRow label="Lý do nộp trễ">{data.lateCompletionReason}</InfoRow>}
        {data.cancelReason && <InfoRow label="Lý do hủy">{data.cancelReason}</InfoRow>}
        <InfoRow label="Bệnh án / Đơn thuốc">
          <span className="tabular-nums">
            {data.medicalRecordCount} bệnh án · {data.prescriptionCount} đơn thuốc
            {data.consultNoteCount > 0 && ` · ${data.consultNoteCount} ghi chú tư vấn`}
          </span>
        </InfoRow>
        <InfoRow label="Đánh giá">
          {data.ratingStars ? (
            <span aria-label={`${data.ratingStars} trên 5 sao`}>
              {'★'.repeat(data.ratingStars)}
              <span className="text-slate-300">{'★'.repeat(5 - data.ratingStars)}</span>
            </span>
          ) : (
            'Chưa có'
          )}
        </InfoRow>
        {data.complaints.length > 0 && (
          <InfoRow label="Khiếu nại">
            <ul className="space-y-1">
              {data.complaints.map((c) => (
                <li key={c.id}>
                  <Link href="/facility/complaints" className="text-primary hover:underline">
                    {c.complaintCode}
                  </Link>{' '}
                  <span className="text-xs font-normal text-slate-500">
                    · {complaintStatusText[c.status] ?? c.status}
                  </span>
                </li>
              ))}
            </ul>
          </InfoRow>
        )}
      </dl>

      <ClinicalAccess
        key={data.id}
        detail={data}
        onOpened={(entry) => setSessionHistory((prev) => [entry, ...prev])}
      />

      {history.length > 0 && (
        <section aria-label="Nhật ký mở hồ sơ" className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Nhật ký mở hồ sơ chuyên môn
          </h3>
          <ul className="space-y-1.5 text-xs text-slate-600">
            {history.map((entry) => (
              <li key={entry.accessedAt} className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                <span className="tabular-nums">{formatDateTime(entry.accessedAt)}</span> ·{' '}
                {entry.basis ? accessBasisLabel[entry.basis] : 'Không rõ'}
                {entry.reason && <span className="block text-slate-500">“{entry.reason}”</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function EncounterOversightSheet({
  encounterId,
  onClose,
}: {
  encounterId: string | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={Boolean(encounterId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-2xl">
        <SheetHeader className="border-b border-slate-100 p-4 sm:p-6">
          <SheetTitle>Chi tiết ca khám</SheetTitle>
          <SheetDescription>
            Thông tin vận hành của ca. Hồ sơ chuyên môn chỉ mở khi có căn cứ và được ghi nhật ký.
          </SheetDescription>
        </SheetHeader>
        {encounterId && (
          <div className="flex min-h-0 flex-1 flex-col pt-4">
            <SheetBody key={encounterId} encounterId={encounterId} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
