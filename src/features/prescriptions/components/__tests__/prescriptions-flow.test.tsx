import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRestrictedFamilyPath } from '@/components/layout/family-subscription-gate';
import { FamilyNotificationsView } from '@/features/notifications/components/family-notifications-view';
import { httpClient } from '@/lib/api/http-client';
import {
  medicalBooksApi,
  type BookVisitDetail,
} from '@/lib/api/medical-books.api';
import { prescriptionsApi } from '@/lib/api/prescriptions.api';
import { FamilyPrescriptionDetailView } from '../family-prescriptions-view';
import { MedicalBookView } from '../medical-book-view';

vi.mock('@/lib/api/medical-books.api', () => ({
  medicalBooksApi: {
    families: vi.fn(),
    visits: vi.fn(),
    visit: vi.fn(),
    documents: vi.fn(),
    uploadDocument: vi.fn(),
    confirm: vi.fn(),
  },
}));

vi.mock('@/lib/api/prescriptions.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/prescriptions.api')>()),
  prescriptionsApi: {
    listVisits: vi.fn(),
    share: vi.fn(),
    replace: vi.fn(),
    downloadRecord: vi.fn(),
    familyDetail: vi.fn(),
  },
}));

vi.mock('@/lib/api/http-client', () => ({
  httpClient: { get: vi.fn(), patch: vi.fn() },
}));

