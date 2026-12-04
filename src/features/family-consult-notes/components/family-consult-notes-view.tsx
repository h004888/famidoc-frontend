'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { NotebookPen, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { telehealthApi, type ConsultNoteDto } from '@/lib/api/telehealth.api';
import { ConsultNoteCard } from '@/features/telehealth-shared';

/**
 * "Lời dặn của bác sĩ" — gia đình xem lại các ghi chú bác sĩ gửi sau mỗi buổi
 * Tư vấn Video: bệnh ghi nhận, thuốc cần mua, ăn uống, vận động, dấu hiệu nguy hiểm.
 */
export function FamilyConsultNotesView() {
  const [notes, setNotes] = useState<ConsultNoteDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [memberFilter, setMemberFilter] = useState<string>('ALL');
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    telehealthApi
      .listFamilyConsultNotes()
      .then((res) => {
        if (!cancelled) setNotes(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được lời dặn.');
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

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
    <div className="mx-auto max-w-3xl space-y-4 p-4 lg:p-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight">Lời dặn của bác sĩ</h1>
        <p className="text-sm text-muted-foreground">
          Ghi chú bác sĩ gửi sau mỗi buổi Tư vấn Video: thuốc cần mua, cách ăn uống, vận động và các
          dấu hiệu cần đi khám ngay.
        </p>
      </div>

      {members.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Lọc theo thành viên">
          {[['ALL', 'Tất cả'] as const, ...members].map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={memberFilter === id}
              onClick={() => setMemberFilter(id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                memberFilter === id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <Card className="border-rose-200">
          <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
            <Button size="sm" variant="outline" onClick={() => setReloadNonce((n) => n + 1)}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      )}

      {!error && notes === null && (
        <p className="text-sm text-muted-foreground">Đang tải lời dặn của bác sĩ...</p>
      )}

      {!error && notes !== null && visible.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <NotebookPen className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Chưa có lời dặn nào. Sau mỗi buổi Tư vấn Video, ghi chú của bác sĩ sẽ xuất hiện ở đây.
            </p>
            <Button asChild size="sm">
              <Link href="/family/appointments/book-video">
                <Video className="mr-1.5 h-4 w-4" />
                Đặt lịch Tư vấn Video
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {visible.map((note) => (
          <ConsultNoteCard key={note.id} note={note} />
        ))}
      </div>
    </div>
  );
}
