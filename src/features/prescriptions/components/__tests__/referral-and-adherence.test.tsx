import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  medicalBooksApi,
  type BookVisitDetail,
} from '@/lib/api/medical-books.api';
import { MedicalBookView } from '../medical-book-view';

vi.mock('@/lib/api/medical-books.api', () => ({
  medicalBooksApi: {
    families: vi.fn(),
    visits: vi.fn(),
    visit: vi.fn(),
    documents: vi.fn(),
    uploadDocument: vi.fn(),
    confirm: vi.fn(),
    submitReferralResult: vi.fn(),
    updatePatientAdherence: vi.fn(),
  },
}));

describe('Sổ khám gia đình — Chỉ định khám thêm & Tuân thủ điều trị', () => {
  const family = {
    id: 'family-1',
    representativeName: 'Nguyễn Văn A',
    members: [
      {
        id: 'patient-1',
        fullName: 'Nguyễn Thị B',
        dateOfBirth: '1965-05-10',
        relationshipToHead: 'PARENT',
      },
    ],
  };

  const baseVisit: BookVisitDetail = {
    id: 'visit-1',
    scheduledDate: '2026-12-01T00:00:00.000Z',
    scheduledTime: '1970-01-01T09:00:00.000Z',
    encounterType: 'HOME_VISIT',
    patient: { ...family.members[0], familyId: family.id },
    recipient: { id: 'rep-1', name: 'Nguyễn Văn A' },
    doctorName: 'BS. Trần Minh',
    isFinalized: true,
    finalizedAt: '2026-12-01T10:00:00.000Z',
    exam: {
      chiefComplaint: 'Đau ngực trái khi gắng sức',
      clinicalFindings: 'Huyết áp 150/90 mmHg',
      icd10Code: 'I10',
      icd10Diagnosis: 'Tăng huyết áp vô căn',
      treatmentPlan: 'Duy trì thuốc huyết áp và siêu âm tim kiểm tra.',
    },
    prescription: {
      id: 'rx-1',
      prescriptionCode: 'RX-2026-001',
      status: 'ISSUED',
      instructions: 'Uống sau ăn sáng',
      prescribedDate: '2026-12-01T09:30:00.000Z',
      validUntil: '2026-12-15T09:30:00.000Z',
      details: [
        {
          id: 'rx-line-1',
          medicationName: 'Amlodipine 5mg',
          strength: '5mg',
          administrationRoute: 'Uống',
          dosage: '1 viên',
          frequency: 'Sáng',
          quantity: 14,
          unit: 'Viên',
          durationDays: 14,
        },
      ],
    },
    referralOrder: {
      id: 'ref-1',
      referralCode: 'REF-2026-001',
      targetFacilityName: 'Khoa Tim mạch - Bệnh viện Bạch Mai',
      reasonForReferral: 'Siêu âm tim và điện tâm đồ đánh giá chức năng thất trái',
      clinicalSummary: 'BN đau ngực trái khi gắng sức, HA 150/90 mmHg.',
      transportationMethod: 'Có người nhà đi cùng',
      status: 'ISSUED',
      patientProgress: 'PENDING',
      patientNote: null,
      issuedAt: '2026-12-01T10:00:00.000Z',
      submittedAt: null,
      reviewedAt: null,
      documents: [],
    },
    patientAdherenceStatus: null,
    patientAdherenceNote: null,
    patientAdherenceUpdatedAt: null,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(medicalBooksApi.families).mockResolvedValue({
      items: [family],
      hasNextPage: false,
    });
    vi.mocked(medicalBooksApi.visits).mockResolvedValue({
      items: [
        {
          id: baseVisit.id,
          encounterType: baseVisit.encounterType,
          scheduledDate: baseVisit.scheduledDate,
          scheduledTime: baseVisit.scheduledTime,
          doctorName: baseVisit.doctorName,
          isFinalized: true,
          diagnosis: 'Tăng huyết áp vô căn',
        },
      ],
      hasNextPage: false,
    });
    vi.mocked(medicalBooksApi.visit).mockResolvedValue(baseVisit);
  });

  it('5.1: gia đình xem phiếu chỉ định khám thêm và nộp tệp kết quả khám', async () => {
    vi.mocked(medicalBooksApi.submitReferralResult).mockResolvedValue({
      referral: {
        ...baseVisit.referralOrder!,
        status: 'RESULT_SUBMITTED',
        patientProgress: 'COMPLETED',
        patientNote: 'Đã khám ngày 02/12',
        submittedAt: '2026-12-02T10:00:00.000Z',
      },
      document: {
        id: 'doc-1',
        documentName: 'Kết quả siêu âm tim',
        documentType: 'IMAGING_XRAY_CT',
        fileUrl: null,
        downloadAvailable: true,
        recordedDate: '2026-12-02T00:00:00.000Z',
      },
    });

    render(<MedicalBookView />);

    const referralTabBtn = await screen.findByRole('button', {
      name: 'Phiếu chỉ định',
    });
    expect(
      screen.queryByText('Chỉ định khám thêm từ Bác sĩ'),
    ).not.toBeInTheDocument();

    fireEvent.click(referralTabBtn);
    expect(
      await screen.findByText('Chỉ định khám thêm từ Bác sĩ'),
    ).toBeInTheDocument();
    expect(screen.getByText('REF-2026-001')).toBeInTheDocument();
    expect(
      screen.getByText('Khoa Tim mạch - Bệnh viện Bạch Mai'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Cập nhật tình trạng & Nộp kết quả khám/i,
      }),
    );

    const fileInput = await screen.findByLabelText(/Tệp kết quả khám/i);
    const file = new File(['pdf-content'], 'sieu-am-tim.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    fireEvent.change(screen.getByLabelText(/Loại tài liệu/i), {
      target: { value: 'IMAGING_XRAY_CT' },
    });
    fireEvent.change(screen.getByLabelText(/Tên tài liệu/i), {
      target: { value: 'Kết quả siêu âm tim' },
    });
    fireEvent.change(screen.getByLabelText(/Ghi chú cho bác sĩ/i), {
      target: { value: 'Đã khám ngày 02/12' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Gửi cập nhật cho bác sĩ/i }),
    );

    await waitFor(() => {
      expect(medicalBooksApi.submitReferralResult).toHaveBeenCalledTimes(1);
    });

    const [calledReferralId, sentFormData] = vi.mocked(
      medicalBooksApi.submitReferralResult,
    ).mock.calls[0];
    expect(calledReferralId).toBe('ref-1');
    expect(sentFormData).toBeInstanceOf(FormData);
    expect(sentFormData.get('patientProgress')).toBe('COMPLETED');
    expect(sentFormData.get('patientNote')).toBe('Đã khám ngày 02/12');
    expect(sentFormData.get('documentType')).toBe('IMAGING_XRAY_CT');
    expect(sentFormData.get('documentName')).toBe('Kết quả siêu âm tim');
    expect(sentFormData.get('file')).toBe(file);

    expect(
      await screen.findByText('Đã gửi tình trạng và kết quả khám cho bác sĩ.'),
    ).toBeInTheDocument();
  });

  it('5.1: gia đình báo chưa đi khám được phải nhập lý do và gửi thành công', async () => {
    vi.mocked(medicalBooksApi.submitReferralResult).mockResolvedValue({
      referral: {
        ...baseVisit.referralOrder!,
        status: 'ISSUED',
        patientProgress: 'UNABLE_TO_ATTEND',
        patientNote: 'Tuần này bận công tác',
        submittedAt: '2026-12-02T10:00:00.000Z',
      },
      document: null,
    });

    render(<MedicalBookView />);
    const referralTabBtn = await screen.findByRole('button', {
      name: 'Phiếu chỉ định',
    });
    fireEvent.click(referralTabBtn);
    await screen.findByText('Chỉ định khám thêm từ Bác sĩ');

    fireEvent.click(
      screen.getByRole('button', {
        name: /Cập nhật tình trạng & Nộp kết quả khám/i,
      }),
    );

    fireEvent.change(
      await screen.findByLabelText(/Tình trạng thực hiện chỉ định/i),
      { target: { value: 'UNABLE_TO_ATTEND' } },
    );

    // Thử gửi khi chưa nhập lý do -> báo lỗi
    fireEvent.click(
      screen.getByRole('button', { name: /Gửi cập nhật cho bác sĩ/i }),
    );
    expect(
      await screen.findByText(
        'Vui lòng nhập lý do chưa đi khám để bác sĩ nắm thông tin.',
      ),
    ).toBeInTheDocument();
    expect(medicalBooksApi.submitReferralResult).not.toHaveBeenCalled();

    // Nhập lý do -> gửi thành công
    fireEvent.change(screen.getByLabelText(/Lý do chưa đi khám/i), {
      target: { value: 'Tuần này bận công tác' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Gửi cập nhật cho bác sĩ/i }),
    );

    await waitFor(() => {
      expect(medicalBooksApi.submitReferralResult).toHaveBeenCalledTimes(1);
    });
    const [, sentFormData] = vi.mocked(
      medicalBooksApi.submitReferralResult,
    ).mock.calls[0];
    expect(sentFormData.get('patientProgress')).toBe('UNABLE_TO_ATTEND');
    expect(sentFormData.get('patientNote')).toBe('Tuần này bận công tác');
    expect(sentFormData.get('file')).toBeNull();
  });

  it('5.2: gia đình mở tab Đơn thuốc và lưu xác nhận tuân thủ điều trị', async () => {
    vi.mocked(medicalBooksApi.updatePatientAdherence).mockResolvedValue({
      id: 'emr-1',
      patientAdherenceStatus: 'SIDE_EFFECTS',
      patientAdherenceNote: 'Uống thuốc xong hơi chóng mặt nhẹ buổi sáng',
      patientAdherenceUpdatedAt: '2026-12-03T08:30:00.000Z',
    });

    render(<MedicalBookView />);
    const referralTabBtn = await screen.findByRole('button', {
      name: 'Phiếu chỉ định',
    });
    fireEvent.click(referralTabBtn);
    await screen.findByText('Chỉ định khám thêm từ Bác sĩ');

    // Chuyển sang sub-tab Đơn thuốc
    fireEvent.click(screen.getByRole('button', { name: 'Đơn thuốc' }));

    expect(
      await screen.findByText('Xác nhận tuân thủ đơn thuốc & lời dặn bác sĩ'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByLabelText(/Có tác dụng phụ \/ Bất thường/i),
    );
    fireEvent.change(screen.getByLabelText(/Ghi chú thêm cho bác sĩ/i), {
      target: { value: 'Uống thuốc xong hơi chóng mặt nhẹ buổi sáng' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Lưu xác nhận tuân thủ/i }),
    );

    await waitFor(() => {
      expect(medicalBooksApi.updatePatientAdherence).toHaveBeenCalledWith(
        'visit-1',
        'patient-1',
        {
          patientAdherenceStatus: 'SIDE_EFFECTS',
          patientAdherenceNote: 'Uống thuốc xong hơi chóng mặt nhẹ buổi sáng',
        },
      );
    });

    expect(
      await screen.findByText(
        'Đã lưu xác nhận tuân thủ để bác sĩ theo dõi ở lần tái khám.',
      ),
    ).toBeInTheDocument();
  });
});
