import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { profileApi, type ProfileRevisionDto } from '@/lib/api/profile.api';
import {
  DoctorBasicProfilePanel,
  FacilityBasicProfilePanel,
} from '../components/basic-profile-panels';
import { FacilityRevisionForm } from '../components/facility-revision-form';
import { OwnRevisionSection } from '../components/own-revision-section';

const updateAvatar = vi.fn();
vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({ updateAvatar }),
}));
vi.mock('@/hooks/use-vietqr-banks', () => ({
  useVietQrBanks: () => ({ banks: [], isLoading: false }),
}));
vi.mock('@/lib/api/profile.api', () => ({
  profileApi: {
    uploadAvatar: vi.fn(),
    updateDoctorBasic: vi.fn(),
    updateFacilityBasic: vi.fn(),
    getCurrentRevision: vi.fn(),
    cancelRevision: vi.fn(),
    submitRevision: vi.fn(),
    fetchFileBlobUrl: vi.fn(),
  },
}));

const revision = (patch: Partial<ProfileRevisionDto> = {}): ProfileRevisionDto => ({
  id: 'rev-1',
  subjectType: 'DOCTOR',
  subjectId: 'doc-1',
  subjectName: 'BS. An',
  status: 'PENDING_FACILITY_REVIEW',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  changes: [
    { field: 'academicTitle', label: 'Học hàm / học vị', currentValue: 'BS.CKI', proposedValue: 'BS.CKII' },
  ],
  ...patch,
});

describe('Thông tin cơ bản', () => {
  beforeEach(() => vi.clearAllMocks());

  it('bác sĩ chỉ lưu giới thiệu ngay, không còn ô kinh nghiệm ở thông tin cơ bản', async () => {
    vi.mocked(profileApi.updateDoctorBasic).mockResolvedValue({});
    const onChanged = vi.fn();
    render(<DoctorBasicProfilePanel doctorName="BS. An" bio="cũ" onChanged={onChanged} />);

    expect(screen.queryByLabelText('Số năm kinh nghiệm')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Giới thiệu'), { target: { value: 'Giới thiệu mới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin cơ bản' }));

    await waitFor(() =>
      expect(profileApi.updateDoctorBasic).toHaveBeenCalledWith({ bio: 'Giới thiệu mới' }),
    );
    expect(onChanged).toHaveBeenCalled();
  });

  it('đổi ảnh tải lên ngay và cập nhật ảnh trong phiên', async () => {
    vi.mocked(profileApi.uploadAvatar).mockResolvedValue({ avatarUrl: 'card', avatarThumbUrl: 'thumb' });
    render(<DoctorBasicProfilePanel doctorName="BS. An" />);

    fireEvent.change(screen.getByLabelText(/Ảnh đại diện/), {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    });

    await waitFor(() => expect(updateAvatar).toHaveBeenCalledWith('thumb'));
  });

  it('CSYT lưu hotline, email và hiện lỗi 422 đúng ô', async () => {
    vi.mocked(profileApi.updateFacilityBasic).mockRejectedValue({
      details: { error: { invalidParams: [{ field: 'hotline', message: 'Hotline không hợp lệ.' }] } },
    });
    render(<FacilityBasicProfilePanel facilityName="BV An" hotline="0901234567" contactEmail="a@bv.vn" />);

    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin cơ bản' }));

    expect(await screen.findByText('Hotline không hợp lệ.')).toBeInTheDocument();
    expect(profileApi.updateFacilityBasic).toHaveBeenCalledWith({ hotline: '0901234567', contactEmail: 'a@bv.vn' });
  });
});

describe('Yêu cầu chỉnh sửa hồ sơ', () => {
  beforeEach(() => vi.clearAllMocks());

  const renderSection = () =>
    render(
      <OwnRevisionSection owner="doctors" description="mô tả" renderForm={() => <p>FORM</p>} />,
    );

  it('mở form khi chưa có bản chờ duyệt', async () => {
    vi.mocked(profileApi.getCurrentRevision).mockResolvedValue(null);
    renderSection();

    fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu chỉnh sửa' }));

    expect(screen.getByText('FORM')).toBeInTheDocument();
  });

  it('bản đang chờ: hiện so sánh, ẩn nút gửi mới và cho rút lại', async () => {
    vi.mocked(profileApi.getCurrentRevision).mockResolvedValue(revision());
    vi.mocked(profileApi.cancelRevision).mockResolvedValue(revision({ status: 'CANCELLED' }));
    renderSection();

    expect(await screen.findByText('BS.CKII')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yêu cầu chỉnh sửa' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rút lại' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(dialog.querySelector('button:last-of-type') as HTMLButtonElement);

    expect(await screen.findByText('Đã hủy')).toBeInTheDocument();
    expect(profileApi.cancelRevision).toHaveBeenCalledWith('doctors', 'rev-1');
  });

  it('sau cấp 1 không còn nút rút; bị từ chối thì hiện lý do', async () => {
    vi.mocked(profileApi.getCurrentRevision).mockResolvedValue(
      revision({ status: 'PENDING_ADMIN_REVIEW' }),
    );
    const view = renderSection();
    await screen.findByText('Chờ Admin duyệt');
    expect(screen.queryByRole('button', { name: 'Rút lại' })).not.toBeInTheDocument();
    view.unmount();

    vi.mocked(profileApi.getCurrentRevision).mockResolvedValue(
      revision({ status: 'REJECTED', rejectionReason: 'Ảnh mờ' }),
    );
    renderSection();
    expect(await screen.findByText(/Lý do từ chối: Ảnh mờ/)).toBeInTheDocument();
  });

  it('form CSYT chỉ gửi trường đã đổi', async () => {
    vi.mocked(profileApi.submitRevision).mockResolvedValue(revision());
    const onSubmitted = vi.fn();
    render(
      <FacilityRevisionForm
        onSubmitted={onSubmitted}
        facility={
          {
            id: 'fac-1',
            facilityName: 'Bệnh viện An Sinh',
            representativeName: 'Nguyễn Văn Tuấn',
            phone: '0901888999',
            address: '123 Giải Phóng, Hà Nội',
            bankAccount: '0011000111',
          } as any
        }
      />,
    );

    fireEvent.change(screen.getByLabelText('Số tài khoản ngân hàng'), { target: { value: '2222333344' } });
    expect(screen.queryByLabelText('Mã số thuế')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu duyệt' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(dialog.querySelector('input[type="checkbox"]') as HTMLInputElement);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi duyệt' }));

    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    const [owner, form] = vi.mocked(profileApi.submitRevision).mock.calls[0];
    expect(owner).toBe('facilities');
    expect([...(form as FormData).keys()]).toEqual(['bankAccountNumber']);
  });
});
