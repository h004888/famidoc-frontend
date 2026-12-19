import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminFacilityItem } from '@/lib/api/facilities.api';
import { profileApi } from '@/lib/api/profile.api';
import { FacilityRevisionForm } from '../components/facility-revision-form';

vi.mock('@/lib/api/profile.api', () => ({ profileApi: { submitRevision: vi.fn() } }));
vi.mock('@/lib/api/matching.api', () => ({
  matchingApi: {
    getMatchingOptions: vi.fn().mockResolvedValue({
      areas: [{ city: 'Thành phố Huế', districts: ['Phường Thuận Hóa'] }],
    }),
  },
}));
vi.mock('@/hooks/use-vietqr-banks', () => ({ useVietQrBanks: () => ({ banks: [], isLoading: false }) }));

const facility = {
  id: 'fac-1',
  facilityName: 'Bệnh viện An Sinh',
  address: '123 Giải Phóng, Phường Bạch Mai, Thành phố Hà Nội',
  provinceName: 'Thành phố Hà Nội',
  wardName: 'Phường Bạch Mai',
} as AdminFacilityItem;

describe('FacilityRevisionForm - địa chỉ', () => {
  beforeEach(() => vi.mocked(profileApi.submitRevision).mockReset().mockResolvedValue({} as never));

  it('đổi Tỉnh/Phường gửi kèm cả địa chỉ, và bắt buộc chọn lại Phường', async () => {
    render(<FacilityRevisionForm facility={facility} onSubmitted={vi.fn()} />);
    expect(screen.getByLabelText('Địa chỉ cụ thể (Số nhà, tên đường)')).toHaveValue('123 Giải Phóng');

    await screen.findByRole('option', { name: 'Thành phố Huế' });
    fireEvent.change(screen.getByLabelText('Tỉnh / Thành phố'), { target: { value: 'Thành phố Huế' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu duyệt' }));
    expect(await screen.findByText('Vui lòng chọn Phường/Xã')).toBeInTheDocument();
    expect(profileApi.submitRevision).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Phường / Xã'), { target: { value: 'Phường Thuận Hóa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu duyệt' }));
    const dialog = await screen.findByRole('alertdialog');
    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận gửi duyệt' });
    expect(confirmBtn).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    expect(profileApi.submitRevision).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu duyệt' }));
    const reopenedDialog = await screen.findByRole('alertdialog');
    const checkbox = reopenedDialog.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi duyệt' }));
    await waitFor(() => expect(profileApi.submitRevision).toHaveBeenCalled());
    const form = vi.mocked(profileApi.submitRevision).mock.calls[0][1] as FormData;
    expect(Object.fromEntries(form)).toEqual({
      address: '123 Giải Phóng',
      provinceName: 'Thành phố Huế',
      wardName: 'Phường Thuận Hóa',
    });
  });
});
