import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemberVisitRecordView } from '../member-visit-record-view';
import {
  medicalBooksApi,
  type BookVisitDetail,
} from '@/lib/api/medical-books.api';

const fullDetail: BookVisitDetail = {
  id: 'enc-1',
  encounterType: 'HOME_VISIT',
  scheduledDate: '2026-11-29',
  scheduledTime: '08:00:00',
  doctorName: 'BS. Mai Phương Thúy',
  facility: {
    facilityName: 'Bệnh viện Bạch Mai',
    address: '78 Giải Phóng, Hà Nội',
    phone: '02438693731',
  },
  isFinalized: true,
  finalizedAt: '2026-11-29T04:47:00.000Z',
  patient: {
    id: 'pat-1',
    fullName: 'Phạm Đạt',
    dateOfBirth: '1990-01-01',
    relationshipToHead: 'SELF',
    familyId: 'fam-1',
    gender: 'MALE',
  },
  exam: {
    chiefComplaint: 'Đau đầu',
    anamnesis: 'Khởi phát 2 ngày',
    personalHistory: 'Khỏe mạnh',
    familyHistory: 'Không',
    medicationAdherence: 'Đều đặn',
    informantName: 'Phạm Đạt',
    informantRelation: 'Bản thân',
    generalExam: 'Tỉnh táo',
    clinicalFindings: 'Tốt',
    icd10Code: 'A77.8',
    icd10Diagnosis: 'Sốt phát ban dạng đốm khác',
    progression: 'STABLE',
    selfCareNotes: 'Nghỉ ngơi',
    treatmentPlan: 'Theo dõi tại nhà',
  },
  vitals: {
    systolicBp: 120,
    diastolicBp: 80,
    heartRate: 75,
    temperature: 36.8,
    spo2: 98,
    respiratoryRate: 18,
    weightKg: 60,
    heightCm: 165,
    recordedAt: '2026-11-29T04:40:00.000Z',
    source: 'DRAFT',
  },
  homeMedications: [
    {
      medicationName: 'Omega 3',
      source: 'SUPPLEMENT',
      assessment: 'CONTINUE',
      notes: 'Uống sáng',
    },
  ],
  recipient: { id: 'rep-1', name: 'Phạm Đạt' },
  homeVisitAddress: 'Số 12 Phố Huế, Hai Bà Trưng, Hà Nội',
  onSiteContactPhone: '0901234567',
  prescription: {
    id: 'rx-1',
    prescriptionCode: 'RX-001',
    status: 'ISSUED',
    prescribedDate: '2026-11-29',
    validUntil: '2026-12-04',
    clinicalContext: {
      phone: '0987654321',
      address: '99 Trần Hưng Đạo, Hà Nội',
    },
    instructions: 'Uống sau ăn',
    details: [
      {
        id: 'd-1',
        medicationName: 'APIRAGAN 150',
        activeIngredient: 'Paracetamol',
        medicationType: 'SINGLE_INGREDIENT',
        strength: '150 mg',
        administrationRoute: 'Uống',
        dosage: '1 gói',
        frequency: '3 lần/ngày (Sáng, Trưa, Chiều)',
        durationDays: 7,
        quantity: 21,
        unit: 'Gói',
      },
    ],
  },
};

