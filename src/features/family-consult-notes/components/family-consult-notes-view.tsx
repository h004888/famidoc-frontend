'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, NotebookPen, Users, Video } from 'lucide-react';
import { DashboardPageShell } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { telehealthApi, type ConsultNoteDto } from '@/lib/api/telehealth.api';
import { ConsultNoteCard } from '@/features/telehealth-shared';
import { useFamilySubscriptionGate } from '@/components/layout/family-subscription-gate';

/**
 * "Lời dặn của bác sĩ" — gia đình xem lại các ghi chú bác sĩ gửi sau mỗi buổi
 * Tư vấn Video: bệnh ghi nhận, thuốc cần mua, ăn uống, vận động, dấu hiệu nguy hiểm.
 */
export function FamilyConsultNotesView() {
  const { hasProvider: hasGateProvider, isLoadingGate, selectedContractId } =
    useFamilySubscriptionGate();
  const [notes, setNotes] = useState<ConsultNoteDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [memberFilter, setMemberFilter] = useState<string>('ALL');

  // Đổi hợp đồng: bộ lọc thành viên cũ không còn thuộc hợp đồng mới -> về 'ALL'.
  useEffect(() => {
    setMemberFilter('ALL');
  }, [selectedContractId]);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (hasGateProvider && isLoadingGate) return;
    let cancelled = false;
    setError(null);
    telehealthApi
      .listFamilyConsultNotes(
        selectedContractId ? { contractId: selectedContractId } : undefined,
      )
      .then((res) => {
        if (!cancelled) setNotes(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được lời dặn.');
      });
    return () => {
      cancelled = true;
    };
  }, [hasGateProvider, isLoadingGate, selectedContractId, reloadNonce]);

  const members = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of notes ?? []) map.set(n.patientId, n.patientName);
    return Array.from(map.entries());
  }, [notes]);

  const visible = useMemo(
    () => (notes ?? []).filter((n) => memberFilter === 'ALL' || n.patientId === memberFilter),
    [notes, memberFilter],
  );

  return (
    <DashboardPageShell
      className="bg-[#f5f6f8]"
      containerClassName="w-full max-w-6xl space-y-5 px-4 sm:px-6"
    >
      <header className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-teal-200/70 bg-teal-50 text-teal-700">
            <NotebookPen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Lời dặn của bác sĩ
              </h1>
              {notes !== null && notes.length > 0 && (
                <Badge
                  variant="outline"
                  className="border-teal-200 bg-teal-50 text-[11px] font-semibold text-teal-800 tabular-nums"
                >
                  {notes.length} ghi chú
                </Badge>
              )}
            </div>
            <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
              Ghi chú bác sĩ gửi sau mỗi buổi Tư vấn Video: thuốc cần mua, chế độ ăn uống, vận động
              và các dấu hiệu cần đi khám ngay.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs font-semibold">
            <Link href="/family/medical-book">
              <BookOpen className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Sổ khám bệnh
            </Link>
          </Button>
          <Button asChild size="sm" className="h-9 rounded-xl text-xs font-semibold">
            <Link href="/family/appointments/book-video">
              <Video className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              + Đặt Tư vấn Video
            </Link>
          </Button>
        </div>
      </header>

      {members.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Thành viên:
            </span>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Lọc theo thành viên">
              {[['ALL', 'Tất cả'] as const, ...members].map(([id, name]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={memberFilter === id}
                  onClick={() => setMemberFilter(id)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    memberFilter === id
                      ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
                      : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            Hiển thị {visible.length} / {notes?.length ?? 0} lời dặn
          </span>
        </div>
      )}

      {error && (
        <Card className="rounded-2xl border-rose-200 bg-rose-50/40 shadow-2xs">
          <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
            <p role="alert" className="text-sm font-medium text-rose-700">
              {error}
            </p>
            <Button size="sm" variant="outline" onClick={() => setReloadNonce((n) => n + 1)}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      )}

      {!error && notes === null && (
        <div className="space-y-3" aria-busy="true">
          <p className="sr-only">Đang tải lời dặn của bác sĩ...</p>
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-slate-200/80 bg-white p-5"
            />
          ))}
        </div>
      )}

      {!error && notes !== null && visible.length === 0 && (
        <Card className="rounded-2xl border-slate-200/80 bg-white shadow-2xs">
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400">
              <NotebookPen className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                Chưa có lời dặn nào.
              </p>
              <p className="max-w-md text-xs text-slate-500">
                Sau mỗi buổi Tư vấn Video được bác sĩ hoàn tất, ghi chú dặn dò thuốc, ăn uống và
                theo dõi sẽ hiển thị ngay tại đây.
              </p>
            </div>
            <Button asChild size="sm" className="mt-1 rounded-xl">
              <Link href="/family/appointments/book-video">
                <Video className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Đặt lịch Tư vấn Video
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        {visible.map((note) => (
          <ConsultNoteCard key={note.id} note={note} />
        ))}
      </div>
    </DashboardPageShell>
  );
}
