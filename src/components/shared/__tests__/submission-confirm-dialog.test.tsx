import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SubmissionConfirmDialog } from '../submission-confirm-dialog';

describe('SubmissionConfirmDialog', () => {
  const baseProps = {
    open: true,
    onOpenChange: vi.fn(),
    title: 'Xác nhận gửi hồ sơ pháp lý',
    description: 'Vui lòng kiểm tra lại thông tin trước khi gửi.',
    warningText: 'Hồ sơ sẽ bị khóa chỉnh sửa trong lúc chờ Quản trị viên duyệt.',
    summaryItems: [
      { label: 'Tên cơ sở y tế', value: 'Phòng khám Đa khoa A' },
      { label: 'Giấy phép hoạt động', value: '2 tệp' },
    ],
    attestationLabel: 'Tôi xác nhận thông tin và giấy phép đính kèm là chính xác.',
    onConfirm: vi.fn(),
  };

  it('disables confirm until attestation checkbox is checked and triggers onConfirm when checked', () => {
    const onConfirm = vi.fn();
    render(<SubmissionConfirmDialog {...baseProps} onConfirm={onConfirm} />);

    expect(screen.getByText('Phòng khám Đa khoa A')).toBeInTheDocument();
    expect(screen.getByText('2 tệp')).toBeInTheDocument();
    expect(
      screen.getByText('Hồ sơ sẽ bị khóa chỉnh sửa trong lúc chờ Quản trị viên duyệt.'),
    ).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận gửi' });
    const checkbox = screen.getByRole('checkbox');

    expect(checkbox).not.toBeChecked();
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(confirmBtn).toBeEnabled();

    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('resets attestation checkbox when reopened and calls onOpenChange(false) on cancel', () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <SubmissionConfirmDialog {...baseProps} onOpenChange={onOpenChange} />,
    );

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    rerender(<SubmissionConfirmDialog {...baseProps} open={false} onOpenChange={onOpenChange} />);
    rerender(<SubmissionConfirmDialog {...baseProps} open={true} onOpenChange={onOpenChange} />);

    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Xác nhận gửi' })).toBeDisabled();
  });
});
