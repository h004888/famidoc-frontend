import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiConnectionError } from '@/lib/http/errors';

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'offline';

const EXAM_DRAFT_PREFIX = 'famidoc:exam-draft:';

export function clearExamDrafts(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const keysToRemove: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(EXAM_DRAFT_PREFIX)) {
      keysToRemove.push(k);
    }
  }
  for (const k of keysToRemove) {
    window.localStorage.removeItem(k);
  }
}

export function useExamAutosave<T>({
  key,
  data,
  save,
  delayMs = 3000,
}: {
  key: string;
  data: T;
  save: (payload: T) => Promise<unknown>;
  delayMs?: number;
}) {
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  const serialized = JSON.stringify(data);
  const initialSerializedRef = useRef(serialized);
  const lastSavedSerializedRef = useRef(serialized);
  const latestDataRef = useRef(data);
  const latestSerializedRef = useRef(serialized);
  const saveRef = useRef(save);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    latestDataRef.current = data;
    latestSerializedRef.current = serialized;
    saveRef.current = save;
  });

  const performSave = useCallback(
    async (payload: T, payloadSerialized?: string): Promise<boolean> => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setStatus('saving');
      try {
        await saveRef.current(payload);
        lastSavedSerializedRef.current =
          payloadSerialized ?? JSON.stringify(payload);
        dirtyRef.current = false;
        setStatus('saved');
        setSavedAt(new Date());
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(key);
        }
        return true;
      } catch (err) {
        const isOffline =
          err instanceof ApiConnectionError ||
          (typeof navigator !== 'undefined' && navigator.onLine === false);
        if (isOffline) {
          setStatus('offline');
          if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(key, JSON.stringify(payload));
          }
        } else {
          setStatus('error');
        }
        return false;
      }
    },
    [key],
  );

  useEffect(() => {
    if (serialized === initialSerializedRef.current && status === 'idle') {
      return;
    }
    if (serialized === lastSavedSerializedRef.current) {
      return;
    }
    dirtyRef.current = true;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void performSave(latestDataRef.current, latestSerializedRef.current);
    }, delayMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [serialized, delayMs, performSave, status]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      const raw = window.localStorage?.getItem(key);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as T;
        void performSave(parsed, raw);
      } catch {
        window.localStorage.removeItem(key);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [key, performSave]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const saveNow = useCallback(async () => {
    return performSave(latestDataRef.current, latestSerializedRef.current);
  }, [performSave]);

  const retry = useCallback(async () => {
    return performSave(latestDataRef.current, latestSerializedRef.current);
  }, [performSave]);

  return {
    status,
    savedAt,
    saveNow,
    retry,
  };
}
