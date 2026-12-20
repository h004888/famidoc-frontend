import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { DoctorContractInitiationPanel } from '../doctor-contract-initiation-panel';
import { contractsApi, matchingApi, patientsApi, publicApi } from '@/lib/api';
import * as pricingPolicyApi from '@/lib/api/pricing-policy.api';
import { ApiError } from '@/lib/http/errors';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
  }),
}));

const mockDoctor = {
  id: 'doc-1',
  doctorName: 'Trương Hán Siêu',
  academicTitle: 'ThS. BS',
  specialty: 'Cơ xương khớp',
  specialtyKey: 'general',
  isVerified: true,
  isAvailable: true,
  panel: { activeCount: 10, maxCapacity: 30 },
  stats: {
    experienceYears: 21,
    ratingAvg: 4.99,
    totalReviews: 128,
    completedEncounters: 0,
  },
  facility: {
    id: 'fac-1',
    facilityName: 'Bệnh viện Nhi Đồng 1',
    address: '341 Sư Vạn Hạnh',
    verificationStatus: 'ACTIVE',
  },
  credentials: [],
  treatedCases: [],
  careModel: { serviceModes: [], commitments: [] },
  carePackages: [
    {
      id: 'pkg-3m',
      packageCode: 'DONG_HANH_V2',
      packageName: 'Đồng hành',
      durationMonths: 3,
      basePrice: 2850000,
      formattedPrice: '2.850.000đ',
      periodicVisitsQuota: 3,
      telehealthQuota: 4,
      includedMembers: 3,
      maxMembers: 6,
      additionalMemberMonthlyPrice: 75000,
    },
  ],
  reviews: { ratingAvg: 4.99, totalReviews: 128, items: [] },
};

const readyMembersFixture = [
  {
    id: 'pat-1',
    familyId: 'fam-1',
    fullName: 'Nguyễn Văn A',
    dateOfBirth: '1980-05-12',
    gender: 'MALE' as const,
    relationshipToHead: 'SELF',
    bloodType: 'O+',
    chronicDiseases: 'Tăng huyết áp',
    chronicConditions: [{ id: 'cc-1', conditionName: 'Tăng huyết áp', icd10Code: 'I10' }],
    allergies: [
      { id: 'al-1', allergenName: 'Penicillin', allergenType: 'DRUG' as const, severity: 'MODERATE' as const },
    ],
    documents: [],
    status: 'ACTIVE' as const,
  },
  {
    id: 'pat-2',
    familyId: 'fam-1',
    fullName: 'Trần Thị B',
    dateOfBirth: '1982-09-20',
    gender: 'FEMALE' as const,
    relationshipToHead: 'SPOUSE',
    bloodType: 'A+',
    chronicDiseases: 'Đái tháo đường type 2',
    chronicConditions: [{ id: 'cc-2', conditionName: 'Đái tháo đường type 2', icd10Code: 'E11' }],
    allergies: [
      { id: 'al-2', allergenName: 'Hải sản', allergenType: 'FOOD' as const, severity: 'MILD' as const },
    ],
    documents: [],
    status: 'ACTIVE' as const,
  },
  {
    id: 'pat-3',
    familyId: 'fam-1',
    fullName: 'Nguyễn Minh C',
    dateOfBirth: '2012-03-10',
    gender: 'MALE' as const,
    relationshipToHead: 'CHILD',
    bloodType: 'O+',
    chronicDiseases: 'Hen phế quản nhẹ',
    chronicConditions: [{ id: 'cc-3', conditionName: 'Hen phế quản nhẹ', icd10Code: 'J45' }],
    allergies: [
      { id: 'al-3', allergenName: 'Phấn hoa', allergenType: 'ENVIRONMENT' as const, severity: 'MILD' as const },
    ],
    documents: [],
    status: 'ACTIVE' as const,
  },
  {
    id: 'pat-4',
    familyId: 'fam-1',
    fullName: 'Nguyễn Thị D',
    dateOfBirth: '1952-01-15',
    gender: 'FEMALE' as const,
    relationshipToHead: 'PARENT',
    bloodType: 'B+',
    chronicDiseases: 'Suy tim nhẹ',
    chronicConditions: [{ id: 'cc-4', conditionName: 'Suy tim nhẹ', icd10Code: 'I50' }],
    allergies: [
      { id: 'al-4', allergenName: 'Aspirin', allergenType: 'DRUG' as const, severity: 'SEVERE' as const },
    ],
    documents: [],
    status: 'ACTIVE' as const,
  },
];

