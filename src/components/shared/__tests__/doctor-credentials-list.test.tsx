import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DoctorCredentialsList } from '../doctor-credentials-list';
import { doctorsApi } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  extractErrorMessage: (_e: unknown, fallback: string) => fallback,
  doctorsApi: { fetchCredentialFileBlobUrl: vi.fn().mockResolvedValue('blob:x') },
}));

describe('DoctorCredentialsList (CSYT / Admin thẩm định)', () => {
  it('hiện đủ các tệp scan của từng giấy tờ và mở đúng tệp', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <DoctorCredentialsList
        doctorId="doc-1"
        credentials={[
          {
            id: 'c1',
            credentialType: 'PRACTICE_LICENSE_CCHN',
            certificateNumber: '004128/BYT-CCHN',
            issueDate: '2022-01-01',
            issuingAuthority: 'Bộ Y tế',
            fileUrl: '/api/v1/doctors/doc-1/credentials/c1/file',
            files: [
              { id: 'f-1', fileName: 'mat-truoc.jpg', mimeType: 'image/jpeg', size: 1, uploadedAt: '', fileUrl: '' },
              { id: 'f-2', fileName: 'mat-sau.pdf', mimeType: 'application/pdf', size: 1, uploadedAt: '', fileUrl: '' },
            ],
          },
          {
            id: 'c2',
            credentialType: 'DEGREE',
            certificateNumber: 'BYK-1',
            issueDate: '2019-01-01',
            issuingAuthority: 'ĐH Y Hà Nội',
            fileUrl: '/api/v1/doctors/doc-1/credentials/c2/file',
          },
        ]}
      />,
    );

    expect(screen.getByText('Tệp scan (2)')).toBeInTheDocument();
    expect(screen.getByText('mat-truoc.jpg')).toBeInTheDocument();
    expect(screen.getByText('mat-sau.pdf')).toBeInTheDocument();
    // Dữ liệu cũ chỉ có fileUrl vẫn hiện 1 tệp
    expect(screen.getByText('Tệp scan (1)')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Xem bản scan/ })[1]);
    await waitFor(() => {
      expect(doctorsApi.fetchCredentialFileBlobUrl).toHaveBeenCalledWith('doc-1', 'c1', 'f-2');
      expect(openSpy).toHaveBeenCalledWith('blob:x', '_blank', 'noopener,noreferrer');
    });
    openSpy.mockRestore();
  });
});
