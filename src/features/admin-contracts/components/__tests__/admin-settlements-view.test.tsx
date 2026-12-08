import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { AdminSettlementsView } from '../admin-settlements-view';
import { financeApi } from '@/lib/api/finance.api';

vi.mock('@/lib/api/public.api', () => ({
  publicApi: {
    getBanks: vi.fn().mockResolvedValue([
      {
        id: 4,
        name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam',
        code: 'BIDV',
        bin: '970418',
        shortName: 'BIDV',
        logo: 'https://api.vietqr.io/img/BIDV.png',
        transferSupported: 1,
        lookupSupported: 1,
      },
      {
        id: 43,
        name: 'Ngân hàng TMCP Ngoại thương Việt Nam',
        code: 'VCB',
        bin: '970436',
        shortName: 'Vietcombank',
        logo: 'https://api.vietqr.io/img/VCB.png',
        transferSupported: 1,
        lookupSupported: 1,
      },
    ]),
  },
}));

vi.mock('@/lib/api/finance.api', () => ({
  financeApi: {
    getAnalytics: vi.fn().mockResolvedValue({
      year: 2026,
      month: 10,
      environment: 'LIVE',
      grossVnd: 809714000,
      facilityShareVnd: 688256900,
      platformFeeVnd: 121457100,
      settlements: [
        {
          id: 'st-yduoc-202610',
          settlementCode: 'ST202610YDUOC01',
          facilityId: 'fac-001',
          month: 10,
          year: 2026,
          environment: 'LIVE',
          totalRealizedRevenue: 489714000,
          platformFeeAmount: 73457100,
          facilityPayoutAmount: 416256900,
          disbursementStatus: 'PENDING',
          reviewStatus: 'CONFIRMED',
          reviewVersion: 2,
          bankDestination: {
            bankName: 'BIDV',
            accountNumber: '119000288819',
            accountHolder: 'BV DAI HOC Y DUOC TPHCM',
          },
          createdAt: '2026-11-05T01:00:00.000Z',
          facility: {
            id: 'fac-001',
            facilityName: 'Bệnh viện Đại học Y Dược TP.HCM',
          },
        },
      ],
    }),
    executeMonthlySettlement: vi.fn().mockResolvedValue({
      transferExecuted: true,
      message: 'Settlement confirmed',
    }),
    uploadSettlementEvidence: vi.fn().mockResolvedValue({
      evidenceKey: 'user-1/settlements/st-yduoc-202610/evidence.pdf',
    }),
  },
}));

