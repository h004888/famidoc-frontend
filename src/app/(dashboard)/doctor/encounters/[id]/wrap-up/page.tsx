'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { encountersApi, type EncounterItem } from '@/lib/api';
import {
  telehealthApi,
  type ConsultNoteDto,
  type TelehealthMemberDto,
} from '@/lib/api/telehealth.api';
import { ConsultNoteEditor } from '@/features/telehealth-shared';

export default function DoctorEncounterWrapUpPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [members, setMembers] = useState<TelehealthMemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPatientIds, setSelectedPatientIds] = useState<string[]>([]);
  const [notes, setNotes] = useState<ConsultNoteDto[]>([]);
  const [submitting, setSubmitting] = useState(false);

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

  const isCompleted = encounter?.encounterStatus === 'COMPLETED';
  const missingNotes = selectedPatientIds.filter(
    (pid) => !notes.some((n) => n.patientId === pid && n.conditionSummary.trim()),
  );

  const handleComplete = async () => {
    if (selectedPatientIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 thành viên thực tế đã được tư vấn.');
      return;
    }
    setSubmitting(true);
    try {
      await telehealthApi.completeEncounter(id, selectedPatientIds);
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
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900">
            Hoàn tất buổi Tư vấn Video · Lời dặn cho gia đình
          </h1>
          <p className="text-xs text-slate-500">
            Mã buổi khám: {id} · Trạng thái: {encounter?.encounterStatus ?? '—'}
          </p>
        </div>

        <section className="space-y-2">
          <div className="text-xs font-semibold text-slate-700">
            1. Thành viên thực tế được tư vấn (*bắt buộc ≥ 1 người):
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

        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/doctor/encounters">Lưu nháp (làm sau)</Link>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting || isCompleted || selectedPatientIds.length === 0}
            onClick={() => void handleComplete()}
          >
            {isCompleted
              ? 'Đã hoàn tất'
              : submitting
                ? 'Đang lưu...'
                : '✓ Hoàn tất & Gửi lời dặn cho gia đình'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
