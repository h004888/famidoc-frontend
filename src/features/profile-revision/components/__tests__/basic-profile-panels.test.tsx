import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  DoctorBasicProfilePanel,
  FacilityBasicProfilePanel,
} from '../basic-profile-panels';

vi.mock('@/components/shared/avatar-upload-field', () => ({
  ImmediateAvatarUpload: ({ name }: { name: string }) => (
    <div data-testid="mock-avatar-upload">{name}</div>
  ),
}));

describe('Basic profile panels headings', () => {
  it('renders "Thông tin hiển thị trên giao diện khách hàng" for FacilityBasicProfilePanel', () => {
    render(
      <FacilityBasicProfilePanel
        facilityName="Bệnh viện An Sinh"
        hotline="19001234"
        contactEmail="contact@ansinh.vn"
      />,
    );

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'Thông tin hiển thị trên giao diện khách hàng',
      }),
    ).toBeInTheDocument();
  });

  it('keeps "Thông tin cơ bản" for DoctorBasicProfilePanel', () => {
    render(
      <DoctorBasicProfilePanel
        doctorName="BS. Nguyễn Văn A"
        bio="Bác sĩ gia đình"
      />,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Thông tin cơ bản' }),
    ).toBeInTheDocument();
  });
});