describe('AdminSettlementsView (BF5 Quyết Toán & Giải Ngân CSYT)', () => {
  it('shows the payout summary, CSYT bank account in the table, and VietQR preview in details', async () => {
    render(<AdminSettlementsView />);

    expect(screen.getByRole('heading', { name: 'Chi trả cơ sở y tế' })).toBeInTheDocument();
    expect(await screen.findByText('Phần chi trả cơ sở y tế')).toBeInTheDocument();
    expect(screen.getByText('Phí nền tảng')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('ST202610YDUOC01')).toBeInTheDocument();
      expect(screen.getByText('Bệnh viện Đại học Y Dược TP.HCM')).toBeInTheDocument();
    });
    expect(screen.getByText(/119000288819/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getAllByText(/119000288819/).length).toBeGreaterThanOrEqual(1);
    expect(dialog.getByRole('link', { name: 'Mở mã QR chi trả CSYT' })).toBeInTheDocument();
    const payment = within(dialog.getByRole('region', { name: 'Số tiền và kỳ chi trả CSYT' }));
    expect(payment.getByText('Tháng 10/2026')).toBeInTheDocument();
    expect(payment.getByText('Số tiền phải chuyển CSYT (85%)')).toBeInTheDocument();
    expect(payment.getByText(/Khoản 85% trả cho CSYT chưa khấu trừ hoặc nộp thay thuế/)).toBeInTheDocument();
    expect(payment.getByText(/Dịch vụ khám bệnh, chữa bệnh thuộc đối tượng không chịu VAT/)).toBeInTheDocument();
  });

  it('prepares a statement for the selected month', async () => {
    render(<AdminSettlementsView />);

    await screen.findByText('ST202610YDUOC01');
    const prepareBtn = screen.getByRole('button', { name: 'Lập bảng đối soát' });
    fireEvent.click(prepareBtn);

    await waitFor(() => {
      expect(financeApi.executeMonthlySettlement).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PREPARE',
          environment: 'LIVE',
          year: 2026,
          month: 10,
        })
      );
    });
  });

  it('uploads bank evidence and keeps the statement pending when confirmation is rejected', async () => {
    vi.mocked(financeApi.executeMonthlySettlement).mockRejectedValueOnce(new Error('Tệp chứng từ quyết toán chưa được tải lên.'));
    render(<AdminSettlementsView />);

    await waitFor(() => {
      expect(screen.getByText('ST202610YDUOC01')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chuẩn bị chuyển khoản' }));

    expect(screen.getByRole('heading', { name: 'Chuyển khoản cho cơ sở y tế' })).toBeInTheDocument();
    const expectedQrUrl =
      'https://img.vietqr.io/image/970418-119000288819-compact2.svg?amount=416256900&addInfo=DOSOAT+ST202610YDUOC01&accountName=BV+DAI+HOC+Y+DUOC+TPHCM';
    const qrLink = screen.getByRole('link', { name: 'Mở mã QR chuyển khoản' });
    expect(qrLink.getAttribute('href')).toBe(expectedQrUrl);
    const qrImg = screen.getByAltText(/Mã VietQR BIDV/i);
    expect(qrImg.getAttribute('src')).toBe(expectedQrUrl);

    fireEvent.change(screen.getByLabelText(/Mã giao dịch trên chứng từ/i), { target: { value: 'FT1234' } });
    fireEvent.change(screen.getByLabelText(/Số tiền đã chuyển/i), { target: { value: '416256900' } });
    fireEvent.change(screen.getByLabelText(/Thời điểm chuyển khoản/i), { target: { value: '2026-11-06T08:00:00' } });
    const evidence = new File(['%PDF-1.7'], 'bien-lai.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Tệp chứng từ chuyển khoản'), { target: { files: [evidence] } });
    const submitBtn = screen.getByRole('button', { name: 'Lưu xác nhận đã chuyển' });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(financeApi.uploadSettlementEvidence).toHaveBeenCalledWith('st-yduoc-202610', 'LIVE', evidence);
      expect(financeApi.executeMonthlySettlement).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CONFIRM_TRANSFER',
          settlementId: 'st-yduoc-202610',
          bankTransferOrderId: 'FT1234',
          amountPaidVnd: 416256900,
          transferMemo: 'DOSOAT ST202610YDUOC01',
          reviewVersion: 2,
          evidenceKey: 'user-1/settlements/st-yduoc-202610/evidence.pdf',
        })
      );
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Tệp chứng từ quyết toán chưa được tải lên.');
    expect(screen.queryByText('Đã chi trả')).not.toBeInTheDocument();
  });

  it('lets Admin reopen a disputed table and hides the payment confirmation action', async () => {
    const report = await financeApi.getAnalytics();
    const statement = report.settlements[0];
    vi.mocked(financeApi.getAnalytics).mockResolvedValueOnce({
      ...report,
      settlements: [{ ...statement, reviewStatus: 'DISPUTED', reviewDisputeReason: 'Thiếu số liệu kỳ này.' }],
    });
    render(<AdminSettlementsView />);

    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));
    expect(screen.getByText(/Thiếu số liệu kỳ này/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chuẩn bị chuyển khoản' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại để xác nhận' }));
    await waitFor(() => expect(financeApi.executeMonthlySettlement).toHaveBeenCalledWith({
      action: 'REOPEN_REVIEW',
      settlementId: statement.id,
      environment: 'LIVE',
      reviewVersion: 2,
    }));
  });

  it('generates img.vietqr.io SVG QR when bankDestination uses full Vietnamese bankName with bankBin', async () => {
    const report = await financeApi.getAnalytics();
    const statement = report.settlements[0];
    vi.mocked(financeApi.getAnalytics).mockResolvedValueOnce({
      ...report,
      settlements: [
        {
          ...statement,
          bankDestination: {
            bankName: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam',
            bankBin: '970436',
            bankCode: 'VCB',
            accountNumber: '0071000889922',
            accountHolder: 'BENH VIEN AN SINH',
          },
        },
      ],
    });

    render(<AdminSettlementsView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chuẩn bị chuyển khoản' }));

    const qrLink = screen.getByRole('link', { name: 'Mở mã QR chuyển khoản' });
    expect(qrLink.getAttribute('href')).toBe(
      'https://img.vietqr.io/image/970436-0071000889922-compact2.svg?amount=416256900&addInfo=DOSOAT+ST202610YDUOC01&accountName=BENH+VIEN+AN+SINH'
    );
  });

  it('validates transfer fields in Vietnamese before calling API', async () => {
    vi.mocked(financeApi.executeMonthlySettlement).mockClear();
    render(<AdminSettlementsView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chuẩn bị chuyển khoản' }));

    // Mã giao dịch quá ngắn (< 3 ký tự)
    fireEvent.change(screen.getByLabelText(/Mã giao dịch trên chứng từ/i), { target: { value: 'FT' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận đã chuyển' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Mã giao dịch trên chứng từ phải từ 3 đến 100 ký tự.',
    );

    // Thời điểm sớm hơn ngày lập bảng (2026-11-05)
    fireEvent.change(screen.getByLabelText(/Mã giao dịch trên chứng từ/i), { target: { value: 'FT1234' } });
    fireEvent.change(screen.getByLabelText(/Số tiền đã chuyển/i), { target: { value: '416256900' } });
    fireEvent.change(screen.getByLabelText(/Thời điểm chuyển khoản/i), { target: { value: '2026-11-01T08:00:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu xác nhận đã chuyển' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Thời điểm chuyển khoản không được sớm hơn thời điểm lập bảng quyết toán.',
    );

    // Tệp sai định dạng
    const badFile = new File(['hello'], 'script.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Tệp chứng từ chuyển khoản'), { target: { files: [badFile] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chỉ chấp nhận tệp chứng từ định dạng PDF, PNG hoặc JPEG.',
    );

    expect(financeApi.executeMonthlySettlement).not.toHaveBeenCalled();
  });

  it('rejects whitespace-only failure reason with Vietnamese error', async () => {
    vi.mocked(financeApi.executeMonthlySettlement).mockClear();
    render(<AdminSettlementsView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));
    fireEvent.click(screen.getByRole('button', { name: 'Báo lỗi chi trả' }));

    fireEvent.change(screen.getByLabelText(/Lý do chi trả thất bại/i), { target: { value: '            ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu lý do thất bại' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Lý do chi trả thất bại phải từ 10 đến 1000 ký tự.',
    );
    expect(financeApi.executeMonthlySettlement).not.toHaveBeenCalled();
  });

  it('disables preparing statement and shows 15th release notice when selected period is not yet eligible', async () => {
    vi.mocked(financeApi.getAnalytics).mockResolvedValueOnce({
      year: 2026,
      month: 11,
      environment: 'LIVE',
      currency: 'VND',
      invoiceCount: 0,
      recognitionBasis: 'SERVICE_DAYS',
      settlementDayOfMonth: 15,
      settlementEligibleFrom: '2026-12-14T17:00:00.000Z',
      isSettlementEligible: false,
      grossVnd: 1000000,
      vatVnd: 0,
      netVnd: 1000000,
      facilityShareVnd: 850000,
      platformFeeVnd: 150000,
      settlements: [],
    });

    render(<AdminSettlementsView />);

    expect(await screen.findByText(/15\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lập bảng đối soát' })).toBeDisabled();
  });
});
