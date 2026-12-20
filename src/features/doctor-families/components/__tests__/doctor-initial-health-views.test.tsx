import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DoctorFamiliesView } from '../doctor-families-view';
import { DoctorFamilyDetailView } from '../doctor-family-detail-view';
import { MemberEhrView } from '../member-ehr-view';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
import { doctorsApi, type DoctorFamilyDetailDto } from '@/lib/api/doctors.api';
import { medicalBooksApi } from '@/lib/api/medical-books.api';
import { patientsApi } from '@/lib/api/patients.api';

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const familyDetailFixture: DoctorFamilyDetailDto = {
  id: 'fam-101',
  representativeName: 'Nguyễn Văn An',
  representativePhone: '0912345678',
  emergencyPhone: '0987654321',
  homeAddress: '123 Nguyễn Trãi, Quận 1, TP.HCM',
  familyStatus: 'ACTIVE',
  contract: {
    id: 'ctr-1',
    contractNumber: 'MC-2026-001',
    status: 'ACTIVE',
    packageName: 'Gói Gia Đình Toàn Diện',
    startDate: '2026-11-01T00:00:00.000Z',
    endDate: '2027-11-01T00:00:00.000Z',
  },
  members: [
    {
      id: 'pat-1',
      fullName: 'Nguyễn Văn An',
      dateOfBirth: '1960-05-15',
      gender: 'MALE',
      relationshipToHead: 'SELF',
      bloodType: 'O+',
      heightCm: 170,
      weightKg: 70,
      chronicDiseases: 'Tăng huyết áp',
      currentMedications: 'Losartan 50mg uống sáng',
      surgicalAndHospitalHistory: 'Đặt stent mạch vành 2022',
      status: 'ACTIVE',
      chronicConditions: [
        {
          id: 'cc-1',
          conditionName: 'Tăng huyết áp nguyên phát',
          icd10Code: 'I10',
          clinicalStatus: 'CONTROLLED',
          notes: 'Đo huyết áp hằng ngày',
        },
      ],
      allergies: [
        {
          id: 'al-1',
          allergenType: 'DRUG',
          allergenName: 'Penicillin',
          severity: 'LIFE_THREATENING_ANAPHYLAXIS',
          clinicalManifestation: 'Sốc phản vệ, khó thở',
        },
      ],
      documents: [
        {
          id: 'doc-init-1',
          documentName: 'Giấy ra viện tim mạch.pdf',
          documentType: 'DISCHARGE_SUMMARY',
          fileUrl: '/uploads/discharge.pdf',
          downloadPath: '/api/v1/patients/pat-1/documents/doc-init-1/file',
          recordedDate: '2026-10-01',
        },
      ],
    },
  ],
};

