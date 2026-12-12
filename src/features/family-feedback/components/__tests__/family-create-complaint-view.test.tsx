import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contractsApi, reviewsApi } from '@/lib/api';
import { FamilyCreateComplaintView } from '../family-create-complaint-view';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
  usePathname: () => '/family/feedback/complaints/new',
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    contractsApi: { ...actual.contractsApi, getMedicalContracts: vi.fn() },
    reviewsApi: {
      ...actual.reviewsApi,
      submitComplaint: vi.fn(),
      uploadComplaintEvidence: vi.fn(),
    },
  };
});

const contractId = '55555555-5555-4555-8555-555555555555';

describe('FamilyCreateComplaintView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(contractsApi.getMedicalContracts).mockResolvedValue([
      {
        id: contractId,
        status: 'ACTIVE',
        doctorId: 'doc-1',
        contractNumber: 'HD-1',
        packageName: 'Gói 1',
      },
    ] as never);
  });

  it('hiển thị form trong trang (không popup), kiểm tra độ dài mô tả rồi gửi và quay về danh sách', async () => {
    vi.mocked(reviewsApi.submitComplaint).mockResolvedValue({
      complaintCode: 'CP20260002',
    } as never);
    render(<FamilyCreateComplaintView />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const description = await screen.findByLabelText(/Mô tả chi tiết sự việc/);
    await waitFor(() =>
      expect(
        (screen.getByLabelText(/Hợp đồng dịch vụ liên quan/) as HTMLSelectElement)
          .value,
      ).toBe(contractId),
    );

    fireEvent.change(description, { target: { value: 'Quá ngắn' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phản ánh' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Mô tả chi tiết sự việc phải từ 10 đến 4000 ký tự.',
    );
    expect(reviewsApi.submitComplaint).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Loại sự cố \/ phản ánh/), {
      target: { value: 'DOCTOR_ABSENT' },
    });
    fireEvent.change(description, {
      target: {
        value: 'Bác sĩ không đến khám theo đúng lịch hẹn sáng ngày 22/11/2026.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phản ánh' }));

    await waitFor(() => {
      expect(reviewsApi.submitComplaint).toHaveBeenCalledWith({
        contractId,
        category: 'DOCTOR_ABSENT',
        description:
          'Bác sĩ không đến khám theo đúng lịch hẹn sáng ngày 22/11/2026.',
      });
    });
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith('/family/feedback?tab=disputes'),
    );
  });

  it('chọn tối đa 5 ảnh bằng chứng và chặn nếu chọn quá 5 tệp', async () => {
    vi.mocked(reviewsApi.uploadComplaintEvidence)
      .mockResolvedValueOnce({ evidenceKey: 'k/a1.png' })
      .mockResolvedValueOnce({ evidenceKey: 'k/a2.png' });
    vi.mocked(reviewsApi.submitComplaint).mockResolvedValue({
      complaintCode: 'CP1',
    } as never);
    render(<FamilyCreateComplaintView />);

    const description = await screen.findByLabelText(/Mô tả chi tiết sự việc/);
    await waitFor(() =>
      expect(
        (screen.getByLabelText(/Hợp đồng dịch vụ liên quan/) as HTMLSelectElement)
          .value,
      ).toBe(contractId),
    );
    const input = document.getElementById(
      'dispute-evidence-upload',
    ) as HTMLInputElement;
    const six = Array.from(
      { length: 6 },
      (_, i) => new File(['img'], `anh-${i + 1}.png`, { type: 'image/png' }),
    );
    fireEvent.change(input, { target: { files: six } });
    expect(
      screen.getByText(/Chỉ được đính kèm tối đa 5 ảnh\/tệp bằng chứng\./),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { files: six.slice(0, 2) } });
    expect(screen.getByText('2/5')).toBeInTheDocument();

    fireEvent.change(description, {
      target: { value: 'Bác sĩ không đến đúng hẹn và gia đình có 2 ảnh chụp.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phản ánh' }));

    await waitFor(() => {
      expect(reviewsApi.uploadComplaintEvidence).toHaveBeenCalledTimes(2);
      expect(reviewsApi.submitComplaint).toHaveBeenCalledWith(
        expect.objectContaining({
          evidenceKeys: ['k/a1.png', 'k/a2.png'],
        }),
      );
    });
  });
});
