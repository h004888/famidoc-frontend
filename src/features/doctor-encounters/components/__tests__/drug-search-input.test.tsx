import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { drugCatalogApi } from '@/lib/api/drug-catalog.api';
import { DrugSearchInput } from '../drug-search-input';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/lib/api/drug-catalog.api', () => ({
  drugCatalogApi: {
    search: vi.fn(),
    submitManual: vi.fn(),
  },
}));

describe('DrugSearchInput', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounce 300ms gọi search, hiện ACTIVE + PENDING_REVIEW (Chờ duyệt), chọn ACTIVE trả registrationNumber, chọn PENDING_REVIEW trả medicationCode rỗng', async () => {
    vi.mocked(drugCatalogApi.search).mockResolvedValueOnce([
      {
        id: 'drug-uuid-1',
        registrationNumber: 'VD-12345-20',
        brandName: 'Paracetamol 500mg',
        activeIngredient: 'Paracetamol',
        strength: '500mg',
        dosageForm: 'Viên nén',
        unit: 'Viên',
        status: 'ACTIVE',
      },
      {
        id: 'drug-uuid-2',
        registrationNumber: null,
        brandName: 'Paracetamol Extra Custom',
        activeIngredient: 'Paracetamol',
        strength: '650mg',
        dosageForm: 'Viên nén',
        unit: 'Viên',
        status: 'PENDING_REVIEW',
      },
    ]);

    const onSelect = vi.fn();
    render(
      <DrugSearchInput
        id="rx-0-name"
        value=""
        onChangeText={vi.fn()}
        onSelect={onSelect}
      />,
    );

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'para' } });
    expect(drugCatalogApi.search).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(drugCatalogApi.search).toHaveBeenCalledTimes(1);
      expect(drugCatalogApi.search).toHaveBeenCalledWith('para');
    });

    expect(screen.getByText(/Chờ duyệt/)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Paracetamol 500mg/));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        drugCatalogItemId: 'drug-uuid-1',
        medicationCode: 'VD-12345-20',
        medicationName: 'Paracetamol 500mg',
        activeIngredient: 'Paracetamol',
        strength: '500mg',
        unit: 'Viên',
      }),
    );

    vi.mocked(drugCatalogApi.search).mockResolvedValueOnce([
      {
        id: 'drug-uuid-2',
        registrationNumber: null,
        brandName: 'Paracetamol Extra Custom',
        activeIngredient: 'Paracetamol',
        strength: '650mg',
        dosageForm: 'Viên nén',
        unit: 'Viên',
        status: 'PENDING_REVIEW',
      },
    ]);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'para' } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.click(await screen.findByText(/Paracetamol Extra Custom/));
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({
        drugCatalogItemId: 'drug-uuid-2',
        medicationCode: '',
      }),
    );
  });

  it('kết quả rỗng -> mở form thêm thuốc ngoài danh mục, chặn thiếu hàm lượng, gửi đủ -> submitManual + toast.success', async () => {
    vi.mocked(drugCatalogApi.search).mockResolvedValueOnce([]);
    vi.mocked(drugCatalogApi.submitManual).mockResolvedValueOnce({
      id: 'drug-uuid-new',
      registrationNumber: null,
      brandName: 'Para Special',
      activeIngredient: 'Paracetamol',
      strength: '500mg',
      dosageForm: 'Viên nén',
      unit: 'Viên',
      status: 'PENDING_REVIEW',
    });

    const onSelect = vi.fn();
    render(
      <DrugSearchInput
        id="rx-0-name"
        value=""
        onChangeText={vi.fn()}
        onSelect={onSelect}
      />,
    );

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'para' } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    const addBtn = await screen.findByText(/Không tìm thấy "para" — Thêm thuốc ngoài danh mục/);
    fireEvent.click(addBtn);

    const nameInput = screen.getByLabelText(/Tên thuốc mới/i);
    fireEvent.change(nameInput, { target: { value: '' } });
    fireEvent.blur(nameInput);
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Vui lòng nhập tên thuốc.')).toBeInTheDocument();

    const ingInput = screen.getByLabelText(/Hoạt chất \*/i);
    fireEvent.focus(ingInput);
    fireEvent.blur(ingInput);
    expect(ingInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Vui lòng nhập hoạt chất.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Lưu thuốc mới/i }));
    expect(drugCatalogApi.submitManual).not.toHaveBeenCalled();

    fireEvent.change(nameInput, { target: { value: 'Para Special' } });
    fireEvent.change(ingInput, { target: { value: 'Paracetamol' } });
    fireEvent.change(screen.getByLabelText(/Hàm lượng \*/i), { target: { value: '500mg' } });
    fireEvent.change(screen.getByLabelText(/Dạng bào chế \*/i), { target: { value: 'Viên nén' } });
    fireEvent.change(screen.getByLabelText(/Đơn vị \*/i), { target: { value: 'Viên' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu thuốc mới/i }));

    await waitFor(() => {
      expect(drugCatalogApi.submitManual).toHaveBeenCalledTimes(1);
    });
    expect(toast.success).toHaveBeenCalledWith('Đã thêm thuốc, đang chờ duyệt.');
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        drugCatalogItemId: 'drug-uuid-new',
        medicationCode: '',
        medicationName: 'Para Special',
      }),
    );
  });
});
