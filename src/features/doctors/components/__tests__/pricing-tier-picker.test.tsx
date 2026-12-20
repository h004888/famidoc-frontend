import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PricingTierPicker } from '../pricing-tier-picker';
import { DoctorTierBadges } from '../doctor-tier-badges';
import type { PublicPricingPolicy } from '@/lib/api/pricing-policy.api';

const policy: PublicPricingPolicy = {
  version: 1,
  facilityTiers: [
    { tier: 'STANDARD_CLINIC', label: 'Phòng khám thông thường', homeVisitVnd: 0, videoVnd: 0 },
    { tier: 'PREMIUM_PRIVATE', label: 'Tư nhân cao cấp', homeVisitVnd: 150000, videoVnd: 50000 },
    { tier: 'PROVINCIAL', label: 'Tuyến tỉnh/huyện', homeVisitVnd: 100000, videoVnd: 30000 },
    { tier: 'CENTRAL', label: 'Tuyến trung ương', homeVisitVnd: 200000, videoVnd: 60000 },
  ],
  doctorGroups: [
    { group: 'BASIC', label: 'BS', homeVisitVnd: 0, videoVnd: 0 },
    { group: 'GROUP_1', label: 'ThS/CKI', homeVisitVnd: 50000, videoVnd: 20000 },
    { group: 'GROUP_2', label: 'CKII/TS', homeVisitVnd: 100000, videoVnd: 40000 },
    { group: 'GROUP_3', label: 'PGS/GS', homeVisitVnd: 200000, videoVnd: 80000 },
  ],
};

function renderPicker(overrides: Partial<React.ComponentProps<typeof PricingTierPicker>> = {}) {
  return render(
    <PricingTierPicker
      policy={policy}
      facilityTier="CENTRAL"
      doctorGroup="GROUP_2"
      onFacilityTierChange={vi.fn()}
      onDoctorGroupChange={vi.fn()}
      homeVisits={3}
      videoVisits={20}
      {...overrides}
    />
  );
}

describe('PricingTierPicker', () => {
  it('không khẳng định "Mức cơ bản/không phụ thu" khi chưa tải được bảng giá', () => {
    renderPicker({ policy: null, facilityTier: 'STANDARD_CLINIC', doctorGroup: 'BASIC' });

    const estimate = screen.getByTestId('pricing-tier-estimate');
    expect(estimate).toHaveTextContent('Chưa tải được bảng giá');
    expect(estimate).not.toHaveTextContent(/Mức cơ bản/);
    expect(estimate).not.toHaveTextContent(/không phụ thu ngoài giá gói/i);
  });

  it('ước tính phụ thu theo hạng đã chọn khi có bảng giá', () => {
    renderPicker();

    // 3 lượt nhà × (200.000 + 100.000) + 20 lượt video × (60.000 + 40.000)
    expect(screen.getByTestId('pricing-tier-estimate')).toHaveTextContent('2.900.000đ');
  });

  it('không nhân lượt telehealth cho ước tính video khi gói có videoQuotaPolicy=CONTRACT', () => {
    renderPicker({ videoQuotaPolicy: 'CONTRACT' });

    const estimate = screen.getByTestId('pricing-tier-estimate');
    expect(estimate).toHaveTextContent('900.000đ');
    expect(estimate).not.toHaveTextContent(/lượt video/);
  });

  it('hiển thị số bác sĩ sẵn sàng và disable hạng có 0 bác sĩ khi truyền tierAvailability', () => {
    renderPicker({
      facilityTier: 'STANDARD_CLINIC',
      doctorGroup: 'BASIC',
      tierAvailability: {
        facilityTiers: {
          STANDARD_CLINIC: 129,
          PREMIUM_PRIVATE: 0,
          PROVINCIAL: 1,
          CENTRAL: 4,
        },
        doctorGroups: {
          BASIC: 100,
          GROUP_1: 20,
          GROUP_2: 14,
          GROUP_3: 0,
        },
      },
    });

    expect(screen.getByText('129 bác sĩ sẵn sàng')).toBeInTheDocument();
    expect(screen.getAllByText('Tạm hết bác sĩ nhận mới')).toHaveLength(2);

    const premiumRadio = screen.getByDisplayValue('PREMIUM_PRIVATE') as HTMLInputElement;
    const group3Radio = screen.getByDisplayValue('GROUP_3') as HTMLInputElement;
    expect(premiumRadio.disabled).toBe(true);
    expect(group3Radio.disabled).toBe(true);
  });

  it('hiển thị tổng chi phí dự kiến khi truyền packageTotalBaseVnd', () => {
    renderPicker({ packageTotalBaseVnd: 6000000 });

    const estimate = screen.getByTestId('pricing-tier-estimate');
    // 6.000.000 + 2.900.000 = 8.900.000đ
    expect(estimate).toHaveTextContent('8.900.000đ');
    expect(estimate).toHaveTextContent('2.900.000đ');
  });

  it('hiển thị phụ thu cộng thêm và không gắn hint "Mức cơ bản" khi STANDARD_CLINIC/BASIC có phụ thu > 0 đ', () => {
    const nonZeroBasePolicy: PublicPricingPolicy = {
      ...policy,
      facilityTiers: [
        { tier: 'STANDARD_CLINIC', label: 'Phòng khám thông thường', isBase: true, homeVisitVnd: 30000, videoVnd: 0 },
        ...policy.facilityTiers.slice(1),
      ],
      doctorGroups: [
        { group: 'BASIC', label: 'BS', isBase: true, homeVisitVnd: 0, videoVnd: 20000 },
        ...policy.doctorGroups.slice(1),
      ],
    };
    renderPicker({
      policy: nonZeroBasePolicy,
      facilityTier: 'STANDARD_CLINIC',
      doctorGroup: 'BASIC',
      homeVisits: 2,
      videoVisits: 5,
      packageTotalBaseVnd: 1000000,
    });
    const estimate = screen.getByTestId('pricing-tier-estimate');
    // 2 * 30.000 + 5 * 20.000 = 160.000đ -> tổng 1.160.000đ
    expect(estimate).toHaveTextContent('1.160.000đ');
    expect(estimate).toHaveTextContent('160.000đ');
    expect(estimate).not.toHaveTextContent(/không phụ thu hạng/i);
    expect(screen.queryByText('Mức cơ bản')).toBeNull();
  });

  it('DoctorTierBadges không hiển thị "Không phụ thu hạng" khi STANDARD_CLINIC/BASIC có phụ thu video > 0 đ', () => {
    const videoOnlyPolicy: PublicPricingPolicy = {
      ...policy,
      doctorGroups: [
        { group: 'BASIC', label: 'BS', isBase: true, homeVisitVnd: 0, videoVnd: 20000 },
        ...policy.doctorGroups.slice(1),
      ],
    };
    render(
      <DoctorTierBadges
        facilityTier="STANDARD_CLINIC"
        doctorGroup="BASIC"
        policy={videoOnlyPolicy}
        showStandardBadge
      />,
    );
    expect(screen.queryByText(/Không phụ thu hạng/)).toBeNull();
    expect(screen.getByText(/\+20\.000đ\/lượt video/)).toBeInTheDocument();
  });
});