describe('DoctorFamilyDetailView & MemberEhrView — Hiển thị sức khỏe ban đầu', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(doctorsApi, 'getMyFamilyDetail').mockResolvedValue(familyDetailFixture);
    vi.spyOn(patientsApi, 'downloadDocumentFile').mockResolvedValue(
      new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    );
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', {
        writable: true,
        value: vi.fn(() => 'blob:member-init-doc'),
      });
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:member-init-doc');
    }
    if (!URL.revokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', {
        writable: true,
        value: vi.fn(),
      });
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }
  });

  it('DoctorFamilyDetailView hiển thị bệnh nền có cấu trúc kèm ICD-10, Việt hóa quan hệ hộ và tag dị ứng cảnh báo', async () => {
    render(<DoctorFamilyDetailView familyId="fam-101" />);

    expect((await screen.findAllByText(/Tăng huyết áp nguyên phát \(I10\)/i)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Chủ hộ/i).length).toBeGreaterThan(0);
    expect(screen.queryByText('SELF')).toBeNull();
    expect(screen.getAllByText('Penicillin').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Hồ sơ EHR/i })[0]).toHaveAttribute(
      'href',
      '/doctor/families/fam-101/members/pat-1',
    );
  });

  it('MemberEhrView hiển thị thông báo lỗi kèm nút Thử lại khi không tải được chi tiết gia đình', async () => {
    vi.spyOn(doctorsApi, 'getMyFamilyDetail')
      .mockRejectedValueOnce(new Error('Lỗi kết nối máy chủ'))
      .mockResolvedValueOnce(familyDetailFixture);
    vi.spyOn(medicalBooksApi, 'timeline').mockResolvedValue({
      items: [],
      nextCursor: null,
    });

    render(<MemberEhrView familyId="fam-101" memberId="pat-1" />);

    const errorBox = await screen.findByTestId('member-initial-health-error');
    expect(errorBox).toHaveTextContent('Lỗi kết nối máy chủ');

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByTestId('member-initial-health-baseline')).toBeInTheDocument();
  });

  it('MemberEhrView hiển thị đầy đủ Tình trạng sức khỏe ban đầu ngay cả khi bệnh nhân mới chưa có lượt khám', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => ({} as Window));
    vi.spyOn(medicalBooksApi, 'timeline').mockResolvedValue({
      items: [],
      nextCursor: null,
    });

    render(<MemberEhrView familyId="fam-101" memberId="pat-1" />);

    const baselineCard = await screen.findByTestId('member-initial-health-baseline');
    expect(baselineCard).toHaveTextContent('Tình trạng sức khỏe ban đầu & Tiền sử nền');
    expect(baselineCard).toHaveTextContent(/Nhóm máu\s*O\+/);
    expect(baselineCard).toHaveTextContent('170 cm');
    expect(baselineCard).toHaveTextContent('70 kg');
    expect(baselineCard).toHaveTextContent('24.2');
    expect(baselineCard).toHaveTextContent('Tăng huyết áp nguyên phát');
    expect(baselineCard).toHaveTextContent('I10');
    expect(baselineCard).toHaveTextContent('Losartan 50mg uống sáng');
    expect(baselineCard).toHaveTextContent('Đặt stent mạch vành 2022');
    expect(screen.getByTestId('member-anaphylaxis-alert')).toHaveTextContent('Penicillin');

    // Timeline vẫn hiển thị trạng thái chưa có hoạt động phía dưới
    expect(await screen.findByText('Chưa có hoạt động')).toBeInTheDocument();

    // Tải tài liệu ban đầu qua JWT Blob
    fireEvent.click(screen.getByRole('button', { name: /Giấy ra viện tim mạch\.pdf/i }));
    await waitFor(() => {
      expect(patientsApi.downloadDocumentFile).toHaveBeenCalledWith('pat-1', 'doc-init-1');
      expect(openSpy).toHaveBeenCalledWith('blob:member-init-doc', '_blank', 'noopener,noreferrer');
    });
  });

  it('MemberEhrView hiển thị đồng thời Tiền sử nền và dòng thời gian khám khi bệnh nhân đã có lịch sử khám', async () => {
    vi.spyOn(medicalBooksApi, 'timeline').mockResolvedValue({
      items: [
        {
          id: 'visit-1',
          type: 'VISIT',
          occurredAt: '2026-11-20T09:00:00.000Z',
          title: 'Khám định kỳ tăng huyết áp tại nhà',
          summary: 'Huyết áp 125/80 mmHg, duy trì phác đồ hiện tại.',
          actorName: 'BS. Lê Hoàng Nam',
          source: 'CLINICAL',
          link: { encounterId: 'enc-1' },
          canOpenDetail: true,
          attachments: [],
        },
      ],
      nextCursor: null,
    });

    render(<MemberEhrView familyId="fam-101" memberId="pat-1" />);

    expect(await screen.findByTestId('member-initial-health-baseline')).toBeInTheDocument();
    expect(await screen.findByText('Khám định kỳ tăng huyết áp tại nhà')).toBeInTheDocument();
  });

  it('DoctorFamiliesView hiển thị tách biệt 2 hợp đồng của cùng 1 tài khoản theo contractId và hiện rõ careGroupName, homeVisitAddress, onSiteContact', async () => {
    vi.spyOn(doctorsApi, 'getMyFamilies').mockResolvedValueOnce([
      {
        id: 'ctr-1',
        contractId: 'ctr-1',
        familyId: 'fam-101',
        careGroupName: 'Gia đình nhỏ Q.7',
        isProxyRegistration: false,
        homeAddress: '10 Nguyễn Lương Bằng, Q.7',
        homeVisitAddress: '10 Nguyễn Lương Bằng, Q.7',
        representativeName: 'Nguyễn Văn An',
        representativePhone: '0901111111',
        representative: { fullName: 'Nguyễn Văn An', phone: '0901111111' },
        onSiteContact: null,
        familyStatus: 'ACTIVE',
        memberCount: 2,
        contract: {
          id: 'ctr-1',
          contractNumber: 'MC-001',
          status: 'ACTIVE',
          packageName: 'Gói Đồng hành',
          startDate: '2026-11-01T00:00:00.000Z',
          endDate: '2027-02-01T00:00:00.000Z',
        },
      },
      {
        id: 'ctr-2',
        contractId: 'ctr-2',
        familyId: 'fam-101',
        careGroupName: 'Bố mẹ Q.3',
        isProxyRegistration: true,
        homeAddress: '10 Nguyễn Lương Bằng, Q.7',
        homeVisitAddress: '20 Võ Văn Tần, Q.3',
        representativeName: 'Nguyễn Văn An',
        representativePhone: '0901111111',
        representative: { fullName: 'Nguyễn Văn An', phone: '0901111111' },
        onSiteContact: { name: 'Ông Nguyễn Văn Hùng', phone: '0909888777', relation: 'Bố' },
        familyStatus: 'ACTIVE',
        memberCount: 2,
        contract: {
          id: 'ctr-2',
          contractNumber: 'MC-002',
          status: 'ACTIVE',
          packageName: 'Gói Cao tuổi',
          startDate: '2026-11-01T00:00:00.000Z',
          endDate: '2027-02-01T00:00:00.000Z',
        },
      },
    ]);

    render(<DoctorFamiliesView />);

    const row1 = await screen.findByTestId('doctor-family-row-ctr-1');
    const row2 = screen.getByTestId('doctor-family-row-ctr-2');
    expect(row1).toHaveTextContent('Gia đình nhỏ Q.7');
    expect(row1).toHaveTextContent('Đại diện: Nguyễn Văn An');
    expect(row2).toHaveTextContent('Bố mẹ Q.3');
    expect(row2).toHaveTextContent('Đăng ký hộ');
    expect(row2).toHaveTextContent('Đại diện: Nguyễn Văn An');
    expect(screen.getAllByRole('link', { name: /Xem chi tiết/i })[1]).toHaveAttribute(
      'href',
      '/doctor/families/ctr-2',
    );
  });

  it('DoctorFamilyDetailView nhận contractId và hiển thị cả Người đại diện lẫn Người liên hệ tại điểm khám', async () => {
    vi.spyOn(doctorsApi, 'getMyFamilyDetail').mockResolvedValueOnce({
      ...familyDetailFixture,
      id: 'ctr-2',
      contractId: 'ctr-2',
      familyId: 'fam-101',
      careGroupName: 'Bố mẹ Q.3',
      isProxyRegistration: true,
      homeVisitAddress: '20 Võ Văn Tần, Q.3',
      representative: { fullName: 'Nguyễn Văn An', phone: '0901111111' },
      onSiteContact: { name: 'Ông Nguyễn Văn Hùng', phone: '0909888777', relation: 'Bố' },
      memberCount: 2,
    });

    render(<DoctorFamilyDetailView contractId="ctr-2" />);

    expect(await screen.findByRole('heading', { name: 'Bố mẹ Q.3' })).toBeInTheDocument();
    expect(screen.getByText('20 Võ Văn Tần, Q.3')).toBeInTheDocument();
    expect(screen.getByText(/Ông Nguyễn Văn Hùng \(Bố\)/)).toBeInTheDocument();
    expect(screen.getByText('0909888777')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Hồ sơ EHR/i })[0]).toHaveAttribute(
      'href',
      '/doctor/families/ctr-2/members/pat-1',
    );
  });

  it('MemberEhrView ấn vào node Hồ sơ mở modal xem chi tiết lần khám hoặc tài liệu mà không chặn nút tải tệp', async () => {
    vi.spyOn(medicalBooksApi, 'timeline').mockResolvedValue({
      items: [
        {
          id: 'visit-1',
          type: 'VISIT',
          occurredAt: '2026-11-20T09:00:00.000Z',
          title: 'Khám định kỳ tăng huyết áp tại nhà',
          summary: 'Huyết áp 125/80 mmHg.',
          actorName: 'BS. Lê Hoàng Nam',
          source: 'CLINICAL',
          link: { encounterId: 'enc-1' },
          canOpenDetail: true,
          attachments: [
            {
              id: 'att-1',
              name: 'don-thuoc.pdf',
              downloadAvailable: true,
              isImage: false,
            },
          ],
        },
        {
          id: 'doc-1',
          type: 'DOCUMENT',
          occurredAt: '2026-11-18T08:00:00.000Z',
          title: 'Kết quả xét nghiệm máu',
          summary: 'Chỉ số bình thường',
          actorName: null,
          source: 'FAMILY_UPLOAD',
          link: { documentId: 'doc-1' },
          canOpenDetail: true,
          attachments: [],
        },
      ],
      nextCursor: null,
    });
    const visitSpy = vi.spyOn(medicalBooksApi, 'visit').mockResolvedValue({
      encounterId: 'enc-1',
      encounterDate: '2026-11-20',
      encounterType: 'HOME_VISIT',
      doctorName: 'BS. Lê Hoàng Nam',
      patient: { id: 'pat-1', fullName: 'Nguyễn Văn An', familyId: 'fam-101' },
      exam: {
        reasonForVisit: 'Đau đầu nhẹ',
        examFindings: 'Tim phổi bình thường',
        treatmentPlan: 'Tiếp tục theo dõi',
        conclusion: 'Tăng huyết áp ổn định',
      },
      diagnoses: [
        { icd10Code: 'I10', diagnosisName: 'Tăng huyết áp vô căn', isPrimary: true },
      ],
      vitals: {
        systolicBp: 125,
        diastolicBp: 80,
        heartRate: 76,
        recordedAt: '2026-11-20T09:00:00.000Z',
        source: 'DRAFT',
      },
      finalizedAt: '2026-11-20T10:00:00.000Z',
      recipient: null,
      prescription: null,
      referralOrder: null,
    } as any);

    render(<MemberEhrView familyId="fam-101" memberId="pat-1" />);

    const visitTitle = await screen.findByText('Khám định kỳ tăng huyết áp tại nhà');

    // Click nút tải tệp không mở modal chi tiết
    fireEvent.click(screen.getByRole('button', { name: 'Tải don-thuoc.pdf' }));
    expect(visitSpy).not.toHaveBeenCalled();

    // Click vào node Khám -> mở modal và gọi medicalBooksApi.visit (hiển thị 3 sub-tab Lâm sàng / Đơn thuốc / Phiếu chỉ định)
    fireEvent.click(visitTitle);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Khám định kỳ tăng huyết áp tại nhà');
    expect(await screen.findByRole('button', { name: 'Lâm sàng' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Đơn thuốc' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Phiếu chỉ định' })).toBeInTheDocument();
    expect(visitSpy).toHaveBeenCalledWith('enc-1', expect.any(AbortSignal), 'pat-1');

    // Đóng modal và click node Tài liệu -> mở modal chi tiết tài liệu
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.click(screen.getByText('Kết quả xét nghiệm máu'));
    const docDialog = await screen.findByRole('dialog');
    expect(docDialog).toHaveTextContent('Kết quả xét nghiệm máu');
    expect(docDialog).toHaveTextContent('Chỉ số bình thường');
  });
});
