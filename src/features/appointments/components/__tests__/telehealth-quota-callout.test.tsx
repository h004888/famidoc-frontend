import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TelehealthQuotaCallout } from '../telehealth-quota-callout';

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe('TelehealthQuotaCallout (X-case 8)', () => {
  it('renders FIXED quota with doctorName, R3 explanation and link to /family/appointments/book-video', () => {
    render(
      <TelehealthQuotaCallout
        videoPolicy="FIXED"
        remainingTelehealth={1}
        totalTelehealth={1}
        doctorName="BS. CKI Lê Quang Minh"
        canBook
      />,
    );

    expect(screen.getByText('1/1 lượt còn lại')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Không tự xếp lịch sẵn — gia đình chủ động đặt khi cần trực tiếp với BS\. CKI Lê Quang Minh/i,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/BS\.\s*BS\./i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Đặt lịch Tư vấn Video/i })).toHaveAttribute(
      'href',
      '/family/appointments/book-video',
    );
  });

  it('renders UNLIMITED policy with "Không giới hạn lượt" and booking link', () => {
    render(
      <TelehealthQuotaCallout
        videoPolicy="UNLIMITED"
        remainingTelehealth={0}
        totalTelehealth={0}
        canBook
      />,
    );

    expect(screen.getByText('Không giới hạn lượt')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Đặt lịch Tư vấn Video/i })).toHaveAttribute(
      'href',
      '/family/appointments/book-video',
    );
  });

  it('renders CONTRACT policy with "Theo hợp đồng" and booking link', () => {
    render(
      <TelehealthQuotaCallout
        videoPolicy="CONTRACT"
        remainingTelehealth={0}
        totalTelehealth={0}
        canBook
      />,
    );

    expect(screen.getByText('Theo hợp đồng')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Đặt lịch Tư vấn Video/i })).toHaveAttribute(
      'href',
      '/family/appointments/book-video',
    );
  });

  it('shows exhausted message and hides booking link when FIXED quota has 0 remaining', () => {
    render(
      <TelehealthQuotaCallout
        videoPolicy="FIXED"
        remainingTelehealth={0}
        totalTelehealth={1}
        canBook
      />,
    );

    expect(screen.getByText('0/1 lượt còn lại')).toBeInTheDocument();
    expect(screen.getByText(/đã sử dụng hết lượt/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Đặt lịch Tư vấn Video/i })).not.toBeInTheDocument();
  });

  it('renders nothing when FIXED policy has totalTelehealth === 0', () => {
    const { container } = render(
      <TelehealthQuotaCallout
        videoPolicy="FIXED"
        remainingTelehealth={0}
        totalTelehealth={0}
        canBook
      />,
    );

    expect(container.firstChild).toBeNull();
  });
});
