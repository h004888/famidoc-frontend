import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { ChatAttachmentPreview } from '../chat-image-attachment';

describe('ChatAttachmentPreview', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-image-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('renders inline image preview for image attachments and opens in new tab on click', async () => {
    const fetchBlob = vi.fn().mockResolvedValue(new Blob(['img'], { type: 'image/png' }));
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(
      <ChatAttachmentPreview
        cacheKey="msg-1"
        fileName="ket-qua-xet-nghiem.png"
        mimeType="image/png"
        fetchBlob={fetchBlob}
        onOpenFallback={vi.fn()}
      />,
    );

    const img = await screen.findByAltText('ket-qua-xet-nghiem.png');
    expect(img).toHaveAttribute('src', 'blob:mock-image-url');
    expect(fetchBlob).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Xem ảnh ket-qua-xet-nghiem.png' }));
    expect(openSpy).toHaveBeenCalledWith('blob:mock-image-url', '_blank', 'noopener,noreferrer');
  });

  it('keeps file button for non-image attachments like PDF', async () => {
    const fetchBlob = vi.fn();
    const onOpenFallback = vi.fn();

    render(
      <ChatAttachmentPreview
        cacheKey="msg-2"
        fileName="don-thuoc.pdf"
        mimeType="application/pdf"
        fetchBlob={fetchBlob}
        onOpenFallback={onOpenFallback}
      />,
    );

    const button = screen.getByRole('button', { name: 'don-thuoc.pdf' });
    fireEvent.click(button);
    expect(onOpenFallback).toHaveBeenCalledTimes(1);
    expect(fetchBlob).not.toHaveBeenCalled();
  });

  it('falls back to file button if fetching image blob fails', async () => {
    const fetchBlob = vi.fn().mockRejectedValue(new Error('Network error'));
    const onOpenFallback = vi.fn();

    render(
      <ChatAttachmentPreview
        cacheKey="msg-3"
        fileName="anh-loi.jpg"
        mimeType="image/jpeg"
        fetchBlob={fetchBlob}
        onOpenFallback={onOpenFallback}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'anh-loi.jpg' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'anh-loi.jpg' }));
    expect(onOpenFallback).toHaveBeenCalledTimes(1);
  });
});
