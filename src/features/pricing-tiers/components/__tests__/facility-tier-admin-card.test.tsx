import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FacilityTierAdminCard } from '../facility-tier-cards';

describe('FacilityTierAdminCard', () => {
  it('renders read-only tier name, technical level, and immutable badge without interactive controls', () => {
    render(
      <FacilityTierAdminCard
        facilityTierName="Bệnh viện Hạng IV / Trung tâm Y tế"
        technicalLevel="BASIC"
      />,
    );

    expect(screen.getByText('Bệnh viện Hạng IV / Trung tâm Y tế')).toBeInTheDocument();
    expect(screen.getByText('Cấp Cơ bản')).toBeInTheDocument();
    expect(screen.getByText('Cố định từ khi khởi tạo')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows fallback label when tier name is missing', () => {
    render(<FacilityTierAdminCard facilityTierName={null} technicalLevel={null} />);

    expect(screen.getByText('Chưa phân hạng')).toBeInTheDocument();
    expect(screen.queryByText(/Cấp /)).not.toBeInTheDocument();
  });
});
