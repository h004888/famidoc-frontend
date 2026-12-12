import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { technicalIssuesApi, type TechnicalIssueItem } from '@/lib/api/technical-issues.api';
import { TechnicalIssuesPanel } from '../technical-issues-panel';

vi.mock('@/lib/api/technical-issues.api', () => ({
  technicalIssuesApi: { list: vi.fn(), updateStatus: vi.fn() },
}));

const issue: TechnicalIssueItem = {
  id: 'issue-1',
  reportCode: 'LKT-11112222',
  reporterUserId: 'u1',
  reporterRole: 'DOCTOR',
  encounterId: 'enc-1',
  area: 'VIDEO_CALL',
  issueType: 'NO_AUDIO',
  description: 'Bật micro nhưng gia đình không nghe thấy.',
  context: { micEnabled: true },
  status: 'OPEN',
  resolutionNote: null,
  resolvedAt: null,
  createdAt: '2026-12-12T08:00:00Z',
  updatedAt: '2026-12-12T08:00:00Z',
  reporter: { id: 'u1', fullName: 'BS. Nguyễn Văn B', role: 'DOCTOR' },
};

describe('TechnicalIssuesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(technicalIssuesApi.list).mockResolvedValue({ items: [issue], total: 1, page: 1, limit: 50 });
    vi.mocked(technicalIssuesApi.updateStatus).mockResolvedValue({ ...issue, status: 'IN_REVIEW' });
  });

  it('liệt kê báo lỗi và mở sẵn báo lỗi được trỏ tới từ thông báo', async () => {
    render(<TechnicalIssuesPanel initialIssueId="issue-1" />);
    expect(await screen.findByText(/LKT-11112222/)).toBeInTheDocument();
    expect(screen.getByText(/Bật micro nhưng gia đình không nghe thấy/)).toBeInTheDocument();
    expect(screen.getByText(/micEnabled:/)).toBeInTheDocument();
  });

  it('Admin tiếp nhận rồi báo đã khắc phục kèm nội dung xử lý', async () => {
    render(<TechnicalIssuesPanel initialIssueId="issue-1" />);
    fireEvent.click(await screen.findByRole('button', { name: /Tiếp nhận xử lý/i }));
    await waitFor(() =>
      expect(technicalIssuesApi.updateStatus).toHaveBeenCalledWith('issue-1', { status: 'IN_REVIEW' }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Đã khắc phục/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/tối thiểu 10 ký tự/);

    fireEvent.change(screen.getByLabelText(/Nội dung đã xử lý/i), {
      target: { value: 'Đã sửa cấu hình máy chủ video, vui lòng thử lại.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Đã khắc phục/i }));
    await waitFor(() =>
      expect(technicalIssuesApi.updateStatus).toHaveBeenLastCalledWith('issue-1', {
        status: 'RESOLVED',
        note: 'Đã sửa cấu hình máy chủ video, vui lòng thử lại.',
      }),
    );
  });

  it('báo lỗi tải danh sách và cho thử lại', async () => {
    vi.mocked(technicalIssuesApi.list).mockRejectedValueOnce(new Error('Mạng lỗi'));
    render(<TechnicalIssuesPanel />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    expect(await screen.findByText(/LKT-11112222/)).toBeInTheDocument();
  });
});
