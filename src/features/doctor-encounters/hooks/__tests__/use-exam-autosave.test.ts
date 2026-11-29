import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiConnectionError, ApiError } from '@/lib/http/errors';
import { clearExamDrafts, useExamAutosave } from '../use-exam-autosave';

describe('useExamAutosave', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounce 3000ms mới gọi save 1 lần và cập nhật status saving -> saved', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { result, rerender } = renderHook(
      ({ data }) =>
        useExamAutosave({
          key: 'famidoc:exam-draft:enc-1:pat-1',
          data,
          save,
          delayMs: 3000,
        }),
      { initialProps: { data: { reason: '' } } },
    );

    expect(result.current.status).toBe('idle');

    rerender({ data: { reason: 'Ho 1' } });
    rerender({ data: { reason: 'Ho 2' } });
    rerender({ data: { reason: 'Ho 3' } });

    await act(async () => {
      vi.advanceTimersByTime(2999);
    });
    expect(save).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(1);
    });

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ reason: 'Ho 3' });
    expect(result.current.status).toBe('saved');
    expect(result.current.savedAt).toBeInstanceOf(Date);
  });

  it('save lỗi ApiError -> status error, retry() gọi lại; ApiConnectionError -> offline + localStorage + tự gửi khi online', async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new ApiError('Server error', 500))
      .mockRejectedValueOnce(new ApiConnectionError('Failed to fetch', 0))
      .mockResolvedValueOnce(undefined);

    const { result, rerender } = renderHook(
      ({ data }) =>
        useExamAutosave({
          key: 'famidoc:exam-draft:enc-1:pat-1',
          data,
          save,
          delayMs: 3000,
        }),
      { initialProps: { data: { reason: '' } } },
    );

    rerender({ data: { reason: 'Sốt' } });
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current.status).toBe('error');

    await act(async () => {
      await result.current.retry();
    });
    expect(result.current.status).toBe('offline');
    expect(localStorage.getItem('famidoc:exam-draft:enc-1:pat-1')).toBe(
      JSON.stringify({ reason: 'Sốt' }),
    );

    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(save).toHaveBeenCalledTimes(3);
    expect(localStorage.getItem('famidoc:exam-draft:enc-1:pat-1')).toBeNull();
    expect(result.current.status).toBe('saved');
  });

  it('beforeunload gọi preventDefault khi có thay đổi chưa lưu và clearExamDrafts chỉ xóa key famidoc:exam-draft:*', () => {
    localStorage.setItem('famidoc:exam-draft:enc-1:pat-1', '{"a":1}');
    localStorage.setItem('famidoc:other', 'keep');

    const save = vi.fn().mockResolvedValue(undefined);
    const { rerender } = renderHook(
      ({ data }) =>
        useExamAutosave({
          key: 'famidoc:exam-draft:enc-1:pat-1',
          data,
          save,
          delayMs: 3000,
        }),
      { initialProps: { data: { reason: '' } } },
    );

    rerender({ data: { reason: 'Đau đầu' } });

    const evt = new Event('beforeunload', { cancelable: true });
    const preventSpy = vi.spyOn(evt, 'preventDefault');
    window.dispatchEvent(evt);
    expect(preventSpy).toHaveBeenCalled();

    clearExamDrafts();
    expect(localStorage.getItem('famidoc:exam-draft:enc-1:pat-1')).toBeNull();
    expect(localStorage.getItem('famidoc:other')).toBe('keep');
  });
});
