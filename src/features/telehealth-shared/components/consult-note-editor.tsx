'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReportIssueButton } from '@/features/technical-issues/components/report-issue-button';
import { Check, Loader2 } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import {
  telehealthApi,
  type ConsultNoteDto,
  type ConsultNoteInput,
  type TelehealthMemberDto,
} from '@/lib/api/telehealth.api';
import { CONSULT_NOTE_FIELDS, type ConsultNoteField } from './consult-note-fields';

type Draft = Record<ConsultNoteField, string>;
type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

const EMPTY_DRAFT: Draft = {
  conditionSummary: '',
  medicationAdvice: '',
  dietAdvice: '',
  exerciseAdvice: '',
  warningSigns: '',
  followUpAdvice: '',
};

const AUTOSAVE_DELAY_MS = 1200;

function noteToDraft(note: ConsultNoteDto | undefined): Draft {
  if (!note) return { ...EMPTY_DRAFT };
  return {
    conditionSummary: note.conditionSummary ?? '',
    medicationAdvice: note.medicationAdvice ?? '',
    dietAdvice: note.dietAdvice ?? '',
    exerciseAdvice: note.exerciseAdvice ?? '',
    warningSigns: note.warningSigns ?? '',
    followUpAdvice: note.followUpAdvice ?? '',
  };
}

export interface ConsultNoteEditorProps {
  encounterId: string;
  /** Khóa chỉnh sửa (ví dụ khi ca đã COMPLETED). */
  readOnly?: boolean;
  className?: string;
  onNotesChange?: (notes: ConsultNoteDto[]) => void;
}

/**
 * Ghi chú của bác sĩ trong lúc Tư vấn Video — tự lưu sau mỗi lần gõ, chia theo
 * từng thành viên. Ghi chú chỉ được chia sẻ cho gia đình khi bác sĩ kết thúc ca
 * khám; trong lúc gọi gia đình chưa thấy nội dung nào.
 */
export function ConsultNoteEditor({
  encounterId,
  readOnly = false,
  className = '',
  onNotesChange,
}: ConsultNoteEditorProps) {
  const [members, setMembers] = useState<TelehealthMemberDto[]>([]);
  const [notes, setNotes] = useState<ConsultNoteDto[]>([]);
  const [activePatientId, setActivePatientId] = useState<string>('');
  const [draft, setDraft] = useState<Draft>({ ...EMPTY_DRAFT });
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ patientId: string; draft: Draft } | null>(null);

  useEffect(() => {
    onNotesChange?.(notes);
  }, [notes, onNotesChange]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [memberList, noteList] = await Promise.all([
          telehealthApi.listMembers(encounterId),
          telehealthApi.listConsultNotes(encounterId),
        ]);
        if (cancelled) return;
        setMembers(memberList);
        setNotes(noteList);
        const first =
          memberList.find((m) => m.isParticipant)?.id ?? memberList[0]?.id ?? '';
        setActivePatientId(first);
        setDraft(noteToDraft(noteList.find((n) => n.patientId === first)));
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Không tải được ghi chú.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [encounterId]);

  const upsertLocal = useCallback((saved: ConsultNoteDto) => {
    setNotes((prev) => {
      const others = prev.filter((n) => n.patientId !== saved.patientId);
      return [...others, saved];
    });
  }, []);

  const persist = useCallback(
    async (patientId: string, value: Draft) => {
      const payload: ConsultNoteInput & { patientId: string } = {
        patientId,
        ...value,
      };
      const saved = await telehealthApi.saveConsultNote(encounterId, payload);
      upsertLocal(saved);
      return saved;
    },
    [encounterId, upsertLocal],
  );

  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    setSaveState('saving');
    try {
      await persist(pending.patientId, pending.draft);
      setSaveState('saved');
      setActionError(null);
    } catch (err) {
      setSaveState('error');
      setActionError(err instanceof Error ? err.message : 'Không lưu được ghi chú.');
    }
  }, [persist]);

  // Lưu nốt khi rời trang / đổi ca.
  useEffect(() => {
    return () => {
      void flush();
    };
  }, [flush]);

  const updateField = (key: ConsultNoteField, value: string) => {
    if (readOnly || !activePatientId) return;
    const next = { ...draft, [key]: value };
    setDraft(next);
    setSaveState('dirty');
    pendingRef.current = { patientId: activePatientId, draft: next };
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
  };

  const switchMember = async (patientId: string) => {
    if (patientId === activePatientId) return;
    await flush();
    setActivePatientId(patientId);
    setDraft(noteToDraft(notes.find((n) => n.patientId === patientId)));
    setSaveState('idle');
    setActionError(null);
  };

  const activeNote = useMemo(
    () => notes.find((n) => n.patientId === activePatientId),
    [notes, activePatientId],
  );

  if (loadError) {
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
        {loadError}
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Thành viên được ghi chú">
        {members.map((m) => {
          const hasNote = notes.some((n) => n.patientId === m.id && n.conditionSummary.trim());
          const active = m.id === activePatientId;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => void switchMember(m.id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {m.fullName}
              {hasNote && <Check className="ml-1 inline h-3 w-3" aria-label="đã có ghi chú" />}
            </button>
          );
        })}
        {members.length === 0 && (
          <p className="text-xs text-muted-foreground">Đang tải danh sách thành viên...</p>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {CONSULT_NOTE_FIELDS.map((field) => (
          <div key={field.key} className="space-y-1">
            <label
              htmlFor={`note-${field.key}`}
              className="text-xs font-semibold text-slate-700"
            >
              {field.label}
            </label>
            <Textarea
              id={`note-${field.key}`}
              rows={field.key === 'conditionSummary' ? 3 : 2}
              value={draft[field.key]}
              placeholder={field.placeholder}
              disabled={readOnly || !activePatientId}
              onChange={(e) => updateField(field.key, e.target.value)}
              className="text-xs"
            />
          </div>
        ))}
      </div>

      {actionError && (
        <p role="alert" className="text-xs text-rose-600">
          {actionError}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <span className="flex items-center gap-1 text-[11px] text-slate-500" aria-live="polite">
          {saveState === 'saving' && (
            <>
              <Loader2 className="h-3 w-3 animate-spin" /> Đang lưu...
            </>
          )}
          {saveState === 'dirty' && 'Chưa lưu'}
          {saveState === 'saved' && (
            <>
              <Check className="h-3 w-3 text-emerald-600" /> Đã lưu nháp
            </>
          )}
          {saveState === 'error' && (
            <>
              Lưu thất bại
              <ReportIssueButton
                area="MEDICAL_RECORD"
                encounterId={encounterId}
                defaultIssueType="SAVE_FAILED"
                defaultDescription={actionError ?? 'Không lưu được ghi chú tư vấn.'}
                compact
              />
            </>
          )}
          {saveState === 'idle' && activeNote?.sharedAt && 'Gia đình đã xem được ghi chú này'}
        </span>
        {!readOnly && (
          <span className="text-right text-[11px] text-slate-500">
            Lời dặn sẽ được gửi cho gia đình khi bác sĩ kết thúc ca khám.
          </span>
        )}
      </div>
    </div>
  );
}