describe('DoctorContractInitiationPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
    window.sessionStorage.clear();
    vi.spyOn(patientsApi, 'getFamilyMembers').mockResolvedValue(readyMembersFixture as never);
    vi.spyOn(pricingPolicyApi, 'quoteCarePackage').mockImplementation(
      async (_packageId, payload) => {
        const count = payload.memberCount;
        const extra = Math.max(0, count - 3);
        const additionalMembersTotalVnd = extra * 75000 * 3;
        return {
          members: {
            requestedCount: count,
            includedCount: 3,
            additionalCount: extra,
            maxCount: 6,
          },
          pricing: {
            facilityTier: 'CENTRAL',
            doctorGroup: 'GROUP_3',
            pricingPolicyVersion: 1,
            doctorSurchargePerVisitVnd: 200000,
            tierSurchargePerVideoVnd: 80000,
            doctorSurchargeTotalVnd: 920000,
            basePriceVnd: 2850000,
            additionalMembersTotalVnd,
            totalPriceVnd: 2850000 + additionalMembersTotalVnd + 920000,
          },
          benefits: {
            quotas: { homeVisits: 3, videoConsultations: 4 },
          },
        } as never;
      }
    );
    vi.spyOn(matchingApi, 'getMatchingOptions').mockResolvedValue({
      areas: [
        {
          city: 'Thành phố Hà Nội',
          districts: ['Phường Láng Thượng', 'Phường Thượng Đình'],
        },
        {
          city: 'Thành phố Hồ Chí Minh',
          districts: ['Phường Bến Nghé'],
        },
      ],
      ageGroups: [],
      careCategories: [],
      academicTitles: [],
    } as never);
    vi.spyOn(contractsApi, 'getFamilyGateStatus').mockResolvedValue({
      hasActiveContract: false,
      activeContract: null,
      pendingContract: null,
      familyUnit: {
        id: 'fam-1',
        homeAddress: 'Số 10 Nguyễn Trãi, Phường Thượng Đình, Thành phố Hà Nội',
        emergencyPhone: '0900000000',
        representativeName: 'Nguyễn Văn A',
      },
      patientCount: 1,
    });
    vi.spyOn(contractsApi, 'previewFourPartyDraftPdf').mockResolvedValue(
      new Blob(['%PDF-1.4'], { type: 'application/pdf' })
    );
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', {
        writable: true,
        value: vi.fn(() => 'blob:mock-pdf'),
      });
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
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

  it('gửi đủ patientIds + khai báo sức khỏe, suy ra facility, ghép địa chỉ 2 phần và khởi tạo hợp đồng 4 bên', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    const initiateSpy = vi
      .spyOn(contractsApi, 'initiateFourPartyContract')
      .mockResolvedValueOnce({
        id: 'ctr-real-99',
        contractStatus: 'PENDING_DOCTOR_REVIEW',
      } as never);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        requestedMembers={3}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText(/ThS\. BS Trương Hán Siêu/i).length).toBeGreaterThanOrEqual(1);
    });
    expect(await screen.findByText(/Nguyễn Văn A/i)).toBeInTheDocument();

    expect(screen.getByTestId('contract-legal-preview')).toBeInTheDocument();

    fireEvent.change(
      screen.getByLabelText(/Điều khoản \/ Ghi chú thỏa thuận bổ sung/i),
      { target: { value: 'Ưu tiên thăm khám buổi sáng' } }
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i })
    );

    await waitFor(() => {
      expect(initiateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          packageId: 'pkg-3m',
          facilityId: 'fac-1',
          doctorId: 'doc-1',
          memberCount: 3,
          patientIds: ['pat-1', 'pat-2', 'pat-3'],
          homeVisitAddress: 'Số 10 Nguyễn Trãi, Phường Thượng Đình, Thành phố Hà Nội',
          additionalTerms: 'Ưu tiên thăm khám buổi sáng',
        })
      );
      expect(pushMock).toHaveBeenCalledWith(
        '/booking/tracking?contractId=ctr-real-99'
      );
    });
  });

  it('chặn gửi hồ sơ thẩm định khi chưa khai báo đủ số lượng thành viên theo gói', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    vi.spyOn(patientsApi, 'getFamilyMembers').mockResolvedValueOnce([readyMembersFixture[0]] as never);
    const initiateSpy = vi.spyOn(contractsApi, 'initiateFourPartyContract');

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        requestedMembers={3}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText(/ThS\. BS Trương Hán Siêu/i).length).toBeGreaterThanOrEqual(1);
      expect(
        (screen.getByLabelText(/1\. Tỉnh \/ Thành phố/i) as HTMLSelectElement).value
      ).toBe('Thành phố Hà Nội');
      expect(screen.getByTestId('intake-blocking-notice')).toHaveTextContent(/1\/3/);
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i })
    );

    expect(await screen.findByTestId('submit-error-alert')).toHaveTextContent(/thành viên/i);
    expect(initiateSpy).not.toHaveBeenCalled();
  });

  it('hiển thị lỗi từ máy chủ nếu khởi tạo hợp đồng thất bại và không điều hướng', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    vi.spyOn(contractsApi, 'initiateFourPartyContract').mockRejectedValueOnce(
      new Error('Bác sĩ đã đạt giới hạn tiếp nhận.')
    );

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={3}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText(/ThS\. BS Trương Hán Siêu/i).length).toBeGreaterThanOrEqual(1);
      expect(
        (screen.getByLabelText(/1\. Tỉnh \/ Thành phố/i) as HTMLSelectElement).value
      ).toBe('Thành phố Hà Nội');
      expect(
        (screen.getByLabelText(/Phường \/ Xã/i) as HTMLSelectElement).value
      ).toBe('Phường Thượng Đình');
      expect(screen.getByText(/3\/3 thành viên sẵn sàng/i)).toBeInTheDocument();
      expect(screen.queryByTestId('intake-blocking-notice')).toBeNull();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i })
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Bác sĩ đã đạt giới hạn tiếp nhận.'
      );
    });
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('kẹp requestedMembers=99 về trần maxMembers=6 và báo rõ số thành viên đã được điều chỉnh', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={99}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText(/6\s*thành viên/i).length).toBeGreaterThanOrEqual(1);
    });

    expect(await screen.findByTestId('member-count-notice')).toHaveTextContent(
      'điều chỉnh từ 99 xuống 6'
    );
  });

  it('kẹp requestedMembers=0 về tối thiểu includedMembers (3 người) và báo rõ số thành viên đã được điều chỉnh', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={0}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText(/3\s*thành viên/i).length).toBeGreaterThanOrEqual(1);
    });

    expect(await screen.findByTestId('member-count-notice')).toHaveTextContent(
      'điều chỉnh từ 0 lên 3'
    );
  });

  it('hiện lỗi ngay khi rời ô (blur) và tự ẩn khi đã sửa đúng, không cần bấm gửi', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    render(<DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" requestedMembers={3} />);

    // Địa chỉ chi tiết quá ngắn
    const detail = await screen.findByLabelText(/Địa chỉ chi tiết/i);
    fireEvent.change(detail, { target: { value: 'ab' } });
    expect(screen.queryByTestId('field-error-addressDetail')).toBeNull();
    fireEvent.blur(detail);
    expect(screen.getByTestId('field-error-addressDetail')).toHaveTextContent('tối thiểu 5 ký tự');
    expect(detail).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(detail, { target: { value: 'Số 12 Nguyễn Trãi' } });
    expect(screen.queryByTestId('field-error-addressDetail')).toBeNull();

    // Người liên hệ khác: họ tên và số điện thoại
    fireEvent.click(screen.getByTestId('onsite-contact-mode-other'));
    const name = screen.getByTestId('onsite-contact-name-input');
    fireEvent.change(name, { target: { value: 'Bố 123' } });
    fireEvent.blur(name);
    expect(screen.getByTestId('field-error-onSiteName')).toHaveTextContent('chỉ được chứa chữ cái');

    const phone = screen.getByTestId('onsite-contact-phone-input');
    fireEvent.change(phone, { target: { value: '09123456789' } });
    fireEvent.blur(phone);
    expect(screen.getByTestId('field-error-onSitePhone')).toHaveTextContent('Số điện thoại không hợp lệ');
    fireEvent.change(phone, { target: { value: '0912 345 678' } });
    expect(screen.queryByTestId('field-error-onSitePhone')).toBeNull();

    // Chuyển về "Chính tôi đón tiếp" thì xóa lỗi người liên hệ
    fireEvent.click(screen.getByTestId('onsite-contact-mode-rep'));
    expect(screen.queryByTestId('field-error-onSiteName')).toBeNull();
  });

  it('không hiện thông báo điều chỉnh khi đường dẫn không chỉ định số thành viên', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    render(<DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" />);
    expect(await screen.findByTestId('member-count-value')).toHaveTextContent('3');
    expect(screen.queryByTestId('member-count-notice')).toBeNull();
  });

  it('báo lỗi thay vì tự đổi sang gói khác khi packageId không thuộc bác sĩ', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    render(<DoctorContractInitiationPanel packageId="pkg-khong-ton-tai" doctorId="doc-1" requestedMembers={3} />);
    expect(
      await screen.findByText(/không thuộc danh sách gói của bác sĩ này/i)
    ).toBeInTheDocument();
    expect(screen.queryByText('Đồng hành')).toBeNull();
  });

  it('nút tăng/giảm số thành viên giữ trong giới hạn của gói', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    render(<DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" requestedMembers={3} />);
    const value = await screen.findByTestId('member-count-value');
    expect(screen.getByTestId('member-count-decrease')).toBeDisabled();
    fireEvent.click(screen.getByTestId('member-count-increase'));
    expect(value).toHaveTextContent('4');
    expect(screen.getByTestId('desktop-member-count')).toHaveTextContent('4');
    expect(screen.getByTestId('desktop-package-quotas')).toHaveTextContent('3 lượt khám tại nhà');
  });

  it('báo khi facilityId trên đường dẫn không khớp cơ sở của bác sĩ', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    render(<DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" facilityId="fac-khac" requestedMembers={3} />);
    expect(await screen.findByTestId('facility-mismatch-notice')).toHaveTextContent(
      'Bệnh viện Nhi Đồng 1'
    );
  });

  it('hình thức "Trực tiếp tham gia" khóa chọn Chủ hộ và gửi isProxyRegistration=false', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    render(<DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" requestedMembers={3} />);
    const selfCheckbox = await screen.findByRole('checkbox', { name: 'Chọn Nguyễn Văn A tham gia gói' });
    await waitFor(() => expect(selfCheckbox).toBeChecked());
    expect(selfCheckbox).toBeDisabled();
  });

  it('hiển thị tên gói và nút Chọn lại gói trỏ về hồ sơ bác sĩ trên mobile', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={3}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('mobile-package-name')).toHaveTextContent('Đồng hành');
    });
    expect(screen.getByTestId('mobile-reselect-package')).toHaveAttribute(
      'href',
      '/doctors/doc-1'
    );
  });

  it('tái dựng ngữ cảnh từ contractId chưa ký: đi tiếp không tạo trùng và gửi replaceContractId khi sửa', async () => {
    vi.spyOn(contractsApi, 'getMedicalContractDetail').mockResolvedValue({
      id: 'ctr-draft-1',
      contractNumber: 'MC-DRAFT-01',
      contractStatus: 'PENDING_APPROVAL',
      memberCount: 3,
      additionalTerms: '',
      homeVisitAddress: 'Số 10 Nguyễn Trãi, Phường Thượng Đình, Thành phố Hà Nội',
      servicePackage: { id: 'pkg-3m' },
      doctor: { id: 'doc-1' },
      facility: { id: 'fac-1' },
      signatures: [],
    } as never);
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValue(mockDoctor);
    const initiateSpy = vi
      .spyOn(contractsApi, 'initiateFourPartyContract')
      .mockResolvedValue({ id: 'ctr-new-2' } as never);

    render(<DoctorContractInitiationPanel contractId="ctr-draft-1" requestedMembers={1} />);

    expect(await screen.findByTestId('booking-existing-contract-banner')).not.toHaveTextContent(
      'MC-DRAFT-01'
    );

    // Không thay đổi gì -> đi tiếp hợp đồng cũ, không gọi API tạo mới
    const continueBtn = screen.getByRole('button', { name: /Tiếp tục theo dõi hợp đồng hiện có/i });
    await waitFor(() => {
      expect(continueBtn).toBeEnabled();
    });
    fireEvent.click(continueBtn);
    expect(initiateSpy).not.toHaveBeenCalled();
    expect(pushMock).toHaveBeenCalledWith('/booking/tracking?contractId=ctr-draft-1');

    // Sửa ghi chú -> truyền replaceContractId để hủy nguyên tử bản cũ
    fireEvent.change(
      screen.getByLabelText(/Điều khoản \/ Ghi chú thỏa thuận bổ sung/i),
      { target: { value: 'Cập nhật ghi chú mới' } }
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i })
    );

    await waitFor(() => {
      expect(initiateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          packageId: 'pkg-3m',
          facilityId: 'fac-1',
          doctorId: 'doc-1',
          memberCount: 3,
          patientIds: ['pat-1', 'pat-2', 'pat-3'],
          homeVisitAddress: 'Số 10 Nguyễn Trãi, Phường Thượng Đình, Thành phố Hà Nội',
          additionalTerms: 'Cập nhật ghi chú mới',
          replaceContractId: 'ctr-draft-1',
        })
      );
      expect(pushMock).toHaveBeenCalledWith('/booking/tracking?contractId=ctr-new-2');
    });
  });

  it('yêu cầu xác nhận khi thay thế hợp đồng đã ký / PENDING_PAYMENT', async () => {
    vi.spyOn(contractsApi, 'getMedicalContractDetail').mockResolvedValue({
      id: 'ctr-signed-1',
      contractNumber: 'MC-SIGNED-01',
      contractStatus: 'PENDING_PAYMENT',
      memberCount: 3,
      additionalTerms: '',
      homeVisitAddress: 'Số 10 Nguyễn Trãi, Phường Thượng Đình, Thành phố Hà Nội',
      servicePackage: { id: 'pkg-3m' },
      doctor: { id: 'doc-1' },
      facility: { id: 'fac-1' },
      signatures: [{ signerRole: 'FAMILY_REP', signerUserId: 'u-1', signedAt: '2026-11-16' }],
    } as never);
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValue(mockDoctor);
    const initiateSpy = vi
      .spyOn(contractsApi, 'initiateFourPartyContract')
      .mockResolvedValue({ id: 'ctr-new-3' } as never);

    render(<DoctorContractInitiationPanel contractId="ctr-signed-1" requestedMembers={1} />);

    expect(await screen.findByTestId('booking-existing-contract-banner')).toBeInTheDocument();

    // Sửa ghi chú và bấm xác nhận -> mở alertdialog thay vì gọi API ngay
    fireEvent.change(
      screen.getByLabelText(/Điều khoản \/ Ghi chú thỏa thuận bổ sung/i),
      { target: { value: 'Thay đổi điều khoản' } }
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i })
    );
    expect(screen.getByTestId('booking-replace-confirm')).toBeInTheDocument();
    expect(initiateSpy).not.toHaveBeenCalled();

    // Đóng dialog bằng "Giữ hợp đồng hiện tại"
    fireEvent.click(screen.getByRole('button', { name: /Giữ hợp đồng hiện tại/i }));
    expect(screen.queryByTestId('booking-replace-confirm')).toBeNull();
  });

  it('hiển thị cảnh báo 409 Conflict kèm link Track A / Track B khi slot bác sĩ vừa hết', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    vi.spyOn(contractsApi, 'initiateFourPartyContract').mockRejectedValueOnce(
      new ApiError('Bác sĩ đã đạt giới hạn tối đa số hộ gia đình phụ trách (30/30).', 409)
    );

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        requestedMembers={3}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText(/ThS\. BS Trương Hán Siêu/i).length).toBeGreaterThanOrEqual(1);
      expect(
        (screen.getByLabelText(/1\. Tỉnh \/ Thành phố/i) as HTMLSelectElement).value
      ).toBe('Thành phố Hà Nội');
      expect(
        (screen.getByLabelText(/Phường \/ Xã/i) as HTMLSelectElement).value
      ).toBe('Phường Thượng Đình');
      expect(screen.getByText(/3\/3 thành viên sẵn sàng/i)).toBeInTheDocument();
      expect(screen.queryByTestId('intake-blocking-notice')).toBeNull();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i })
    );

    await waitFor(() => {
      const alert = screen.getByTestId('slot-conflict-alert');
      expect(alert).toHaveTextContent(/30\/30/);
      expect(
        screen.getByRole('link', { name: /Chọn bác sĩ khác còn lịch trống/i })
      ).toHaveAttribute('href', '/doctors?packageId=pkg-3m&members=3');
      expect(
        screen.getByRole('link', { name: /Ghép nối bác sĩ tự động/i })
      ).toHaveAttribute('href', '/doctors/matching?packageId=pkg-3m&members=3');
    });
  });

  it('tải ngữ cảnh Track B (matchSessionId) và truyền matchingSessionId khi xác nhận tạo hợp đồng', async () => {
    vi.spyOn(matchingApi, 'getMatchingSession').mockResolvedValueOnce({
      id: 'sess-track-b-1',
      status: 'MATCHED',
      memberCount: 4,
      ageGroups: ['Người cao tuổi'],
      careCategories: ['Tim mạch'],
      sanitizedDescription: 'Theo dõi tim mạch định kỳ cho ông bà',
      rationale: 'Chuyên sâu tim mạch người cao tuổi',
      jevModelVersion: 'jev-1.14.0',
      jevFitScore: 0.88,
      vacancyScore: 0.9,
      compositeScore: 0.886,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      contractId: null,
      package: {
        id: 'pkg-3m',
        packageCode: 'DONG_HANH_V2',
        packageName: 'Đồng hành',
        durationMonths: 3,
        basePrice: 2850000,
        includedMembers: 3,
        maxMembers: 6,
        additionalMemberMonthlyPrice: 75000,
        periodicVisitsQuota: 3,
        telehealthQuota: 4,
      },
      doctor: {
        id: 'doc-1',
        doctorName: 'Trương Hán Siêu',
        specialty: 'Cơ xương khớp',
        academicTitle: 'ThS. BS',
        experienceYears: 21,
        clinicalTier: 'SENIOR',
        ratingAvg: 4.99,
        totalReviews: 128,
        remainingSlots: 20,
        maxPanelCapacity: 30,
        avatarUrl: null,
      },
      facility: {
        id: 'fac-1',
        facilityName: 'Bệnh viện Nhi Đồng 1',
        address: '341 Sư Vạn Hạnh',
        hotline: '1900 1234',
      },
    });
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    const initiateSpy = vi
      .spyOn(contractsApi, 'initiateFourPartyContract')
      .mockResolvedValueOnce({ id: 'ctr-track-b-1' } as never);

    render(
      <DoctorContractInitiationPanel
        matchSessionId="sess-track-b-1"
        requestedMembers={1}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText(/ThS\. BS Trương Hán Siêu/i).length).toBeGreaterThanOrEqual(1);
    });
    expect(pricingPolicyApi.quoteCarePackage).toHaveBeenCalledWith(
      'pkg-3m',
      expect.objectContaining({
        matchingSessionId: 'sess-track-b-1',
        doctorId: 'doc-1',
      })
    );
    expect(await screen.findByText(/Nguyễn Thị D/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i })
    );

    await waitFor(() => {
      expect(initiateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          packageId: 'pkg-3m',
          doctorId: 'doc-1',
          facilityId: 'fac-1',
          memberCount: 4,
          matchingSessionId: 'sess-track-b-1',
          householdHealthScreening: expect.objectContaining({
            careGoals: 'Theo dõi tim mạch định kỳ cho ông bà',
            ageGroups: ['Người cao tuổi'],
            careCategories: ['Tim mạch'],
          }),
        })
      );
      expect(pushMock).toHaveBeenCalledWith('/booking/tracking?contractId=ctr-track-b-1');
    });
  });

  it('khóa chỉnh sửa và hiển thị trạng thái đã kích hoạt khi hợp đồng ACTIVE', async () => {
    vi.spyOn(contractsApi, 'getMedicalContractDetail').mockResolvedValue({
      id: 'ctr-active-1',
      contractNumber: 'MC-ACTIVE-01',
      contractStatus: 'ACTIVE',
      memberCount: 3,
      servicePackage: { id: 'pkg-3m' },
      doctor: { id: 'doc-1' },
      facility: { id: 'fac-1' },
    } as never);
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValue(mockDoctor);

    render(<DoctorContractInitiationPanel contractId="ctr-active-1" requestedMembers={1} />);

    expect(await screen.findByTestId('booking-contract-active')).not.toHaveTextContent(
      'MC-ACTIVE-01'
    );
    expect(
      screen.getByRole('link', { name: /Vào Bảng điều khiển Gia đình/i })
    ).toHaveAttribute('href', '/family');
  });

  it('cho phép chọn Tỉnh/Thành phố, Phường/Xã từ API v2 + nhập địa chỉ chi tiết và truyền vào PDF preview + khởi tạo hợp đồng', async () => {
    vi.spyOn(contractsApi, 'getFamilyGateStatus').mockResolvedValueOnce({
      hasActiveContract: false,
      activeContract: null,
      pendingContract: null,
      familyUnit: {
        id: 'fam-1',
        homeAddress: 'Chưa cập nhật địa chỉ',
        emergencyPhone: '0900000000',
        representativeName: 'Nguyễn Văn A',
      },
      patientCount: 1,
    });
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    const previewSpy = vi.spyOn(contractsApi, 'previewFourPartyDraftPdf');
    const initiateSpy = vi
      .spyOn(contractsApi, 'initiateFourPartyContract')
      .mockResolvedValueOnce({ id: 'ctr-addr-1' } as never);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        requestedMembers={3}
      />
    );

    const citySelect = await screen.findByLabelText(/1\. Tỉnh \/ Thành phố/i);
    fireEvent.change(citySelect, { target: { value: 'Thành phố Hồ Chí Minh' } });

    const wardSelect = screen.getByLabelText(/Phường \/ Xã/i);
    fireEvent.change(wardSelect, { target: { value: 'Phường Bến Nghé' } });

    const detailInput = screen.getByLabelText(/2\. Địa chỉ chi tiết/i);
    fireEvent.change(detailInput, { target: { value: 'Số 88 Đồng Khởi' } });

    await waitFor(() => {
      expect(previewSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          homeVisitAddress: 'Số 88 Đồng Khởi, Phường Bến Nghé, Thành phố Hồ Chí Minh',
        })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i }));

    await waitFor(() => {
      expect(initiateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          homeVisitAddress: 'Số 88 Đồng Khởi, Phường Bến Nghé, Thành phố Hồ Chí Minh',
        })
      );
    });
  });

  it('chặn submit khi thiếu 1 trong 2 phần địa chỉ (thiếu Tỉnh/Phường hoặc thiếu Địa chỉ chi tiết)', async () => {
    vi.spyOn(contractsApi, 'getFamilyGateStatus').mockResolvedValueOnce({
      hasActiveContract: false,
      activeContract: null,
      pendingContract: null,
      familyUnit: {
        id: 'fam-1',
        homeAddress: 'Chưa cập nhật địa chỉ',
        emergencyPhone: '0900000000',
        representativeName: 'Nguyễn Văn A',
      },
      patientCount: 1,
    });
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    const initiateSpy = vi.spyOn(contractsApi, 'initiateFourPartyContract');

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        requestedMembers={3}
      />
    );

    const citySelect = await screen.findByLabelText(/1\. Tỉnh \/ Thành phố/i);
    const submitBtn = screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i });
    await waitFor(() => {
      expect(submitBtn).toBeEnabled();
    });
    // Chưa chọn Tỉnh/Thành phố
    fireEvent.click(submitBtn);
    expect(await screen.findByTestId('submit-error-alert')).toHaveTextContent(
      /Vui lòng chọn Tỉnh\/Thành phố/i
    );
    expect(initiateSpy).not.toHaveBeenCalled();

    // Đã chọn Tỉnh & Phường nhưng để trống địa chỉ chi tiết
    fireEvent.change(citySelect, { target: { value: 'Thành phố Hà Nội' } });
    fireEvent.change(screen.getByLabelText(/Phường \/ Xã/i), {
      target: { value: 'Phường Láng Thượng' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i }));

    expect(await screen.findByTestId('submit-error-alert')).toHaveTextContent(
      /Vui lòng nhập đầy đủ địa chỉ chi tiết/i
    );
    expect(initiateSpy).not.toHaveBeenCalled();
  });

  it('pre-fill địa chỉ 2 phần từ existingContract.homeVisitAddress', async () => {
    vi.spyOn(contractsApi, 'getMedicalContractDetail').mockResolvedValueOnce({
      id: 'ctr-prefill-1',
      contractNumber: 'MC-PREFILL-01',
      contractStatus: 'PENDING_APPROVAL',
      memberCount: 3,
      additionalTerms: '',
      homeVisitAddress: 'Số 99 Chùa Láng, Phường Láng Thượng, Thành phố Hà Nội',
      servicePackage: { id: 'pkg-3m' },
      doctor: { id: 'doc-1' },
      facility: { id: 'fac-1' },
      signatures: [],
    } as never);
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);

    render(<DoctorContractInitiationPanel contractId="ctr-prefill-1" requestedMembers={1} />);

    const citySelect = (await screen.findByLabelText(/1\. Tỉnh \/ Thành phố/i)) as HTMLSelectElement;
    const wardSelect = screen.getByLabelText(/Phường \/ Xã/i) as HTMLSelectElement;
    const detailInput = screen.getByLabelText(/2\. Địa chỉ chi tiết/i) as HTMLInputElement;

    expect(citySelect.value).toBe('Thành phố Hà Nội');
    expect(wardSelect.value).toBe('Phường Láng Thượng');
    expect(detailInput.value).toBe('Số 99 Chùa Láng');
  });

  it('không hiển thị banner clampNotice khi requestedMembers thấp hơn mức tối thiểu nhưng vẫn tự clamp về includedMembers', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    const initiateSpy = vi
      .spyOn(contractsApi, 'initiateFourPartyContract')
      .mockResolvedValueOnce({
        id: 'ctr-clamp-1',
      } as never);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        requestedMembers={1}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText(/ThS\. BS Trương Hán Siêu/i).length).toBeGreaterThanOrEqual(1);
    });
    expect(await screen.findByText(/Nguyễn Văn A/i)).toBeInTheDocument();

    expect(screen.queryByText(/thấp hơn mức tối thiểu/i)).toBeNull();
    expect(screen.queryByText(/vượt quá trần tối đa/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i }));

    await waitFor(() => {
      expect(initiateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          memberCount: 3,
        })
      );
    });
  });

  it('hiển thị đầy đủ prefill Track B (nhóm tuổi, nhu cầu chăm sóc, mục tiêu) và cho phép xóa trắng mục tiêu chăm sóc', async () => {
    vi.spyOn(matchingApi, 'getMatchingSession').mockResolvedValueOnce({
      id: 'sess-track-b',
      memberCount: 3,
      sanitizedDescription: 'Theo dõi tăng huyết áp cho người cao tuổi',
      ageGroups: ['Người cao tuổi (≥60 tuổi)'],
      careCategories: ['Tim mạch · Huyết áp'],
      doctor: { id: 'doc-1', doctorName: 'Trương Hán Siêu' },
      facility: mockDoctor.facility,
      package: mockDoctor.carePackages[0],
    } as never);
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);

    render(<DoctorContractInitiationPanel matchSessionId="sess-track-b" requestedMembers={3} />);

    const prefillBox = await screen.findByTestId('intake-matching-prefill-tags');
    expect(prefillBox).toHaveTextContent('Người cao tuổi (≥60 tuổi)');
    expect(prefillBox).toHaveTextContent('Tim mạch · Huyết áp');

    const careGoalsInput = screen.getByLabelText(/Mục tiêu chăm sóc chính/i) as HTMLTextAreaElement;
    expect(careGoalsInput.value).toBe('Theo dõi tăng huyết áp cho người cao tuổi');

    // Xóa trắng ô mục tiêu chăm sóc không bị useEffect ghi đè lại giá trị cũ
    fireEvent.change(careGoalsInput, { target: { value: '' } });
    expect(careGoalsInput.value).toBe('');
  });

  it('Việt hóa RELATIVE, định dạng ngày sinh DD/MM/YYYY, sửa dị ứng đã lưu, xóa trắng thuốc/phẫu thuật, gỡ tài liệu và giữ xác nhận nhanh qua phiên', async () => {
    const memberWithHistory = [
      {
        id: 'pat-edit',
        familyId: 'fam-1',
        fullName: 'Ông Nguyễn Văn E',
        dateOfBirth: '1958-04-09T00:00:00.000Z',
        gender: 'MALE' as const,
        relationshipToHead: 'RELATIVE',
        bloodType: 'O+',
        chronicDiseases: 'Tăng huyết áp',
        chronicConditions: [{ id: 'cc-e', conditionName: 'Tăng huyết áp' }],
        currentMedications: 'Amlodipine 5mg',
        surgicalAndHospitalHistory: 'Mổ ruột thừa 2020',
        allergies: [
          {
            id: 'al-persisted-1',
            allergenName: 'Penicillin',
            allergenType: 'DRUG' as const,
            severity: 'MODERATE' as const,
            clinicalManifestation: 'Nổi mề đay',
          },
        ],
        documents: [
          {
            id: 'doc-mistake-1',
            documentName: 'Xet-nghiem-nham',
            documentType: 'LAB_RESULT' as const,
            fileUrl: 'patient-documents/pat-edit/wrong.pdf',
          },
        ],
        status: 'ACTIVE' as const,
      },
      {
        id: 'pat-quick-2',
        familyId: 'fam-1',
        fullName: 'Chị Nguyễn Thị F',
        dateOfBirth: '1992-11-05T00:00:00.000Z',
        gender: 'FEMALE' as const,
        relationshipToHead: 'SPOUSE',
        chronicDiseases: '',
        chronicConditions: [],
        allergies: [],
        documents: [],
        status: 'ACTIVE' as const,
      },
      {
        id: 'pat-quick-3',
        familyId: 'fam-1',
        fullName: 'Bé Nguyễn G',
        dateOfBirth: '2018-06-20T00:00:00.000Z',
        gender: 'MALE' as const,
        relationshipToHead: 'CHILD',
        chronicDiseases: '',
        chronicConditions: [],
        allergies: [],
        documents: [],
        status: 'ACTIVE' as const,
      },
    ];
    vi.spyOn(patientsApi, 'getFamilyMembers').mockResolvedValue(memberWithHistory as never);
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValue(mockDoctor);
    const updateSpy = vi
      .spyOn(patientsApi, 'updateFamilyMember')
      .mockImplementation(
        async (id) => (memberWithHistory.find((m) => m.id === id) ?? memberWithHistory[0]) as never
      );
    const deleteAllergySpy = vi
      .spyOn(patientsApi, 'deleteMemberAllergy')
      .mockResolvedValue({} as never);
    const addAllergySpy = vi
      .spyOn(patientsApi, 'addMemberAllergy')
      .mockResolvedValue({} as never);
    const deleteDocSpy = vi
      .spyOn(patientsApi, 'deleteMemberDocument')
      .mockResolvedValue({} as never);

    const { unmount } = render(
      <DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" requestedMembers={3} />
    );

    const card = await screen.findByTestId('intake-member-card-pat-edit');
    expect(card).toHaveTextContent('Người thân');
    expect(card).not.toHaveTextContent('RELATIVE');
    expect(card).toHaveTextContent('09/04/1958');

    // Gỡ tài liệu đính kèm nhầm
    fireEvent.click(screen.getByRole('button', { name: /Xóa tài liệu Xet-nghiem-nham/i }));
    await waitFor(() => {
      expect(deleteDocSpy).toHaveBeenCalledWith('pat-edit', 'doc-mistake-1');
    });

    // Mở form cập nhật: xóa trắng thuốc + tiền sử phẫu thuật và đổi mức độ dị ứng đã lưu
    const editButtons = screen.getAllByRole('button', { name: 'Cập nhật hồ sơ' });
    fireEvent.click(editButtons[0]);

    const editor = await screen.findByTestId('intake-member-editor');
    expect(editor).not.toHaveTextContent('Tiền sử dị ứng (tùy chọn)');

    fireEvent.change(screen.getByPlaceholderText(/Amlodipine 5mg/i), { target: { value: '' } });
    fireEvent.change(screen.getByPlaceholderText(/Phẫu thuật ruột thừa/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Mức độ dị ứng 1'), {
      target: { value: 'LIFE_THREATENING_ANAPHYLAXIS' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu hồ sơ thành viên/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'pat-edit',
        expect.objectContaining({
          currentMedications: '',
          surgicalAndHospitalHistory: '',
        })
      );
      expect(deleteAllergySpy).toHaveBeenCalledWith('pat-edit', 'al-persisted-1');
      expect(addAllergySpy).toHaveBeenCalledWith(
        'pat-edit',
        expect.objectContaining({
          allergenName: 'Penicillin',
          severity: 'LIFE_THREATENING_ANAPHYLAXIS',
        })
      );
    });

    // Mở form cập nhật cho thành viên 2, tích xác nhận trong form và lưu, rồi remount giả lập đổi bác sĩ
    const card2 = await screen.findByTestId('intake-member-card-pat-quick-2');
    const editBtn2 = Array.from(card2.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Cập nhật hồ sơ')
    );
    expect(editBtn2).toBeDefined();
    fireEvent.click(editBtn2!);
    await screen.findByTestId('intake-member-editor');
    fireEvent.click(
      screen.getByLabelText(/Xác nhận thành viên hiện không có bệnh nền \/ bệnh mạn tính/i)
    );
    fireEvent.click(
      screen.getByLabelText(/Xác nhận thành viên chưa ghi nhận dị ứng thuốc \/ thực phẩm \/ môi trường/i)
    );
    fireEvent.click(screen.getByRole('button', { name: /Lưu hồ sơ thành viên/i }));
    await waitFor(() => {
      const updatedCard2 = screen.getByTestId('intake-member-card-pat-quick-2');
      expect(updatedCard2).toHaveTextContent('Đủ thông tin ✓');
      expect(updatedCard2).toHaveTextContent('Không có bệnh nền');
      expect(updatedCard2).toHaveTextContent('Chưa ghi nhận dị ứng');
    });

    unmount();

    render(
      <DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" requestedMembers={3} />
    );
    const card2Remounted = await screen.findByTestId('intake-member-card-pat-quick-2');
    expect(card2Remounted).toHaveTextContent('Đủ thông tin ✓');
    expect(card2Remounted).toHaveTextContent('Không có bệnh nền');
    expect(card2Remounted).toHaveTextContent('Chưa ghi nhận dị ứng');
  });

  it('hiển thị đúng ngữ cảnh thẩm định ở banner hợp đồng nháp PENDING_DOCTOR_REVIEW và không lộ thuật ngữ nội bộ khi 409', async () => {
    vi.spyOn(contractsApi, 'getMedicalContractDetail').mockResolvedValueOnce({
      id: 'ctr-review-1',
      contractNumber: 'MC-REVIEW-01',
      contractStatus: 'PENDING_DOCTOR_REVIEW',
      memberCount: 3,
      additionalTerms: '',
      homeVisitAddress: 'Số 10 Nguyễn Trãi, Phường Thượng Đình, Thành phố Hà Nội',
      servicePackage: { id: 'pkg-3m' },
      doctor: { id: 'doc-1' },
      facility: { id: 'fac-1' },
      signatures: [],
    } as never);
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);

    const { unmount } = render(
      <DoctorContractInitiationPanel contractId="ctr-review-1" requestedMembers={3} />
    );

    const banner = await screen.findByTestId('booking-existing-contract-banner');
    expect(banner).toHaveTextContent(/đang chờ bác sĩ thẩm định/i);
    expect(banner).toHaveTextContent(/Tiếp tục theo dõi thẩm định/i);
    expect(banner).not.toHaveTextContent(/Tiếp tục tới bước ký/i);

    unmount();

    // Kiểm tra thông báo 409 không chứa "bác sĩ trẻ" hoặc "Track A/B"
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    vi.spyOn(contractsApi, 'initiateFourPartyContract').mockRejectedValueOnce(
      new ApiError('Bác sĩ vừa hết khung lịch trống', 409)
    );

    render(<DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" requestedMembers={3} />);
    await waitFor(() => {
      expect(screen.getByText(/Nguyễn Văn A/i)).toBeInTheDocument();
      expect(
        (screen.getByLabelText(/Phường \/ Xã/i) as HTMLSelectElement).value
      ).toBe('Phường Thượng Đình');
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i }));

    const alert = await screen.findByTestId('slot-conflict-alert');
    expect(alert).toHaveTextContent('Chọn bác sĩ khác còn lịch trống');
    expect(alert).toHaveTextContent('Ghép nối bác sĩ tự động');
    expect(alert).not.toHaveTextContent(/bác sĩ trẻ|Track A|Track B/i);
  });

  it('cho phép xóa hồ sơ thành viên (không phải Chủ hộ) bằng nút dấu × ở góc phải trên của thẻ', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    const detachSpy = vi
      .spyOn(patientsApi, 'detachFamilyMember')
      .mockResolvedValueOnce({ ...readyMembersFixture[1], status: 'INACTIVE' } as never);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        requestedMembers={3}
      />
    );

    expect(await screen.findByTestId('intake-member-card-pat-1')).toBeInTheDocument();
    expect(screen.getByTestId('intake-member-card-pat-2')).toBeInTheDocument();

    // Chủ hộ (SELF) không hiển thị nút xóa
    expect(screen.queryByTestId('remove-intake-member-pat-1')).toBeNull();

    // Thành viên khác hiển thị nút ×; bấm × chỉ mở hộp xác nhận, chưa gọi API xóa
    const removeBtn = screen.getByTestId('remove-intake-member-pat-2');
    fireEvent.click(removeBtn);
    const confirmBox = await screen.findByTestId('confirm-remove-intake-member-pat-2');
    expect(detachSpy).not.toHaveBeenCalled();

    // Xác nhận xóa mới gọi API rồi biến mất khỏi danh sách
    fireEvent.click(within(confirmBox).getByRole('button', { name: 'Xóa' }));

    await waitFor(() => {
      expect(detachSpy).toHaveBeenCalledWith('pat-2');
      expect(screen.queryByTestId('intake-member-card-pat-2')).toBeNull();
    });
  });

  it('hiển thị banner cảnh báo khi bác sĩ tạm dừng nhận hộ mới và phân biệt 409 hợp đồng đang chờ với 409 hết slot', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce({
      ...mockDoctor,
      isAvailable: false,
    });

    const { unmount } = render(
      <DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" requestedMembers={3} />
    );

    expect(await screen.findByTestId('doctor-unavailable-banner')).toHaveTextContent(
      /tạm ngừng tiếp nhận hợp đồng mới/i
    );
    unmount();

    // 409 không phải lỗi hết slot (ví dụ gia đình đã có hợp đồng hoạt động) -> hiển thị submit-error-alert thay vì slot-conflict-alert
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    vi.spyOn(contractsApi, 'initiateFourPartyContract').mockRejectedValueOnce(
      new ApiError('Hộ gia đình hiện đã có hợp đồng đang chờ xử lý.', 409)
    );

    render(<DoctorContractInitiationPanel packageId="pkg-3m" doctorId="doc-1" requestedMembers={3} />);
    await waitFor(() => {
      expect(screen.getByText(/Nguyễn Văn A/i)).toBeInTheDocument();
      expect(
        (screen.getByLabelText(/Phường \/ Xã/i) as HTMLSelectElement).value
      ).toBe('Phường Thượng Đình');
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i }));

    expect(await screen.findByTestId('submit-error-alert')).toHaveTextContent(
      /đã có hợp đồng đang chờ xử lý/i
    );
    expect(screen.queryByTestId('slot-conflict-alert')).toBeNull();
  });

  it('tự động chuyển sang Đăng ký hộ khi SELF đang thuộc gói khác và gửi kèm careGroupName + Người liên hệ tại điểm khám', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    vi.spyOn(patientsApi, 'getFamilyMembers').mockResolvedValueOnce([
      {
        ...readyMembersFixture[0],
        membershipStatus: 'LOCKED_ACTIVE',
        lockedContract: {
          id: 'ctr-existing-1',
          contractNumber: 'FD-2026-001',
          careGroupName: 'Gia đình nhỏ Q.7',
          status: 'ACTIVE',
          doctorName: 'BS. A',
        },
      },
      { ...readyMembersFixture[1], membershipStatus: 'AVAILABLE', lockedContract: null },
      { ...readyMembersFixture[2], membershipStatus: 'AVAILABLE', lockedContract: null },
      { ...readyMembersFixture[3], membershipStatus: 'AVAILABLE', lockedContract: null },
    ] as never);

    const initiateSpy = vi
      .spyOn(contractsApi, 'initiateFourPartyContract')
      .mockResolvedValueOnce({
        id: 'ctr-proxy-2',
        contractStatus: 'PENDING_DOCTOR_REVIEW',
      } as never);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        requestedMembers={3}
      />
    );

    expect(await screen.findByTestId('self-locked-proxy-notice')).toHaveTextContent(
      /Gia đình nhỏ Q\.7/i
    );
    expect(screen.getByTestId('registration-mode-self')).toBeDisabled();

    fireEvent.change(screen.getByTestId('care-group-name-input'), {
      target: { value: 'Bố mẹ Q.3' },
    });
    fireEvent.click(screen.getByTestId('onsite-contact-mode-other'));
    fireEvent.change(screen.getByTestId('onsite-contact-name-input'), {
      target: { value: 'Nguyễn Thị D' },
    });
    fireEvent.change(screen.getByTestId('onsite-contact-phone-input'), {
      target: { value: '0909888777' },
    });
    fireEvent.change(screen.getByTestId('onsite-contact-relation-input'), {
      target: { value: 'Mẹ' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i })
    );

    await waitFor(() => {
      expect(initiateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          careGroupName: 'Bố mẹ Q.3',
          onSiteContactName: 'Nguyễn Thị D',
          onSiteContactPhone: '0909888777',
          onSiteContactRelation: 'Mẹ',
          patientIds: ['pat-2', 'pat-3', 'pat-4'],
        })
      );
    });
  });

  it('không giữ tổng tiền cũ khi đổi số thành viên trong lúc chờ quote', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValue(mockDoctor);

    const { rerender } = render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={3}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('desktop-package-total')).toHaveTextContent('3.770.000đ');
    });

    vi.mocked(pricingPolicyApi.quoteCarePackage).mockImplementation(() => new Promise(() => {}));

    rerender(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={4}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('desktop-package-total')).toHaveTextContent('Đang tính giá');
    });
    expect(screen.queryByText('3.770.000đ')).toBeNull();
  });

  it('hiện "Không tính được giá" và khóa nút Gửi hồ sơ khi quote lỗi', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValue(mockDoctor);
    vi.mocked(pricingPolicyApi.quoteCarePackage).mockRejectedValue(
      new Error('pricing unavailable')
    );

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={3}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('desktop-package-total')).toHaveTextContent(
        'Không tính được giá'
      );
    });

    const submitButtons = screen.getAllByRole('button', { name: /Gửi hồ sơ/i });
    expect(submitButtons.length).toBeGreaterThanOrEqual(2);
    expect(submitButtons.every((btn) => (btn as HTMLButtonElement).disabled)).toBe(true);
  });

  it('rail mobile hiển thị dòng phụ thu hạng khi có phụ thu', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValue(mockDoctor);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={3}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('mobile-tier-surcharge')).toHaveTextContent(
        'Phụ thu hạng: +920.000đ'
      );
    });
  });

  it('chặn gửi hồ sơ khi careGoals hoặc additionalNotes vượt quá 1500 ký tự trên Client', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValue(mockDoctor);
    vi.spyOn(contractsApi, 'initiateFourPartyContract').mockResolvedValue({
      id: 'ctr-new',
    } as never);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={3}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('desktop-package-total')).toHaveTextContent('3.770.000đ');
    });

    const addressInput = document.getElementById('home-visit-detail-input') as HTMLInputElement;
    fireEvent.change(addressInput, { target: { value: 'Số 12 Nguyễn Trãi, Hà Nội' } });

    const notesInput = document.getElementById('intake-additional-notes') as HTMLTextAreaElement;
    fireEvent.change(notesInput, { target: { value: 'a'.repeat(1501) } });

    const submitButtons = screen.getAllByRole('button', { name: /Gửi hồ sơ để Bác sĩ thẩm định/i });
    fireEvent.click(submitButtons[0]);

    await waitFor(() => {
      expect(screen.getByTestId('submit-error-alert')).toHaveTextContent('1500');
    });
    expect(contractsApi.initiateFourPartyContract).not.toHaveBeenCalled();
  });

  it('ẩn mã hợp đồng (#MC...) ở nút Trực tiếp tham gia và hiển thị tên gói + tên nhóm', async () => {
    vi.spyOn(publicApi, 'getDoctorDetail').mockResolvedValueOnce(mockDoctor);
    vi.spyOn(patientsApi, 'getFamilyMembers').mockResolvedValueOnce([
      {
        ...readyMembersFixture[0],
        membershipStatus: 'LOCKED_ACTIVE',
        lockedContract: {
          id: 'ctr-locked-1',
          contractNumber: 'MC25D8DDB25C84485BBD6974E387D42A74',
          packageName: 'Gói Trải nghiệm',
          careGroupName: 'HĐ #MC25D8DDB25C84485BBD6974E387D42A74',
          doctorName: 'BS. Trần Hoàng Thành',
          status: 'ACTIVE',
        },
      },
      readyMembersFixture[1],
      readyMembersFixture[2],
    ] as never);

    render(
      <DoctorContractInitiationPanel
        packageId="pkg-3m"
        doctorId="doc-1"
        facilityId="fac-1"
        requestedMembers={2}
      />
    );

    const selfBtn = await screen.findByTestId('registration-mode-self');
    await waitFor(() => {
      expect(selfBtn).toBeDisabled();
    });
    expect(selfBtn).toHaveTextContent('Gói Trải nghiệm');
    expect(selfBtn).not.toHaveTextContent('#MC');
    expect(selfBtn).not.toHaveTextContent('HĐ #');
    expect(screen.getByTestId('self-locked-proxy-notice')).toHaveTextContent('Gói Trải nghiệm');
    expect(screen.getByTestId('self-locked-proxy-notice')).not.toHaveTextContent('#MC');
  });
});
