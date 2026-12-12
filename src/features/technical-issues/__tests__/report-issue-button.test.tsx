import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { technicalIssuesApi } from '@/lib/api/technical-issues.api';
import { ReportIssueButton } from '../components/report-issue-button';

vi.mock('@/lib/api/technical-issues.api', () => ({
  technicalIssuesApi: { create: vi.fn() },
}));

const created = {
  id: 'r1',
  reportCode: 'LKT-ABCD1234',
  status: 'OPEN',
} as never;

describe('ReportIssueButton', () => {
  beforeEach(() => vi.clearAllMocks());

  it('gửi báo lỗi kèm ca khám và ngữ cảnh, rồi hiện trạng thái đang chờ nền tảng xử lý', async () => {
    vi.mocked(technicalIssuesApi.create).mockResolvedValue(created);
    render(
      <ReportIssueButton
        area="VIDEO_CALL"
        encounterId="enc-1"
        defaultIssueType="NO_AUDIO"
        getContext={() => ({ micEnabled: true })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Báo lỗi kỹ thuật/i }));
    fireEvent.change(await screen.findByLabelText(/Mô tả ngắn/i), {
      target: { value: 'Bật micro nhưng bác sĩ không nghe được.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi cho Admin/i }));

    await waitFor(() => {
      expect(technicalIssuesApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          area: 'VIDEO_CALL',
          issueType: 'NO_AUDIO',
          encounterId: 'enc-1',
          description: 'Bật micro nhưng bác sĩ không nghe được.',
          context: expect.objectContaining({ micEnabled: true }),
        }),
      );
    });
    expect(await screen.findByText(/Mã báo lỗi LKT-ABCD1234/)).toBeInTheDocument();
    expect(screen.getByText(/chờ xử lý và khắc phục/i)).toBeInTheDocument();
  });

  it('báo trùng thì thông báo đã báo trước đó, không bắt gửi lại', async () => {
    vi.mocked(technicalIssuesApi.create).mockResolvedValue({ ...(created as object), duplicate: true } as never);
    render(<ReportIssueButton area="CHAT" defaultIssueType="MESSAGE_NOT_SENT" />);
    fireEvent.click(screen.getByRole('button', { name: /Báo lỗi kỹ thuật/i }));
    fireEvent.change(await screen.findByLabelText(/Mô tả ngắn/i), {
      target: { value: 'Tin nhắn gửi đi nhưng không tới.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi cho Admin/i }));
    expect(await screen.findByText(/đã báo lỗi này gần đây/i)).toBeInTheDocument();
  });

  it('mô tả quá ngắn thì không gọi API', async () => {
    render(<ReportIssueButton area="MEDICAL_RECORD" defaultIssueType="SAVE_FAILED" />);
    fireEvent.click(screen.getByRole('button', { name: /Báo lỗi kỹ thuật/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Gửi cho Admin/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/tối thiểu 10 ký tự/);
    expect(technicalIssuesApi.create).not.toHaveBeenCalled();
  });

  it('hiện lỗi từ máy chủ và cho thử lại', async () => {
    vi.mocked(technicalIssuesApi.create).mockRejectedValue(new Error('Mất kết nối'));
    render(<ReportIssueButton area="CHAT" />);
    fireEvent.click(screen.getByRole('button', { name: /Báo lỗi kỹ thuật/i }));
    fireEvent.change(await screen.findByLabelText(/Mô tả ngắn/i), {
      target: { value: 'Không gửi được tin nhắn nào.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi cho Admin/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gửi cho Admin/i })).toBeEnabled();
  });
});
