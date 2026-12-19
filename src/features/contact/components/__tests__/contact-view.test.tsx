import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ContactView } from '../contact-view';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/features/landing', () => ({
  LandingHeader: () => <header data-testid="landing-header" />,
  LandingFooter: () => <footer data-testid="landing-footer" />,
}));

describe('ContactView', () => {
  it('omits hardcoded office addresses and Google Maps iframe while retaining email, hotline, and consultation form', () => {
    const { container } = render(<ContactView />);

    expect(screen.queryByText(/72 Lê Thánh Tôn/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/49 Hai Bà Trưng/i)).not.toBeInTheDocument();
    expect(container.querySelector('iframe')).toBeNull();

    expect(screen.getByText('hotro@famidoc.vn')).toBeInTheDocument();
    expect(screen.getByText('1900 8821 (Toàn quốc)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gửi Yêu Cầu Tư Vấn/i })).toBeInTheDocument();
  });
});
