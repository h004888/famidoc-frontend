import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPricingPolicyView } from '../admin-pricing-policy-view';
import { pricingPolicyApi } from '@/lib/api';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/api/catalogs.api', () => ({
  catalogsApi: {
    getCatalogs: vi.fn().mockResolvedValue({ facilityTiers: [] }),
  },
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    pricingPolicyApi: {
      ...actual.pricingPolicyApi,
      getAdmin: vi.fn(),
      publish: vi.fn(),
      getAdminOptions: vi.fn(),
    },
  };
});

const zero = { homeVisitVnd: 0, videoVnd: 0 };
const policy = {
  version: 2,
  facilityTierSurcharges: {
    STANDARD_CLINIC: zero,
    PREMIUM_PRIVATE: { homeVisitVnd: 50000, videoVnd: 20000 },
    PROVINCIAL: { homeVisitVnd: 100000, videoVnd: 30000 },
    CENTRAL: { homeVisitVnd: 200000, videoVnd: 60000 },
  },
  doctorGroupSurcharges: {
    BASIC: zero,
    GROUP_1: { homeVisitVnd: 50000, videoVnd: 20000 },
    GROUP_2: { homeVisitVnd: 100000, videoVnd: 40000 },
    GROUP_3: { homeVisitVnd: 200000, videoVnd: 80000 },
  },
  note: 'Bản đầu',
  createdAt: '2026-12-01T00:00:00.000Z',
};

const dbOptions = {
  facilityTiers: [
    {
      tier: 'CENTRAL' as const,
      label: 'CSYT tuyến trung ương',
      items: ['Bệnh viện Hạng Đặc biệt', 'Bệnh viện Hạng I'],
    },
    {
      tier: 'PROVINCIAL' as const,
      label: 'CSYT tuyến tỉnh/huyện',
      items: ['Bệnh viện Hạng II', 'Bệnh viện Hạng III'],
    },
    {
      tier: 'STANDARD_CLINIC' as const,
      label: 'Phòng khám thông thường',
      items: [
        'Bệnh viện Hạng IV / Trung tâm Y tế',
        'Phòng khám đa khoa / chuyên khoa tiêu chuẩn',
        'Trạm Y tế xã / phường / thị trấn',
      ],
    },
    {
      tier: 'PREMIUM_PRIVATE' as const,
      label: 'Phòng khám tư nhân cao cấp',
      items: ['Bệnh viện / Phòng khám tư nhân cao cấp'],
    },
  ],
  doctorGroups: [
    { group: 'BASIC' as const, label: 'Bác sĩ đa khoa (BS)' },
    { group: 'GROUP_1' as const, label: 'ThS / CKI / BS nội trú' },
    { group: 'GROUP_2' as const, label: 'CKII / Tiến sĩ' },
    { group: 'GROUP_3' as const, label: 'PGS / GS' },
  ],
};

