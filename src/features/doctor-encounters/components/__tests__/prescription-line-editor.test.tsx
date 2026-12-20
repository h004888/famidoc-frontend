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
    expect(screen.getByLabelText('Số lần/ngày')).toHaveAttribute('readonly');
    expect(screen.queryByLabelText('Ghi chú uống thuốc cho bệnh nhân')).not.toBeInTheDocument();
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

  it('khóa ô Số lần/ngày (readOnly), xóa số lượng khi tắt hết chip, cho phép Tự tính lại, validate số âm và khóa thông tin thuốc khi Đổi liều', () => {
    function Harness({ initial }: { initial?: Partial<DraftDrugLine> }) {
      const [drug, setDrug] = React.useState<DraftDrugLine>({
        ...baseDrug,
        dosage: '1 viên',
        durationDays: '7',
        ...initial,
      });
      return (
        <PrescriptionLineEditor
          index={0}
          drug={drug}
          canRemove={false}
          conflicts={[]}
          onChange={(updater) => setDrug((prev) => updater(prev))}
          onRemove={vi.fn()}
        />
      );
    }

    const { unmount } = render(<Harness />);

    const sangBtn = screen.getByRole('button', { name: 'Sáng' });
    const truaBtn = screen.getByRole('button', { name: 'Trưa' });
    const toiBtn = screen.getByRole('button', { name: 'Tối' });
    const freqInput = screen.getByLabelText('Số lần/ngày') as HTMLInputElement;
    const qtyInput = screen.getByLabelText('Tổng số lượng') as HTMLInputElement;

    expect(freqInput).toHaveAttribute('readonly');

    // 1. Bấm Sáng + Tối -> tự tính 14
    fireEvent.click(sangBtn);
    fireEvent.click(toiBtn);
    expect(sangBtn).toHaveAttribute('aria-pressed', 'true');
    expect(toiBtn).toHaveAttribute('aria-pressed', 'true');
    expect(freqInput.value).toBe('2 lần/ngày (Sáng, Tối)');
    expect(qtyInput.value).toBe('14');

    // 2. Bấm thêm Trưa -> tính 21; tắt đi hết chip -> xóa tổng số lượng
    fireEvent.click(truaBtn);
    expect(qtyInput.value).toBe('21');
    fireEvent.click(sangBtn);
    fireEvent.click(truaBtn);
    fireEvent.click(toiBtn);
    expect(freqInput.value).toBe('');
    expect(qtyInput.value).toBe('');

    // 3. Bấm Sáng + Tối (14), sửa tay thành 20 -> hiện nút "Tự tính (14)" -> bấm để quay lại 14
    fireEvent.click(sangBtn);
    fireEvent.click(toiBtn);
    expect(qtyInput.value).toBe('14');
    fireEvent.change(qtyInput, { target: { value: '20' } });
    expect(qtyInput.value).toBe('20');
    fireEvent.click(screen.getByRole('button', { name: 'Tự tính (14)' }));
    expect(qtyInput.value).toBe('14');

    // 4. Sửa tay 99 rồi đổi Số ngày sang 5 -> tự tính và điền lại thành 10
    fireEvent.change(qtyInput, { target: { value: '99' } });
    expect(qtyInput.value).toBe('99');
    fireEvent.change(screen.getByLabelText('Số ngày'), { target: { value: '5' } });
    expect(qtyInput.value).toBe('10');

    // 5. Kiểm tra chặn số âm
    fireEvent.change(screen.getByLabelText('Liều mỗi lần'), { target: { value: '-2 viên' } });
    expect(screen.getByText('Liều mỗi lần không được nhập số âm.')).toBeInTheDocument();

    unmount();

    // 6. Chế độ Đổi liều (DOSE_CHANGED): khóa Tên thuốc/Hoạt chất/Hàm lượng/Đường dùng/Đơn vị, cho sửa số lượng & liều
    render(
      <Harness
        initial={{
          medicationName: 'Amlor',
          activeIngredient: 'Amlodipine',
          strength: '5mg',
          administrationRoute: 'Uống',
          unit: 'viên',
          changeType: 'DOSE_CHANGED',
        }}
      />,
    );
    expect(screen.getByLabelText('Tên thuốc')).toBeDisabled();
    expect(screen.getByLabelText('Hoạt chất')).toBeDisabled();
    expect(screen.getByLabelText('Hàm lượng')).toBeDisabled();
    expect(screen.getByLabelText('Đường dùng')).toBeDisabled();
    expect(screen.getByLabelText('Đơn vị')).toBeDisabled();
    expect(screen.getByLabelText('Liều mỗi lần')).not.toBeDisabled();
    expect(screen.getByLabelText('Số ngày')).not.toBeDisabled();
    expect(screen.getByLabelText('Tổng số lượng')).not.toBeDisabled();
  });

  it('cho phép nhập tay đường dùng cụ thể khi chọn Khác ở select#rx-0-route', () => {
    function Harness() {
      const [drug, setDrug] = React.useState<DraftDrugLine>({ ...baseDrug });
      return (
        <PrescriptionLineEditor
          index={0}
          drug={drug}
          canRemove={false}
          conflicts={[]}
          onChange={(updater) => setDrug((prev) => updater(prev))}
          onRemove={vi.fn()}
        />
      );
    }

    render(<Harness />);
    fireEvent.change(screen.getByLabelText('Đường dùng 1'), {
      target: { value: 'Khác' },
    });
    const customRouteInput = screen.getByPlaceholderText(/Nhập đường dùng/i);
    expect(customRouteInput).toBeInTheDocument();
    fireEvent.change(customRouteInput, { target: { value: 'Khí dung' } });
    expect((customRouteInput as HTMLInputElement).value).toBe('Khí dung');
  });

  it('hiển thị dấu * cho tất cả trường bắt buộc khi showRequiredMarks=true và gọi onFieldBlur / hiển thị fieldErrors', () => {
    const onFieldBlur = vi.fn();
    render(
      <PrescriptionLineEditor
        index={0}
        drug={{ ...baseDrug, medicationType: 'SINGLE_INGREDIENT' }}
        canRemove={false}
        conflicts={[]}
        showRequiredMarks
        fieldErrors={{
          strength: 'Vui lòng nhập hàm lượng.',
          unit: 'Vui lòng nhập đơn vị.',
          dosage: 'Vui lòng nhập liều mỗi lần.',
          durationDays: 'Vui lòng nhập số ngày.',
          quantity: 'Vui lòng nhập tổng số lượng.',
          frequency: 'Vui lòng chọn ít nhất 1 buổi dùng thuốc.',
          activeIngredient: 'Vui lòng nhập hoạt chất (INN).',
        }}
        onFieldBlur={onFieldBlur}
        onChange={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    const requiredLabels = [
      'Tên thuốc',
      'Hoạt chất',
      'Hàm lượng',
      'Đường dùng',
      'Đơn vị',
      'Liều mỗi lần',
      'Số ngày',
      'Tổng số lượng',
      'Số lần/ngày',
    ];
    for (const label of requiredLabels) {
      const labelEl = screen.getByText(label);
      expect(labelEl.parentElement).toHaveTextContent('*');
    }

    expect(screen.getByText('Vui lòng nhập hàm lượng.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập đơn vị.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập liều mỗi lần.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập số ngày.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập tổng số lượng.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng chọn ít nhất 1 buổi dùng thuốc.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập hoạt chất (INN).')).toBeInTheDocument();

    fireEvent.blur(screen.getByLabelText('Hoạt chất'));
    fireEvent.blur(screen.getByLabelText('Hàm lượng'));
    fireEvent.blur(screen.getByLabelText('Đơn vị'));
    fireEvent.blur(screen.getByLabelText('Liều mỗi lần'));
    fireEvent.blur(screen.getByLabelText('Số ngày'));
    fireEvent.blur(screen.getByLabelText('Tổng số lượng'));

    expect(onFieldBlur).toHaveBeenCalledWith('activeIngredient');
    expect(onFieldBlur).toHaveBeenCalledWith('strength');
    expect(onFieldBlur).toHaveBeenCalledWith('unit');
    expect(onFieldBlur).toHaveBeenCalledWith('dosage');
    expect(onFieldBlur).toHaveBeenCalledWith('durationDays');
    expect(onFieldBlur).toHaveBeenCalledWith('quantity');
  });

  it('không gắn dấu * ở Hoạt chất khi medicationType là COMBINATION', () => {
    render(
      <PrescriptionLineEditor
        index={0}
        drug={{ ...baseDrug, medicationType: 'COMBINATION' }}
        canRemove={false}
        conflicts={[]}
        showRequiredMarks
        onChange={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    const ingredientLabel = screen.getByText('Hoạt chất');
    expect(ingredientLabel.parentElement).not.toHaveTextContent('*');
  });
});
