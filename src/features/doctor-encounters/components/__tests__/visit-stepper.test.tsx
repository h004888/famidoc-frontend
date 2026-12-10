import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VisitStepper } from '../visit-stepper';

describe('VisitStepper', () => {
  it('hiển thị 4 bước đúng thứ tự (không còn Bắt đầu buổi), đánh dấu bước trước ✓, bước hiện tại aria-current=step, và nút Tiếp tục gọi onContinue', () => {
    const onContinue = vi.fn();
    render(<VisitStepper current="prescription" onContinue={onContinue} />);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent('Khám từng thành viên');
    expect(items[0]).toHaveTextContent('✓');
    expect(items[1]).toHaveTextContent('Kê đơn');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[2]).toHaveTextContent('Chốt hồ sơ');
    expect(items[3]).toHaveTextContent('Hoàn tất ca');

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
