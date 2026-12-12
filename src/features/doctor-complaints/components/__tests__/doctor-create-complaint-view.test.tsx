import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contractsApi, reviewsApi } from '@/lib/api';
import { DoctorCreateComplaintView } from '../doctor-create-complaint-view';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
  usePathname: () => '/doctor/complaints/new',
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

describe('DoctorCreateComplaintView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(contractsApi.getMedicalContracts).mockResolvedValue([
      { id: 'contract-1', status: 'ACTIVE', contractNumber: 'HD-1' },
    ] as never);
  });

  it('gửi phản ánh hộ gia đình ở trang riêng rồi quay về danh sách', async () => {
    vi.mocked(reviewsApi.submitComplaint).mockResolvedValue({} as never);
    render(<DoctorCreateComplaintView />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const description = await screen.findByLabelText(/Mô tả chi tiết sự việc/);
    await waitFor(() =>
      expect(
        (screen.getByLabelText(/Hợp đồng \/ Hộ gia đình liên quan/) as HTMLSelectElement)
          .value,
      ).toBe('contract-1'),
    );

    fireEvent.change(description, { target: { value: 'ngắn' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phản ánh' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Mô tả sự việc phải từ 10 đến 4.000 ký tự.',
    );

    fireEvent.change(description, {
      target: {
        value: 'Gia đình không mở cửa và không nghe máy dù đã xác nhận lịch khám trước đó.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phản ánh' }));

    await waitFor(() => {
      expect(reviewsApi.submitComplaint).toHaveBeenCalledWith({
        contractId: 'contract-1',
        category: 'FAMILY_UNCOOPERATIVE',
        description:
          'Gia đình không mở cửa và không nghe máy dù đã xác nhận lịch khám trước đó.',
      });
    });
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/doctor/complaints'));
  });
});
