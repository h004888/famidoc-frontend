import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DoctorContractReviewView } from '../doctor-contract-review-view';
import type { FourPartyContract } from '@/features/four-party-contract';
import { contractsApi, patientsApi } from '@/lib/api';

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

vi.mock('@documenso/embed-react', () => ({
  EmbedSignDocument: ({
    token,
    onDocumentCompleted,
  }: {
    token: string;
    onDocumentCompleted?: (detail: unknown) => void;
  }) => (
    <div data-testid="mock-documenso-form" data-token={token}>
      <button
        type="button"
        onClick={() => onDocumentCompleted?.({ completed: true })}
      >
        Hoàn tất ký trên Documenso
      </button>
    </div>
  ),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    contractsApi: {
      ...actual.contractsApi,
      getMedicalContractById: vi.fn(),
      getCareSummary: vi.fn(),
      acceptClinicalReview: vi.fn(),
      rejectContract: vi.fn(),
      getSigningSession: vi.fn(),
      syncDocumenso: vi.fn(),
      downloadSignedPdf: vi.fn(),
    },
    patientsApi: {
      ...actual.patientsApi,
      downloadDocumentFile: vi.fn(),
    },
  };
});

const mockCareSummary = {
  contractId: 'ct-4p-doc-01',
  contractNumber: 'HD-4P-2026-0001',
  packageName: 'Gói Chăm Sóc Toàn Diện Gia Đình',
  familyAddress: '123 Đường Nguyễn Trãi, Quận 1, TP.HCM',
  totalMembers: 2,
  clinicalAlerts: ['Thành viên Nguyễn Văn An có dị ứng mức độ sốc phản vệ'],
  householdScreening: {
    specialConditions: ['RECENT_SURGERY_RECOVERY'],
    careGoals: 'Kiểm soát huyết áp và phục hồi sau mổ',
    additionalNotes: 'Ưu tiên khám buổi sáng',
    ageGroups: ['ELDERLY'],
    careCategories: ['CHRONIC_CARE'],
  },
  members: [
    {
      patientId: 'pat-1',
      fullName: 'Nguyễn Văn An',
      dateOfBirth: '1958-04-10',
      age: 68,
      gender: 'MALE',
      relationshipToHead: 'SELF',
      bloodType: 'O+',
      heightCm: 168,
      weightKg: 65,
      chronicDiseases: 'Tăng huyết áp',
      currentMedications: 'Amlodipine 5mg buổi sáng',
      surgicalAndHospitalHistory: 'Mổ ruột thừa năm 2018',
      chronicConditions: [
        { id: 'cc-1', conditionName: 'Tăng huyết áp', icd10Code: 'I10', notes: 'Ổn định' },
      ],
      allergies: [
        {
          id: 'al-1',
          allergenName: 'Penicillin',
          severity: 'LIFE_THREATENING_ANAPHYLAXIS',
          clinicalManifestation: 'Khó thở, phù mạch',
        },
      ],
      documents: [
        {
          id: 'doc-file-1',
          documentName: 'Xét nghiệm máu T11.pdf',
          documentType: 'LAB_RESULT',
          downloadPath: '/api/v1/patients/pat-1/documents/doc-file-1/file',
        },
      ],
    },
  ],
};

const mockContract: FourPartyContract = {
  id: 'ct-4p-doc-01',
  contractNumber: 'HD-4P-2026-0001',
  status: 'FAMILY_SIGNED',
  createdAt: '2026-03-31T08:00:00Z',
  packageId: 'pkg-family-comp',
  packageName: 'Gói Chăm Sóc Toàn Diện Gia Đình',
  packagePrice: 6800000,
  durationMonths: 12,
  membersCount: 4,
  familyId: 'fam-101',
  familyRepresentativeName: 'Nguyễn Văn An',
  familyRepresentativePhone: '0912345678',
  familyAddress: '123 Đường Nguyễn Trãi, Quận 1, TP.HCM',
  facilityId: 'fac-01',
  facilityName: 'Phòng khám Đa khoa Quốc tế FamiCare Sài Gòn',
  doctorId: 'doc-01',
  doctorName: 'BS. CKII Lê Hoàng Nam',
  doctorTitle: 'Bác sĩ Gia đình • Phó trưởng khoa Nội tổng quát',
  members: [],
  signatures: {
    family: {
      signedBy: 'Nguyễn Văn An',
      signerRole: 'FAMILY',
      signedAt: '2026-03-31T08:15:00Z',
      sha256Hash: 'fam-sha256-hash-89a2',
    },
  },
};

