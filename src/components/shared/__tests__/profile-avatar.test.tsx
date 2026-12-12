import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProfileAvatar } from '@/components/shared/profile-avatar';
import { imageFallback } from '@/lib/utils/image-fallback';

describe('ảnh đại diện', () => {
  it('portal: chưa tải được ảnh thì hiện chữ viết tắt', () => {
    render(<ProfileAvatar src={null} name="Nguyễn Văn An" />);
    expect(screen.getByText('VA')).toBeInTheDocument();
  });

  it('public: ảnh lỗi thì đổi sang ảnh local đúng một lần', () => {
    render(<img alt="bs" src="/broken.jpg" onError={imageFallback('/images/x.jpg')} />);
    const image = screen.getByAltText('bs');
    fireEvent.error(image);
    fireEvent.error(image);
    expect(image).toHaveAttribute('src', '/images/x.jpg');
  });
});
