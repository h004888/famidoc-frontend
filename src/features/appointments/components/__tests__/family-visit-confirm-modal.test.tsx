import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EncounterItem } from '@/lib/api/encounters.api';
import { encountersApi } from '@/lib/api/encounters.api';
import { reviewsApi } from '@/lib/api/reviews.api';
import { FamilyVisitConfirmModal } from '@/features/appointments/components/family-visit-confirm-modal';

vi.mock('@/lib/api/encounters.api', () => ({
  encountersApi: {
    confirmArrival: vi.fn(),
  },
}));

vi.mock('@/lib/api/reviews.api', () => ({
  reviewsApi: {
    submitDoctorReview: vi.fn(),
    submitComplaint: vi.fn(),
  },
}));

const sampleEncounter: EncounterItem = {
  id: 'enc-101',
  contractId: 'contract-101',
  doctorId: 'doc-101',
  scheduledDate: '2026-11-25',
  scheduledTime: '14:00',
  encounterType: 'HOME_VISIT',
  category: 'PERIODIC_ROUTINE',
  encounterStatus: 'CONFIRMED',
  doctor: { id: 'doc-101', doctorName: 'BS. Trần Minh Tâm' },
};

describe('FamilyVisitConfirmModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(encountersApi.confirmArrival).mockResolvedValue(sampleEncounter);
    vi.mocked(reviewsApi.submitDoctorReview).mockResolvedValue({ id: 'rev-1', success: true });
    vi.mocked(reviewsApi.submitComplaint).mockResolvedValue({
      id: 'cmp-1',
      complaintCode: 'CMP-001',
      contractId: 'contract-101',
      complaintCategory: 'DOCTOR_ABSENT',
      description: 'Quá giờ hẹn',
      status: 'SUBMITTED',
      createdAt: '2026-11-25T15:00:00Z',
    });
  });

  it('F3a step 1: opens at confirm step without fake ✓ Xong or star form; Cancel closes without calling confirmArrival', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onCompleted = vi.fn();
    render(
      <FamilyVisitConfirmModal
        open
        mode="ARRIVED"
        encounter={sampleEncounter}
        onClose={onClose}
        onCompleted={onCompleted}
      />,
    );

    expect(
      screen.getByText(/Bước 1\/2: Xác nhận bác sĩ đã đến • Bước 2\/2: Đánh giá buổi khám \(tùy chọn\)/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/✓ Xong/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '4 sao' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gửi đánh giá/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Hủy$/i }));
    expect(encountersApi.confirmArrival).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it('F3a: confirms arrival at step 1 then submits doctor review at step 2 without calling confirmArrival twice', async () => {
    const user = userEvent.setup();
    const onCompleted = vi.fn();
    render(
      <FamilyVisitConfirmModal
        open
        mode="ARRIVED"
        encounter={sampleEncounter}
        onClose={vi.fn()}
        onCompleted={onCompleted}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Xác nhận bác sĩ đã đến/i }));

    await waitFor(() => {
      expect(encountersApi.confirmArrival).toHaveBeenCalledTimes(1);
      expect(encountersApi.confirmArrival).toHaveBeenCalledWith('enc-101');
      expect(
        screen.getByText(/Bước 1\/2: Xác nhận \(✓ Xong\) • Bước 2\/2: Đánh giá buổi khám/i),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: '4 sao' }));
    await user.type(screen.getByLabelText(/Lời nhắn thêm/i), 'Bác sĩ khám kỹ');
    await user.click(screen.getByRole('button', { name: /Gửi đánh giá/i }));

    await waitFor(() => {
      expect(encountersApi.confirmArrival).toHaveBeenCalledTimes(1);
      expect(reviewsApi.submitDoctorReview).toHaveBeenCalledWith({
        encounterId: 'enc-101',
        ratingStars: 4,
        reviewComment: 'Bác sĩ khám kỹ',
      });
      expect(onCompleted).toHaveBeenCalledWith({ action: 'ARRIVED', reviewed: true });
    });
  });

  it('F3a retry: retrying failed review at step 2 does NOT call confirmArrival again', async () => {
    const user = userEvent.setup();
    const onCompleted = vi.fn();
    vi.mocked(reviewsApi.submitDoctorReview)
      .mockRejectedValueOnce(new Error('Review failed'))
      .mockResolvedValueOnce({ id: 'rev-2', success: true });

    render(
      <FamilyVisitConfirmModal
        open
        mode="ARRIVED"
        encounter={sampleEncounter}
        onClose={vi.fn()}
        onCompleted={onCompleted}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Xác nhận bác sĩ đã đến/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Gửi đánh giá/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Gửi đánh giá/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Review failed/i);
    });

    await user.click(screen.getByRole('button', { name: /Gửi đánh giá/i }));
    await waitFor(() => {
      expect(encountersApi.confirmArrival).toHaveBeenCalledTimes(1);
      expect(reviewsApi.submitDoctorReview).toHaveBeenCalledTimes(2);
      expect(onCompleted).toHaveBeenCalledWith({ action: 'ARRIVED', reviewed: true });
    });
  });

  it('F3a skip: skipping review at step 2 calls onCompleted with reviewed=false and confirmArrival only once', async () => {
    const user = userEvent.setup();
    const onCompleted = vi.fn();
    render(
      <FamilyVisitConfirmModal
        open
        mode="ARRIVED"
        encounter={sampleEncounter}
        onClose={vi.fn()}
        onCompleted={onCompleted}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Xác nhận bác sĩ đã đến/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Để sau, đóng lại/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Để sau, đóng lại/i }));

    await waitFor(() => {
      expect(encountersApi.confirmArrival).toHaveBeenCalledTimes(1);
      expect(reviewsApi.submitDoctorReview).not.toHaveBeenCalled();
      expect(onCompleted).toHaveBeenCalledWith({ action: 'ARRIVED', reviewed: false });
    });
  });

  it('F3a error: stays on step 1 and shows alert when confirmArrival fails', async () => {
    const user = userEvent.setup();
    vi.mocked(encountersApi.confirmArrival).mockRejectedValueOnce(new Error('Chưa đến giờ khám'));

    render(
      <FamilyVisitConfirmModal
        open
        mode="ARRIVED"
        encounter={sampleEncounter}
        onClose={vi.fn()}
        onCompleted={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Xác nhận bác sĩ đã đến/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Chưa đến giờ khám/i);
    });
    expect(screen.queryByText(/✓ Xong/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gửi đánh giá/i })).not.toBeInTheDocument();
  });

  it('REVIEW mode: opens directly to rating form, calls only submitDoctorReview, and skip calls onClose', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onCompleted = vi.fn();
    const { rerender } = render(
      <FamilyVisitConfirmModal
        open
        mode="REVIEW"
        encounter={sampleEncounter}
        onClose={onClose}
        onCompleted={onCompleted}
      />,
    );

    expect(screen.getByText(/Đánh giá bác sĩ sau buổi khám/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Để sau, đóng lại/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(encountersApi.confirmArrival).not.toHaveBeenCalled();

    rerender(
      <FamilyVisitConfirmModal
        open
        mode="REVIEW"
        encounter={sampleEncounter}
        onClose={onClose}
        onCompleted={onCompleted}
      />,
    );

    await user.click(screen.getByRole('button', { name: '5 sao' }));
    await user.click(screen.getByRole('button', { name: /Gửi đánh giá/i }));

    await waitFor(() => {
      expect(encountersApi.confirmArrival).not.toHaveBeenCalled();
      expect(reviewsApi.submitDoctorReview).toHaveBeenCalledWith({
        encounterId: 'enc-101',
        ratingStars: 5,
      });
      expect(onCompleted).toHaveBeenCalledWith({ action: 'REVIEWED', reviewed: true });
    });
  });

  it('F3b: hides star rating and submits NO_SHOW complaint without calling confirmArrival', async () => {
    const user = userEvent.setup();
    const onCompleted = vi.fn();
    render(
      <FamilyVisitConfirmModal
        open
        mode="NO_SHOW"
        encounter={sampleEncounter}
        onClose={vi.fn()}
        onCompleted={onCompleted}
      />,
    );

    expect(screen.queryByRole('button', { name: '4 sao' })).not.toBeInTheDocument();
    expect(screen.getByText(/tạm khóa để Vận hành/i)).toBeInTheDocument();

    await user.click(screen.getByLabelText(/Đã quá giờ hẹn, bác sĩ không đến/i));
    await user.type(
      screen.getByLabelText(/Ghi thêm chi tiết/i),
      'Gia đình đợi đến 15:00 không thấy BS',
    );
    await user.click(screen.getByRole('button', { name: /Gửi báo cáo sự cố/i }));

    await waitFor(() => {
      expect(encountersApi.confirmArrival).not.toHaveBeenCalled();
      expect(reviewsApi.submitDoctorReview).not.toHaveBeenCalled();
      expect(reviewsApi.submitComplaint).toHaveBeenCalledWith({
        contractId: 'contract-101',
        encounterId: 'enc-101',
        category: 'DOCTOR_ABSENT',
        description:
          'Đã quá giờ hẹn, bác sĩ không đến — Gia đình đợi đến 15:00 không thấy BS',
      });
      expect(onCompleted).toHaveBeenCalledWith({ action: 'NO_SHOW' });
    });
  });

  it('F3b: shows clear Vietnamese error and stays open when API fails', async () => {
    const user = userEvent.setup();
    const onCompleted = vi.fn();
    vi.mocked(reviewsApi.submitComplaint).mockRejectedValueOnce(new Error('Network error'));

    render(
      <FamilyVisitConfirmModal
        open
        mode="NO_SHOW"
        encounter={sampleEncounter}
        onClose={vi.fn()}
        onCompleted={onCompleted}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Gửi báo cáo sự cố/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Network error|Không thể gửi/i);
    });
    expect(onCompleted).not.toHaveBeenCalled();
  });
});
