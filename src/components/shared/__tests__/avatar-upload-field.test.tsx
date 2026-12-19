import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AvatarUploadField } from '../avatar-upload-field';

describe('AvatarUploadField', () => {
  it('hides native file input visually, preserves id, and shows Vietnamese trigger and status', () => {
    const { container } = render(
      <AvatarUploadField
        id="avatar-immediate-input"
        name="Nguyễn Văn A"
        file={null}
        onSelect={vi.fn()}
      />,
    );

    const input = container.querySelector('#avatar-immediate-input') as HTMLInputElement;
    expect(input).toBeInTheDocument();
    expect(input.type).toBe('file');
    expect(input.className).toContain('sr-only');

    const trigger = screen.getByText('Chọn ảnh');
    expect(trigger.tagName).toBe('LABEL');
    expect(trigger).toHaveAttribute('for', 'avatar-immediate-input');
    expect(screen.getByText('Chưa chọn tệp')).toBeInTheDocument();
  });

  it('displays selected file name in Vietnamese', () => {
    const file = new File(['abc'], 'bac-si.png', { type: 'image/png' });
    render(
      <AvatarUploadField
        id="avatar-custom"
        file={file}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText('Đã chọn: bac-si.png')).toBeInTheDocument();
    expect(screen.queryByText('Chưa chọn tệp')).not.toBeInTheDocument();
  });
});
