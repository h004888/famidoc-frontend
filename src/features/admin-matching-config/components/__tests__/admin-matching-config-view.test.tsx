import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminMatchingConfigView } from '../admin-matching-config-view';
import { matchingApi } from '@/lib/api';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    matchingApi: {
      ...actual.matchingApi,
      getAdminMatchingConfig: vi.fn(),
      updateAdminMatchingConfig: vi.fn(),
      testAdminMatchingConfig: vi.fn(),
      discoverSystemOneModels: vi.fn(),
    },
  };
});

describe('AdminMatchingConfigView (Task 6.4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(matchingApi.getAdminMatchingConfig).mockResolvedValue({
      enabled: true,
      endpointUrl: 'https://api.typesafe.ai/v1/systemone',
      modelName: 'jev-1.14.0',
      questionType: 'score',
      hasApiKey: true,
      apiKeyMasked: 'ts_****1234',
      apiKeySource: 'env',
      isLocalEndpoint: false,
      timeoutMs: 10000,
      maxCandidates: 15,
      minFitThreshold: 0.6,
      fitWeight: 0.7,
      vacancyWeight: 0.3,
      updatedAt: null,
    });
  });

  it('loads current config, applies Ollama local preset, tests /v1/systemone connection, and saves updated settings', async () => {
    vi.mocked(matchingApi.testAdminMatchingConfig).mockResolvedValue({
      ok: true,
      httpStatus: 200,
      latencyMs: 1840,
      endpointUrl: 'http://localhost:11434/v1/systemone',
      modelName: 'd3:4b',
      resolvedModel: 'd3:4b',
      questionType: 'score',
      sampleScores: [
        {
          doctorId: 'doc-match',
          label: 'Mẫu khớp cao (Tim mạch, Quận 1)',
          fitScore: 0.985,
          confidence: 0.91,
        },
        {
          doctorId: 'doc-mismatch',
          label: 'Mẫu lệch chuyên khoa (Da liễu, Củ Chi)',
          fitScore: 0.06,
          confidence: 0.93,
        },
      ],
    });

    vi.mocked(matchingApi.updateAdminMatchingConfig).mockResolvedValue({
      enabled: true,
      endpointUrl: 'http://localhost:11434/v1/systemone',
      modelName: 'd3:4b',
      questionType: 'score',
      hasApiKey: false,
      apiKeyMasked: null,
      apiKeySource: 'none',
      isLocalEndpoint: true,
      timeoutMs: 25000,
      maxCandidates: 10,
      minFitThreshold: 0.6,
      fitWeight: 0.7,
      vacancyWeight: 0.3,
      updatedAt: '2026-11-18T04:15:00.000Z',
    });

    render(<AdminMatchingConfigView />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('jev-1.14.0')).toBeInTheDocument();
    });
    expect(screen.getByText(/ts_\*\*\*\*1234/)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Ollama Local (d3:4b)' }),
    );
    expect(
      screen.getByDisplayValue('http://localhost:11434/v1/systemone'),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue('d3:4b')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Kiểm tra kết nối & Test thử' }),
    );

    await waitFor(() => {
      expect(matchingApi.testAdminMatchingConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          endpointUrl: 'http://localhost:11434/v1/systemone',
          modelName: 'd3:4b',
          questionType: 'score',
          clearApiKey: true,
        }),
      );
      expect(screen.getByTestId('systemone-test-result')).toBeInTheDocument();
      expect(screen.getByText(/1840 ms/)).toBeInTheDocument();
      expect(screen.getByText('0.9850')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));

    await waitFor(() => {
      expect(matchingApi.updateAdminMatchingConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          endpointUrl: 'http://localhost:11434/v1/systemone',
          modelName: 'd3:4b',
          clearApiKey: true,
          timeoutMs: 25000,
          maxCandidates: 10,
        }),
      );
    });
  });

  it('displays 100% / 0% when fitWeight=1.00 and vacancyWeight=0.00 and submits all extended Admin controls', async () => {
    vi.mocked(matchingApi.getAdminMatchingConfig).mockResolvedValue({
      enabled: true,
      endpointUrl: 'http://localhost:11434/v1/systemone',
      modelName: 'd3:4b',
      questionType: 'score',
      hasApiKey: false,
      apiKeyMasked: null,
      apiKeySource: 'none',
      isLocalEndpoint: true,
      timeoutMs: 25000,
      maxCandidates: 10,
      minFitThreshold: 0.6,
      fitWeight: 0.9,
      vacancyWeight: 0.1,
      tieBreakerMode: 'FIT_AND_AREA_FIRST',
      defaultIncludeNearbyAreas: true,
      fallbackAreaWeight: 0.5,
      maxAlternatives: 3,
      sessionTtlHours: 24,
      minCandidatesBeforeRelax: 4,
      allowFamilyProfilePrefill: true,
      promptInstruction: '',
      scoreCriteriaDescriptions: [
        '0: Không phù hợp',
        '1: Ít phù hợp',
        '2: Trung bình',
        '3: Phù hợp tốt',
        '4: Rất phù hợp',
      ],
      updatedAt: null,
    });

    vi.mocked(matchingApi.updateAdminMatchingConfig).mockResolvedValue({
      enabled: true,
      endpointUrl: 'http://localhost:11434/v1/systemone',
      modelName: 'd3:4b',
      questionType: 'score',
      hasApiKey: false,
      apiKeyMasked: null,
      apiKeySource: 'none',
      isLocalEndpoint: true,
      timeoutMs: 25000,
      maxCandidates: 10,
      minFitThreshold: 0.6,
      fitWeight: 1,
      vacancyWeight: 0,
      tieBreakerMode: 'FIT_AND_AREA_FIRST',
      defaultIncludeNearbyAreas: false,
      fallbackAreaWeight: 0.6,
      maxAlternatives: 5,
      sessionTtlHours: 48,
      minCandidatesBeforeRelax: 2,
      allowFamilyProfilePrefill: false,
      promptInstruction: 'Ưu tiên gần nhà',
      scoreCriteriaDescriptions: [
        '0: Lệch hoàn toàn',
        '1: Ít phù hợp',
        '2: Trung bình',
        '3: Phù hợp tốt',
        '4: Rất phù hợp',
      ],
      updatedAt: '2026-12-12T10:00:00.000Z',
    });

    render(<AdminMatchingConfigView />);

    await waitFor(() => {
      expect(screen.getByLabelText('Trọng số điểm Model')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Trọng số điểm Model'), {
      target: { value: '1.00' },
    });

    expect(screen.getByText(/Độ phù hợp Model AI: 100%/)).toBeInTheDocument();
    expect(
      screen.getByText(/Độ trống Slot \/ Cân bằng tải: 0%/),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Trọng số khu vực lân cận'), {
      target: { value: '0.60' },
    });
    fireEvent.change(screen.getByLabelText('Số bác sĩ thay thế tối đa'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Thời hạn phiên (giờ)'), {
      target: { value: '48' },
    });
    fireEvent.change(screen.getByLabelText('Ngưỡng nới lỏng học vị'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('Chỉ dẫn bổ sung cho AI'), {
      target: { value: 'Ưu tiên gần nhà' },
    });
    fireEvent.change(screen.getByLabelText('Mô tả mức 0'), {
      target: { value: '0: Lệch hoàn toàn' },
    });

    fireEvent.click(screen.getByLabelText('Mặc định gợi ý quận lân cận'));
    fireEvent.click(screen.getByLabelText('Tự động nạp hồ sơ gia đình'));

    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));

    await waitFor(() => {
      expect(matchingApi.updateAdminMatchingConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          fitWeight: 1,
          vacancyWeight: 0,
          tieBreakerMode: 'FIT_AND_AREA_FIRST',
          fallbackAreaWeight: 0.6,
          maxAlternatives: 5,
          sessionTtlHours: 48,
          minCandidatesBeforeRelax: 2,
          defaultIncludeNearbyAreas: false,
          allowFamilyProfilePrefill: false,
          promptInstruction: 'Ưu tiên gần nhà',
          scoreCriteriaDescriptions: [
            '0: Lệch hoàn toàn',
            '1: Ít phù hợp',
            '2: Trung bình',
            '3: Phù hợp tốt',
            '4: Rất phù hợp',
          ],
        }),
      );
    });
  });

  it('shows error alert with retry and hides quick presets when initial load fails (F1, F4)', async () => {
    vi.mocked(matchingApi.getAdminMatchingConfig)
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        enabled: true,
        endpointUrl: 'https://api.typesafe.ai/v1/systemone',
        modelName: 'jev-1.14.0',
        questionType: 'score',
        hasApiKey: false,
        apiKeyMasked: null,
        apiKeySource: 'none',
        isLocalEndpoint: false,
        timeoutMs: 10000,
        maxCandidates: 15,
        minFitThreshold: 0.6,
        fitWeight: 0.7,
        vacancyWeight: 0.3,
        updatedAt: null,
      });

    render(<AdminMatchingConfigView />);

    await waitFor(() => {
      expect(
        screen.getByTestId('matching-config-load-error'),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: 'Ollama Local (d3:4b)' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('jev-1.14.0')).toBeInTheDocument();
    });
  });

  it('blocks submit with inline errors when numeric fields are out of range or NaN (F2)', async () => {
    render(<AdminMatchingConfigView />);

    await waitFor(() => {
      expect(screen.getByLabelText('Timeout (ms)')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Timeout (ms)'), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText('Thời hạn phiên (giờ)'), {
      target: { value: '999' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));

    await waitFor(() => {
      expect(
        screen.getByText(/Timeout \(ms\) phải nằm trong khoảng 1000 – 120000/),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Thời hạn phiên \(giờ\) phải nằm trong khoảng 1 – 168/),
      ).toBeInTheDocument();
    });
    expect(matchingApi.updateAdminMatchingConfig).not.toHaveBeenCalled();
  });

  it('tracks dirty state, confirms disabling AI and preset overwrite, and syncs vacancyWeight -> fitWeight (F3, F7, F8)', async () => {
    vi.mocked(matchingApi.testAdminMatchingConfig).mockResolvedValue({
      ok: false,
      httpStatus: 502,
      latencyMs: 120,
      endpointUrl: 'https://api.typesafe.ai/v1/systemone',
      modelName: 'jev-1.14.0',
      resolvedModel: null,
      questionType: 'score',
      errorMessage: 'Upstream unreachable',
      sampleScores: [],
    });

    render(<AdminMatchingConfigView />);

    await waitFor(() => {
      expect(screen.getByLabelText('Trọng số độ trống slot')).toBeInTheDocument();
    });

    const resetBtn = screen.getByRole('button', {
      name: 'Khôi phục giá trị đã lưu',
    });
    expect(resetBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Trọng số độ trống slot'), {
      target: { value: '0.25' },
    });
    expect(screen.getByLabelText('Trọng số điểm Model')).toHaveValue(0.75);
    expect(screen.getByText('Chưa lưu thay đổi')).toBeInTheDocument();
    expect(resetBtn).toBeEnabled();

    fireEvent.click(
      screen.getByRole('button', { name: 'Ollama Local (d3:4b)' }),
    );
    expect(
      screen.getByText('Áp dụng mẫu cấu hình nhanh?'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ghi đè theo mẫu' }));
    expect(
      screen.getByDisplayValue('http://localhost:11434/v1/systemone'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByLabelText(/Kích hoạt đánh giá AI/i),
    );
    expect(
      screen.getByText('Tạm tắt đánh giá AI cho Track B?'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận tạm tắt' }));
    expect(
      screen.getByLabelText(/Kích hoạt đánh giá AI/i),
    ).not.toBeChecked();

    fireEvent.click(
      screen.getByRole('button', { name: 'Kiểm tra kết nối & Test thử' }),
    );
    await waitFor(() => {
      const resultAlert = screen.getByTestId('systemone-test-result');
      expect(resultAlert).toHaveTextContent('error');
      const icon = resultAlert.querySelector('.material-symbols-outlined');
      expect(icon).toHaveClass('text-destructive');
    });
  });

  it('renders 3 tabs, shared form footer, sticky save bar when dirty, and submits on Ctrl+S (F1, F2, F3, F14)', async () => {
    vi.mocked(matchingApi.updateAdminMatchingConfig).mockResolvedValue({
      enabled: true,
      endpointUrl: 'https://api.typesafe.ai/v1/systemone',
      modelName: 'jev-1.14.0',
      questionType: 'score',
      hasApiKey: true,
      apiKeyMasked: 'ts_****1234',
      apiKeySource: 'env',
      isLocalEndpoint: false,
      timeoutMs: 12000,
      maxCandidates: 15,
      minFitThreshold: 0.6,
      fitWeight: 0.7,
      vacancyWeight: 0.3,
      updatedAt: '2026-12-12T10:30:00.000Z',
    });

    render(<AdminMatchingConfigView />);

    await waitFor(() => {
      expect(
        screen.getByRole('tab', { name: /Kết nối & Kiểm thử/i }),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('tab', { name: /Trọng số & Điều phối/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: /Prompt & Tiêu chí/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('matching-config-form-footer'),
    ).toBeInTheDocument();

    expect(
      screen.queryByTestId('matching-config-sticky-bar'),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Timeout (ms)'), {
      target: { value: '12000' },
    });
    expect(screen.getByTestId('matching-config-sticky-bar')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 's', ctrlKey: true });

    await waitFor(() => {
      expect(matchingApi.updateAdminMatchingConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          timeoutMs: 12000,
        }),
      );
    });
  });

  it('switches tab and focuses first invalid field on submit, marks weight mismatch aria-invalid, and validates/restores score criteria (F4, F6)', async () => {
    render(<AdminMatchingConfigView />);

    await waitFor(() => {
      expect(screen.getByLabelText('Mô tả mức 0')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Mô tả mức 0'), {
      target: { value: '   ' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));

    await waitFor(() => {
      expect(
        screen.getByText('Mô tả mức 0 không được để trống.'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('tab', { name: /Prompt & Tiêu chí/i }),
      ).toHaveAttribute('data-state', 'active');
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Khôi phục mô tả mặc định/i }),
    );
    expect(
      screen.queryByText('Mô tả mức 0 không được để trống.'),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Mô tả mức 0')).toHaveValue(
      '0: Không phù hợp — Chuyên khoa không đáp ứng hoặc khác hoàn toàn khu vực',
    );

    const fitInput = screen.getByLabelText('Trọng số điểm Model');
    const vacInput = screen.getByLabelText('Trọng số độ trống slot');
    fireEvent.change(fitInput, { target: { value: '0.80' } });
    fireEvent.change(vacInput, { target: { value: '1.5' } });

    expect(fitInput).toHaveAttribute('aria-invalid', 'true');
    expect(vacInput).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps Save enabled on weight mismatch to focus Tab 2, clears stale testResult on edit, and supports undo clearApiKey (F2, F5, F6)', async () => {
    vi.mocked(matchingApi.testAdminMatchingConfig).mockResolvedValue({
      ok: true,
      httpStatus: 200,
      latencyMs: 500,
      endpointUrl: 'https://api.typesafe.ai/v1/systemone',
      modelName: 'jev-1.14.0',
      resolvedModel: 'jev-1.14.0',
      questionType: 'score',
      sampleScores: [],
    });

    render(<AdminMatchingConfigView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Xóa key/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Xóa key/i }));
    expect(screen.getByRole('button', { name: /Hoàn tác xóa key/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Hoàn tác xóa key/i }));
    expect(screen.getByRole('button', { name: /Xóa key/i })).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Kiểm tra kết nối & Test thử' }),
    );
    await waitFor(() => {
      expect(screen.getByTestId('systemone-test-result')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Tên Model Decision/i), {
      target: { value: 'd3:4b' },
    });
    expect(screen.queryByTestId('systemone-test-result')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Trọng số độ trống slot'), {
      target: { value: '1.5' },
    });

    const saveBtn = screen.getByRole('button', { name: 'Lưu cấu hình' });
    expect(saveBtn).toBeEnabled();
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('tab', { name: /Trọng số & Điều phối/i }),
      ).toHaveAttribute('data-state', 'active');
    });
    expect(matchingApi.updateAdminMatchingConfig).not.toHaveBeenCalled();

    expect(screen.getByLabelText('Timeout (ms)')).toHaveAttribute(
      'aria-describedby',
      'systemone-timeout-hint',
    );
    expect(screen.getByText(/Ngưỡng phù hợp hiện tại:/i)).toBeInTheDocument();
  });
});