describe('MemberVisitRecordView (Task 8)', () => {
  it('hiển thị đầy đủ 5 mục MS 15/BV1 và tờ Đơn thuốc chuẩn Bệnh viện Bạch Mai', () => {
    render(<MemberVisitRecordView detail={fullDetail} />);

    expect(screen.getByText(/I\. Hỏi bệnh/i)).toBeInTheDocument();
    expect(screen.getByText(/Khởi phát 2 ngày/)).toBeInTheDocument();
    expect(screen.getByText(/II\. Khám/i)).toBeInTheDocument();
    expect(screen.getByText(/165 cm/)).toBeInTheDocument();
    expect(screen.getByText(/III\. Chẩn đoán/i)).toBeInTheDocument();
    expect(screen.getByText(/Ổn định/)).toBeInTheDocument();
    expect(screen.queryByText(/Tủ thuốc ở nhà/i)).not.toBeInTheDocument();
    expect(screen.getByText(/IV\. Xử trí & Đơn thuốc/i)).toBeInTheDocument();
    expect(screen.queryByText(/Hẹn tái khám/i)).not.toBeInTheDocument();
    const sheet = screen.getByTestId('bach-mai-prescription-sheet');
    expect(sheet).toBeInTheDocument();
    expect(sheet).toHaveTextContent('0987654321');
    expect(sheet).toHaveTextContent('99 Trần Hưng Đạo, Hà Nội');
  });

  it('fallback Số điện thoại và Địa chỉ từ lịch hẹn khi clinicalContext không có sẵn', () => {
    render(
      <MemberVisitRecordView
        detail={{
          ...fullDetail,
          prescription: {
            ...fullDetail.prescription!,
            clinicalContext: null,
          },
        }}
      />,
    );

    const sheet = screen.getByTestId('bach-mai-prescription-sheet');
    expect(sheet).toHaveTextContent('0901234567');
    expect(sheet).toHaveTextContent('Số 12 Phố Huế, Hai Bà Trưng, Hà Nội');
  });

  it('hiển thị mục V. Chỉ định khám thêm / Chuyển tuyến, tài liệu kết quả, nút đối chiếu và phản hồi tuân thủ gia đình', async () => {
    const reviewSpy = vi
      .spyOn(medicalBooksApi, 'reviewReferralOrder')
      .mockResolvedValue({
        id: 'ref-1',
        referralCode: 'REF-F183CA02',
        targetFacilityName: 'Khoa tim mạch',
        reasonForReferral: 'siêu âm tim',
        clinicalSummary: 'Đau ngực khi gắng sức',
        status: 'REVIEWED',
        patientProgress: 'COMPLETED',
        patientNote: 'Đã siêu âm xong',
        issuedAt: '2026-12-04T16:58:00.000Z',
        submittedAt: '2026-12-04T17:05:00.000Z',
        reviewedAt: '2026-12-04T17:20:00.000Z',
        documents: [],
      });

    render(
      <MemberVisitRecordView
        detail={{
          ...fullDetail,
          patientAdherenceStatus: 'PARTIAL',
          patientAdherenceNote: 'Quên uống 1 buổi tối',
          patientAdherenceUpdatedAt: '2026-12-04T17:10:00.000Z',
          referralOrder: {
            id: 'ref-1',
            referralCode: 'REF-F183CA02',
            targetFacilityName: 'Khoa tim mạch',
            reasonForReferral: 'siêu âm tim',
            clinicalSummary: 'Đau ngực khi gắng sức',
            transportationMethod: 'Người nhà đưa đi',
            status: 'RESULT_SUBMITTED',
            patientProgress: 'COMPLETED',
            patientNote: 'Đã siêu âm xong',
            issuedAt: '2026-12-04T16:58:00.000Z',
            submittedAt: '2026-12-04T17:05:00.000Z',
            reviewedAt: null,
            documents: [
              {
                id: 'doc-1',
                documentName: 'Kết quả siêu âm tim.pdf',
                documentType: 'IMAGING_XRAY_CT',
                fileUrl: null,
                downloadAvailable: true,
                recordedDate: '2026-12-04',
              },
            ],
          },
        }}
      />,
    );

    expect(
      screen.getByText(/V\. Chỉ định khám thêm \/ Chuyển tuyến/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/REF-F183CA02/)).toBeInTheDocument();
    expect(screen.getByText('Khoa tim mạch')).toBeInTheDocument();
    expect(screen.getByText('siêu âm tim')).toBeInTheDocument();
    expect(screen.getByText('Kết quả siêu âm tim.pdf')).toBeInTheDocument();
    expect(screen.getByText('Tuân thủ một phần')).toBeInTheDocument();
    expect(screen.getByText(/Quên uống 1 buổi tối/)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Đánh dấu đã đối chiếu' }),
    );

    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledWith('ref-1');
      expect(screen.getByText('Đã đối chiếu')).toBeInTheDocument();
    });
  });
});
