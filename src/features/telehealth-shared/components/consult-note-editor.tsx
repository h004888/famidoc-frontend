'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReportIssueButton } from '@/features/technical-issues/components/report-issue-button';
import { Check, Loader2, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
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

const PRIMARY_NOTE_KEYS = new Set<ConsultNoteField>(['conditionSummary']);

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
  initialMembers?: TelehealthMemberDto[];
  selectedPatientId?: string;
  onPatientChange?: (patientId: string) => void;
  hideMemberSelector?: boolean;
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
  initialMembers,
  selectedPatientId,
  onPatientChange,
  hideMemberSelector = false,
  onNotesChange,
}: ConsultNoteEditorProps) {
  const [members, setMembers] = useState<TelehealthMemberDto[]>(initialMembers ?? []);
  const [notes, setNotes] = useState<ConsultNoteDto[]>([]);
  const [internalPatientId, setInternalPatientId] = useState<string>('');
  const activePatientId = selectedPatientId ?? internalPatientId;
  const [draft, setDraft] = useState<Draft>({ ...EMPTY_DRAFT });
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [membersLoading, setMembersLoading] = useState(
    !(initialMembers && initialMembers.length > 0),
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [expandedSecondary, setExpandedSecondary] = useState<Record<string, boolean>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ patientId: string; draft: Draft } | null>(null);

  useEffect(() => {
    onNotesChange?.(notes);
  }, [notes, onNotesChange]);

  useEffect(() => {
    if (initialMembers && initialMembers.length > 0) {
      setMembers(initialMembers);
    }
  }, [initialMembers]);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    const hasInitial = Boolean(initialMembers && initialMembers.length > 0);
    setMembersLoading(!hasInitial);
    (async () => {
      try {
        const [memberList, noteList] = await Promise.all([
          hasInitial
            ? Promise.resolve(initialMembers as TelehealthMemberDto[])
            : telehealthApi.listMembers(encounterId),
          telehealthApi.listConsultNotes(encounterId),
        ]);
        if (cancelled) return;
        setMembers(memberList);
        setNotes(noteList);
        const first =
          selectedPatientId ||
          memberList.find((m) => m.isParticipant)?.id ||
          memberList[0]?.id ||
          '';
        setInternalPatientId(first);
        setDraft(noteToDraft(noteList.find((n) => n.patientId === first)));
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Không tải được ghi chú.');
        }
      } finally {
        if (!cancelled) setMembersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [encounterId, reloadKey]);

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

  // Lưu nốt khi rời trang / đổi ca / chuyển tab ẩn, và cảnh báo nếu chưa lưu xong.
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flush();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void flush();
    };
  }, [flush]);

  useEffect(() => {
    if (saveState !== 'dirty' && saveState !== 'saving') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saveState]);

  // Đồng bộ khi prop selectedPatientId từ ngoài thay đổi.
  useEffect(() => {
    if (!selectedPatientId || selectedPatientId === internalPatientId) return;
    void flush().then(() => {
      setInternalPatientId(selectedPatientId);
      setDraft(noteToDraft(notes.find((n) => n.patientId === selectedPatientId)));
      setSaveState('idle');
      setActionError(null);
    });
  }, [selectedPatientId, internalPatientId, notes, flush]);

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
    setInternalPatientId(patientId);
    onPatientChange?.(patientId);
    setDraft(noteToDraft(notes.find((n) => n.patientId === patientId)));
    setSaveState('idle');
    setActionError(null);
  };

  const visibleFields = useMemo(
    () =>
      CONSULT_NOTE_FIELDS.filter(
        (f) =>
          (f.key !== 'medicationAdvice' &&
            (PRIMARY_NOTE_KEYS.has(f.key) || Boolean(expandedSecondary[f.key]))) ||
          draft[f.key].trim().length > 0,
      ),
    [draft, expandedSecondary],
  );

  const collapsedSecondaryFields = useMemo(
    () =>
      CONSULT_NOTE_FIELDS.filter(
        (f) =>
          f.key !== 'medicationAdvice' &&
          !PRIMARY_NOTE_KEYS.has(f.key) &&
          !expandedSecondary[f.key] &&
          draft[f.key].trim().length === 0,
      ),
    [draft, expandedSecondary],
  );

  const activeNote = useMemo(
    () => notes.find((n) => n.patientId === activePatientId),
    [notes, activePatientId],
  );

  if (loadError) {
    return (
      <div role="alert" className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
        <p>{loadError}</p>
        <Button type="button" size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Thử lại
        </Button>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {!hideMemberSelector && (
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
          <p className="text-xs text-slate-600">
            {membersLoading
              ? 'Đang tải danh sách thành viên...'
              : 'Chưa có danh sách thành viên trong ca khám.'}
          </p>
        )}
      </div>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {visibleFields.map((field) => (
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

        {!readOnly && collapsedSecondaryFields.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <p className="text-xs font-medium text-slate-600">Thêm mục dặn dò khác:</p>
            <div className="flex flex-wrap gap-1.5">
              {collapsedSecondaryFields.map((field) => (
                <button
                  key={field.key}
                  type="button"
                  onClick={() =>
                    setExpandedSecondary((prev) => ({ ...prev, [field.key]: true }))
                  }
                  className="inline-flex min-h-10 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 cursor-pointer sm:min-h-8 sm:py-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {field.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {actionError && (
        <p role="alert" className="text-xs text-rose-600">
          {actionError}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <span className="flex items-center gap-1 text-xs text-slate-600" aria-live="polite">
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
          <span className="text-right text-xs text-slate-600">
            Lời dặn sẽ được gửi cho gia đình khi bác sĩ kết thúc ca khám.
          </span>
        )}
      </div>
    </div>
  );
}
