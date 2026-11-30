import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  inferMedicationType,
  PrescriptionLineEditor,
  type DraftDrugLine,
} from '../prescription-line-editor';

const baseDrug: DraftDrugLine = {
  medicationName: '',
  medicationType: 'SINGLE_INGREDIENT',
  activeIngredient: '',
  strength: '',
  administrationRoute: '',
  dosage: '',
  frequency: '',
  durationDays: '7',
  quantity: '',
  unit: '',
  changeType: 'NEW',
};

describe('inferMedicationType & PrescriptionLineEditor (Task 4)', () => {
  it('inferMedicationType nhận diện đơn thành phần và phối hợp theo dấu , ; +', () => {
    expect(inferMedicationType('Paracetamol')).toBe('SINGLE_INGREDIENT');
    expect(
      inferMedicationType('Paracetamol 325mg, Chlorpheniramine maleate 2mg'),
    ).toBe('COMBINATION');
    expect(inferMedicationType('Ibuprofen 200mg; Paracetamol 500mg')).toBe(
      'COMBINATION',
    );
    expect(inferMedicationType('Amoxicillin + Clavulanic acid')).toBe(
      'COMBINATION',
    );
  });

  it('bỏ ô Loại thuốc, giữ đủ 9 nhãn còn lại và tự suy luận medicationType khi sửa Hoạt chất', () => {
    const onChange = vi.fn();
    render(
      <PrescriptionLineEditor
        index={0}
        drug={baseDrug}
        canRemove={false}
        conflicts={[]}
        onChange={onChange}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText(/Loại thuốc/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Tên thuốc')).toBeInTheDocument();
    expect(screen.getByLabelText('Hoạt chất')).toBeInTheDocument();
    expect(screen.getByLabelText('Hàm lượng')).toBeInTheDocument();
    expect(screen.getByLabelText('Đường dùng')).toBeInTheDocument();
    expect(screen.getByLabelText('Đơn vị')).toBeInTheDocument();
    expect(screen.getByLabelText('Liều mỗi lần')).toBeInTheDocument();
    expect(screen.getByLabelText('Số lần/ngày')).toBeInTheDocument();
    expect(screen.getByLabelText('Số ngày')).toBeInTheDocument();
    expect(screen.getByLabelText('Tổng số lượng')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Hoạt chất'), {
      target: { value: 'Paracetamol 325mg, Chlorpheniramine 2mg' },
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    const updater = onChange.mock.calls[0][0] as (prev: DraftDrugLine) => DraftDrugLine;
    expect(updater(baseDrug).medicationType).toBe('COMBINATION');
  });

  it('căn thẳng hàng 3 ô Liều mỗi lần / Số ngày / Tổng số lượng (whitespace-nowrap) và tách dòng riêng cho Số lần/ngày + chip Sáng/Trưa/Chiều/Tối', () => {
    render(
      <PrescriptionLineEditor
        index={0}
        drug={baseDrug}
        canRemove={false}
        conflicts={[]}
        onChange={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    const dosageLabel = screen.getByText('Liều mỗi lần');
    const daysLabel = screen.getByText('Số ngày');
    const qtyLabel = screen.getByText('Tổng số lượng');
    expect(dosageLabel.className).toContain('whitespace-nowrap');
    expect(daysLabel.className).toContain('whitespace-nowrap');
    expect(qtyLabel.className).toContain('whitespace-nowrap');

    const threeColGrid = qtyLabel.closest('.grid');
    expect(threeColGrid?.className).toContain('sm:grid-cols-3');
    expect(dosageLabel.closest('.grid')).toBe(threeColGrid);
    expect(daysLabel.closest('.grid')).toBe(threeColGrid);

    const freqInput = screen.getByLabelText('Số lần/ngày');
    expect(freqInput.closest('.grid')).not.toBe(threeColGrid);
    expect(screen.getByRole('button', { name: 'Sáng' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trưa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chiều' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tối' })).toBeInTheDocument();
  });
});
