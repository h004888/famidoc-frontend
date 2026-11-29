import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VisitStepper } from '../visit-stepper';

describe('VisitStepper', () => {
  it('hiển thị 5 bước đúng thứ tự, đánh dấu bước trước ✓, bước hiện tại aria-current=step, và nút Tiếp tục gọi onContinue', () => {
    const onContinue = vi.fn();
    render(<VisitStepper current="exam" onContinue={onContinue} />);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(items[0]).toHaveTextContent('Bắt đầu buổi');
    expect(items[0]).toHaveTextContent('✓');
    expect(items[1]).toHaveTextContent('Khám từng thành viên');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[2]).toHaveTextContent('Kê đơn');
    expect(items[3]).toHaveTextContent('Chốt hồ sơ');
    expect(items[4]).toHaveTextContent('Hoàn tất ca');

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
