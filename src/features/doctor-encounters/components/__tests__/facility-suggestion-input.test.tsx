import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FacilitySuggestionInput } from '../facility-suggestion-input';
import { publicApi } from '@/lib/api/public.api';

vi.mock('@/lib/api/public.api', () => ({
  publicApi: {
    getFacilities: vi.fn(),
  },
}));

const MOCK_FACILITIES = [
  {
    id: 'fac-1',
    facilityName: 'Bệnh viện Bạch Mai',
    address: '78 Giải Phóng, Đống Đa, Hà Nội',
  },
  {
    id: 'fac-2',
    facilityName: 'Bệnh viện Chợ Rẫy',
    address: '201B Nguyễn Chí Thanh, Quận 5, TP. Hồ Chí Minh',
  },
  {
    id: 'fac-3',
    facilityName: 'Bệnh viện QA 20261208120257',
    address: 'Số 10 Phố Huế, Hà Nội',
  },
  {
    id: 'fac-4',
    facilityName: 'Hhhda',
    address: 'abc',
  },
];

describe('FacilitySuggestionInput', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(publicApi.getFacilities).mockResolvedValue(MOCK_FACILITIES as any);
  });

  it('tải danh sách bệnh viện khi focus, lọc sạch tên test QA và cho phép chọn nhanh bằng click', async () => {
    const onChange = vi.fn();
    render(
      <FacilitySuggestionInput
        id="ref-fac"
        value=""
        onChange={onChange}
        placeholder="Chọn bệnh viện..."
      />,
    );

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);

    await waitFor(() => {
      expect(publicApi.getFacilities).toHaveBeenCalledWith({ limit: 50 });
    });

    expect(await screen.findByText('Bệnh viện Bạch Mai')).toBeInTheDocument();
    expect(screen.getByText('Bệnh viện Chợ Rẫy')).toBeInTheDocument();
    expect(screen.queryByText(/QA 2026/)).not.toBeInTheDocument();
    expect(screen.queryByText('Hhhda')).not.toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('option', { name: /Bệnh viện Bạch Mai/i }));
    expect(onChange).toHaveBeenCalledWith('Bệnh viện Bạch Mai');
  });

  it('hỗ trợ tìm kiếm tiếng Việt không dấu và chọn bằng phím ArrowDown + Enter', async () => {
    const onChange = vi.fn();
    render(
      <FacilitySuggestionInput
        id="ref-fac"
        value="bach mai"
        onChange={onChange}
      />,
    );

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);

    const option = await screen.findByRole('option', { name: /Bệnh viện Bạch Mai/i });
    expect(option).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Chợ Rẫy/i })).not.toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('Bệnh viện Bạch Mai');
  });

  it('hiển thị tùy chọn sử dụng cơ sở tự nhập khi không có trong danh sách gợi ý', async () => {
    const onChange = vi.fn();
    render(
      <FacilitySuggestionInput
        id="ref-fac"
        value="Phòng khám Ngoài Hệ Thống XYZ"
        onChange={onChange}
      />,
    );

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);

    const customOption = await screen.findByRole('option', {
      name: /Sử dụng:.*Phòng khám Ngoài Hệ Thống XYZ/i,
    });
    expect(customOption).toBeInTheDocument();
    fireEvent.mouseDown(customOption);
    expect(onChange).toHaveBeenCalledWith('Phòng khám Ngoài Hệ Thống XYZ');
  });
});
