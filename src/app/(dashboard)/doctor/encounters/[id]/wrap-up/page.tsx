'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Video } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { encountersApi, type EncounterItem } from '@/lib/api';
import {
  telehealthApi,
  type ConsultNoteDto,
  type TelehealthMemberDto,
} from '@/lib/api/telehealth.api';
import { ConsultNoteEditor } from '@/features/telehealth-shared';
import { formatEncounterTime } from '@/lib/encounter-dual-lane';
import { VideoPrescriptionSection } from '@/features/doctor-encounters/components/video-prescription-section';
import type { VideoPrescriptionDraft } from '@/features/doctor-encounters/components/video-prescription-section';
import {
  prescriptionErrorMessage,
  prescriptionsApi,
} from '@/lib/api/prescriptions.api';
import {
  readVideoPrescriptionDraft,
  writeVideoPrescriptionDraft,
} from '@/features/doctor-encounters/lib/video-prescription-draft';

function formatDateVn(raw?: string | null): string {
  if (!raw) return '—';
  const s = String(raw).slice(0, 10);
  const parts = s.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : s;
}

function getFamilyTitle(enc: EncounterItem | null): string {
  if (!enc) return 'Hộ gia đình';
  const careGroup = enc.contract?.careGroupName?.trim();
  const baseName =
    enc.contract?.familyUnit?.familyName ||
    enc.contract?.familyRepresentativeName ||
    enc.contract?.familyUnit?.representativeUser?.fullName ||
    enc.contract?.familyUnit?.representativeUser?.name ||
    enc.patient?.fullName ||
    'Hộ gia đình';
  return careGroup ? `${careGroup} (${baseName})` : baseName;
}

