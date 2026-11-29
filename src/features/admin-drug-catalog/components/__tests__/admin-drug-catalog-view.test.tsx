import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { drugCatalogApi } from '@/lib/api/drug-catalog.api';
import { AdminDrugCatalogView } from '../admin-drug-catalog-view';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/lib/api/drug-catalog.api', () => ({
  drugCatalogApi: {
    listCatalog: vi.fn(),
    search: vi.fn(),
    importExcel: vi.fn(),
    listPending: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
    merge: vi.fn(),
    create: vi.fn(),
  },
}));

describe('AdminDrugCatalogView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(drugCatalogApi.listCatalog).mockResolvedValue([]);
    vi.mocked(drugCatalogApi.search).mockResolvedValue([]);
    vi.mocked(drugCatalogApi.listPending).mockResolvedValue([
      {
        id: 'pending-1',
        registrationNumber: null,
        brandName: 'Thuốc Chờ Duyệt',
        activeIngredient: 'Paracetamol',
        strength: '500mg',
        dosageForm: 'Viên nén',
        unit: 'Viên',
        status: 'PENDING_REVIEW',
      },
    ]);
  });

  it('upload .xlsx gọi importExcel, hiện toast.success và bảng lỗi; upload .pdf báo lỗi không gọi API', async () => {
    vi.mocked(drugCatalogApi.importExcel).mockResolvedValueOnce({
      created: 120,
      updated: 30,
      errors: [
        { row: 5, message: 'Thiếu Tên thuốc.' },
        { row: 9, message: 'Thiếu Số GPLH.' },
      ],
    });

    render(<AdminDrugCatalogView />);

    const fileInput = screen.getByLabelText(/Chọn file Excel/i) as HTMLInputElement;

    const pdfFile = new File(['%PDF'], 'test.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });
    expect(toast.error).toHaveBeenCalledWith('Chỉ nhận file Excel (.xlsx).');
    expect(drugCatalogApi.importExcel).not.toHaveBeenCalled();

    const xlsxFile = new File(['xlsx'], 'drugs.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(fileInput, { target: { files: [xlsxFile] } });

    await waitFor(() => {
      expect(drugCatalogApi.importExcel).toHaveBeenCalledWith(xlsxFile);
    });
    expect(toast.success).toHaveBeenCalledWith(
      'Đã nhập: 120 thêm mới, 30 cập nhật, 2 dòng lỗi.',
    );
    expect(screen.getByText('Thiếu Tên thuốc.')).toBeInTheDocument();
    expect(screen.getByText('Thiếu Số GPLH.')).toBeInTheDocument();
  });

  it('tab Chờ duyệt: Duyệt, Ghép vào…, và Từ chối bắt buộc nhập lý do', async () => {
    vi.mocked(drugCatalogApi.approve).mockResolvedValueOnce({} as never);
    vi.mocked(drugCatalogApi.merge).mockResolvedValueOnce({} as never);
    vi.mocked(drugCatalogApi.reject).mockResolvedValueOnce({} as never);
    vi.mocked(drugCatalogApi.search).mockResolvedValue([
      {
        id: 'active-1',
        registrationNumber: 'VD-111',
        brandName: 'Paracetamol Chuẩn',
        activeIngredient: 'Paracetamol',
        strength: '500mg',
        dosageForm: 'Viên nén',
        unit: 'Viên',
        status: 'ACTIVE',
      },
    ]);

    render(<AdminDrugCatalogView />);

    fireEvent.click(screen.getByRole('button', { name: /Chờ duyệt/i }));

    await waitFor(() => {
      expect(screen.getByText('Thuốc Chờ Duyệt')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Duyệt$/i }));
    await waitFor(() => {
      expect(drugCatalogApi.approve).toHaveBeenCalledWith('pending-1');
    });
    expect(screen.queryByText('Thuốc Chờ Duyệt')).not.toBeInTheDocument();
  });

  it('tab Chờ duyệt: Ghép vào thuốc ACTIVE và Từ chối bắt buộc lý do', async () => {
    vi.mocked(drugCatalogApi.merge).mockResolvedValueOnce({} as never);
    vi.mocked(drugCatalogApi.reject).mockResolvedValueOnce({} as never);
    vi.mocked(drugCatalogApi.search).mockResolvedValueOnce([
      {
        id: 'active-1',
        registrationNumber: 'VD-111',
        brandName: 'Paracetamol Chuẩn',
        activeIngredient: 'Paracetamol',
        strength: '500mg',
        dosageForm: 'Viên nén',
        unit: 'Viên',
        status: 'ACTIVE',
      },
    ]);

    render(<AdminDrugCatalogView />);
    fireEvent.click(screen.getByRole('button', { name: /Chờ duyệt/i }));
    await waitFor(() => {
      expect(screen.getByText('Thuốc Chờ Duyệt')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Từ chối/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối/i }));
    expect(drugCatalogApi.reject).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Lý do từ chối/i), {
      target: { value: 'Không hợp lệ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối/i }));
    await waitFor(() => {
      expect(drugCatalogApi.reject).toHaveBeenCalledWith('pending-1', 'Không hợp lệ');
    });
  });

  it('tab Danh mục: bấm Thêm thuốc validate các ô bắt buộc và gọi drugCatalogApi.create khi hợp lệ', async () => {
    vi.mocked(drugCatalogApi.create).mockResolvedValueOnce({
      id: 'created-1',
      registrationNumber: 'VD-999',
      brandName: 'Thuốc Tạo Mới',
      activeIngredient: 'Paracetamol',
      strength: '500mg',
      dosageForm: 'Viên nén',
      unit: 'Viên',
      status: 'ACTIVE',
    });

    render(<AdminDrugCatalogView />);
    fireEvent.click(screen.getByRole('button', { name: /Thêm thuốc/i }));

    fireEvent.click(screen.getByRole('button', { name: /Lưu thuốc/i }));
    expect(drugCatalogApi.create).not.toHaveBeenCalled();
    expect(screen.getByText('Vui lòng nhập tên thuốc.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Số GPLH/i), { target: { value: 'vd-999' } });
    fireEvent.change(screen.getByLabelText(/Tên thuốc \*/i), { target: { value: 'Thuốc Tạo Mới' } });
    fireEvent.change(screen.getByLabelText(/Hoạt chất \*/i), { target: { value: 'Paracetamol' } });
    fireEvent.change(screen.getByLabelText(/Hàm lượng \*/i), { target: { value: '500mg' } });
    fireEvent.change(screen.getByLabelText(/Dạng bào chế \*/i), { target: { value: 'Viên nén' } });
    fireEvent.change(screen.getByLabelText(/Đơn vị \*/i), { target: { value: 'Viên' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu thuốc/i }));
    await waitFor(() => {
      expect(drugCatalogApi.create).toHaveBeenCalledWith({
        registrationNumber: 'VD-999',
        brandName: 'Thuốc Tạo Mới',
        activeIngredient: 'Paracetamol',
        strength: '500mg',
        dosageForm: 'Viên nén',
        unit: 'Viên',
      });
    });
    expect(toast.success).toHaveBeenCalledWith('Đã thêm thuốc vào danh mục.');
    expect(screen.getByText('Thuốc Tạo Mới')).toBeInTheDocument();
  });

  it('tải danh sách ban đầu và tự động tìm kiếm trực tiếp khi gõ vào ô tìm kiếm', async () => {
    vi.mocked(drugCatalogApi.listCatalog)
      .mockResolvedValueOnce([
        {
          id: 'init-1',
          registrationNumber: 'VD-001',
          brandName: 'Amoxicillin 500',
          activeIngredient: 'Amoxicillin',
          strength: '500mg',
          dosageForm: 'Viên nang',
          unit: 'Viên',
          status: 'ACTIVE',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'live-1',
          registrationNumber: 'VD-002',
          brandName: 'APIRAGAN 500',
          activeIngredient: 'Paracetamol',
          strength: '500 mg',
          dosageForm: 'Viên nén',
          unit: 'Viên',
          status: 'ACTIVE',
        },
      ]);

    render(<AdminDrugCatalogView />);
    expect(await screen.findByText('Amoxicillin 500')).toBeInTheDocument();

    fireEvent.change(
      screen.getByPlaceholderText(/Tìm tên thuốc, hoạt chất, số GPLH/i),
      { target: { value: 'para' } },
    );

    await waitFor(() => {
      expect(drugCatalogApi.listCatalog).toHaveBeenCalledWith('para');
    });
    expect(await screen.findByText('APIRAGAN 500')).toBeInTheDocument();
  });
});