describe('DoctorContractReviewView (Documenso signing, tracking & 4/4 PDF preview)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:doctor-signed-pdf');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.mocked(contractsApi.downloadSignedPdf).mockResolvedValue(
      new Blob(['%PDF-1.7'], { type: 'application/pdf' })
    );
    vi.mocked(contractsApi.getCareSummary).mockResolvedValue(mockCareSummary as never);
    vi.mocked(patientsApi.downloadDocumentFile).mockResolvedValue(
      new Blob(['%PDF-1.4'], { type: 'application/pdf' })
    );
    vi.mocked(contractsApi.acceptClinicalReview).mockResolvedValue({
      id: 'ct-4p-doc-01',
      contractStatus: 'PENDING_APPROVAL',
      documensoEnvelopeId: 'env-new-1',
    } as never);
    vi.mocked(contractsApi.rejectContract).mockResolvedValue({
      id: 'ct-4p-doc-01',
      contractStatus: 'APPROVAL_REJECTED',
      rejectionReason: 'Vượt phạm vi chuyên khoa ngoại trú',
    } as never);
    vi.mocked(contractsApi.getSigningSession).mockResolvedValue({
      contractId: 'ct-4p-doc-01',
      contractNumber: 'HD-4P-2026-0001',
      contractStatus: 'PENDING_APPROVAL',
      signerRole: 'ASSIGNED_DOCTOR',
      alreadySigned: false,
      canSign: true,
      signingToken: 'tok-doctor',
      signingUrl: 'https://sign.famidoc.online/sign/tok-doctor',
      signedRoles: ['FAMILY_REP'],
      signedPdfUrl: null,
    });
    vi.mocked(contractsApi.syncDocumenso).mockResolvedValue({
      synced: true,
      contractId: 'ct-4p-doc-01',
      contractStatus: 'PENDING_APPROVAL',
      signedRoles: ['FAMILY_REP', 'ASSIGNED_DOCTOR'],
      signedPdfUrl: null,
    });
  });

  it('renders only back link and Documenso signing embed before doctor signs', async () => {
    render(<DoctorContractReviewView contract={mockContract} />);

    expect(
      screen.getByRole('link', { name: /Quay lại Danh sách Hợp đồng/i })
    ).toHaveAttribute('href', '/doctor/contracts');
    expect(screen.queryByTestId('doctor-post-signing-tracking')).toBeNull();
    expect(screen.queryByTestId('doctor-signed-pdf-preview-section')).toBeNull();

    await waitFor(() => {
      expect(screen.getByTestId('mock-documenso-form')).toHaveAttribute(
        'data-token',
        'tok-doctor'
      );
    });
  });

  it('transitions to 4-party tracking view after doctor signs (2/4) without duplicate green banners', async () => {
    const handleSignSuccess = vi.fn();

    render(
      <DoctorContractReviewView
        contract={mockContract}
        onSignSuccess={handleSignSuccess}
      />
    );

    const completeBtn = await screen.findByRole('button', {
      name: /Hoàn tất ký trên Documenso/i,
    });
    fireEvent.click(completeBtn);

    await waitFor(() => {
      expect(contractsApi.syncDocumenso).toHaveBeenCalledWith('ct-4p-doc-01');
      expect(handleSignSuccess).toHaveBeenCalled();
    });

    expect(
      screen.getByTestId('doctor-post-signing-tracking')
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('doctor-signing-progress-count')
    ).toHaveTextContent('2 / 4 bên (50%)');
    expect(screen.getByTestId('doctor-party-status-family')).toHaveTextContent(
      'Đã ký'
    );
    expect(screen.getByTestId('doctor-party-status-doctor')).toHaveTextContent(
      'Đã ký'
    );
    expect(
      screen.getByTestId('doctor-party-status-facility')
    ).toHaveTextContent('Đang chờ ký');
    expect(
      screen.getByTestId('doctor-party-status-platform')
    ).toHaveTextContent('Đang chờ ký');
    expect(screen.queryByTestId('mock-documenso-form')).toBeNull();
  });

  it('renders inline PDF preview when all 4/4 parties have signed', async () => {
    const allSignedContract: FourPartyContract = {
      ...mockContract,
      status: 'PENDING_PAYMENT',
      signatures: {
        ...mockContract.signatures,
        doctor: {
          signedBy: 'BS. CKII Lê Hoàng Nam',
          signerRole: 'DOCTOR',
          signedAt: '2026-03-31T08:20:00Z',
          sha256Hash: 'doc-sha256-hash-1234',
        },
        facility: {
          signedBy: 'Phòng khám Đa khoa Quốc tế FamiCare Sài Gòn',
          signerRole: 'FACILITY',
          signedAt: '2026-03-31T08:25:00Z',
          sha256Hash: 'fac-sha256-hash-5678',
        },
        platform: {
          signedBy: 'Nền tảng FamiDoc',
          signerRole: 'PLATFORM',
          signedAt: '2026-03-31T08:30:00Z',
          sha256Hash: 'adm-sha256-hash-9012',
        },
      },
    };

    render(<DoctorContractReviewView contract={allSignedContract} />);

    expect(
      screen.getByTestId('doctor-signed-pdf-preview-section')
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Hợp đồng đã hoàn tất đủ 4\/4 chữ ký/i)
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(contractsApi.downloadSignedPdf).toHaveBeenCalledWith('ct-4p-doc-01');
      expect(screen.getByTestId('doctor-signed-pdf-iframe')).toHaveAttribute(
        'src',
        'blob:doctor-signed-pdf'
      );
    });
  });

  it('displays waiting state when Bên A (FAMILY_REP) has not signed yet (HTTP 409)', async () => {
    vi.mocked(contractsApi.getSigningSession).mockRejectedValueOnce(
      Object.assign(
        new Error('Chờ Đại diện gia đình (Bên A) ký hợp đồng trước.'),
        { status: 409 }
      )
    );

    render(<DoctorContractReviewView contract={mockContract} />);

    await waitFor(() => {
      expect(
        screen.getByText(/Chờ Đại diện gia đình \(Bên A\) ký hợp đồng trước/i)
      ).toBeInTheDocument();
    });
  });

  it('hiển thị hồ sơ sức khỏe ban đầu, cảnh báo đỏ, tải tài liệu qua JWT Blob và không mở Documenso khi PENDING_DOCTOR_REVIEW', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => ({} as Window));
    const pendingReviewContract: FourPartyContract = {
      ...mockContract,
      status: 'DRAFT',
      rawContractStatus: 'PENDING_DOCTOR_REVIEW',
      approvalDeadlineAt: '2026-12-05T08:00:00Z',
      signatures: {},
    };

    render(<DoctorContractReviewView contract={pendingReviewContract} />);

    expect(
      await screen.findByTestId('clinical-alerts-banner')
    ).toHaveTextContent(/sốc phản vệ/i);
    expect(
      screen.getByTestId('household-age-groups-summary')
    ).toHaveTextContent(/Người cao tuổi.*1/i);
    expect(
      screen.getByTestId('household-screening-overview')
    ).toHaveTextContent('CHRONIC_CARE');
    expect(screen.getByTestId('health-member-card-pat-1')).toHaveTextContent('Nguyễn Văn An');
    expect(screen.getByTestId('health-member-card-pat-1')).toHaveTextContent('I10');
    expect(screen.getByTestId('health-member-card-pat-1')).toHaveTextContent('Amlodipine 5mg');
    expect(screen.getByTestId('health-member-card-pat-1')).toHaveTextContent('Mổ ruột thừa năm 2018');
    expect(screen.getByTestId('health-member-card-pat-1')).toHaveTextContent('BMI 23.0');
    expect(screen.queryByTestId('doctor-Documenso-signing-section')).toBeNull();

    // Tải tài liệu đính kèm qua patientsApi.downloadDocumentFile (kèm JWT)
    fireEvent.click(screen.getByRole('button', { name: /Xét nghiệm máu T11\.pdf/i }));
    await waitFor(() => {
      expect(patientsApi.downloadDocumentFile).toHaveBeenCalledWith('pat-1', 'doc-file-1');
      expect(openSpy).toHaveBeenCalledWith('blob:doctor-signed-pdf', '_blank', 'noopener,noreferrer');
    });
  });

  it('cho phép bác sĩ chấp nhận thẩm định kèm ghi chú và mở ngay khung ký Documenso', async () => {
    const pendingReviewContract: FourPartyContract = {
      ...mockContract,
      status: 'DRAFT',
      rawContractStatus: 'PENDING_DOCTOR_REVIEW',
      signatures: {},
    };

    render(<DoctorContractReviewView contract={pendingReviewContract} />);

    await screen.findByTestId('doctor-clinical-review-actions');
    fireEvent.change(screen.getByLabelText(/Ghi chú chuyên môn khi tiếp nhận/i), {
      target: { value: 'Đủ điều kiện theo dõi tại nhà' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Chấp nhận tiếp nhận & Mở ký hợp đồng/i })
    );

    await waitFor(() => {
      expect(contractsApi.acceptClinicalReview).toHaveBeenCalledWith(
        'ct-4p-doc-01',
        'Đủ điều kiện theo dõi tại nhà'
      );
    });
    expect(await screen.findByTestId('doctor-Documenso-signing-section')).toBeInTheDocument();
  });

  it('bắt buộc nhập lý do chuyên môn khi từ chối tiếp nhận và chuyển sang trạng thái đã từ chối', async () => {
    const pendingReviewContract: FourPartyContract = {
      ...mockContract,
      status: 'DRAFT',
      rawContractStatus: 'PENDING_DOCTOR_REVIEW',
      signatures: {},
    };

    render(<DoctorContractReviewView contract={pendingReviewContract} />);

    await screen.findByTestId('doctor-clinical-review-actions');
    fireEvent.click(screen.getByRole('button', { name: /^Từ chối tiếp nhận$/i }));

    expect(screen.getByTestId('doctor-reject-dialog')).toBeInTheDocument();

    // Bấm xác nhận khi chưa nhập lý do -> chặn & báo lỗi
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối tiếp nhận/i }));
    expect(
      screen.getByText(/Vui lòng nhập lý do chuyên môn trước khi xác nhận từ chối tiếp nhận/i)
    ).toBeInTheDocument();
    expect(contractsApi.rejectContract).not.toHaveBeenCalled();

    // Nhập lý do & xác nhận
    fireEvent.change(screen.getByLabelText(/Lý do chuyên môn từ chối tiếp nhận/i), {
      target: { value: 'Vượt phạm vi chuyên khoa ngoại trú' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối tiếp nhận/i }));

    await waitFor(() => {
      expect(contractsApi.rejectContract).toHaveBeenCalledWith(
        'ct-4p-doc-01',
        'Vượt phạm vi chuyên khoa ngoại trú'
      );
    });
    expect(
      await screen.findByTestId('doctor-contract-rejected-banner')
    ).toHaveTextContent('Vượt phạm vi chuyên khoa ngoại trú');
    expect(screen.queryByTestId('doctor-Documenso-signing-section')).toBeNull();
  });

  it('không lặp đôi cảnh báo đỏ sốc phản vệ (Penicillin), hiển thị địa chỉ thăm khám và Việt hóa RELATIVE', async () => {
    vi.mocked(contractsApi.getCareSummary).mockResolvedValueOnce({
      ...mockCareSummary,
      familyAddress: 'Số 12 Nguyễn Trãi, Thanh Xuân, Hà Nội',
      clinicalAlerts: [
        'Dị ứng nặng / Nguy cơ sốc phản vệ: Nguyễn Văn An (Penicillin)',
      ],
      members: [
        {
          ...mockCareSummary.members[0],
          relationshipToHead: 'RELATIVE',
        },
      ],
    } as never);

    const pendingReviewContract: FourPartyContract = {
      ...mockContract,
      status: 'DRAFT',
      rawContractStatus: 'PENDING_DOCTOR_REVIEW',
      signatures: {},
    };

    render(<DoctorContractReviewView contract={pendingReviewContract} />);

    const banner = await screen.findByTestId('clinical-alerts-banner');
    const items = banner.querySelectorAll('li');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Dị ứng nặng / Nguy cơ sốc phản vệ: Nguyễn Văn An (Penicillin)');
    expect(screen.getByTestId('initial-health-assessment-panel')).toHaveTextContent('1 cảnh báo lâm sàng');
    expect(screen.getByTestId('household-family-address')).toHaveTextContent(
      'Số 12 Nguyễn Trãi, Thanh Xuân, Hà Nội'
    );
    expect(screen.getByTestId('health-member-card-pat-1')).toHaveTextContent('Người thân');
    expect(screen.getByTestId('health-member-card-pat-1')).not.toHaveTextContent('RELATIVE');
  });

  it('hiển thị banner đã hủy và không gọi Documenso khi hợp đồng TERMINATED hoặc CANCELLED', async () => {
    const terminatedContract: FourPartyContract = {
      ...mockContract,
      status: 'CANCELLED',
      rawContractStatus: 'TERMINATED',
      signatures: {},
    };

    render(<DoctorContractReviewView contract={terminatedContract} />);

    expect(
      await screen.findByTestId('doctor-contract-cancelled-banner')
    ).toHaveTextContent(/Hợp đồng đã kết thúc hoặc bị hủy/i);
    expect(screen.queryByTestId('doctor-Documenso-signing-section')).toBeNull();
    expect(contractsApi.getSigningSession).not.toHaveBeenCalled();
  });

  it('hiển thị lại ghi chú chuyên môn và thời điểm thẩm định của bác sĩ sau khi chấp nhận', async () => {
    const reviewedContract: FourPartyContract = {
      ...mockContract,
      doctorReviewedAt: '2026-12-04T09:00:00Z',
      doctorReviewNote: 'Đủ điều kiện theo dõi tại nhà, lưu ý dị ứng Penicillin',
    };

    render(<DoctorContractReviewView contract={reviewedContract} />);

    const noteCard = await screen.findByTestId('doctor-clinical-review-note-summary');
    expect(noteCard).toHaveTextContent(
      'Đủ điều kiện theo dõi tại nhà, lưu ý dị ứng Penicillin'
    );
    expect(noteCard).toHaveTextContent(/Thẩm định lúc/i);
  });

  it('chặn lý do từ chối dưới 5 ký tự hoặc trên 1000 ký tự và xóa trạng thái khi đóng mở lại khung từ chối', async () => {
    const pendingReviewContract: FourPartyContract = {
      ...mockContract,
      status: 'DRAFT',
      rawContractStatus: 'PENDING_DOCTOR_REVIEW',
      signatures: {},
    };

    render(<DoctorContractReviewView contract={pendingReviewContract} />);

    await screen.findByTestId('doctor-clinical-review-actions');
    const toggleBtn = screen.getByRole('button', { name: /^Từ chối tiếp nhận$/i });
    fireEvent.click(toggleBtn);

    const textarea = screen.getByLabelText(/Lý do chuyên môn từ chối tiếp nhận/i);

    // Dưới 5 ký tự -> chặn inline
    fireEvent.change(textarea, { target: { value: 'abcd' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối tiếp nhận/i }));
    expect(screen.getByTestId('doctor-reject-dialog')).toHaveTextContent(
      'Lý do từ chối cần tối thiểu 5 ký tự.'
    );
    expect(contractsApi.rejectContract).not.toHaveBeenCalled();

    // Trên 1000 ký tự -> chặn inline
    fireEvent.change(textarea, { target: { value: 'a'.repeat(1001) } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối tiếp nhận/i }));
    expect(screen.getByTestId('doctor-reject-dialog')).toHaveTextContent(
      /không được vượt quá 1000 ký tự/i
    );
    expect(contractsApi.rejectContract).not.toHaveBeenCalled();

    // Đóng khung bằng nút toggle -> reset lý do và lỗi cũ
    fireEvent.click(toggleBtn);
    expect(screen.queryByTestId('doctor-reject-dialog')).toBeNull();

    // Mở lại -> input trống và không còn lỗi cũ
    fireEvent.click(toggleBtn);
    expect(screen.getByLabelText(/Lý do chuyên môn từ chối tiếp nhận/i)).toHaveValue('');
    expect(screen.queryByText(/không được vượt quá 1000 ký tự/i)).toBeNull();

    // Nhập đủ 5 ký tự hợp lệ -> gọi API
    fireEvent.change(screen.getByLabelText(/Lý do chuyên môn từ chối tiếp nhận/i), {
      target: { value: 'Quá tả' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối tiếp nhận/i }));
    await waitFor(() => {
      expect(contractsApi.rejectContract).toHaveBeenCalledWith('ct-4p-doc-01', 'Quá tả');
    });
  });
});