export function DoctorEncounterWrapUpContent({ id }: { id: string }) {
  const router = useRouter();
  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [members, setMembers] = useState<TelehealthMemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPatientIds, setSelectedPatientIds] = useState<string[]>([]);
  const [notes, setNotes] = useState<ConsultNoteDto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [prescriptionDraft, setPrescriptionDraft] =
    useState<VideoPrescriptionDraft | null>(null);
  const [draftReady, setDraftReady] = useState(false);

  // Nháp đơn thuốc được lưu tạm khi bác sĩ rời phòng gọi hoặc bấm "làm sau".
  useEffect(() => {
    setPrescriptionDraft(readVideoPrescriptionDraft(id));
    setDraftReady(true);
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [detail, memberList] = await Promise.all([
          encountersApi.getEncounterDetail(id),
          telehealthApi.listMembers(id),
        ]);
        if (cancelled) return;
        setEncounter(detail);
        setMembers(memberList);
        setSelectedPatientIds(memberList.filter((m) => m.isParticipant).map((m) => m.id));
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Không tải được buổi khám.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Thành viên đã có ghi chú chắc chắn đã được tư vấn → tự tick.
  const handleNotesChange = useCallback((next: ConsultNoteDto[]) => {
    setNotes(next);
    setSelectedPatientIds((prev) => {
      const withNotes = next.filter((n) => n.conditionSummary.trim()).map((n) => n.patientId);
      const merged = Array.from(new Set([...prev, ...withNotes]));
      return merged.length === prev.length ? prev : merged;
    });
  }, []);

  const toggleMember = (patientId: string) => {
    setSelectedPatientIds((prev) =>
      prev.includes(patientId) ? prev.filter((p) => p !== patientId) : [...prev, patientId],
    );
  };

  const isCompleted =
    encounter?.encounterStatus === 'COMPLETED' || Boolean(encounter?.doctorCompletedAt);
  const isUnstartedConfirmed =
    encounter?.encounterType === 'TELEHEALTH' &&
    String(encounter?.encounterStatus || '').toUpperCase() === 'CONFIRMED';
  const missingNotes = selectedPatientIds.filter(
    (pid) => !notes.some((n) => n.patientId === pid && n.conditionSummary.trim()),
  );
  const scheduledDateLabel = formatDateVn(encounter?.scheduledDate);
  const scheduledTimeLabel = formatEncounterTime(encounter?.scheduledTime) || '--:--';
  const familyTitle = getFamilyTitle(encounter);

  const handlePrescriptionDraftChange = useCallback(
    (draft: VideoPrescriptionDraft | null) => {
      setPrescriptionDraft(draft);
      writeVideoPrescriptionDraft(id, draft);
    },
    [id],
  );

  const handleComplete = async () => {
    if (selectedPatientIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 thành viên thực tế đã được tư vấn.');
      return;
    }
    setSubmitting(true);
    try {
      // Lưu đơn thuốc cùng thời điểm chốt ca — gia đình chỉ nhận sau khi bấm hoàn tất.
      if (prescriptionDraft) {
        try {
          await prescriptionsApi.share(id, prescriptionDraft);
          setPrescriptionDraft(null);
        } catch (err) {
          toast.error(
            prescriptionErrorMessage(
              err,
              'Không thể gửi đơn thuốc. Vui lòng kiểm tra lại thông tin đơn.',
            ),
          );
          return;
        }
      }
      await telehealthApi.completeEncounter(id, selectedPatientIds);
      writeVideoPrescriptionDraft(id, null);
      toast.success('Đã hoàn tất buổi Tư vấn Video. Gia đình đã nhận được lời dặn.');
      router.push('/doctor/encounters');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hoàn tất hồ sơ.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-xs text-slate-500">Đang tải thông tin buổi khám...</div>;
  }

  if (loadError) {
    return (
      <div className="p-6">
        <Card className="mx-auto max-w-lg space-y-3 p-6">
          <p role="alert" className="text-sm text-rose-700">
            {loadError}
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/doctor/encounters">Quay lại danh sách ca khám</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f6f8] px-4 py-6 sm:px-6 lg:px-8">
      <Card className="mx-auto max-w-3xl space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="border-indigo-200 bg-indigo-50 text-indigo-800 text-[11px] font-semibold"
              >
                <Video className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Tư vấn trực tuyến (Video)
              </Badge>
              {isCompleted && (
                <Badge
                  variant="outline"
                  className="border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold"
                >
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Đã hoàn tất
                </Badge>
              )}
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {isCompleted
                ? 'Hồ sơ Tư vấn Video · Lời dặn cho gia đình'
                : 'Hoàn tất buổi Tư vấn Video · Lời dặn cho gia đình'}
            </h1>
            <p className="text-xs text-slate-600">
              {familyTitle} · {scheduledDateLabel} · {scheduledTimeLabel}
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/doctor/encounters">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Sổ khám &amp; lịch sử
            </Link>
          </Button>
        </div>

        <section className="space-y-2">
          <div className="text-xs font-semibold text-slate-700">
            {isCompleted
              ? '1. Thành viên đã tham gia buổi tư vấn:'
              : '1. Thành viên thực tế được tư vấn (*bắt buộc ≥ 1 người):'}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {members.map((m) => {
              const checked = selectedPatientIds.includes(m.id);
              return (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-xs font-medium ${
                    checked ? 'border-primary bg-primary/5 text-primary' : 'border-slate-200 bg-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isCompleted}
                    onChange={() => toggleMember(m.id)}
                  />
                  <span>{m.fullName}</span>
                </label>
              );
            })}
            {members.length === 0 && (
              <p className="text-xs text-slate-500">Hợp đồng chưa có thành viên nào.</p>
            )}
          </div>
        </section>

        <section className="space-y-2">
          <div className="text-xs font-semibold text-slate-700">
            2. Ghi chú khám & lời dặn (bệnh ghi nhận, thuốc, ăn uống, vận động):
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <ConsultNoteEditor
              encounterId={id}
              readOnly={isCompleted}
              onNotesChange={handleNotesChange}
            />
          </div>
          {!isCompleted && missingNotes.length > 0 && (
            <p className="text-[11px] text-amber-700">
              {missingNotes.length} thành viên đã chọn chưa có “Tình trạng / bệnh ghi nhận”. Gia đình
              sẽ không có lời dặn cho người này.
            </p>
          )}
        </section>

        {!isCompleted && (
          <section className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              3. Kê đơn thuốc (tùy chọn):
            </div>
            {encounter && draftReady && (
              <VideoPrescriptionSection
                encounter={encounter}
                mode="draft"
                initialDraft={prescriptionDraft}
                onDraftChange={handlePrescriptionDraftChange}
              />
            )}
          </section>
        )}

        {isUnstartedConfirmed && (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-semibold">Buổi Tư vấn Video chưa bắt đầu (chờ vào phòng)</p>
              <p className="mt-0.5 text-amber-900">
                Bác sĩ cần vào phòng Video ít nhất 1 lần trước khi chốt hồ sơ &amp; gửi lời dặn cho gia đình.
              </p>
            </div>
            <Button asChild size="sm" className="shrink-0">
              <Link href={`/doctor/telemedicine?encounterId=${encodeURIComponent(id)}`}>
                <Video className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Vào phòng Video ngay
              </Link>
            </Button>
          </div>
        )}

        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/doctor/encounters">
              {isCompleted ? 'Quay lại Sổ khám & lịch sử' : 'Lưu nháp (làm sau)'}
            </Link>
          </Button>
          {isCompleted ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Đã hoàn tất &amp; gửi lời dặn cho gia đình
            </span>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={submitting || isUnstartedConfirmed || selectedPatientIds.length === 0}
              onClick={() => void handleComplete()}
            >
              {submitting ? 'Đang lưu...' : '✓ Hoàn tất & Gửi lời dặn cho gia đình'}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

export default function DoctorEncounterWrapUpPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <DoctorEncounterWrapUpContent id={id} />;
}
