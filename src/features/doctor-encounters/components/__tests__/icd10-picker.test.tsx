import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Icd10Picker } from '../icd10-picker';
import { icd10Api, type Icd10Item } from '@/lib/api/icd10.api';

vi.mock('@/lib/api/icd10.api', () => ({
  icd10Api: {
    search: vi.fn(),
  },
}));

const MOCK_ITEMS: Icd10Item[] = [
  {
    code: 'I10',
    nameVi: 'Tăng huyết áp vô căn (nguyên phát)',
    nameEn: 'Essential (primary) hypertension',
    chapter: 'IX',
    daggerAsterisk: null,
    allowedAsPrimary: true,
    longTermEligible: true,
  },
  {
    code: 'B96.2',
    nameVi: 'Escherichia coli [E. coli] là nguyên nhân gây bệnh phân loại ở các chương khác',
    nameEn: 'Escherichia coli as the cause of diseases classified elsewhere',
    chapter: 'I',
    daggerAsterisk: null,
    allowedAsPrimary: false,
    longTermEligible: false,
  },
];

describe('Icd10Picker (Task 8)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(icd10Api.search).mockReset();
    vi.mocked(icd10Api.search).mockResolvedValue(MOCK_ITEMS);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('chờ 300ms mới gọi API search, hiển thị nhãn Kê tới 90 ngày, chặn mã không được làm bệnh chính khi primaryOnly=true, và gọi onChange khi chọn I10', async () => {
    const onChange = vi.fn();
    render(<Icd10Picker value={null} onChange={onChange} primaryOnly />);

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 't' } });
    fireEvent.change(input, { target: { value: 'tă' } });
    fireEvent.change(input, { target: { value: 'tăng' } });

    expect(icd10Api.search).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(icd10Api.search).toHaveBeenCalledTimes(1);
    expect(icd10Api.search).toHaveBeenCalledWith(
      { q: 'tăng', primaryOnly: true, limit: 20 },
      expect.any(AbortSignal),
    );

    expect(
      screen.getByText(/I10 — Tăng huyết áp vô căn \(nguyên phát\)/),
    ).toBeInTheDocument();
    expect(screen.getByText('Kê tới 90 ngày')).toBeInTheDocument();
    expect(screen.getByText('Chỉ dùng làm bệnh kèm theo')).toBeInTheDocument();

    const secondaryOption = screen
      .getByText(/B96\.2 —/)
      .closest('button');
    expect(secondaryOption).not.toBeNull();
    fireEvent.click(secondaryOption!);
    expect(onChange).not.toHaveBeenCalled();

    const primaryOption = screen
      .getByText(/I10 — Tăng huyết áp vô căn \(nguyên phát\)/)
      .closest('button');
    expect(primaryOption).not.toBeNull();
    fireEvent.click(primaryOption!);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'I10',
        nameVi: 'Tăng huyết áp vô căn (nguyên phát)',
      }),
    );
  });

  it('ẩn các mã nằm trong excludeCodes khỏi danh sách kết quả', async () => {
    const onChange = vi.fn();
    render(
      <Icd10Picker
        value={null}
        onChange={onChange}
        primaryOnly={false}
        excludeCodes={['I10']}
      />,
    );

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'tăng' } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(
      screen.queryByText(/I10 — Tăng huyết áp vô căn \(nguyên phát\)/),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/B96\.2 —/)).toBeInTheDocument();
  });

  it('đồng bộ lại ô nhập và đóng dropdown khi prop value thay đổi từ bên ngoài ngay cả khi người dùng đang gõ', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Icd10Picker value={null} onChange={onChange} primaryOnly />,
    );

    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'bình thường' } });
    expect(input.value).toBe('bình thường');

    rerender(
      <Icd10Picker
        value={{ code: 'Z00.0', nameVi: 'Khám sức khỏe tổng quát' }}
        onChange={onChange}
        primaryOnly
      />,
    );

    expect(input.value).toBe('Z00.0 — Khám sức khỏe tổng quát');
  });
});
