import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FollowUpContextPanel } from '../follow-up-context-panel';

describe('FollowUpContextPanel (Doctor follow-up trace & referral review)', () => {
  it('displays previous visit summary, patient self-reported adherence, referral documents, and marks referral reviewed', async () => {
    const onReviewReferral = vi.fn().mockResolvedValue(undefined);

    render(
      <FollowUpContextPanel
        context={{
          previousVisit: {
            encounterId: 'enc-prev',
            scheduledDate: '2026-11-20T00:00:00.000Z',
            doctorName: 'BS. Chu Ngọc Dũng',
            icd10Code: 'R07.9',
            icd10Diagnosis: 'Đau ngực không đặc hiệu',
            treatmentPlan: 'Theo dõi và siêu âm tim',
            patientAdherenceStatus: 'FULL',
            patientAdherenceNote: 'Uống thuốc đúng giờ',
            patientAdherenceUpdatedAt: '2026-11-25T10:00:00.000Z',
            prescription: {
              id: 'rx-1',
              prescriptionCode: 'RX-001',
              details: [
                {
                  medicineName: 'Aspirin 81mg',
                  dosage: '1 viên',
                  frequency: 'Sáng',
                  durationDays: 14,
                },
              ],
            },
          },
          pendingReferrals: [
            {
              id: 'ref-1',
              referralCode: 'REF-2026-001',
              targetFacilityName: 'Khoa Tim mạch - BV Bạch Mai',
              reasonForReferral: 'Siêu âm tim, điện tâm đồ',
              clinicalSummary: 'Đau ngực trái',
              status: 'RESULT_SUBMITTED',
              patientProgress: 'COMPLETED',
              patientNote: 'Đã khám ngày 25/11',
              issuedAt: '2026-11-20T08:00:00.000Z',
              documents: [
                {
                  id: 'doc-1',
                  documentName: 'Ket_qua_sieu_am.pdf',
                  documentType: 'LAB_RESULT',
                  fileUrl: 'https://example.com/sieu-am.pdf',
                  downloadAvailable: true,
                  recordedDate: '2026-11-25',
                },
              ],
            },
          ],
        }}
        onReviewReferral={onReviewReferral}
      />,
    );

    expect(screen.getByText(/R07.9/i)).toBeInTheDocument();
    expect(screen.getByText(/Tuân thủ đầy đủ/i)).toBeInTheDocument();
    expect(screen.getByText(/Uống thuốc đúng giờ/i)).toBeInTheDocument();
    expect(screen.getByText(/REF-2026-001/i)).toBeInTheDocument();
    expect(screen.getByText('Ket_qua_sieu_am.pdf')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Đánh dấu đã đối chiếu/i }));

    await waitFor(() => {
      expect(onReviewReferral).toHaveBeenCalledWith('ref-1');
    });
    expect(screen.getByText('Đã đối chiếu')).toBeInTheDocument();
  });

  it('chỉ hiển thị phiếu chỉ định của lần khám gần nhất và bỏ hoàn toàn các phiếu chỉ định cũ hơn', () => {
    render(
      <FollowUpContextPanel
        context={{
          previousVisit: {
            encounterId: 'enc-latest',
            scheduledDate: '2026-12-08T00:00:00.000Z',
            doctorName: 'BS. Lê Quang Minh',
            icd10Code: 'K64.3',
            icd10Diagnosis: 'Trĩ độ IV',
            treatmentPlan: 'Theo dõi sát',
          },
          pendingReferrals: [
            {
              id: 'ref-newest',
              encounterId: 'enc-latest',
              referralCode: 'REF-NEWEST',
              targetFacilityName: 'BV Bạch Mai',
              reasonForReferral: 'Nội soi tiêu hóa',
              clinicalSummary: '',
              status: 'ISSUED',
              patientProgress: 'PENDING',
              issuedAt: '2026-12-08T10:00:00.000Z',
              documents: [],
            },
            {
              id: 'ref-older-1',
              encounterId: 'enc-older-1',
              referralCode: 'REF-OLDER-1',
              targetFacilityName: 'BV Việt Đức',
              reasonForReferral: 'Siêu âm ổ bụng',
              clinicalSummary: '',
              status: 'ISSUED',
              patientProgress: 'PENDING',
              issuedAt: '2026-12-07T10:00:00.000Z',
              documents: [],
            },
            {
              id: 'ref-older-2',
              encounterId: 'enc-older-2',
              referralCode: 'REF-OLDER-2',
              targetFacilityName: 'BV Đại học Y',
              reasonForReferral: 'Xét nghiệm máu',
              clinicalSummary: '',
              status: 'ISSUED',
              patientProgress: 'PENDING',
              issuedAt: '2026-12-06T10:00:00.000Z',
              documents: [],
            },
          ],
        }}
        onReviewReferral={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByText(/REF-NEWEST/i)).toBeInTheDocument();
    expect(screen.getByText(/1 phiếu chỉ định/)).toBeInTheDocument();
    expect(screen.queryByText(/phiếu cũ/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/REF-OLDER-1/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/REF-OLDER-2/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Xem thêm/i }),
    ).not.toBeInTheDocument();
  });
});
