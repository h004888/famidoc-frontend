import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemberVisitRecordView } from '../member-visit-record-view';
import type { BookVisitDetail } from '@/lib/api/medical-books.api';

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
    followUpDate: '2026-11-30',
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
  prescription: {
    id: 'rx-1',
    prescriptionCode: 'RX-001',
    status: 'ISSUED',
    prescribedDate: '2026-11-29',
    validUntil: '2026-12-04',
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
    expect(screen.getByText(/IV\. Tủ thuốc ở nhà/i)).toBeInTheDocument();
    expect(screen.getByText(/Omega 3/)).toBeInTheDocument();
    expect(screen.getByText(/V\. Xử trí & Đơn thuốc/i)).toBeInTheDocument();
    expect(screen.getAllByText(/30\/11\/2026/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('bach-mai-prescription-sheet')).toBeInTheDocument();
  });
});
