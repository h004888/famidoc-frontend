import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LandingHero } from '../landing-hero';

describe('UT-CMP-01: LandingHero Component (High-End Concierge Medical)', () => {
  it('renders main heading and badge with consistent legible styling', () => {
    render(<LandingHero />);
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toBeInTheDocument();
    expect(heading).not.toHaveClass('uppercase');
    expect(heading).toHaveTextContent(
      'Chăm Sóc Y Học Gia Đình Tận Tâm, Chuẩn Y Khoa Toàn Diện'
    );
    expect(
      screen.getByText('CƠ SỞ Y TẾ ĐƯỢC BỘ Y TẾ CẤP PHÉP • BÁC SĨ GIA ĐÌNH')
    ).toBeInTheDocument();
  });

  it('renders call to action link for registering family doctor', () => {
    render(<LandingHero />);
    expect(
      screen.getByRole('link', { name: /Đăng ký Bác sĩ Riêng/i })
    ).toBeInTheDocument();
  });
});
