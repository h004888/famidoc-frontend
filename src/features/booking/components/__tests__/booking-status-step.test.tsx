import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BookingStatusStep } from '../booking-status-step';
import { contractsApi } from '@/lib/api/contracts.api';

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
  }),
}));

vi.mock('@/lib/api/contracts.api', () => ({
  contractsApi: {
    getMedicalContractDetail: vi.fn(),
    getRefundRequest: vi.fn(),
    createRefundRequest: vi.fn(),
  },
}));

const paidRejectedContract = {
  id: 'ct-refund-1',
  contractNumber: 'MC-2026-RF01',
  contractStatus: 'APPROVAL_REJECTED',
  totalAmount: 5000000,
  rejectionReason: 'Vượt phạm vi chuyên môn',
  servicePackage: { id: 'pkg-1', packageName: 'Gói Gia Đình' },
  invoices: [{ id: 'inv-1', addendumId: null, paymentStatus: 'PAID' }],
};

describe('BookingStatusStep (Refund validation & reset)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(contractsApi.getMedicalContractDetail).mockResolvedValue(
      paidRejectedContract as never
    );
    vi.mocked(contractsApi.getRefundRequest).mockRejectedValue(new Error('No refund yet'));
  });

  it('chấp nhận số tài khoản chữ-số có dấu gạch nối (6..50 ký tự) và gửi yêu cầu hoàn tiền thành công', async () => {
    vi.mocked(contractsApi.createRefundRequest).mockResolvedValue({
      refundCode: 'RF-2026-001',
      amountVnd: 5000000,
      bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
      accountNumber: 'VCB-001122A9',
      accountHolder: 'NGUYEN VAN AN',
      status: 'PENDING',
    } as never);

    render(<BookingStatusStep contractId="ct-refund-1" pollingIntervalMs={0} />);

    fireEvent.click(await screen.findByRole('button', { name: /Yêu cầu hoàn tiền/i }));

    const bankInput = screen.getByPlaceholderText(/Ngân hàng thụ hưởng/i);
    const accountInput = screen.getByPlaceholderText(/Số tài khoản/i);
    const holderInput = screen.getByPlaceholderText(/Tên chủ tài khoản/i);

    expect(bankInput).toHaveAttribute('maxlength', '120');
    expect(accountInput).toHaveAttribute('maxlength', '50');
    expect(accountInput).not.toHaveAttribute('inputmode', 'numeric');
    expect(holderInput).toHaveAttribute('maxlength', '150');

    fireEvent.change(bankInput, {
      target: { value: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)' },
    });
    fireEvent.change(accountInput, { target: { value: 'VCB-001122A9' } });
    fireEvent.change(holderInput, { target: { value: 'NGUYEN VAN AN' } });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận gửi hoàn tiền/i }));

    await waitFor(() => {
      expect(contractsApi.createRefundRequest).toHaveBeenCalledWith('ct-refund-1', {
        bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
        accountNumber: 'VCB-001122A9',
        accountHolder: 'NGUYEN VAN AN',
      });
    });

    expect(
      await screen.findByText(/Đã tiếp nhận yêu cầu hoàn tiền #RF-2026-001/i)
    ).toBeInTheDocument();
  });

  it('chặn số tài khoản không hợp lệ và xóa sạch form + lỗi khi bấm "Quay lại"', async () => {
    render(<BookingStatusStep contractId="ct-refund-1" pollingIntervalMs={0} />);

    fireEvent.click(await screen.findByRole('button', { name: /Yêu cầu hoàn tiền/i }));

    // Tên ngân hàng quá ngắn
    fireEvent.change(screen.getByPlaceholderText(/Ngân hàng thụ hưởng/i), {
      target: { value: 'V' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Số tài khoản/i), {
      target: { value: '123456' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tên chủ tài khoản/i), {
      target: { value: 'NGUYEN VAN A' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận gửi hoàn tiền/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/2 đến 120 ký tự/i);
    expect(contractsApi.createRefundRequest).not.toHaveBeenCalled();

    // Số tài khoản chứa khoảng trắng / ký tự đặc biệt không hợp lệ
    fireEvent.change(screen.getByPlaceholderText(/Ngân hàng thụ hưởng/i), {
      target: { value: 'Vietcombank' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Số tài khoản/i), {
      target: { value: '123 456@' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận gửi hoàn tiền/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/6 đến 50 ký tự chữ, số hoặc dấu gạch nối/i);
    expect(contractsApi.createRefundRequest).not.toHaveBeenCalled();

    // Bấm "Quay lại" -> đóng form và xóa dữ liệu + lỗi
    fireEvent.click(screen.getByRole('button', { name: /Quay lại/i }));
    expect(screen.queryByPlaceholderText(/Số tài khoản/i)).toBeNull();

    // Mở lại form -> các ô nhập trống và không còn thông báo lỗi cũ
    fireEvent.click(screen.getByRole('button', { name: /Yêu cầu hoàn tiền/i }));
    expect(screen.getByPlaceholderText(/Ngân hàng thụ hưởng/i)).toHaveValue('');
    expect(screen.getByPlaceholderText(/Số tài khoản/i)).toHaveValue('');
    expect(screen.getByPlaceholderText(/Tên chủ tài khoản/i)).toHaveValue('');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