describe('AdminPricingPolicyView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(pricingPolicyApi.getAdmin).mockResolvedValue({ active: policy, history: [policy] });
    vi.mocked(pricingPolicyApi.getAdminOptions).mockResolvedValue(dbOptions);
  });

  it('hiển thị phiên bản hiện hành và ví dụ mức cao nhất, không còn card phụ', async () => {
    render(<AdminPricingPolicyView />);
    expect(await screen.findByText('Đang áp dụng: phiên bản 2')).toBeInTheDocument();
    expect(screen.queryByText(/Ví dụ mức cao nhất/)).toBeNull();
    expect(screen.queryByText('CSYT chờ xác nhận hạng')).toBeNull();
    expect(screen.queryByText('Lịch sử phiên bản')).toBeNull();
  });

  it('lưu phiên bản mới với số đã nhập', async () => {
    vi.mocked(pricingPolicyApi.publish).mockResolvedValue({ ...policy, version: 3 });
    render(<AdminPricingPolicyView />);
    const input = await screen.findByLabelText('CSYT tuyến trung ương – phụ thu mỗi lượt khám tại nhà');
    fireEvent.change(input, { target: { value: '250.000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản mới' }));
    await waitFor(() => {
      expect(pricingPolicyApi.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          facilityTierSurcharges: expect.objectContaining({
            CENTRAL: { homeVisitVnd: 250000, videoVnd: 60000 },
          }),
        }),
      );
    });
  });

  it('mở khóa dòng mức cơ bản, cho phép sửa và lưu giá > 0 đ kèm cảnh báo vàng nếu không còn dòng 0 đ', async () => {
    vi.mocked(pricingPolicyApi.publish).mockResolvedValue({ ...policy, version: 3 });
    render(<AdminPricingPolicyView />);
    const baseHome = await screen.findByLabelText(
      'Phòng khám thông thường – phụ thu mỗi lượt khám tại nhà',
    );
    expect(baseHome).toBeEnabled();
    expect(baseHome).toHaveValue('0');
    const baseVideo = screen.getByLabelText(
      'Bác sĩ đa khoa (BS) – phụ thu mỗi lượt tư vấn video',
    );
    expect(baseVideo).toBeEnabled();
    expect(baseVideo).toHaveValue('0');

    fireEvent.change(baseHome, { target: { value: '30.000' } });
    fireEvent.change(baseVideo, { target: { value: '20.000' } });
    expect(
      screen.getByText(/Không có hạng CSYT nào ở mức 0 đ/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Không có nhóm bác sĩ nào ở mức 0 đ/),
    ).toBeInTheDocument();
    const saveBtn = screen.getByRole('button', { name: 'Lưu phiên bản mới' });
    expect(saveBtn).toBeEnabled();
    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(pricingPolicyApi.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          facilityTierSurcharges: expect.objectContaining({
            STANDARD_CLINIC: { homeVisitVnd: 30000, videoVnd: 0 },
          }),
          doctorGroupSurcharges: expect.objectContaining({
            BASIC: { homeVisitVnd: 0, videoVnd: 20000 },
          }),
        }),
      );
    });
  });

  it('hiện lỗi inline và chặn lưu khi nhập 1.234 (không là bội số 1.000)', async () => {
    render(<AdminPricingPolicyView />);
    const input = await screen.findByLabelText(
      'CSYT tuyến trung ương – phụ thu mỗi lượt khám tại nhà',
    );
    fireEvent.change(input, { target: { value: '1234' } });
    expect(screen.getByText('Phụ thu phải là bội số của 1.000 đ.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu phiên bản mới' })).toBeDisabled();
  });

  it('hiện lỗi bắt buộc nhập khi xoá trắng ô', async () => {
    render(<AdminPricingPolicyView />);
    const input = await screen.findByLabelText(
      'CKII / Tiến sĩ – phụ thu mỗi lượt tư vấn video',
    );
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.getByText('Bắt buộc nhập phụ thu.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu phiên bản mới' })).toBeDisabled();
  });

  it('cảnh báo vàng khi phụ thu PGS/GS thấp hơn CKII/Tiến sĩ nhưng vẫn cho lưu', async () => {
    render(<AdminPricingPolicyView />);
    const input = await screen.findByLabelText(
      'PGS / GS – phụ thu mỗi lượt khám tại nhà',
    );
    fireEvent.change(input, { target: { value: '10.000' } });
    expect(screen.getByText(/PGS \/ GS đang thấp hơn/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu phiên bản mới' })).toBeEnabled();
  });

  it('chặn lưu khi nhập số âm hoặc không hợp lệ', async () => {
    render(<AdminPricingPolicyView />);
    const input = await screen.findByLabelText('PGS / GS – phụ thu mỗi lượt tư vấn video');
    fireEvent.change(input, { target: { value: '-5' } });
    expect(screen.getByRole('button', { name: 'Lưu phiên bản mới' })).toBeDisabled();
  });

  it('render hạng CSYT và nhãn trình độ bác sĩ lấy từ DB options', async () => {
    render(<AdminPricingPolicyView />);
    expect(
      await screen.findByText('Bệnh viện Hạng Đặc biệt · Bệnh viện Hạng I'),
    ).toBeInTheDocument();
    expect(screen.getByText('ThS / CKI / BS nội trú')).toBeInTheDocument();
    expect(screen.getByText(/Trạm Y tế xã \/ phường \/ thị trấn/)).toBeInTheDocument();
  });

  it('fallback về danh mục hardcode khi API options lỗi', async () => {
    vi.mocked(pricingPolicyApi.getAdminOptions).mockRejectedValueOnce(
      new Error('options failed'),
    );
    render(<AdminPricingPolicyView />);
    expect(await screen.findByText('BSNT / ThS / CKI')).toBeInTheDocument();
  });
});
