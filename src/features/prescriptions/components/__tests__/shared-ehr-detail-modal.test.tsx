import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { medicalBooksApi, type BookVisitDetail, type TimelineEvent } from '@/lib/api/medical-books.api';
import { SharedEhrDetailModal } from '../shared-ehr-detail-modal';

const sampleVisit: BookVisitDetail = {
  id: 'enc-1',
  scheduledDate: '2026-12-19',
  scheduledTime: '22:38:00',
  encounterType: 'HOME_VISIT',
  doctorName: 'BS. Lưu Hồng Hải',
  isFinalized: true,
  finalizedAt: '2026-12-19T15:38:00.000Z',
  patient: {
    id: 'pat-1',
    familyId: 'fam-1',
    fullName: 'Phạm Xuân Hùng',
    dateOfBirth: '1998-05-10',
    gender: 'MALE',
  } as any,
  exam: {
    chiefComplaint: 'Sốt nhẹ, đau họng',
    clinicalFindings: 'Họng đỏ nhẹ',
    icd10Code: 'J02',
    icd10Diagnosis: 'Viêm họng cấp',
    treatmentPlan: 'Uống thuốc và theo dõi',
  },
  vitals: {
    systolicBp: 120,
    diastolicBp: 80,
    heartRate: 76,
    recordedAt: '2026-12-19T15:38:00.000Z',
    source: 'DRAFT',
  },
  prescription: {
    id: 'rx-1',
    prescriptionCode: 'FMD-90bd3ba6-e527-4098-8324-d0c30648169b',
    status: 'ISSUED',
    prescribedDate: '2026-12-19T15:38:00.000Z',
    validUntil: '2026-12-26T15:38:00.000Z',
    instructions: 'Uống sau ăn',
    replaces: { id: 'rx-0', prescriptionCode: 'FMD-old-code-0001' },
    replacementReason: 'Điều chỉnh liều',
    details: [
      {
        id: 'd-1',
        medicationName: 'Paracetamol',
        strength: '500mg',
        dosage: '1 viên',
        frequency: 'Sáng',
        durationDays: 5,
        quantity: 5,
        unit: 'viên',
        administrationRoute: 'Uống',
      } as any,
    ],
  } as any,
  referralOrder: {
    id: 'ref-1',
    referralCode: 'REF-001',
    targetFacilityName: 'Bệnh viện Bạch Mai',
    reasonForReferral: 'Khám chuyên khoa Tai mũi họng',
    clinicalSummary: 'Viêm họng kéo dài',
    status: 'ISSUED',
    patientProgress: 'PENDING',
    issuedAt: '2026-12-19T15:38:00.000Z',
    documents: [],
  },
  recipient: { id: 'u-1', name: 'Phạm Xuân Hùng' },
};

describe('SharedEhrDetailModal (Task 2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('mở node PRESCRIPTION ở sub-tab Đơn thuốc với BachMaiPrescriptionSheet và ẩn mã FMD-... khi hidePrescriptionCodes=true', async () => {
    vi.spyOn(medicalBooksApi, 'visit').mockResolvedValueOnce(sampleVisit);

    const rxEvent: TimelineEvent = {
      id: 'rx-1',
      type: 'PRESCRIPTION',
      occurredAt: '2026-12-19T15:38:00.000Z',
      title: 'Đơn thuốc',
      summary: null,
      actorName: 'BS. Lưu Hồng Hải',
      source: 'CLINICAL',
      link: { encounterId: 'enc-1' },
      canOpenDetail: true,
      attachments: [],
    };

    render(
      <SharedEhrDetailModal
        event={rxEvent}
        patientId="pat-1"
        viewerRole="DOCTOR"
        hidePrescriptionCodes
        busyId=""
        onClose={vi.fn()}
        onDownload={vi.fn()}
        onDownloadAll={vi.fn()}
        onViewImages={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    expect(await screen.findByText(/Paracetamol/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đơn thuốc' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(dialog).not.toHaveTextContent(/FMD-90bd3ba6/i);
    expect(dialog).not.toHaveTextContent(/FMD-old-code-0001/i);
  });

  it('mở node REFERRAL ở sub-tab Phiếu chỉ định và ẩn nút thao tác riêng của gia đình khi viewerRole=HEALTHCARE_FACILITY', async () => {
    vi.spyOn(medicalBooksApi, 'visit').mockResolvedValueOnce(sampleVisit);

    const refEvent: TimelineEvent = {
      id: 'ref-1',
      type: 'REFERRAL',
      occurredAt: '2026-12-19T15:38:00.000Z',
      title: 'Phiếu chuyển tuyến',
      summary: 'Bệnh viện Bạch Mai',
      actorName: 'BS. Lưu Hồng Hải',
      source: 'CLINICAL',
      link: { encounterId: 'enc-1' },
      canOpenDetail: true,
      attachments: [],
    };

    render(
      <SharedEhrDetailModal
        event={refEvent}
        patientId="pat-1"
        viewerRole="HEALTHCARE_FACILITY"
        hidePrescriptionCodes
        busyId=""
        onClose={vi.fn()}
        onDownload={vi.fn()}
        onDownloadAll={vi.fn()}
        onViewImages={vi.fn()}
      />,
    );

    expect(await screen.findByText('Bệnh viện Bạch Mai')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Phiếu chỉ định' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.queryByRole('button', { name: /Nộp kết quả|Cập nhật kết quả/i }),
    ).not.toBeInTheDocument();
  });

  it('mở node DOCUMENT (không có encounterId) và hiển thị đầy đủ thông tin + tệp đính kèm', async () => {
    const onDownload = vi.fn();
    const docEvent: TimelineEvent = {
      id: 'doc-1',
      type: 'DOCUMENT',
      occurredAt: '2026-12-18T08:00:00.000Z',
      title: 'Kết quả xét nghiệm máu',
      summary: 'Chỉ số bình thường',
      actorName: null,
      source: 'FAMILY_UPLOAD',
      link: { documentId: 'doc-1' },
      canOpenDetail: true,
      attachments: [
        {
          id: 'att-1',
          name: 'xet-nghiem.pdf',
          downloadAvailable: true,
          isImage: false,
        },
      ],
    };

    render(
      <SharedEhrDetailModal
        event={docEvent}
        patientId="pat-1"
        viewerRole="FAMILY_REP"
        busyId=""
        onClose={vi.fn()}
        onDownload={onDownload}
        onDownloadAll={vi.fn()}
        onViewImages={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Kết quả xét nghiệm máu');
    expect(dialog).toHaveTextContent('Chỉ số bình thường');
    fireEvent.click(screen.getByRole('button', { name: /xet-nghiem\.pdf/i }));
    await waitFor(() => expect(onDownload).toHaveBeenCalledWith('att-1', 'xet-nghiem.pdf'));
  });
});