describe('Chia sẻ đơn thuốc với gia đình', () => {
  beforeEach(() => vi.resetAllMocks());

  const fiveFamilies = Array.from({ length: 5 }, (_, index) => ({
    id: `family-${index + 1}`,
    representativeName: `Đại diện ${index + 1}`,
    members: [
      {
        id: `patient-${index + 1}`,
        fullName: `Thành viên ${index + 1}`,
        dateOfBirth: '1990-01-01',
        relationshipToHead: 'SELF',
      },
      {
        id: `child-${index + 1}`,
        fullName: `Con ${index + 1}`,
        dateOfBirth: '2016-01-01',
        relationshipToHead: 'CHILD',
      },
    ],
  }));
  const visit: BookVisitDetail = {
    id: 'visit-1',
    scheduledDate: '2026-11-10T00:00:00.000Z',
    scheduledTime: '1970-01-01T08:00:00.000Z',
    encounterType: 'HOME_VISIT',
    patient: { ...fiveFamilies[4].members[1], familyId: fiveFamilies[4].id },
    recipient: { id: 'recipient-5', name: 'Đại diện 5' },
    doctorName: 'Bác sĩ mẫu',
    isFinalized: false,
    finalizedAt: null,
    prescription: null,
    exam: {
      chiefComplaint: 'Lý do mẫu',
      clinicalFindings: 'Kết quả mẫu',
      icd10Code: 'Z00.0',
      icd10Diagnosis: 'Khám tổng quát',
      treatmentPlan: 'Kế hoạch mẫu',
    },
  };

  function mockBook() {
    const page = { items: [{ ...visit, diagnosis: null }], hasNextPage: false };
    vi.mocked(medicalBooksApi.families).mockResolvedValue({
      items: fiveFamilies,
      hasNextPage: false,
    });
    vi.mocked(medicalBooksApi.visits).mockResolvedValue(page);
    vi.mocked(medicalBooksApi.visit).mockResolvedValue(visit);
    vi.mocked(medicalBooksApi.confirm).mockResolvedValue({
      encounterId: visit.id,
      finalizedAt: '2026-11-18T08:00:00Z',
    });
  }

  it('gia đình lật lại trang cũ và xem tài liệu của đúng người', async () => {
    mockBook();
    const older = {
      ...visit,
      id: 'older-visit',
      scheduledDate: '2026-11-09T00:00:00Z',
      isFinalized: true,
    };
    vi.mocked(medicalBooksApi.families).mockResolvedValue({
      items: [fiveFamilies[4]],
      hasNextPage: false,
    });
    vi.mocked(medicalBooksApi.visits).mockResolvedValue({
      items: [
        { ...visit, diagnosis: null, isFinalized: true },
        { ...older, diagnosis: null },
      ],
      hasNextPage: false,
    });
    vi.mocked(medicalBooksApi.visit).mockImplementation(async (id) => ({
      ...(id === older.id ? older : visit),
      isFinalized: true,
    }));
    vi.mocked(medicalBooksApi.documents).mockResolvedValue([
      {
        id: 'doc-5',
        documentName: 'Tài liệu mẫu',
        documentType: 'LAB_RESULT',
        fileUrl: 'https://example.invalid/result.pdf',
        recordedDate: '2026-11-10',
        downloadAvailable: false,
      },
    ]);
    render(<MedicalBookView initialPatientId="child-5" />);
    expect(await screen.findByText('Đã xác nhận')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Lâm sàng' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'Đơn thuốc' }),
    ).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Đơn thuốc' }));
    expect(
      screen.getByText('Lần khám này chưa có đơn thuốc được kê.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Xác nhận trang khám' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /09\/11\/2026/ }));
    await waitFor(() =>
      expect(medicalBooksApi.visit).toHaveBeenLastCalledWith(
        'older-visit',
        expect.any(AbortSignal),
        'child-5',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tài liệu' }));
    expect(
      await screen.findByRole('link', { name: /Mở tài liệu Tài liệu mẫu/ }),
    ).toHaveAttribute('href', 'https://example.invalid/result.pdf');
    expect(
      screen.getByText('Tải tài liệu cho thành viên này'),
    ).toBeInTheDocument();
    expect(medicalBooksApi.documents).toHaveBeenCalledWith(
      'family-5',
      'child-5',
      expect.any(AbortSignal),
    );
  });

  it('mở đúng đơn thuốc từ thông báo API và lưu trạng thái đã đọc', async () => {
    vi.mocked(httpClient.get).mockResolvedValue({
      success: true,
      data: {
        total: 1,
        unreadCount: 1,
        items: [
          {
            id: 'notify-1',
            type: 'PRESCRIPTION_SHARED',
            referenceId: 'rx-1',
            isRead: false,
            title: 'Bác sĩ đã gửi đơn thuốc',
            content: 'Mở hồ sơ để xem đơn và lời dặn.',
            createdAt: '2026-11-18T08:00:00.000Z',
          },
        ],
      },
    });
    vi.mocked(httpClient.patch).mockResolvedValue({});

    render(<FamilyNotificationsView userId="family-1" />);
    const action = await screen.findByRole('link', { name: /^Xem chi tiết/ });
    expect(action).toHaveAttribute('href', '/family/prescriptions/rx-1');
    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc' }));
    await waitFor(() =>
      expect(httpClient.patch).toHaveBeenCalledWith(
        '/api/v1/notifications/notify-1/read',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Đơn thuốc' }));
    await waitFor(() =>
      expect(httpClient.get).toHaveBeenLastCalledWith(
        '/api/v1/notifications',
        expect.objectContaining({ type: 'PRESCRIPTION_SHARED' }),
        expect.any(Object),
      ),
    );
  });

  it('hiển thị chỉ dẫn và trạng thái chưa ký số từ bản lưu được chia sẻ', async () => {
    vi.mocked(prescriptionsApi.familyDetail).mockResolvedValue({
      id: 'rx-1',
      prescriptionCode: 'FMD-1',
      prescribedDate: '2026-11-18T00:00:00.000Z',
      createdAt: '2026-11-18T08:00:00.000Z',
      status: 'ISSUED',
      hasSignature: false,
      patient: { id: 'patient-1', fullName: 'Người bệnh mẫu' },
      doctorName: 'Bác sĩ mẫu',
      facilityName: 'Cơ sở mẫu',
      diagnosis: 'Khám tổng quát',
      instructions: 'Lời dặn mẫu',
      details: [
        {
          id: 'drug-1',
          medicationName: 'Thuốc mẫu',
          strength: 'Hàm lượng mẫu',
          dosage: 'Liều mẫu',
          administrationRoute: 'Đường dùng mẫu',
          frequency: 'Tần suất mẫu',
          quantity: 6,
          unit: 'Đơn vị mẫu',
          durationDays: 3,
        },
      ],
    });

    render(<FamilyPrescriptionDetailView id="rx-1" />);
    expect(await screen.findByText('Bản lưu chưa ký số')).toBeInTheDocument();
    expect(screen.getByText('Thuốc mẫu · Hàm lượng mẫu')).toBeInTheDocument();
    expect(screen.getByText('Lời dặn mẫu')).toBeInTheDocument();
    expect(isRestrictedFamilyPath('/family/prescriptions/rx-1')).toBe(false);
    expect(isRestrictedFamilyPath('/family/appointments')).toBe(true);
  });

  it('displays Chưa cập nhật instead of 01/01/1970 or Invalid Date when patient.dateOfBirth is null', async () => {
    vi.mocked(prescriptionsApi.familyDetail).mockResolvedValue({
      id: 'rx-null-dob',
      prescriptionCode: 'FMD-NULL',
      prescribedDate: '2026-11-18T00:00:00.000Z',
      createdAt: '2026-11-18T08:00:00.000Z',
      status: 'ISSUED',
      hasSignature: false,
      patient: { id: 'patient-1', fullName: 'Người bệnh chưa có ngày sinh' },
      doctorName: 'Bác sĩ mẫu',
      facilityName: 'Cơ sở mẫu',
      diagnosis: 'Khám tổng quát',
      instructions: null,
      recordSnapshot: {
        version: 1,
        patient: {
          id: 'patient-1',
          fullName: 'Người bệnh chưa có ngày sinh',
          dateOfBirth: null as never,
          gender: null as never,
          ageMonths: null as never,
        },
        doctorName: 'Bác sĩ mẫu',
        facility: { facilityName: 'Cơ sở mẫu', address: null, phone: '0900' },
        exam: {
          chiefComplaint: 'Lý do',
          clinicalFindings: 'Thăm khám',
          icd10Code: 'I10',
          icd10Diagnosis: 'Tăng huyết áp',
          treatmentPlan: 'Theo dõi',
        },
      },
      details: [],
    });

    render(<FamilyPrescriptionDetailView id="rx-null-dob" />);
    expect(
      await screen.findByText('Người bệnh chưa có ngày sinh'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/01\/01\/1970|1 tháng 1, 1970|Invalid Date/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Khác')).not.toBeInTheDocument();
    expect(screen.getAllByText('Chưa cập nhật').length).toBeGreaterThanOrEqual(2);
  });

  it('chỉ hiện đơn cũ nối tiếp trong tab Đơn thuốc và mở trực tiếp tờ đơn cũ thay vì lặp lại tab Lâm sàng', async () => {
    const visitWithHistory: BookVisitDetail = {
      ...visit,
      id: 'visit-chain-1',
      scheduledDate: '2026-12-08T00:00:00.000Z',
      isFinalized: true,
      prescription: {
        id: 'rx-new',
        prescriptionCode: 'FMD-NEW',
        status: 'ISSUED',
        prescribedDate: '2026-12-08T00:00:00.000Z',
        instructions: 'Uống theo đơn mới',
        replaces: { id: 'rx-old', prescriptionCode: 'FMD-OLD' },
        replacementReason: 'Tái khám ngày 2026-12-08, cập nhật đơn.',
        details: [
          {
            id: 'd-new',
            medicationName: 'Thuốc mới 100mg',
            strength: '100mg',
            administrationRoute: 'Uống',
            dosage: '1 viên',
            frequency: 'Sáng 1 viên',
            durationDays: 7,
            quantity: 7,
            unit: 'viên',
          },
        ],
      },
      prescriptionHistory: [
        {
          id: 'rx-old',
          prescriptionCode: 'FMD-OLD',
          status: 'CANCELLED',
          prescribedDate: '2026-12-07T00:00:00.000Z',
          instructions: 'Uống theo đơn cũ',
          details: [
            {
              id: 'd-old',
              medicationName: 'Thuốc cũ 50mg',
              strength: '50mg',
              administrationRoute: 'Uống',
              dosage: '1 viên',
              frequency: 'Tối 1 viên',
              durationDays: 5,
              quantity: 5,
              unit: 'viên',
            },
          ],
        },
      ],
    };

    vi.mocked(medicalBooksApi.families).mockResolvedValue({
      items: [fiveFamilies[4]],
      hasNextPage: false,
    });
    vi.mocked(medicalBooksApi.visits).mockResolvedValue({
      items: [{ ...visitWithHistory, diagnosis: null }],
      hasNextPage: false,
    });
    vi.mocked(medicalBooksApi.visit).mockResolvedValue(visitWithHistory);

    render(<MedicalBookView initialPatientId="child-5" />);

    expect(await screen.findByText('Đã xác nhận')).toBeInTheDocument();
    // Tab Lâm sàng mặc định -> không hiện mục đơn cũ
    expect(screen.queryByTestId('prescription-history-section')).not.toBeInTheDocument();

    // Chuyển sang tab Đơn thuốc -> hiện mục giải thích rõ ràng & không lặp lại tab Lâm sàng
    fireEvent.click(screen.getByRole('button', { name: 'Đơn thuốc' }));
    const historyBox = screen.getByTestId('prescription-history-section');
    expect(historyBox).toHaveTextContent(/Đơn từ lần khám trước \(07\/12\/2026\) đã được nối tiếp · FMD-OLD/i);
    expect(historyBox).toHaveTextContent(/Thuốc cũ 50mg/);
    expect(screen.getAllByRole('button', { name: 'Lâm sàng' })).toHaveLength(1);
  });

  it('hiển thị ca Khám trực tuyến (TELEHEALTH) với ghi chú & lời dặn Tư vấn Video thay vì tab Lâm sàng/Đơn thuốc', async () => {
    vi.mocked(medicalBooksApi.families).mockResolvedValue({
      items: [
        {
          id: 'fam-tele',
          representativeName: 'Trần Minh Tuấn',
          members: [
            {
              id: 'pat-tele-1',
              fullName: 'Trần Minh Tuấn',
              dateOfBirth: '1985-01-01',
              relationshipToHead: 'HEAD',
            },
          ],
        },
      ],
      hasNextPage: false,
    });
    vi.mocked(medicalBooksApi.visits).mockResolvedValue({
      items: [
        {
          id: 'visit-tele-1',
          encounterType: 'TELEHEALTH',
          scheduledDate: '2026-12-09',
          scheduledTime: '13:05:00',
          doctorName: 'BS. Lê Quang Minh',
          isFinalized: true,
          diagnosis: 'Ho khan nhẹ',
        },
      ],
      hasNextPage: false,
    });
    vi.mocked(medicalBooksApi.visit).mockResolvedValue({
      id: 'visit-tele-1',
      encounterType: 'TELEHEALTH',
      scheduledDate: '2026-12-09',
      scheduledTime: '13:05:00',
      doctorName: 'BS. Lê Quang Minh',
      isFinalized: true,
      finalizedAt: '2026-12-09T06:13:07.997Z',
      patient: {
        id: 'pat-tele-1',
        familyId: 'fam-tele',
        fullName: 'Trần Minh Tuấn',
        dateOfBirth: '1985-01-01',
        relationshipToHead: 'HEAD',
      },
      exam: null,
      consultNote: {
        id: 'note-1',
        patientId: 'pat-tele-1',
        conditionSummary: 'Ho khan nhẹ',
        medicationAdvice: 'Uống nhiều nước ấm',
        dietAdvice: null,
        exerciseAdvice: null,
        warningSigns: 'Sốt cao trên 38.5 độ',
        followUpAdvice: 'Theo dõi 3 ngày',
      },
      recipient: null,
      prescription: null,
    });

    render(<MedicalBookView initialPatientId="pat-tele-1" />);

    expect(
      await screen.findByText(/Ghi chú & lời dặn Tư vấn Video/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Ho khan nhẹ').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Uống nhiều nước ấm')).toBeInTheDocument();
    expect(screen.getByText('Sốt cao trên 38.5 độ')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lâm sàng' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đơn thuốc' })).not.toBeInTheDocument();
  });
});
