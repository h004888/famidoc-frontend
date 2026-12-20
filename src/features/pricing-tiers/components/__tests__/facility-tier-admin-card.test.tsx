import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FacilityTierAdminCard } from '../facility-tier-cards';

describe('FacilityTierAdminCard', () => {
  it('allows admin to change facility tier when tierOptions and onChangeTier are provided', async () => {
    const onChangeTier = vi.fn().mockResolvedValue(undefined);
    render(
      <FacilityTierAdminCard
        facilityTierName="Bệnh viện Hạng IV / Trung tâm Y tế"
        technicalLevel="BASIC"
        selectedTierId="tier-1"
        tierOptions={[
          { id: 'tier-1', nameVi: 'Bệnh viện Hạng IV / Trung tâm Y tế' },
          { id: 'tier-2', nameVi: 'Bệnh viện tuyến TW' },
        ]}
        onChangeTier={onChangeTier}
      />,
    );

    expect(screen.getByText('Bệnh viện Hạng IV / Trung tâm Y tế')).toBeInTheDocument();
    expect(screen.getByText('Cấp Cơ bản')).toBeInTheDocument();
    expect(screen.queryByText('Cố định từ khi khởi tạo')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Đổi phân hạng/i }));
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'tier-2' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lưu$/i }));

    await waitFor(() => {
      expect(onChangeTier).toHaveBeenCalledWith('tier-2');
    });
  });

  it('shows fallback label and read-only view when onChangeTier is omitted', () => {
    render(<FacilityTierAdminCard facilityTierName={null} technicalLevel={null} />);

    expect(screen.getByText('Chưa phân hạng')).toBeInTheDocument();
    expect(screen.queryByText(/Cấp /)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đổi phân hạng/i })).not.toBeInTheDocument();
  });
});
