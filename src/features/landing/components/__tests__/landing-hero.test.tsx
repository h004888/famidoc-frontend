import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LandingHero } from '../landing-hero';

describe('UT-CMP-01: LandingHero Component (High-End Concierge Medical)', () => {
  it('renders main heading and badge with consistent uppercase styling', () => {
    render(<LandingHero />);
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toBeInTheDocument();
    expect(heading).toHaveClass('uppercase');
    expect(heading).toHaveTextContent(
      'CHĂM SÓC Y HỌC GIA ĐÌNH TẬN TÂM, CHUẨN Y KHOA TOÀN DIỆN'
    );
    expect(
      screen.getByText('BỘ Y TẾ CẤP PHÉP • BÁC SĨ GIA ĐÌNH TẠI VIỆT NAM')
    ).toBeInTheDocument();
  });

  it('renders call to action link for registering family doctor', () => {
    render(<LandingHero />);
    expect(
      screen.getByRole('link', { name: /Đăng ký Bác sĩ Riêng/i })
    ).toBeInTheDocument();
  });
});
