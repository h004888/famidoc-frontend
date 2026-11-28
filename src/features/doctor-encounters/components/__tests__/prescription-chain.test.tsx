import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrescriptionChain, type PrescriptionChainItem } from '../prescription-chain';

describe('PrescriptionChain (Task 11)', () => {
  it('hiển thị chuỗi đơn theo thứ tự mới → cũ qua replaces, kèm nhãn Giữ nguyên/Mới/Đổi liều và danh sách Đã ngừng', () => {
    const oldRx: PrescriptionChainItem = {
      id: 'rx-old',
      prescriptionCode: 'RX-001',
      status: 'ISSUED',
      prescribedDate: '2026-10-27T08:00:00.000Z',
      instructions: 'Uống sau ăn',
      replaces: null,
      replacedBy: { id: 'rx-new', prescriptionCode: 'RX-002' },
      replacementReason: null,
      discontinuedMedications: null,
      details: [
        {
          id: 'd-old-1',
          medicationName: 'Amlodipin',
          strength: '5mg',
          administrationRoute: 'Uống',
          dosage: '1 viên',
          frequency: '1 lần/ngày',
          quantity: 30,
          unit: 'viên',
          durationDays: 30,
          changeType: 'NEW',
        },
        {
          id: 'd-old-2',
          medicationName: 'Paracetamol',
          strength: '500mg',
          administrationRoute: 'Uống',
          dosage: '1 viên',
          frequency: 'Khi sốt',
          quantity: 10,
          unit: 'viên',
          durationDays: 5,
          changeType: 'NEW',
        },
      ],
    };

    const newRx: PrescriptionChainItem = {
      id: 'rx-new',
      prescriptionCode: 'RX-002',
      status: 'ISSUED',
      prescribedDate: '2026-11-27T08:00:00.000Z',
      instructions: 'Tiếp tục duy trì',
      replaces: { id: 'rx-old', prescriptionCode: 'RX-001' },
      replacedBy: null,
      replacementReason: 'Tái khám định kỳ',
      discontinuedMedications: [
        { medicationName: 'Paracetamol 500mg', reason: 'Hết sốt' },
      ],
      details: [
        {
          id: 'd-new-1',
          medicationName: 'Amlodipin',
          strength: '5mg',
          administrationRoute: 'Uống',
          dosage: '1 viên',
          frequency: '1 lần/ngày',
          quantity: 30,
          unit: 'viên',
          durationDays: 30,
          changeType: 'KEEP',
        },
      ],
    };

    render(
      <PrescriptionChain
        prescriptions={[oldRx, newRx]}
        currentPrescriptionId="rx-new"
      />,
    );

    const cards = screen.getAllByTestId('prescription-chain-item');
    expect(cards).toHaveLength(2);
    // Thứ tự mới → cũ
    expect(cards[0].textContent).toContain('RX-002');
    expect(cards[0].textContent).toContain('27/11/2026');
    expect(cards[0].textContent).toContain('30 ngày');
    expect(cards[0].textContent).toContain('Giữ nguyên');
    expect(cards[0].textContent).toContain('Đã ngừng: Paracetamol 500mg – Hết sốt');

    expect(cards[1].textContent).toContain('RX-001');
    expect(cards[1].textContent).toContain('27/10/2026');
  });
});
